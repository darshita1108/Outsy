import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { env, isS3Configured } from '../config/env';

const s3Client = isS3Configured
  ? new S3Client({
      region: env.s3.region,
      ...(env.s3.endpoint ? { endpoint: env.s3.endpoint } : {}),
      credentials: {
        accessKeyId: env.s3.accessKeyId,
        secretAccessKey: env.s3.secretAccessKey,
      },
    })
  : null;

export const LOCAL_UPLOAD_DIR = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(LOCAL_UPLOAD_DIR)) {
  fs.mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
}

export async function createSignedUploadUrl(params: {
  userId: string;
  folder: 'avatars' | 'plans' | 'voice' | 'chat';
  contentType: string;
  ext: string;
}) {
  const safeExt = params.ext.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'bin';
  const key = `${params.folder}/${params.userId}/${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${safeExt}`;

  if (s3Client && isS3Configured) {
    const command = new PutObjectCommand({
      Bucket: env.s3.bucket,
      Key: key,
      ContentType: params.contentType,
    });
    const uploadUrl = await getSignedUrl(s3Client, command, { expiresIn: 300 });
    const publicUrl = env.s3.publicBaseUrl
      ? `${env.s3.publicBaseUrl.replace(/\/+$/, '')}/${key}`
      : `https://${env.s3.bucket}.s3.amazonaws.com/${key}`;
    return { mode: 's3' as const, uploadUrl, publicUrl, key };
  }

  return {
    mode: 'local' as const,
    uploadUrl: `/api/media/upload?key=${encodeURIComponent(key)}`,
    publicUrl: `/uploads/${key}`,
    key,
  };
}
