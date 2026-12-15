/**
 * Attendance log evidence: several files per session (photos, videos, documents), each up to the
 * report upload limit. Pure, so node:test loads it directly. The backend allows the same maximum
 * (ATTENDANCE_EVIDENCE_MAX_FILES in ciel_backend attendance-evidence.util.ts).
 */

export const ATTENDANCE_EVIDENCE_MAX_FILES = 10;
export const ATTENDANCE_EVIDENCE_MAX_BYTES = 500 * 1024 * 1024;
export const ATTENDANCE_EVIDENCE_PRESIGN_PATH = "/api/v1/engagement/attendance/evidence/presign";
/** Large files (videos) upload in parts through `<path>/start|parts|complete|abort`. */
export const ATTENDANCE_EVIDENCE_MULTIPART_PATH = "/api/v1/engagement/attendance/evidence/multipart";

type FileLike = { name: string; size: number; lastModified?: number };

const sameFile = (a: FileLike, b: FileLike) => a.name === b.name && a.size === b.size && (a.lastModified ?? 0) === (b.lastModified ?? 0);

export function evidenceSizeLabel(bytes: number): string {
    if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
    if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Adds picked files to the list: no repeats, none over 500 MB, at most 10 in all. */
export function addEvidenceFiles<T extends FileLike>(current: ReadonlyArray<T>, picked: ReadonlyArray<T>): { files: T[]; rejected: string[] } {
    const files = [...current];
    const rejected: string[] = [];
    let overLimit = 0;
    for (const file of picked) {
        if (files.some((f) => sameFile(f, file))) continue;
        if (file.size > ATTENDANCE_EVIDENCE_MAX_BYTES) {
            rejected.push(`"${file.name}" is ${evidenceSizeLabel(file.size)} — the limit is 500 MB per file. Compress or trim the video and add it again.`);
            continue;
        }
        if (files.length >= ATTENDANCE_EVIDENCE_MAX_FILES) {
            overLimit += 1;
            continue;
        }
        files.push(file);
    }
    if (overLimit) {
        rejected.push(`At most ${ATTENDANCE_EVIDENCE_MAX_FILES} files per attendance entry — ${overLimit} file${overLimit === 1 ? " was" : "s were"} not added.`);
    }
    return { files, rejected };
}

/** "Uploading file 2 of 3 · 45%" (or "Uploading · 45%" for one file). */
export function uploadProgressLabel(p: { index: number; total: number; fraction: number }): string {
    const pct = Math.round(Math.max(0, Math.min(1, p.fraction)) * 100);
    return p.total > 1 ? `Uploading file ${p.index + 1} of ${p.total} · ${pct}%` : `Uploading · ${pct}%`;
}

/** Every evidence URL of a log, old (`evidenceUrl` / `evidence_url`) or new (`evidenceUrls` / `evidence_urls`), first first. */
export function attendanceEvidenceList(log: Record<string, unknown> | null | undefined): string[] {
    if (!log) return [];
    const out: string[] = [];
    const add = (v: unknown) => {
        if (typeof v !== "string") return;
        const url = v.trim();
        if (/^https?:\/\//i.test(url) && !out.includes(url)) out.push(url);
    };
    add(log.evidenceUrl);
    add(log.evidence_url);
    if (typeof log.evidence_file === "string") add(log.evidence_file);
    for (const key of ["evidenceUrls", "evidence_urls"]) {
        const list = log[key];
        if (Array.isArray(list)) list.forEach(add);
    }
    return out;
}
