/**
 * Large uploads (videos) go to S3 in parts: a dropped connection retries one part instead of the
 * whole file. Pure and import-free, so node:test loads it directly.
 */

/** Files at or above this size upload in parts (when the screen supports it). */
export const MULTIPART_THRESHOLD_BYTES = 32 * 1024 * 1024;
/** S3 minimum part size is 5 MB (except the last); 8 MB keeps a 500 MB video at ~63 parts. */
export const MULTIPART_MIN_PART_BYTES = 8 * 1024 * 1024;
const S3_MAX_PARTS = 10_000;
/** Parts uploading at the same time. */
export const MULTIPART_CONCURRENCY = 3;
/** Tries per part before the upload gives up. */
export const MULTIPART_PART_ATTEMPTS = 5;

export type UploadPart = { partNumber: number; start: number; end: number };

/** Byte ranges [start, end) of each part, numbered from 1. */
export function planUploadParts(size: number): UploadPart[] {
    if (!Number.isFinite(size) || size <= 0) return [];
    const partSize = Math.max(MULTIPART_MIN_PART_BYTES, Math.ceil(size / S3_MAX_PARTS));
    const parts: UploadPart[] = [];
    for (let start = 0, n = 1; start < size; start += partSize, n += 1) {
        parts.push({ partNumber: n, start, end: Math.min(size, start + partSize) });
    }
    return parts;
}

/** Wait before retry `attempt` (1-based): 1 s, 2 s, 4 s, 8 s … capped at 15 s. */
export const retryDelayMs = (attempt: number) => Math.min(15_000, 1000 * 2 ** Math.max(0, attempt - 1));

/** Overall fraction 0..1 from the bytes sent per part. */
export function uploadedFraction(sentByPart: ReadonlyMap<number, number>, total: number): number {
    if (!total) return 0;
    let sent = 0;
    for (const v of sentByPart.values()) sent += v;
    return Math.max(0, Math.min(1, sent / total));
}
