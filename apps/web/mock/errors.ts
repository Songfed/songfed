import type { ErrorCode } from "@app/contract";

/** An error answer in the shape of the real API. */
export class Fail extends Error {
  status: number;
  code: ErrorCode;
  fields?: Record<string, string>;
  constructor(status: number, code: ErrorCode, message: string, fields?: Record<string, string>) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}

export const missing = (what = "That") =>
  new Fail(404, "not_found", `${what} doesn't exist, or you can't see it.`);
