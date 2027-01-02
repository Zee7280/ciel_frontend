/**
 * QCI Open Event v6, student side: pure helpers (no React, no `@/` imports, so node tests can load them).
 * The /qci/in QR link, the two-reads rule for online check-in, the university-email rule, the .ics
 * calendar file and a few time helpers for the pass.
 */

/** How often the check-in QR changes (seconds). The server accepts the current QR and the one before. */
export const QCI_V6_QR_SECONDS = 10;

/** sessionStorage key: a scan the phone's own camera opened (/qci/in#…), used as the first read. */
export const QCI_V6_CARRIED_SCAN_KEY = "qci_v6_scan";

/** localStorage key: a stable random id for this phone (the server keeps only a one-way hash). */
export const QCI_V6_DEVICE_KEY = "qci_v6_device";

const JOIN_CODE_RE = /^[A-Z2-9]{6,12}$/;
const TOKEN_RE = /^([A-Z0-9-]{4,16})\.([0-9a-z]{1,9})\.([0-9a-f]{20})$/;
const IN_URL_RE = /^https?:\/\/[^/]+\/qci\/in#([A-Z0-9-]{4,16})\.([0-9a-z]{1,9})\.([0-9a-f]{20})$/;
const JOIN_URL_RE = /^https?:\/\/[^/]+\/qci\/join\//i;

/** A join code from a link or typed text: upper case, letters and digits only ('' when not a v6 code). */
export function cleanJoinCode(raw: string): string {
    const c = String(raw || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 12);
    return JOIN_CODE_RE.test(c) ? c : "";
}

/**
 * The phone camera opens `/qci/in#<joinCode>.<slot>.<sig>`. Returns the join code (the part before the
 * first dot) and the full scanned text the server verifies (`<origin>/qci/in#…`), or null.
 */
