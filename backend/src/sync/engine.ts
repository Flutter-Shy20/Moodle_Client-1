// src/sync/engine.ts
// Orchestrateur de la synchronisation.
// Hérite EventEmitter — émet "progress", "done", "error".
//
// MOODLE_URL vient de env — pas de paramètre moodleSiteUrl nulle part.
// Servertime = header HTTP "Date" de la réponse de core_webservice_get_site_info.
// Ordre invariant : PUSH d'abord, PULL ensuite.

import EventEmitter from "events";
import { decryptSecret } from "../utils/secretBox.js";
import { getDb, masterDb } from "../config/db.js";
import { moodleFetch, checkMoodleReachable, isMoodleTokenError } from "../config/moodleApi.js";
import { getCursor, saveCursor } from "./cursor.js";
import { rebaseStoredFileUrls } from "../utils/moodleUrl.js";
// import { pushAll } from "./push/index.js";
import { errorMessage } from "../utils/errors.js";
import type { UserDb } from "../config/db.js";
import type { MoodleSiteInfo } from "../types/moodle.js";
import type { StepProgressEvent, SyncContext } from "./types.js";

/** "full" : PUSH puis PULL (défaut). "push" : envoi seul (synchro automatique légère), curseur inchangé. */
export type SyncMode = "full" | "push";

export type SyncErrorCode = "MOODLE_UNREACHABLE" | "TOKEN_EXPIRED";

/** Erreur de synchro avec un code, pour que la synchro automatique sache comment réagir. */
export class SyncError extends Error {
  constructor(readonly code: SyncErrorCode, message: string) {
    super(message);
    this.name = "SyncError";
  }
}

export interface SyncResult {
  mode?: SyncMode;
  pushed: number;
  pulled: number;
  conflicts: number;
  newCursor: number;
  /** Éléments locaux qui n'ont pas pu être envoyés à Moodle (restés PENDING_PUSH) */
  errors: PushError[];
}

export interface PushError {
  entity: string;
  localId?: number;
  error: string;
}

type SyncLogStatus = "SUCCESS" | "FAILED"; // PUSH désactivé pendant les tests pull
import { pullAll } from "./pull/index.js";
import { pushAll } from "./push/index.js";

export class SyncEngine extends EventEmitter {
  readonly userEmail: string;
  readonly prisma: UserDb;
  readonly mode: SyncMode;
  /** Synchro automatique : si elle n'a rien envoyé ni reçu, elle n'apparaît pas dans l'historique */
  readonly quiet: boolean;
  servertime: number | null;

  /**
   * @param userEmail - email de l'utilisateur à synchroniser
   * @param dbRelPath - chemin relatif de la base (lu depuis master.db si absent)
   * @param options.mode - "push" : envoi seul, sans PULL ni mise à jour du curseur
   * @param options.quiet - synchro automatique : pas de ligne d'historique si rien n'a changé
   */
  constructor(userEmail: string, dbRelPath?: string | null, options: { mode?: SyncMode; quiet?: boolean } = {}) {
    super();
    this.userEmail = userEmail;
    this.mode = options.mode === "push" ? "push" : "full";
    this.quiet = options.quiet === true;
    // Utiliser le chemin stocké en master.db si fourni, sinon le recalculer
    this.prisma = getDb(userEmail, dbRelPath);
    this.servertime = null;
  }

