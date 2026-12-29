import { exportJwk, generateCryptoKeyPair } from "@fedify/fedify";

import type { Tx } from "../../db/index.ts";
import { userKeys } from "../../db/schema/index.ts";

/** Keys that sign this user's activities. */
export async function createKeys(tx: Tx, userId: string) {
  for (const type of ["RSASSA-PKCS1-v1_5", "Ed25519"] as const) {
    const pair = await generateCryptoKeyPair(type);
    await tx.insert(userKeys).values({
      userId,
      type,
      privateKey: await exportJwk(pair.privateKey),
      publicKey: await exportJwk(pair.publicKey),
    });
  }
}
