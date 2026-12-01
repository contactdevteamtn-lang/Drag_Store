/**
 * Error with an HTTP status and a stable machine-readable code.
 * The frontend switches on `code` (e.g. DUPLICATE_BARCODE); `message` is for humans.
 */
export class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(status: number, code: string, message?: string, details?: unknown) {
    super(message ?? code);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (code: string, message?: string, details?: unknown) => new HttpError(400, code, message, details);
export const unauthorized = (message = "Authentification requise") => new HttpError(401, "UNAUTHORIZED", message);
export const forbidden = (message = "Accès refusé") => new HttpError(403, "FORBIDDEN", message);
export const notFound = (message = "Ressource introuvable") => new HttpError(404, "NOT_FOUND", message);
export const conflict = (code: string, message?: string) => new HttpError(409, code, message);
