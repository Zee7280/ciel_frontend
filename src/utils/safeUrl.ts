/**
 * URL safety helpers (pure, import-free so node:test loads them).
 *
 * - `isSafeInternalPath`: a same-origin path to navigate to after login / from a notification.
 *   Browsers treat `/\evil.com`, `/\t/evil.com` (tab, newline…) like `//evil.com`, so a plain
 *   "starts with / but not //" check is an open redirect; this resolves the path and compares origins.
 * - `safeHttpUrl`: an http(s) URL to open in a new tab (never `javascript:`, `data:`, `vbscript:` …).
 *   React only neutralises `javascript:` in JSX attributes, not in `window.open` / `location`.
 */

const PROBE_ORIGIN = "https://internal.invalid";

export function isSafeInternalPath(path: unknown): path is string {
    if (typeof path !== "string") return false;
    const p = path.trim();
    if (!p.startsWith("/") || p.startsWith("//")) return false;
    // Backslashes and control characters (tab, CR, LF, NUL…) let a path escape to another host.
    if (/[\\\u0000-\u001f\u007f]/.test(p)) return false;
    try {
        return new URL(p, PROBE_ORIGIN).origin === PROBE_ORIGIN;
    } catch {
        return false;
    }
}

/**
 * The URL when it is an absolute http(s) URL (or a safe same-origin path); otherwise null.
 * `allowBlob`: also a `blob:` URL — only this app's own scripts can create one (local file previews).
 */
export function safeHttpUrl(value: unknown, opts: { allowBlob?: boolean } = {}): string | null {
    if (typeof value !== "string") return null;
    const v = value.trim();
    if (!v || /[\u0000-\u001f\u007f]/.test(v)) return null;
    if (v.startsWith("/")) return isSafeInternalPath(v) ? v : null;
    try {
        const u = new URL(v);
        if (opts.allowBlob && u.protocol === "blob:") return v;
        return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : null;
    } catch {
        return null;
    }
}

/** `window.open` for a user-supplied link: only http(s), always without opener. Returns false when refused. */
export function openSafeUrl(value: unknown, opts: { allowBlob?: boolean } = {}): boolean {
    const url = safeHttpUrl(value, opts);
    if (!url || typeof window === "undefined") return false;
    window.open(url, "_blank", "noopener,noreferrer");
    return true;
}

/** Our file storage (S3 bucket) hosts: evidence and uploads are served from here. */
const STORAGE_HOSTS = new Set(
    [
        (process.env.NEXT_PUBLIC_PARTNER_LOGOS_BASE_URL || "").replace(/^https?:\/\//, "").split("/")[0],
        "ciel-storage-2026.s3.eu-north-1.amazonaws.com",
        "ciel-storage-2026.s3.amazonaws.com",
    ]
        .map((h) => h.trim().toLowerCase())
        .filter(Boolean),
);

/**
 * A file URL we may show INSIDE our pages (PDF iframe): our own storage, a same-origin path, or a
 * local blob: preview. Anything else (a student-typed external link) opens only as a normal link,
 * so a stranger's page can never sit inside the admin / faculty review screen.
 */
export function isTrustedFileUrl(value: unknown): boolean {
    if (typeof value !== "string") return false;
    const v = value.trim();
    if (v.startsWith("/")) return isSafeInternalPath(v);
    try {
        const u = new URL(v);
        if (u.protocol === "blob:") return true;
        return u.protocol === "https:" && STORAGE_HOSTS.has(u.hostname.toLowerCase());
    } catch {
        return false;
    }
}