  async run(): Promise<SyncResult> {
    const log = await this._startLog();

    try {
      // 1. Récupérer LocalUser
      const user = await this.prisma.localUser.findFirst();
      if (!user)           throw new Error("No local user found in this database.");
      const moodleToken = decryptSecret(user.moodleToken);
      if (!moodleToken) throw new SyncError("TOKEN_EXPIRED", "No readable Moodle token. Refresh it via POST /api/v1/auth/server-token/refresh");

      // 2. Vérifier que le serveur Moodle est joignable
      this.emit("progress", { phase: "INIT", progress: 5, status: "checking_server" });
      const reachable = await checkMoodleReachable();
      if (!reachable) throw new SyncError("MOODLE_UNREACHABLE", "Moodle server is not reachable. Check your connection.");

      // 3. Valider le token + obtenir le servertime depuis le header HTTP "Date"
      this.emit("progress", { phase: "INIT", progress: 10, status: "fetching_server_time" });

      let siteInfo: MoodleSiteInfo;
      let servertime: number;
      try {
        // moodleFetch retourne { data, servertime } — servertime vient du header Date
        ({ data: siteInfo, servertime } = await moodleFetch<MoodleSiteInfo>(
          "core_webservice_get_site_info",
          {},
          moodleToken
        ));
      } catch (err) {
        if (isMoodleTokenError(err)) {
          throw new SyncError("TOKEN_EXPIRED", "Moodle token expired. Refresh it via POST /api/v1/auth/server-token/refresh");
        }
        throw err;
      }

      this.servertime = servertime;

      // Si l'adresse de Moodle a changé, les fichiers déjà connus suivent (sinon : doublons)
      await rebaseStoredFileUrls(this.prisma, siteInfo.siteurl);

      this.emit("progress", {
        phase:       "INIT",
        progress:    15,
        status:     "ready",
        servertime: this.servertime,
        role:       user.role,
        siteName:   siteInfo.sitename,
      });

      // 4. Curseur de la dernière sync
      const cursor = await getCursor(this.prisma, user.id);
      this.emit("progress", { phase: "INIT", progress: 20, cursor, servertime: this.servertime });
      // throw Error('Erreur volontaire');

      // 5. Contexte partagé passé aux fonctions pull/push
      // moodleSiteUrl absent : moodleFetch le lit depuis env.MOODLE_URL
      const ctx: SyncContext = {
        prisma:       this.prisma,
        token:        moodleToken,
        userId:       user.id,
        moodleUserId: user.moodleUserId,
        role:         user.role,
        cursor,
        servertime,
        emitter:      this,
      };

      let totalPushed = 0;
      let totalPulled = 0;
      let totalConflicts = 0;
      const pushErrors: PushError[] = [];

      // Compteurs pour progression incrémentale
      const pullSteps = ["profile", "courses", "courseParticipants", "calendarEvents", "courseStructure", "fileResources", "folderResources", "externalUrls", "assignments", "assignmentSubmissions", "grades", "completion", "forums"]; // 13
      // Doit refléter exactement les étapes de pushAll (push/index.ts), sinon la progression dépasse 30 %
      const pushSteps = ["profile", "calendarEvents", "assignmentSubmissions", "assignmentGrades", "courses", "modules", "completion", "forums"]; // 8
      let pullCompletedCount = 0;
      let pushCompletedCount = 0;

      // Listener temporaire pour les événements détaillés de pull/push
      const onProgress = (event: StepProgressEvent): void => {
        // Un élément n'a pas pu être envoyé : il reste PENDING_PUSH et sera retenté,
        // mais l'utilisateur doit le savoir (sinon la synchro affiche "succès" à tort)
        if (event.step === "PUSH_ERROR") {
          pushErrors.push({
            entity:  event.entity,
            localId: typeof event.localId === "number" ? event.localId : undefined,
            error:   typeof event.error === "string" ? event.error : "Erreur inconnue",
          });
          return;
        }
        // Convertir les événements step en événements phase avec progression incrémentale
        if (event.step === "PULL" && event.status === "done") {
          pullCompletedCount++;
          const progressVal = 35 + (pullCompletedCount / pullSteps.length) * 58; // 35% → 93%
          const phaseLabel = this._getEntityLabel(event.entity);
          this.emit("progress", {
            phase: "PULL",
            progress: Math.round(progressVal),
            status: "processing",
            entity: phaseLabel,
            pulled: event.pulled,
            message: `Récupération ${phaseLabel}: ${event.pulled} élément${(event.pulled ?? 0) > 1 ? 's' : ''}`
          });
        } else if (event.step === "PUSH" && event.status === "done") {
          pushCompletedCount++;
          // L'INIT s'arrête à 20 % : le push continue de 20 % à 30 % (avant, il repartait à 5 %)
          const progressVal = 20 + (pushCompletedCount / pushSteps.length) * 10; // 20% → 30%
          const phaseLabel = this._getEntityLabel(event.entity);
          this.emit("progress", {
            phase: "PUSH",
            progress: Math.round(progressVal),
            status: "processing",
            entity: phaseLabel,
            pushed: event.pushed,
            message: `Envoi ${phaseLabel}: ${event.pushed} élément${(event.pushed ?? 0) > 1 ? 's' : ''}`
          });
        }
      };

      // Ajouter le listener temporaire
      this.on("progress", onProgress);

      // --- PHASE 1 : PUSH (Envoi des modifications locales vers Moodle) ---
      this.emit("progress", { phase: "PUSH", progress: 20, status: "starting", message: "Préparation envoi..." });
      
      const pushResult = await pushAll(ctx);
      totalPushed    += pushResult.pushed;
      totalConflicts += pushResult.conflicts;
      
      this.emit("progress", { phase: "PUSH", progress: 30, status: "completed", pushed: totalPushed, message: `Envoi complété: ${totalPushed} élément${totalPushed > 1 ? 's' : ''}` });

      // Mode "push" (synchro automatique légère) : on s'arrête ici.
      // Le curseur n'est PAS avancé, sinon le prochain PULL manquerait des changements.
      if (this.mode === "push") {
        this.removeListener("progress", onProgress);
        const pushSummary = pushErrors.length
          ? `${pushErrors.length} élément(s) non envoyé(s) : ` +
            pushErrors.map((e) => `${e.entity}${e.localId !== undefined ? ` #${e.localId}` : ""} (${e.error})`).join(" ; ")
          : null;
        await this._finishLog(log.id, "SUCCESS", totalPushed, 0, totalConflicts, pushSummary);
        const pushOnly: SyncResult = {
          mode: "push", pushed: totalPushed, pulled: 0, conflicts: totalConflicts, newCursor: cursor, errors: pushErrors,
        };
        this.emit("done", pushOnly);
        return pushOnly;
      }

      // --- PHASE 2 : PULL (Récupération des nouveautés du serveur) ---
      this.emit("progress", { phase: "PULL", progress: 35, status: "starting", message: "Préparation récupération..." });
      
      const pullResult = await pullAll(ctx);
      totalPulled    += pullResult.pulled;
      totalConflicts += pullResult.conflicts;
      
      this.emit("progress", { phase: "PULL", progress: 95, status: "completed", pulled: totalPulled, message: `Récupération complétée: ${totalPulled} élément${totalPulled > 1 ? 's' : ''}` });

      // Retirer le listener temporaire
      this.removeListener("progress", onProgress);

      // 6. Sauvegarder le nouveau curseur
      const newCursor = await saveCursor(this.prisma, user.id, servertime);

      const errorSummary = pushErrors.length
        ? `${pushErrors.length} élément(s) non envoyé(s) : ` +
          pushErrors.map((e) => `${e.entity}${e.localId !== undefined ? ` #${e.localId}` : ""} (${e.error})`).join(" ; ")
        : null;
      await this._finishLog(log.id, "SUCCESS", totalPushed, totalPulled, totalConflicts, errorSummary);

      const result: SyncResult = {
        mode: "full", pushed: totalPushed, pulled: totalPulled, conflicts: totalConflicts, newCursor, errors: pushErrors,
      };
      this.emit("done", result);
      return result;

    } catch (err) {
      await this._finishLog(log.id, "FAILED", 0, 0, 0, errorMessage(err));
      this.emit("error", { message: errorMessage(err) });
      throw err;
    }
  }

  private async _startLog() {
    const user = await this.prisma.localUser.findFirst();
    if (!user) throw new Error("No local user found in this database.");
    return this.prisma.syncLog.create({
      data: { userId: user.id, status: "RUNNING" },
    });
  }

  private async _finishLog(
    logId: number,
    status: SyncLogStatus,
    pushed: number,
    pulled: number,
    conflicts: number,
    errorMessage: string | null = null
  ): Promise<void> {
    // Synchro automatique sans effet : sinon l'historique se remplirait d'une ligne vide par passage
    if (this.quiet && status === "SUCCESS" && !pushed && !pulled && !conflicts && !errorMessage) {
      await this.prisma.syncLog.delete({ where: { id: logId } });
      return;
    }
    await this.prisma.syncLog.update({
      where: { id: logId },
      data:  { status, pushed, pulled, conflicts, finishedAt: new Date(), errorMessage },
    });
  }

  private _getEntityLabel(entity: string): string {
    const labels: Record<string, string> = {
      "profile": "des informations",
      "courses": "des cours",
      "courseParticipants": "des participants",
      "calendarEvents": "des événements calendrier",
      "courseStructure": "de la structure",
      "fileResources": "des fichiers",
      "folderResources": "des dossiers",
      "externalUrls": "des liens externes",
      "assignments": "des devoirs",
      "assignmentSubmissions": "des remises",
      "grades": "des notes",
      "completion": "de la progression",
      "forums": "des forums",
      "assignmentGrades": "des notes de devoir"
    };
    return labels[entity] || entity;
  }
}