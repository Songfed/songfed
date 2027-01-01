import type { ErrorCode } from "@app/contract";
import { t, type Texts } from "@app/i18n/node";

const STATUS: Record<ErrorCode, number> = {
  validation_failed: 400,
  unauthorized: 401,
  invalid_credentials: 401,
  forbidden: 403,
  registration_closed: 403,
  not_found: 404,
  conflict: 409,
  payload_too_large: 413,
  unsupported_media_type: 415,
  rate_limited: 429,
  remote_unavailable: 502,
  internal: 500,
};

/** An error that is meant for the person using the API. */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly fields?: Record<string, string>;
  readonly headers?: Record<string, string>;
  constructor(
    code: ErrorCode,
    message: string,
    extra: { fields?: Record<string, string>; headers?: Record<string, string> } = {},
  ) {
    super(message);
    this.code = code;
    this.fields = extra.fields;
    this.headers = extra.headers;
  }
  get status() {
    return STATUS[this.code];
  }
  toBody() {
    return { error: { code: this.code, message: this.message, fields: this.fields } };
  }
}

/** True for a unique violation, optionally on one index. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  for (
    let e = error as { code?: string; constraint_name?: string; cause?: unknown } | undefined;
    e;
  ) {
    if (e.code === "23505") {
      return !constraint || e.constraint_name === constraint;
    }

    e = e.cause as typeof e;
  }

  return false;
}

export const notFound = (what: keyof Texts["errors"]["notFound"]) =>
  new AppError("not_found", t(`errors.notFound.${what}`));
export const invalidField = (field: string, message: string) =>
  new AppError("validation_failed", message, { fields: { [field]: message } });
/** For a name or address that somebody else has. */
export const takenField = (field: string, message: string) =>
  new AppError("conflict", message, { fields: { [field]: message } });
