import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { PROFILE_PORTFOLIO_LIMIT, listMedia, readMedia, removeMedia, writeMedia } from "./profile-media-store.mjs";

export const PROFILE_PHOTO_MAX_BYTES = 8 * 1024 * 1024;
export { PROFILE_PORTFOLIO_LIMIT };

export type ProfilePhotoKind = "avatar" | "photo";

export interface ProfilePhoto {
  id: string;
  src: string;
  width: number;
  height: number;
}

const mediaIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function listProfileMedia(accountId: string) {
  let avatar: ProfilePhoto | null = null;
  const photos: ProfilePhoto[] = [];
  for (const { id, kind, width, height } of listMedia(accountId)) {
    const photo = { id, src: `/profile/media/${id}`, width, height };
    if (kind === "avatar") avatar = photo;
    else photos.push(photo);
  }
  return { avatar, photos };
}

export function readProfilePhoto(accountId: string, id: string) {
  if (!mediaIdPattern.test(id)) return undefined;
  return readMedia(accountId, id)?.data;
}

export function deleteProfilePhoto(accountId: string, id: string) {
  if (!mediaIdPattern.test(id)) return;
  removeMedia(accountId, id);
}

function rasterFormat(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (bytes.subarray(0, pngSignature.length).equals(pngSignature)) return "png";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
}

export async function saveProfilePhoto(accountId: string, kind: ProfilePhotoKind, bytes: Buffer) {
  if (bytes.length > PROFILE_PHOTO_MAX_BYTES) return "size" as const;
  const format = rasterFormat(bytes);
  if (!format) return "format" as const;
  const edge = kind === "avatar" ? 480 : 1800;

  // Load the platform's native image processor only for uploads.
  const { default: sharp } = await import(/* webpackIgnore: true */ "sharp");
  let normalized;
  try {
    const image = sharp(bytes, { failOn: "error", limitInputPixels: 32_000_000 });
    const meta = await image.metadata();
    if (meta.format !== format || (meta.pages ?? 1) > 1) return "format" as const;
    normalized = await image
      .rotate()
      .resize(edge, edge, { fit: "inside", withoutEnlargement: true })
      .webp({ quality: 85 })
      .toBuffer({ resolveWithObject: true });
  } catch {
    return "format" as const;
  }

  const { data, info } = normalized;
  return writeMedia({
    id: randomUUID(),
    accountId,
    kind,
    data,
    digest: createHash("sha256").update(data).digest("hex"),
    width: info.width,
    height: info.height,
    createdAt: new Date().toISOString(),
  }, PROFILE_PORTFOLIO_LIMIT);
}
