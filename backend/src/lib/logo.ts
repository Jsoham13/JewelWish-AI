import fs from 'fs/promises';
import path from 'path';
import { env } from '../config/env';

export const LOGOS_ROOT_DIR = path.resolve(path.dirname(env.RESOLVED_STORAGE_DIR), 'logos');

export async function saveTenantLogoDataUrl(
  tenantId: string,
  dataUrl: string,
): Promise<{ relativePath: string; mimeType: string; sizeBytes: number }> {
  const match = /^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Logo must be a valid base64 PNG, JPEG, or WebP image data URL.');
  }

  const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
  const ext = mimeType === 'image/png' ? 'png' : mimeType === 'image/webp' ? 'webp' : 'jpg';
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');

  if (buffer.byteLength === 0 || buffer.byteLength > 1_048_576) {
    throw new Error('Logo file must be between 1 byte and 1 MB.');
  }

  const tenantDir = path.join(LOGOS_ROOT_DIR, tenantId);
  await fs.mkdir(tenantDir, { recursive: true });
  const fileName = `logo.${ext}`;
  const relativePath = `${tenantId}/${fileName}`;
  await fs.writeFile(path.join(tenantDir, fileName), buffer);

  return { relativePath, mimeType, sizeBytes: buffer.byteLength };
}

export async function readTenantLogoDataUrl(
  relativePath: string | null | undefined,
): Promise<string | null> {
  if (!relativePath) return null;
  const resolved = path.resolve(LOGOS_ROOT_DIR, relativePath);
  if (!resolved.startsWith(LOGOS_ROOT_DIR)) return null;
  try {
    const buffer = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return `data:${mime};base64,${buffer.toString('base64')}`;
  } catch {
    return null;
  }
}
