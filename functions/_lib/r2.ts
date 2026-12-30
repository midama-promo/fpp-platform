import { S3Client } from '@aws-sdk/client-s3';
import type { Env } from './auth';

export const ASSET_BUCKET = 'fpp-platform-files';
export const SIGNED_DOWNLOAD_TTL_SECONDS = 300;
export const SIGNED_UPLOAD_TTL_SECONDS = 900;

export function hasR2Config(env: Env): boolean {
  return Boolean(
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY
  );
}

export function createR2Client(env: Env): S3Client {
  if (!hasR2Config(env)) {
    throw new Error('Object storage credentials are not configured.');
  }
  return new S3Client({
    region: 'auto',
    endpoint: `https://${env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: env.R2_ACCESS_KEY_ID,
      secretAccessKey: env.R2_SECRET_ACCESS_KEY,
    },
  });
}

/**
 * Strips quotes, slashes, CR/LF, and control characters from download filenames
 * so Content-Disposition headers cannot be injected or malformed.
 */
export function sanitizeDownloadFilename(fileName: string): string {
  const cleaned = String(fileName || 'asset')
    .replace(/[\r\n\0-\x1f\x7f"\\/]/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
  return cleaned || 'asset';
}

export function isValidHttpsUrl(value: unknown): boolean {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2000) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

export function normalizeMimeType(value: string | undefined | null): string {
  return String(value || '')
    .split(';')[0]
    .trim()
    .toLowerCase();
}
