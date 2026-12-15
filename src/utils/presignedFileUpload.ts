import { authenticatedFetch } from "@/utils/api";
import { compressImageForUpload } from "@/utils/compressImageForUpload";
import { MAX_REPORT_UPLOAD_BYTES, MAX_REPORT_UPLOAD_LABEL } from "@/app/dashboard/student/report/utils/fileUploadLimits";
import {
    MULTIPART_CONCURRENCY,
    MULTIPART_PART_ATTEMPTS,
    MULTIPART_THRESHOLD_BYTES,
    planUploadParts,
    retryDelayMs,
    uploadedFraction,
} from "@/utils/multipartUploadPlan";

/** Shared presign → direct-S3-PUT upload, generalized from attendanceEvidenceUpload.ts's proven
 * implementation. Use this for any "POST presign, PUT to S3" flow instead of hand-rolling the
 * fetch calls again — the naive version (presign + raw fetch PUT with no fallback Content-Type and
 * a swallowed catch) has repeatedly shipped bugs: an empty `file.type` (common for HEIC/some mobile
 * photos) makes the PUT's Content-Type header not match what was presigned, S3 then rejects the
 * request with a signature/policy error, and a blind `catch { setError("Upload failed") }` hides
 * that reason from both the student and whoever has to debug the report. */

const PRESIGN_TIMEOUT_MS = 30_000;
const S3_PUT_TIMEOUT_MS = 60 * 60 * 1000;

type PresignResponse = {
    uploadUrl?: string;
    publicUrl?: string;
    url?: string;
};

function pickPresignPayload(json: unknown): PresignResponse | null {
    if (!json || typeof json !== "object") return null;
    const root = json as Record<string, unknown>;
    const data = root.data;
    const row =
        data && typeof data === "object" && !Array.isArray(data)
            ? (data as PresignResponse)
            : (root as PresignResponse);
    if (!row.uploadUrl) return null;
    return row;
}

/** Presigns `file` against `presignPath` (a POST endpoint accepting {filename, contentType, size}
 * and returning {data: {uploadUrl, publicUrl}}), then PUTs the file straight to S3. Throws an
 * `Error` with a real, user-showable reason on any failure — never swallow it into a generic
 * "upload failed" message; surface `(err as Error).message` to the student instead. */
export type UploadOptions = {
    /** 0..1 as the bytes go up (shows a progress bar). */
    onProgress?: (fraction: number) => void;
    /**
     * Base of the multipart endpoints (`<base>/start|parts|complete|abort`). When given, files of
     * MULTIPART_THRESHOLD_BYTES or more upload in parts with per-part retries.
     */
    multipartBasePath?: string;
};

