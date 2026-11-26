import { randomBytes } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

export const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/webm'];

export const MEDIA_URL_PATTERN = /^\/api\/media\/[a-f0-9]{32}\.(jpg|png|webp|mp4|webm)$/;
export const AVATAR_URL_PATTERN = /^\/api\/media\/[a-f0-9]{32}\.(jpg|png|webp)$/;
const MEDIA_NAME_PATTERN = /^[a-f0-9]{32}\.(jpg|png|webp|mp4|webm)$/;

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  mp4: 'video/mp4',
  webm: 'video/webm',
};

export interface DetectedType {
  ext: string;
  mime: string;
}

export function detect_type(buf: Buffer): DetectedType | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { ext: 'jpg', mime: 'image/jpeg' };
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { ext: 'png', mime: 'image/png' };
  }
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') {
    return { ext: 'webp', mime: 'image/webp' };
  }
  if (buf.subarray(4, 8).toString('latin1') === 'ftyp') return { ext: 'mp4', mime: 'video/mp4' };
  if (buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3) {
    return { ext: 'webm', mime: 'video/webm' };
  }
  return null;
}

export function save_upload(buf: Buffer, dir: string, declared_mime: string): string | null {
  const detected = detect_type(buf);
  if (!detected || detected.mime !== declared_mime) return null;
  mkdirSync(dir, { recursive: true });
  const name = `${randomBytes(16).toString('hex')}.${detected.ext}`;
  writeFileSync(path.join(dir, name), buf, { flag: 'wx' });
  return `/api/media/${name}`;
}

export function media_file(dir: string, name: string): { file: string; mime: string } | null {
  if (!MEDIA_NAME_PATTERN.test(name)) return null;
  const ext = name.slice(name.lastIndexOf('.') + 1);
  const mime = MIME_BY_EXT[ext];
  if (!mime) return null;
  return { file: path.join(path.resolve(dir), name), mime };
}
