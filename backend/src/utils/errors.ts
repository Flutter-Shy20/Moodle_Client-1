// src/utils/errors.ts
// Erreurs applicatives typées, interprétées par middlewares/errorHandler.
//
// Avant (JS) :  const err = new Error("Not found"); err.statusCode = 404; throw err;
// Après (TS) :  throw new HttpError(404, "Not found");

/** Erreur métier avec un code HTTP explicite */
export class HttpError extends Error {
  readonly statusCode: number;

  constructor(statusCode: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

/** Serveur Moodle injoignable (timeout, DNS, connexion refusée...) → 503 */
export class NetworkError extends Error {
  readonly isNetworkError = true;

  constructor(message: string) {
    super(message);
    this.name = "NetworkError";
  }
}

/** Message d'une erreur de type inconnu (catch (err: unknown)) */
export const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : String(err);

/** Code HTTP porté par une erreur (HttpError ou err.statusCode), sinon 500 */
export const statusOf = (err: unknown): number => {
  const code = (err as { statusCode?: unknown } | null)?.statusCode;
  return typeof code === "number" ? code : 500;
};
