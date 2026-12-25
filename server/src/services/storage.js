import fs from "fs/promises";
import path from "path";
import { env } from "../config/env.js";
import { PUBLIC_DIR } from "../config/paths.js";

// One small interface for uploaded media, so the app doesn't care whether
// files live on this server's disk or in a cloud bucket:
//   put(key, buffer, contentType)   key like "products/<slug>/1-800.webp"
//   remove(key) / removePrefix(prefix)
//   publicUrl(key)                  what the browser loads

const CACHE_FOREVER = "public, max-age=31536000, immutable";

function localDriver() {
  const root = env.storage.uploadsDir ? path.resolve(env.storage.uploadsDir) : PUBLIC_DIR;
  const resolve = (key) => {
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw new Error("Invalid storage key");
    return full;
  };
  return {
    root,
    async put(key, buffer) {
      const full = resolve(key);
      await fs.mkdir(path.dirname(full), { recursive: true });
      await fs.writeFile(full, buffer);
    },
    async get(key) {
      return fs.readFile(resolve(key));
    },
    async remove(key) {
      await fs.rm(resolve(key), { force: true });
    },
    async removePrefix(prefix) {
      await fs.rm(resolve(prefix), { recursive: true, force: true });
    },
    async list(prefix) {
      try {
        return (await fs.readdir(resolve(prefix))).map((f) => `${prefix.replace(/\/$/, "")}/${f}`);
      } catch {
        return [];
      }
    },
  };
}

async function s3Driver() {
  const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, ListObjectsV2Command, DeleteObjectsCommand } =
    await import("@aws-sdk/client-s3");
  const cfg = env.storage.s3;
  if (!cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error("STORAGE_DRIVER=s3 needs S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY");
  }
  const client = new S3Client({
    region: cfg.region,
    endpoint: cfg.endpoint,
    credentials: { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey },
  });
  const Bucket = cfg.bucket;
  async function list(prefix) {
    const keys = [];
    let ContinuationToken;
    do {
      const out = await client.send(new ListObjectsV2Command({ Bucket, Prefix: prefix, ContinuationToken }));
      for (const o of out.Contents || []) keys.push(o.Key);
      ContinuationToken = out.IsTruncated ? out.NextContinuationToken : undefined;
    } while (ContinuationToken);
    return keys;
  }
  return {
    async put(key, buffer, contentType) {
      await client.send(new PutObjectCommand({ Bucket, Key: key, Body: buffer, ContentType: contentType, CacheControl: CACHE_FOREVER }));
    },
    async get(key) {
      const out = await client.send(new GetObjectCommand({ Bucket, Key: key }));
      return Buffer.from(await out.Body.transformToByteArray());
    },
    async remove(key) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: key }));
    },
    async removePrefix(prefix) {
      const keys = await list(prefix.endsWith("/") ? prefix : `${prefix}/`);
      for (let i = 0; i < keys.length; i += 1000) {
        await client.send(new DeleteObjectsCommand({ Bucket, Delete: { Objects: keys.slice(i, i + 1000).map((Key) => ({ Key })) } }));
      }
    },
    list,
  };
}

let driverPromise = null;
function driver() {
  if (!driverPromise) driverPromise = env.storage.driver === "s3" ? s3Driver() : Promise.resolve(localDriver());
  return driverPromise;
}

export const storage = {
  put: async (key, buffer, contentType) => (await driver()).put(key, buffer, contentType),
  get: async (key) => (await driver()).get(key),
  remove: async (key) => (await driver()).remove(key),
  removePrefix: async (prefix) => (await driver()).removePrefix(prefix),
  list: async (prefix) => (await driver()).list(prefix),
};

// Local uploads directory (only meaningful for the local driver) — the
// production server serves it statically.
export function localUploadsDir() {
  return env.storage.uploadsDir ? path.resolve(env.storage.uploadsDir) : PUBLIC_DIR;
}

export function mediaBaseUrl() {
  return env.storage.mediaBaseUrl;
}
