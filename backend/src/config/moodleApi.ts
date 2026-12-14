// src/config/moodleApi.ts
// Couche d'abstraction entre le moteur de sync et l'API Moodle Web Services.
//
// RÈGLE : tout appel vers Moodle passe par moodleFetch() — jamais de fetch() direct ailleurs.
//
// Particularités Moodle :
//   1. Un seul endpoint universel : POST /webservice/rest/server.php
//   2. Les erreurs sont en HTTP 200 avec body { exception, errorcode, message }
//      "exception" contient le namespace PHP : "core\\exception\\moodle_exception"
//   3. L'heure serveur fiable est dans le header HTTP "Date" de chaque réponse (UTC)
//   4. Les paramètres tableaux sont en bracket notation : ids[0]=5&ids[1]=12

import { env } from "./env.js";
import { NetworkError, errorMessage } from "../utils/errors.js";

// ─── Types ───────────────────────────────────────────────────

/** Valeur acceptée dans les paramètres d'un appel Moodle (sérialisée en bracket notation) */
export type MoodleParamValue =
  | string
  | number
  | boolean
  | null
  | undefined
  | MoodleParamValue[]
  | { [key: string]: MoodleParamValue };

export type MoodleParams = Record<string, MoodleParamValue>;

/** Résultat de moodleFetch : data typé par l'appelant + heure serveur (Unix, secondes) */
export interface MoodleResult<T> {
  data: T;
  servertime: number;
}

/** Corps renvoyé par Moodle (en HTTP 200) quand un appel échoue */
interface MoodleErrorBody {
  exception: string;
  errorcode: string;
  message: string;
}

/** Réponse de /login/token.php */
interface MoodleTokenResponse {
  token?: string;
  privatetoken?: string | null;
  error?: string;
  errorcode?: string;
}

const CONTENT_TIMEOUT = 15000;
const AUTH_TIMEOUT = 10000;
const CHECK_TIMEOUT = 5000;

// ─── Classe d'erreur Moodle ──────────────────────────────────

export class MoodleApiError extends Error {
  readonly errorcode: string;

  constructor(errorcode: string, message: string) {
    super(message);
    this.errorcode = errorcode;
    this.name = "MoodleApiError";
  }
}

const TOKEN_ERROR_CODES: readonly string[] = ["invalidtoken", "requireloginerror", "tokenexpired"];

export const isMoodleTokenError = (err: unknown): err is MoodleApiError =>
  err instanceof MoodleApiError && TOKEN_ERROR_CODES.includes(err.errorcode);

// ─── Servertime depuis le header HTTP Date ───────────────────
// Le header "Date" de chaque réponse Moodle est en UTC (GMT+0).
// C'est la seule source fiable pour le curseur de sync.
// Format reçu : "Sat, 04 Apr 2026 07:12:56 GMT"
// Retourne un Unix timestamp entier en secondes.

export const parseServertime = (response: Response): number => {
  const dateHeader = response.headers.get("Date");
  if (!dateHeader) return Math.floor(Date.now() / 1000);
  return Math.floor(new Date(dateHeader).getTime() / 1000);
};

// ─── Sérialisation bracket notation ─────────────────────────
// Moodle attend les tableaux et objets en bracket notation dans URLSearchParams

export const flattenParams = (
  obj: MoodleParams | MoodleParamValue[],
  prefix = ""
): Record<string, string> => {
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value === null || value === undefined) continue;
    const fullKey = prefix ? `${prefix}[${key}]` : key;
    if (Array.isArray(value)) {
      value.forEach((item, i) => {
        if (typeof item === "object" && item !== null) {
          Object.assign(result, flattenParams(item, `${fullKey}[${i}]`));
        } else {
          result[`${fullKey}[${i}]`] = String(item);
        }
      });
    } else if (typeof value === "object") {
      Object.assign(result, flattenParams(value, fullKey));
    } else {
      result[fullKey] = String(value);
    }
  }
  return result;
};

// ─── Appel principal ─────────────────────────────────────────
// URL du serveur Moodle = env.MOODLE_URL — fixe pour toute l'instance, jamais en paramètre.
//
// Retourne { data, servertime } :
//   data       → corps JSON de la réponse Moodle
//   servertime → Unix timestamp UTC extrait du header "Date"

export const moodleFetch = async <T = unknown>(
  wsfunction: string,
  params: MoodleParams = {},
  token: string
): Promise<MoodleResult<T>> => {
  const url = `${env.MOODLE_URL}/webservice/rest/server.php`;

  const body = new URLSearchParams({
    wstoken: token,
    wsfunction,
    moodlewsrestformat: "json",
    ...flattenParams(params),
  });

  let response: Response;
  try {
    response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
      signal: AbortSignal.timeout(CONTENT_TIMEOUT),
    });
  } catch (err) {
    throw new NetworkError(`Moodle server unreachable: ${errorMessage(err)}`);
  }

  // Extraire servertime depuis le header AVANT de lire le body (stream consommé une seule fois)
  const servertime = parseServertime(response);

  if (!response.ok) {
    throw new MoodleApiError("http_error", `HTTP ${response.status} from Moodle server`);
  }

  const data = (await response.json()) as T & Partial<MoodleErrorBody>;

  // Moodle signale les erreurs dans le body en HTTP 200
  // Le champ "exception" contient le namespace PHP complet
  if (data?.exception) {
    throw new MoodleApiError(
      data.errorcode ?? "unknown_error",
      data.message ?? "Unknown Moodle error"
    );
  }

  return { data, servertime };
};

// ─── Authentification ────────────────────────────────────────
// env.MOODLE_URL et env.MOODLE_SERVICE sont fixes — pas de paramètre URL ici


export const getMoodleToken = async (username: string, serverPassword: string): Promise<string> => {
  const url = `${env.MOODLE_URL}/login/token.php`;

  const body = new URLSearchParams({
    username,
    password: serverPassword,
    service: env.MOODLE_SERVICE,
  });

  let response: Response;

  try {
    response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body,
      signal: AbortSignal.timeout(AUTH_TIMEOUT),
    });
  } catch (err) {
    throw new NetworkError(`Cannot reach Moodle server: ${errorMessage(err)}`);
  }

  const data = (await response.json()) as MoodleTokenResponse;

  if (data.error) {
    throw new MoodleApiError(
      data.errorcode ?? "invalidlogin",
      data.error
    );
  }

  if (!data.token) {
    throw new MoodleApiError(
      "no_token",
      "Moodle did not return a token"
    );
  }

  return data.token;
};


// ─── Connectivité ────────────────────────────────────────────

export const checkMoodleReachable = async (): Promise<boolean> => {
  try {
    await fetch(`${env.MOODLE_URL}/webservice/rest/server.php?moodlewsrestformat=json`, {
      signal: AbortSignal.timeout(CHECK_TIMEOUT),
    });
    return true;
  } catch {
    return false;
  }
};
