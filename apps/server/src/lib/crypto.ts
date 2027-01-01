import { createHash, randomBytes } from "node:crypto";

import { hash, verify } from "@node-rs/argon2";

export const randomToken = (bytes = 32) => randomBytes(bytes).toString("base64url");
export const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

const options = { memoryCost: 19_456, timeCost: 2, parallelism: 1 }; // OWASP's argon2id advice

export const hashPassword = (password: string) => hash(password, options);

let decoy: Promise<string> | undefined;

/** Takes as long for an unknown account as for a known one. */
export async function verifyPassword(stored: string | undefined, password: string) {
  decoy ??= hashPassword(randomToken());
  const ok = await verify(stored ?? (await decoy), password);

  return stored !== undefined && ok;
}
