import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { PATHS } from "@/router/paths";
import { Cloud, CloudOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { getSyncLogs } from "@/services/sync.service";
import { SYNC_DONE_EVENT } from "@/config/events";

/** « il y a 5 min », « hier », dans la langue de l'interface. */
function relativeTime(date, now, locale) {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style: "short" });
  // Jamais dans le futur : l’horloge du badge n’avance qu’une fois par minute
  const minutes = Math.min(0, Math.round((date.getTime() - now) / 60000));
  if (Math.abs(minutes) < 60) return rtf.format(minutes, "minute");
  const hours = Math.round(minutes / 60);
  if (Math.abs(hours) < 24) return rtf.format(hours, "hour");
  return rtf.format(Math.round(hours / 24), "day");
}

/**
 * État de la connexion à Moodle et date de la dernière synchronisation réussie.
 * L'état est écrit en toutes lettres : la couleur ne porte pas seule l'information.
 */
export default function SyncStatusBadge({ className = "", full = false, autoSync = null }) {
  const { t, i18n } = useTranslation();
  const { isMoodleOnline } = useAuth();
  const [lastSync, setLastSync] = useState(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      const logs = await getSyncLogs().catch(() => []);
      if (cancelled) return;
      const last = logs.find((log) => log.status === "SUCCESS");
      setLastSync(last ? new Date(last.finishedAt ?? last.startedAt) : null);
      setNow(Date.now());
    };
    refresh();
    const timer = setInterval(() => setNow(Date.now()), 60000);
    window.addEventListener(SYNC_DONE_EVENT, refresh);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener(SYNC_DONE_EVENT, refresh);
    };
  }, []);

  const locale = i18n.language?.startsWith("fr") ? "fr-FR" : "en-US";
  const state = isMoodleOnline ? t("common.online") : t("common.offline");
  // État de la synchronisation automatique (prioritaire sur « dernière synchro »)
  const auto = autoSync?.active ? autoSync : null;
  // Une synchro automatique sans changement n'est pas gardée dans l'historique :
  // la date la plus récente est celle du planificateur
  const autoLast = auto?.lastSuccessAt ? new Date(auto.lastSuccessAt) : null;
  const lastDone = autoLast && (!lastSync || autoLast > lastSync) ? autoLast : lastSync;
  const lastSyncText = lastDone
    ? t("nav.lastSync", { when: relativeTime(lastDone, now, locale) })
    : t("nav.neverSynced");
  const needsAttention = auto?.paused === "token" || auto?.stuck || auto?.lastError || auto?.connectionError;
  let syncText = lastSyncText;
  if (auto?.paused === "token") syncText = t("nav.auto.tokenExpired");
  else if (auto?.connectionError) syncText = t("nav.auto.unavailable");
  else if (auto?.running) syncText = t("nav.auto.syncing");
  else if (auto?.stuck) syncText = t("nav.auto.stuck", { count: auto.pending });
  else if (auto?.lastError) syncText = t("nav.auto.error");
  else if (auto?.pending > 0) syncText = t("nav.auto.pending", { count: auto.pending });

  const Icon = isMoodleOnline ? Cloud : CloudOff;

  return (
    <Link
      to={PATHS.app.sync}
      role="status"
      aria-label={`${state}. ${syncText}. ${t("syncPage.openHistory")}`}
      title={`${state}. ${syncText}${auto?.lastError ? `: ${auto.lastError}` : ""}${lastDone ? ` (${lastDone.toLocaleString(locale)})` : ""}`}
      className={`items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors hover:brightness-95 dark:hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
        isMoodleOnline && !needsAttention
          ? "border-success/30 bg-success/10 text-success"
          : "border-warning/40 bg-warning/10 text-warning"
      } ${className}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="font-semibold">{state}</span>
      <span className={full || auto?.running || needsAttention ? "text-foreground" : "hidden 2xl:inline text-foreground"}>{syncText}</span>
    </Link>
  );
}