export async function uploadFileViaPresign(presignPath: string, originalFile: File, options: UploadOptions = {}): Promise<string> {
    const file = await compressImageForUpload(originalFile);
    if (file.size > MAX_REPORT_UPLOAD_BYTES) {
        throw new Error(`File exceeds ${MAX_REPORT_UPLOAD_LABEL}. Use a smaller file or compress it.`);
    }
    if (options.multipartBasePath && file.size >= MULTIPART_THRESHOLD_BYTES) {
        try {
            return await uploadInParts(options.multipartBasePath, file, options.onProgress);
        } catch (err) {
            // The server could not start / finish a part upload: send the file in one piece instead
            // (the way every upload worked before). A dropped connection is not retried this way.
            if (!(err instanceof MultipartServerError)) throw err;
            options.onProgress?.(0);
        }
    }

    const contentType = file.type || "application/octet-stream";
    const res = await authenticatedFetch(
        presignPath,
        {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: file.name, contentType, size: file.size }),
        },
        { timeoutMs: PRESIGN_TIMEOUT_MS, redirectToLogin: true },
    );

    if (!res) {
        throw new Error("Could not reach the server to prepare the upload — check your connection and try again.");
    }
    if (!res.ok) {
        const text = (await res.text().catch(() => "")) || "";
        let detail = text.trim();
        try {
            const parsed = JSON.parse(text) as { message?: string | string[] };
            if (typeof parsed.message === "string") detail = parsed.message;
            else if (Array.isArray(parsed.message)) detail = parsed.message.join(" ");
        } catch {
            /* not JSON — use the raw text above */
        }
        if (res.status === 413 || /payload too large/i.test(detail)) {
            throw new Error(`File is too large for the server (max ${MAX_REPORT_UPLOAD_LABEL}). Use a smaller file.`);
        }
        throw new Error(detail.slice(0, 240) || `Could not prepare the upload (HTTP ${res.status}).`);
    }

    const json = await res.json().catch(() => ({}));
    const signed = pickPresignPayload(json);
    const publicUrl = signed?.publicUrl || signed?.url;
    if (!signed?.uploadUrl || !publicUrl) {
        throw new Error("Upload URL missing from the server's response. Try again.");
    }

    if (options.onProgress) {
        const onProgress = options.onProgress;
        let put: XhrResult;
        try {
            put = await xhrPut(signed.uploadUrl, file, { "Content-Type": contentType }, (loaded) => onProgress(file.size ? loaded / file.size : 0), S3_PUT_TIMEOUT_MS);
        } catch (err) {
            throw new Error(`Network error while uploading "${file.name}" — check your connection and try again.${err instanceof Error ? ` (${err.message})` : ""}`);
        }
        if (put.status < 200 || put.status >= 300) {
            throw new Error(`Upload of "${file.name}" failed (HTTP ${put.status})${put.text ? `: ${put.text.slice(0, 200)}` : ". Check the file type and try again."}`);
        }
        onProgress(1);
        return publicUrl;
    }

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), S3_PUT_TIMEOUT_MS);
    let putRes: Response;
    try {
        putRes = await fetch(signed.uploadUrl, {
            method: "PUT",
            headers: { "Content-Type": contentType },
            body: file,
            signal: controller.signal,
        });
    } catch (err) {
        clearTimeout(timeoutId);
        throw new Error(`Network error while uploading "${file.name}" — check your connection and try again.${err instanceof Error ? ` (${err.message})` : ""}`);
    }
    clearTimeout(timeoutId);

    if (!putRes.ok) {
        const detail = (await putRes.text().catch(() => "")).trim();
        throw new Error(`Upload of "${file.name}" failed (HTTP ${putRes.status})${detail ? `: ${detail.slice(0, 200)}` : ". Check the file type and try again."}`);
    }

    return publicUrl;
}

// ---------------------------------------------------------------- progress and multipart

type XhrResult = { status: number; text: string; etag: string | null };

/** A start / complete step the server refused: the caller may fall back to a single PUT. */
class MultipartServerError extends Error {}

/** The part's ETag, when the bucket exposes it (read without a console warning when it does not). */
function etagFrom(xhr: XMLHttpRequest): string | null {
    const line = xhr
        .getAllResponseHeaders()
        .split(/\r?\n/)
        .find((l) => /^etag:/i.test(l));
    return line ? line.slice(line.indexOf(":") + 1).trim() || null : null;
}

/** PUT with upload progress (fetch cannot report it). Rejects on network error / timeout. */
function xhrPut(url: string, body: Blob, headers: Record<string, string>, onLoaded: (bytes: number) => void, timeoutMs: number): Promise<XhrResult> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", url);
        for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
        xhr.timeout = timeoutMs;
        xhr.upload.onprogress = (e) => onLoaded(e.loaded);
        xhr.onload = () => resolve({ status: xhr.status, text: String(xhr.responseText || "").trim(), etag: etagFrom(xhr) });
        xhr.onerror = () => reject(new Error("connection lost"));
        xhr.ontimeout = () => reject(new Error("timed out"));
        xhr.send(body);
    });
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function postJson<T>(path: string, body: unknown, what: string): Promise<T> {
    const res = await authenticatedFetch(
        path,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) },
        { timeoutMs: PRESIGN_TIMEOUT_MS, redirectToLogin: true },
    );
    if (!res) throw new Error(`Could not reach the server to ${what} — check your connection and try again.`);
    const text = await res.text().catch(() => "");
    let json: { data?: T; message?: string | string[] } = {};
    try {
        json = JSON.parse(text);
    } catch {
        /* not JSON */
    }
    if (!res.ok) {
        const msg = Array.isArray(json.message) ? json.message.join(" ") : json.message || text;
        throw new Error(String(msg || `Could not ${what} (HTTP ${res.status}).`).slice(0, 240));
    }
    return (json.data ?? json) as T;
}

