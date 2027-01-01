import { exportJwk, generateCryptoKeyPair } from "@fedify/fedify";

import type { Tx } from "../../db/index.ts";
import { userKeys } from "../../db/schema/index.ts";

/** Keys that sign this user's activities. */
export async function makeKeys() {
  const keys: Omit<typeof userKeys.$inferInsert, "userId">[] = [];

  for (const type of ["RSASSA-PKCS1-v1_5", "Ed25519"] as const) {
    const pair = await generateCryptoKeyPair(type);

    keys.push({
      type,
      privateKey: await exportJwk(pair.privateKey),
      publicKey: await exportJwk(pair.publicKey),
    });
  }

  return keys;
}

export async function createKeys(
  tx: Tx,
  userId: string,
  keys?: Awaited<ReturnType<typeof makeKeys>>,
) {
  const made = keys ?? (await makeKeys());

  await tx.insert(userKeys).values(made.map((key) => ({ ...key, userId })));
}
