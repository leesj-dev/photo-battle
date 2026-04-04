import "server-only";

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

import { getOptionalServerEnv } from "@/lib/env.server";

let r2Client: S3Client | null = null;

function getR2Client() {
  const env = getOptionalServerEnv();

  if (!env.r2AccountId || !env.r2AccessKeyId || !env.r2SecretAccessKey) {
    throw new Error("Cloudflare R2 credentials are missing.");
  }

  if (!r2Client) {
    r2Client = new S3Client({
      region: "auto",
      endpoint:
        env.r2Endpoint ??
        `https://${env.r2AccountId}.r2.cloudflarestorage.com`,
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
