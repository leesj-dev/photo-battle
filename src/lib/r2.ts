import "server-only";

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getOptionalServerEnv } from "@/lib/env.server";

let r2Client: S3Client | null = null;

function resolveR2Endpoint() {
  const env = getOptionalServerEnv();
  const rawEndpoint =
    env.r2Endpoint?.trim() ||
    `https://${env.r2AccountId}.r2.cloudflarestorage.com`;
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(rawEndpoint)
    ? rawEndpoint
    : `https://${rawEndpoint}`;

  let endpoint: URL;
  try {
    endpoint = new URL(withProtocol);
  } catch {
    throw new Error(
      "R2 endpoint is invalid. Use a full origin such as https://<account>.r2.cloudflarestorage.com.",
    );
  }

  if (!["http:", "https:"].includes(endpoint.protocol)) {
    throw new Error("R2 endpoint protocol must be http or https.");
  }

  if (process.env.NODE_ENV === "production" && endpoint.protocol !== "https:") {
    throw new Error("R2 endpoint must use HTTPS in production.");
  }

  if (endpoint.pathname !== "/" || endpoint.search || endpoint.hash) {
    throw new Error("R2 endpoint must not include a path, query string, or hash.");
  }

  endpoint.pathname = "";
  endpoint.search = "";
  endpoint.hash = "";

  return endpoint.toString().replace(/\/$/, "");
}

function getR2Client() {
  const env = getOptionalServerEnv();

  if (!env.r2AccountId || !env.r2AccessKeyId || !env.r2SecretAccessKey) {
    throw new Error("Cloudflare R2 credentials are missing.");
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint: resolveR2Endpoint(),
      forcePathStyle: true,
      credentials: {
        accessKeyId: env.r2AccessKeyId,
        secretAccessKey: env.r2SecretAccessKey,
      },
    });
  }

  return r2Client;
}

export async function createSignedUploadUrl(input: {
  bucket: string;
  key: string;
  contentType: string;
  expiresIn?: number;
}) {
  const client = getR2Client();
  const url = await getSignedUrl(
    client,
    new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      ContentType: input.contentType,
    }),
    { expiresIn: input.expiresIn ?? 60 * 60 },
  );

  return {
    url,
    headers: {
      "Content-Type": input.contentType,
    },
  };
}

export async function createSignedReadUrl(input: {
  bucket: string;
  key: string;
  expiresIn?: number;
}) {
  const client = getR2Client();
  return getSignedUrl(
    client,
    new GetObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
    }),
    { expiresIn: input.expiresIn ?? 60 * 60 },
  );
}

export async function uploadObject(input: {
  bucket: string;
  key: string;
  body: Buffer;
  contentType: string;
}) {
  const client = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: input.bucket,
      Key: input.key,
      Body: input.body,
      ContentType: input.contentType,
    }),
  );
}

export async function downloadObject(bucket: string, key: string) {
  const client = getR2Client();
  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  if (!response.Body) {
    throw new Error("R2 object body is missing.");
  }

  return {
    buffer: Buffer.from(await response.Body.transformToByteArray()),
    contentType: response.ContentType ?? null,
  };
}

export async function getObjectSize(bucket: string, key: string) {
  const client = getR2Client();
  const response = await client.send(
    new HeadObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  return typeof response.ContentLength === "number" ? response.ContentLength : null;
}

export function isObjectNotFound(error: unknown) {
  return error instanceof S3ServiceException && error.$metadata.httpStatusCode === 404;
}

export async function objectExists(bucket: string, key: string) {
  try {
    await getObjectSize(bucket, key);
    return true;
  } catch (error) {
    if (isObjectNotFound(error)) {
      return false;
    }
    throw error;
  }
}

export async function deleteObjects(bucket: string, keys: string[]) {
  if (keys.length === 0) {
    return;
  }

  const client = getR2Client();

  for (let index = 0; index < keys.length; index += 1000) {
    const chunk = keys.slice(index, index + 1000);
    const response = await client.send(
      new DeleteObjectsCommand({
        Bucket: bucket,
        Delete: {
          Objects: chunk.map((key) => ({ Key: key })),
          Quiet: true,
        },
      }),
    );

    if (response.Errors && response.Errors.length > 0) {
      throw new Error(response.Errors[0]?.Message ?? "R2 object deletion failed.");
    }
  }
}