/** Part timeout: generous for slow mobile data (an 8 MB part at 100 kB/s is ~80 s). */
const PART_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Multipart upload: start → sign → PUT each part (3 at a time, each retried up to 5 times with
 * back-off, re-signed if its link expired) → complete. A failure aborts the upload on S3.
 */
async function uploadInParts(base: string, file: File, onProgress?: (fraction: number) => void): Promise<string> {
    const contentType = file.type || "application/octet-stream";
    const started = await postJson<{ uploadId: string; key: string; publicUrl: string }>(
        `${base}/start`,
        { filename: file.name, contentType, size: file.size },
        "prepare the upload",
    ).catch((err: unknown) => {
        throw new MultipartServerError(err instanceof Error ? err.message : "Could not start the upload.");
    });
    const ref = { key: started.key, uploadId: started.uploadId };
    const parts = planUploadParts(file.size);
    const urls = new Map<number, string>();
    const sign = async (numbers: number[]) => {
        for (let i = 0; i < numbers.length; i += 100) {
            const signed = await postJson<{ parts: { partNumber: number; url: string }[] }>(
                `${base}/parts`,
                { ...ref, partNumbers: numbers.slice(i, i + 100) },
                "prepare the upload",
            );
            for (const p of signed.parts ?? []) urls.set(p.partNumber, p.url);
        }
    };
    const sent = new Map<number, number>();
    const etags = new Map<number, string>();
    const report = () => onProgress?.(uploadedFraction(sent, file.size));

    try {
        await sign(parts.map((p) => p.partNumber));
        let next = 0;
        let stopped = false;
        const worker = async () => {
            while (next < parts.length && !stopped) {
                const part = parts[next++];
                const blob = file.slice(part.start, part.end);
                for (let attempt = 1; ; attempt += 1) {
                    let failure = "";
                    try {
                        const url = urls.get(part.partNumber);
                        if (!url) throw new Error("missing upload link");
                        const res = await xhrPut(url, blob, {}, (loaded) => {
                            sent.set(part.partNumber, loaded);
                            report();
                        }, PART_TIMEOUT_MS);
                        if (res.status >= 200 && res.status < 300) {
                            if (res.etag) etags.set(part.partNumber, res.etag);
                            sent.set(part.partNumber, part.end - part.start);
                            report();
                            break;
                        }
                        failure = `HTTP ${res.status}`;
                        // An expired / rejected link: sign this part again before retrying.
                        if (res.status === 403) await sign([part.partNumber]).catch(() => undefined);
                    } catch (err) {
                        failure = err instanceof Error ? err.message : "connection lost";
                    }
                    sent.set(part.partNumber, 0);
                    report();
                    if (attempt >= MULTIPART_PART_ATTEMPTS || stopped) {
                        stopped = true;
                        throw new Error(
                            `Upload of "${file.name}" stopped: part ${part.partNumber} of ${parts.length} failed ${MULTIPART_PART_ATTEMPTS} times (${failure}). Check your connection and try again.`,
                        );
                    }
                    await sleep(retryDelayMs(attempt));
                }
            }
        };
        await Promise.all(Array.from({ length: Math.min(MULTIPART_CONCURRENCY, parts.length) }, worker));
        // The server lists the parts itself; the ETags (when the bucket exposes them) are its fallback.
        const partEtags = etags.size === parts.length ? parts.map((p) => ({ partNumber: p.partNumber, etag: etags.get(p.partNumber) as string })) : undefined;
        const done = await postJson<{ publicUrl?: string; url?: string }>(
            `${base}/complete`,
            { ...ref, ...(partEtags ? { parts: partEtags } : {}) },
            "finish the upload",
        ).catch((err: unknown) => {
            throw new MultipartServerError(err instanceof Error ? err.message : "Could not finish the upload.");
        });
        onProgress?.(1);
        return done.publicUrl || done.url || started.publicUrl;
    } catch (err) {
        void postJson(`${base}/abort`, ref, "cancel the upload").catch(() => undefined);
        throw err;
    }
}
