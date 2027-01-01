import { createReadStream } from "node:fs";
import { copyFile, mkdir, open, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, resolve, sep } from "node:path";
import type { Readable } from "node:stream";

import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadBucketCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

import type { Config } from "./config.ts";

export type Range = { start: number; end: number };

/** Where media files live. Keys look like `tracks/<id>/stream-x1y2.mp3`. */
export interface Storage {
  putFile(key: string, path: string, type: string): Promise<void>;
  putBytes(key: string, bytes: Uint8Array, type: string): Promise<void>;
  /** null when there is no such file. */
  size(key: string): Promise<number | null>;
  read(key: string, range?: Range): Promise<Readable>;
  /** Copies the file to a local path, for ffmpeg. */
  download(key: string, path: string): Promise<void>;
  delete(key: string): Promise<void>;
  /** Throws when the storage can't be used. */
  check(): Promise<void>;
}

export function createStorage(config: Config): Storage {
  return config.S3_BUCKET
    ? new S3Storage(config, config.S3_BUCKET)
    : new LocalStorage(config.STORAGE_DIR);
}

export class LocalStorage implements Storage {
  readonly #root: string;
  constructor(root: string) {
    this.#root = resolve(root);
  }
  #path(key: string) {
    const path = resolve(this.#root, key);

    if (!path.startsWith(this.#root + sep)) {
      throw new Error(`Bad storage key: ${key}`);
    }

    return path;
  }
  async #write(key: string, write: (temporary: string) => Promise<unknown>) {
    const path = this.#path(key);

    await mkdir(dirname(path), { recursive: true });
    const temporary = `${path}.part`;

    await write(temporary);
    await rename(temporary, path); // never leave half a file under the real name
  }
  putFile(key: string, path: string) {
    return this.#write(key, (temporary) => copyFile(path, temporary));
  }
  putBytes(key: string, bytes: Uint8Array) {
    return this.#write(key, (temporary) => writeFile(temporary, bytes));
  }
  async size(key: string) {
    return (await stat(this.#path(key)).catch(() => null))?.size ?? null;
  }
  async read(key: string, range?: Range) {
    const handle = await open(this.#path(key));

    return createReadStream("", { fd: handle, ...range });
  }
  download(key: string, path: string) {
    return copyFile(this.#path(key), path);
  }
  async delete(key: string) {
    await rm(this.#path(key), { force: true });
  }
  async check() {
    await mkdir(this.#root, { recursive: true });
    const probe = join(this.#root, ".write-check");

    await writeFile(probe, "");
    await rm(probe, { force: true });
  }
}

const SOCKETS = { keepAlive: true, maxSockets: 1000 };

export class S3Storage implements Storage {
  readonly #client: S3Client;
  readonly #bucket: string;
  constructor(config: Config, bucket: string) {
    this.#bucket = bucket;
    this.#client = new S3Client({
      region: config.S3_REGION,
      endpoint: config.S3_ENDPOINT,
      forcePathStyle: Boolean(config.S3_ENDPOINT),
      // Everyone who listens holds a connection. The usual 50 would make the 51st wait.
      requestHandler: { connectionTimeout: 10_000, httpsAgent: SOCKETS, httpAgent: SOCKETS },
      // Many S3-compatible services don't know the newer default checksums.
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: config.S3_ACCESS_KEY_ID ?? "",
        secretAccessKey: config.S3_SECRET_ACCESS_KEY ?? "",
      },
    });
  }
  async putFile(key: string, path: string, type: string) {
    const { size } = await stat(path);

    await this.#client.send(
      new PutObjectCommand({
        Bucket: this.#bucket,
        Key: key,
        Body: createReadStream(path),
        ContentLength: size,
        ContentType: type,
      }),
    );
  }
  async putBytes(key: string, bytes: Uint8Array, type: string) {
    await this.#client.send(
      new PutObjectCommand({ Bucket: this.#bucket, Key: key, Body: bytes, ContentType: type }),
    );
  }
  async size(key: string) {
    try {
      const head = await this.#client.send(
        new HeadObjectCommand({ Bucket: this.#bucket, Key: key }),
      );

      return head.ContentLength ?? null;
    } catch (error) {
      if (
        (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode === 404
      ) {
        return null;
      }

      throw error;
    }
  }
  async read(key: string, range?: Range) {
    const result = await this.#client.send(
      new GetObjectCommand({
        Bucket: this.#bucket,
        Key: key,
        Range: range ? `bytes=${range.start}-${range.end}` : undefined,
      }),
    );

    return result.Body as Readable;
  }
  async download(key: string, path: string) {
    await writeFile(path, await this.read(key));
  }
  async delete(key: string) {
    await this.#client.send(new DeleteObjectCommand({ Bucket: this.#bucket, Key: key }));
  }
  async check() {
    await this.#client.send(new HeadBucketCommand({ Bucket: this.#bucket }));
  }
}