export function parseInHash(hash: string, origin: string): { joinCode: string; text: string } | null {
    const frag = String(hash || "")
        .replace(/^#/, "")
        .trim();
    const m = TOKEN_RE.exec(frag);
    if (!m) return null;
    const joinCode = frag.slice(0, frag.indexOf("."));
    if (!joinCode) return null;
    const base = String(origin || "").replace(/\/+$/, "");
    return { joinCode, text: `${base}/qci/in#${frag}` };
}

export type QrRead = { text: string; slot: number; at: number };

/**
 * A quick local look at a scanned text before it is sent, with the server's own wording.
 * The server still decides (signature, age); this only stops obvious wrong codes early.
 */
export function readQrText(text: string, joinCode: string): { ok: true; slot: number } | { ok: false; why: string } {
    const t = String(text || "").trim();
    if (JOIN_URL_RE.test(t)) return { ok: false, why: "That is the registration QR. It never checks anyone in. Scan the changing QR on the check-in screen." };
    const m = IN_URL_RE.exec(t);
    if (!m) return { ok: false, why: "This is not a CIEL PK check-in QR." };
    if (joinCode && m[1] !== joinCode) return { ok: false, why: "This QR belongs to a different event." };
    return { ok: true, slot: parseInt(m[2], 36) };
}

/** Keeps QRs only while they follow one another. The same picture shown twice never counts twice. */
export function addRead(reads: QrRead[], next: QrRead): QrRead[] {
    const last = reads[reads.length - 1];
    if (!last) return [next];
    if (next.slot === last.slot) return reads;
    if (next.slot === last.slot + 1) return [...reads, next];
    return [next];
}

/** Seconds until the next QR appears (same clock as the screen, 10-second slots). */
export function secondsToNextQr(nowMs: number): number {
    return QCI_V6_QR_SECONDS - (Math.floor(nowMs / 1000) % QCI_V6_QR_SECONDS);
}

/**
 * A scan carried from /qci/in (the phone's own camera) is sent to the server only while its QR can still
 * be live (the server accepts a QR for 10 to 20 seconds), so an honest student is never logged as using
 * an old photo.
 */
export const QCI_V6_CARRIED_FRESH_MS = 15000;
export function carriedIsFresh(at: number, nowMs: number): boolean {
    return nowMs - at >= 0 && nowMs - at < QCI_V6_CARRIED_FRESH_MS;
}

/**
 * The server's scan ticket is good for 3 minutes. Timed on this phone's clock from when it arrived
 * (a phone clock set wrong never matters), with a few seconds to spare; the server still decides.
 */
export const QCI_V6_TICKET_MS = 3 * 60 * 1000;
export function ticketGoodUntil(receivedAt: number): number {
    return receivedAt + QCI_V6_TICKET_MS - 5000;
}
export function ticketIsLive(goodUntil: number, nowMs: number): boolean {
    return nowMs < goodUntil;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** The sign-in rule: a real email address that ends in .edu or .edu.xx. Returns the message to show, or ''. */
export function universityEmailError(email: string): string {
    const m = String(email || "").trim();
    if (!EMAIL_RE.test(m)) return "Enter your university email.";
    if (!/\.edu(\.[a-z]{2})?$/i.test(m)) return "Use your university email, ending in .edu.pk.";
    return "";
}

/** "482 915" / "482915" → "482915" ('' unless six digits). */
export function sixDigitCode(raw: string): string {
    const d = String(raw || "").replace(/\D/g, "");
    return d.length === 6 ? d : "";
}

/** "HH:MM" on a date in Pakistan time (UTC+5) → ISO-style UTC stamp for iCalendar: 20270110T043000Z. */
export function icsUtcStamp(date: string, time: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || "");
    const t = /^(\d{1,2}):(\d{2})$/.exec(time || "");
    if (!m || !t) return "";
    const ms = Date.UTC(+m[1], +m[2] - 1, +m[3], +t[1] - 5, +t[2]);
    return new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");
}

function icsText(s: string): string {
    return String(s ?? "")
        .replace(/[\\;,]/g, "\\$&")
        .replace(/\r?\n/g, " ");
}

/** The event as a calendar file (built in the browser, like the prototype). */
export function buildEventIcs(e: {
    joinCode: string;
    title: string;
    location: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    joinUrl: string;
    nowMs: number;
}): string {
    return [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CIEL PK//QCI//EN",
        "BEGIN:VEVENT",
        `UID:${e.joinCode}@cielpk.com`,
        `DTSTAMP:${new Date(e.nowMs).toISOString().replace(/[-:]|\.\d{3}/g, "")}`,
        `DTSTART:${icsUtcStamp(e.eventDate, e.startTime)}`,
        `DTEND:${icsUtcStamp(e.eventDate, e.endTime)}`,
        `SUMMARY:${icsText(e.title)}`,
        `LOCATION:${icsText(e.location)}`,
        `DESCRIPTION:${icsText(`Check in: ${e.joinUrl}`)}`,
        "END:VEVENT",
        "END:VCALENDAR",
    ].join("\r\n");
}

/** Come and go: minutes so far, from the later of check-in and the start to the earlier of now and the end. */
export function minutesSoFar(checkInAt: string | null, nowMs: number, startsAt: string | null, endsAt: string | null): number {
    if (!checkInAt) return 0;
    const inMs = Date.parse(checkInAt);
    const s = startsAt ? Date.parse(startsAt) : Number.NaN;
    const e = endsAt ? Date.parse(endsAt) : Number.NaN;
    const from = Number.isFinite(s) ? Math.max(inMs, s) : inMs;
    const to = Number.isFinite(e) ? Math.min(nowMs, e) : nowMs;
    return Number.isFinite(from) && Number.isFinite(to) ? Math.max(0, Math.floor((to - from) / 60000)) : 0;
}

/** "HH:MM" (24 h) in Pakistan time for an ISO instant, for a time input. */
export function pktHhmm(iso: string | null | undefined): string {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const d = new Date(ms + 5 * 3600 * 1000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** The roster search on the marshal desk: name, student ID or department, any word order. */
export function deskMatches(p: { name: string; studentId: string; department: string }, query: string): boolean {
    const words = String(query || "")
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);
    if (!words.length) return true;
    const hay = `${p.name} ${p.studentId} ${p.department}`.toLowerCase();
    return words.every((w) => hay.includes(w));
}

/** Hex SHA-256 from an ArrayBuffer digest. */
export function hexOf(buf: ArrayBuffer): string {
    return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, "0"))
        .join("");
}
