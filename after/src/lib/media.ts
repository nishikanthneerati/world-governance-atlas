"use client";

import { supabaseBrowser } from "@/lib/supabase/client";
import { PHOTO_LIMITS, PHOTO_TYPES } from "@/lib/constants";

export type Bucket = "photos" | "chat-media" | "verification";

const SIGNED_URL_TTL = 60 * 30; // 30 minutes
const cache = new Map<string, { url: string; expires: number }>();
const pending = new Map<string, Promise<string | null>>();

/**
 * Every stored file is private. The browser asks Storage for a short-lived signed URL, and
 * Storage only issues one if the Row Level Security policy lets this person see the file.
 * URLs are kept in memory for this tab only and are never written to any cache.
 */
export async function signedUrl(bucket: Bucket, path: string | null | undefined): Promise<string | null> {
  if (!path) return null;
  const key = `${bucket}:${path}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now() + 60_000) return hit.url;
  const inflight = pending.get(key);
  if (inflight) return inflight;

  const promise = supabaseBrowser()
    .storage.from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL)
    .then(({ data, error }) => {
      pending.delete(key);
      if (error || !data?.signedUrl) return null;
      cache.set(key, { url: data.signedUrl, expires: Date.now() + SIGNED_URL_TTL * 1000 });
      return data.signedUrl;
    })
    .catch(() => {
      pending.delete(key);
      return null;
    });
  pending.set(key, promise);
  return promise;
}

export function forgetSignedUrl(bucket: Bucket, path: string): void {
  cache.delete(`${bucket}:${path}`);
}

export function clearSignedUrls(): void {
  cache.clear();
}

export function validateImage(file: File, maxBytes = PHOTO_LIMITS.maxBytes): string | null {
  if (!PHOTO_TYPES.includes(file.type)) return "Use a JPEG, PNG or WebP image.";
  if (file.size > 25 * 1024 * 1024) return "That image is too large. Choose one under 25 MB.";
  if (file.size === 0) return "That file is empty.";
  void maxBytes;
  return null;
}

/**
 * Re-encode an image in the browser before upload: caps the longest edge, compresses to JPEG,
 * and — because the pixels are redrawn on a canvas — drops EXIF metadata such as GPS position.
 */
export async function prepareImage(file: File, maxEdge = PHOTO_LIMITS.maxEdge, quality = 0.86): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" }).catch(() => null);
  if (!bitmap) throw new Error("That image could not be read. Try a different file.");
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Your browser could not process that image.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new Error("Your browser could not process that image.");
  if (blob.size > PHOTO_LIMITS.maxBytes) throw new Error("That image is too large even after compression.");
  return blob;
}

function randomName(ext: string): string {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now());
  return `${id}.${ext}`;
}

/** Upload a prepared image to `{folder}/{random}.jpg` and return the storage path. */
export async function uploadImage(bucket: Bucket, folder: string, file: File): Promise<string> {
  const problem = validateImage(file);
  if (problem) throw new Error(problem);
  const blob = await prepareImage(file);
  const path = `${folder}/${randomName("jpg")}`;
  const { error } = await supabaseBrowser()
    .storage.from(bucket)
    .upload(path, blob, { contentType: "image/jpeg", cacheControl: "3600", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function uploadBlob(bucket: Bucket, folder: string, blob: Blob, ext: string): Promise<string> {
  const path = `${folder}/${randomName(ext)}`;
  const { error } = await supabaseBrowser()
    .storage.from(bucket)
    .upload(path, blob, { contentType: blob.type.split(";")[0], cacheControl: "3600", upsert: false });
  if (error) throw new Error(error.message);
  return path;
}

export async function removeFile(bucket: Bucket, path: string): Promise<void> {
  forgetSignedUrl(bucket, path);
  await supabaseBrowser().storage.from(bucket).remove([path]);
}
