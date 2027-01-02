/**
 * QCI Open Event v6, team lead: pure rules and wording (client prototype v6).
 * No value imports, so `npm test` loads this file directly (tests/qciV6LeadRules.test.mjs).
 */
import type { QciV6EventFields, QciV6OrgRow, QciV6RosterRow, QciV6Stats, SaveQciV6Dto } from "../../../../../../utils/qciV6Types";

export const QCI_V6_OTHER = "Other service activity";

/** Activity tiles (prototype TEMPLATES, with Outreach). */
export const QCI_V6_TEMPLATES: ReadonlyArray<{ label: string; type: string; icon: string }> = [
    { label: "Tree drive", type: "Tree plantation drive", icon: "🌳" },
    { label: "Awareness", type: "Awareness campaign", icon: "📣" },
    { label: "Pinktober", type: "Pinktober event", icon: "🎗️" },
    { label: "Clean-up", type: "Community clean-up", icon: "🧹" },
    { label: "Donation drive", type: "Donation drive", icon: "🎁" },
    { label: "Outreach", type: "Community outreach", icon: "🤝" },
    { label: "Other", type: QCI_V6_OTHER, icon: "✳️" },
];

export const QCI_V6_AUDIENCE: ReadonlyArray<[SaveQciV6Dto["audience"] & string, string]> = [
    ["university", "Verified students of my university"],
    ["any", "Verified students of any CIEL partner university"],
];
export const QCI_V6_RADII = ["100", "150", "300", "500"] as const;
export const QCI_V6_IN_BEFORE = ["15", "30", "60"] as const;
export const QCI_V6_IN_CLOSE: ReadonlyArray<[string, string]> = [
    ["15", "15 minutes after the start"],
    ["30", "30 minutes after the start"],
    ["60", "1 hour after the start"],
];
export const QCI_V6_VISIBILITY = ["Faculty, University & CIEL PK only", "Public with consent"] as const;
export const QCI_V6_CLEAR_REASONS = [
    "I or a marshal saw them at the venue",
    "Host or faculty confirms they attended",
    "Phone or GPS problem; the selfie is clearly them",
    "Shared a phone with a friend; both were seen",
    "Their leaving time is right",
    "Other (explained to faculty in the summary)",
] as const;
export const QCI_V6_LEAD_MAX = {
    participants: 500,
    dailyMin: 9 * 60,
    sdgs: 5,
    evidence: 10,
    summary: 1000,
    caption: 160,
    marshalMarks: 15,
    checks: 3,
    why: 400,
    desc: 800,
    descMin: 40,
    partners: 3,
    title: 120,
    other: 60,
    announce: 200,
} as const;
/** The backend takes photos (JPEG, PNG, WebP) and PDFs as evidence, up to 25 MB each. */
export const QCI_V6_EVIDENCE_ACCEPT = ".jpg,.jpeg,.png,.webp,.pdf";
export const QCI_V6_EVIDENCE_HINT = "Photos (JPG, PNG, WEBP) or PDF";
export const QCI_V6_EVIDENCE_MB = 25;

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

/* ---------------- venue pin ---------------- */

const PIN_RE = /^-?\d{1,2}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?$/;

/** "lat,lng" within range, or null. */
export function pinOf(s: string): [number, number] | null {
    const m = PIN_RE.exec(String(s ?? "").trim());
    if (!m) return null;
    const [a, b] = m[0].split(",").map(Number);
    return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? [a, b] : null;
}

/** Accepts plain coordinates or a full Google Maps link (returns the text unchanged when it finds none). */
export function readPin(s: string): string {
    const t = String(s ?? "").trim();
    const m = /!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/.exec(t) || /[@=](-?\d{1,2}\.\d+),\s*(-?\d{1,3}\.\d+)/.exec(t);
    return m ? `${(+m[1]).toFixed(6)},${(+m[2]).toFixed(6)}` : t;
}

/** The hint under "Pin the venue". */
export function pinHintState(raw: string): "pinned" | "bad" | "empty" {
    if (pinOf(readPin(raw))) return "pinned";
    return raw.trim() ? "bad" : "empty";
}

/* ---------------- times ---------------- */

export function mod(v: string): number {
    const t = String(v || "").slice(0, 5);
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) return NaN;
    return +t.slice(0, 2) * 60 + +t.slice(3);
}

/** "14:30" -> "2:30 PM" ("—" when not a time). */
export function t12(v: string): string {
    const m = mod(v);
    if (!Number.isFinite(m)) return "—";
    const h = Math.floor(m / 60);
    return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const wt = (m: number) => {
    const x = Math.max(0, Math.min(1439, Math.round(m)));
    return t12(`${String(Math.floor(x / 60)).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`);
};

export function durText(mins: number): string {
    const m = Math.max(0, Math.round(mins || 0));
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`;
}

/** Today's date in Pakistan ("YYYY-MM-DD"). */
export function pktToday(now = Date.now()): string {
    return new Date(now + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/* ---------------- the create form ---------------- */

export type QciV6OrgForm = { key: string; role: "host" | "partner"; name: string; contact: string; email: string; phone: string };

export type QciV6LeadForm = {
    activityType: string;
    activityTypeOther: string;
    title: string;
    description: string;
    sdgs: number[];
    sdgWhy: Record<string, string>;
    eventDate: string;
    startTime: string;
    endTime: string;
    online: boolean;
    location: string;
    locationPin: string;
    radiusMeters: string;
    capacity: string;
    audience: "university" | "any";
    breakMinutes: string;
    timeMode: "same" | "own";
    checkInOpensBefore: string;
    checkInClosesAfter: string;
    orgs: QciV6OrgForm[];
    facultyName: string;
    facultyEmail: string;
};

export type QciV6FormKey = keyof QciV6LeadForm | "sdgAnalysis";

export const QCI_V6_BLANK_FORM: QciV6LeadForm = {
    activityType: "",
    activityTypeOther: "",
    title: "",
    description: "",
    sdgs: [],
    sdgWhy: {},
    eventDate: "",
    startTime: "",
    endTime: "",
    online: false,
    location: "",
    locationPin: "",
    radiusMeters: "150",
    capacity: "200",
    audience: "university",
    breakMinutes: "0",
    timeMode: "same",
    checkInOpensBefore: "30",
    checkInClosesAfter: "30",
    orgs: [],
    facultyName: "",
    facultyEmail: "",
};

let orgSeq = 0;
export const newOrgKey = () => `o${Date.now().toString(36)}${(orgSeq++).toString(36)}`;

/** The draft as the backend holds it, back into the form. Organisation WhatsApp numbers are not sent back to the lead. */
export function formFromEvent(e: QciV6EventFields, orgs: ReadonlyArray<Pick<QciV6OrgRow, "id" | "role" | "name" | "contact" | "email" | "phone">>): QciV6LeadForm {
    const pick = (v: number, list: readonly string[], dflt: string) => (list.includes(String(v)) ? String(v) : dflt);
    return {
        activityType: e.activityType || "",
        activityTypeOther: e.activityTypeOther || "",
        title: e.title || "",
        description: e.description || "",
        sdgs: [...(e.sdgs || [])],
        sdgWhy: { ...(e.sdgWhy || {}) },
        eventDate: e.eventDate || "",
        startTime: (e.startTime || "").slice(0, 5),
        endTime: (e.endTime || "").slice(0, 5),
        online: Boolean(e.online),
        location: e.location || "",
        locationPin: e.locationPin || "",
        radiusMeters: pick(e.radiusMeters, QCI_V6_RADII, "150"),
        capacity: e.capacity ? String(e.capacity) : "200",
        audience: e.audience === "any" ? "any" : "university",
        breakMinutes: String(e.breakMinutes ?? 0),
        timeMode: e.timeMode === "own" ? "own" : "same",
        checkInOpensBefore: pick(e.checkInOpensBefore, QCI_V6_IN_BEFORE, "30"),
        checkInClosesAfter: pick(e.checkInClosesAfter, ["15", "30", "60"], "30"),
        orgs: orgs.map((o) => ({ key: o.id || newOrgKey(), role: o.role === "host" ? "host" : "partner", name: o.name || "", contact: o.contact || "", email: o.email || "", phone: o.phone || "" })),
        facultyName: e.facultyName || "",
        facultyEmail: e.facultyEmail || "",
    };
}

const int = (s: string): number | undefined => {
    const t = String(s ?? "").trim();
    if (!/^\d+$/.test(t)) return undefined;
    return Number(t);
};

/**
 * The PATCH body for the keys that changed (all keys when `keys` is omitted). Numbers still being
 * typed (empty or not whole) are left out, so an autosave never fails on them; the send check names them.
 */
export function dtoOf(f: QciV6LeadForm, keys?: Iterable<QciV6FormKey>): SaveQciV6Dto {
    const want = keys ? new Set(keys) : null;
    const has = (k: QciV6FormKey) => !want || want.has(k);
    const d: SaveQciV6Dto = {};
    if (has("activityType")) d.activityType = f.activityType;
    if (has("activityTypeOther")) d.activityTypeOther = f.activityTypeOther.slice(0, QCI_V6_LEAD_MAX.other);
    if (has("title")) d.title = f.title.slice(0, QCI_V6_LEAD_MAX.title);
    if (has("description")) d.description = f.description.slice(0, QCI_V6_LEAD_MAX.desc);
    if (has("sdgs")) d.sdgs = f.sdgs.slice(0, QCI_V6_LEAD_MAX.sdgs);
    if (has("sdgs") || has("sdgWhy")) {
        d.sdgWhy = {};
        for (const n of f.sdgs) d.sdgWhy[String(n)] = (f.sdgWhy[String(n)] || "").slice(0, QCI_V6_LEAD_MAX.why);
        if (!has("sdgs")) d.sdgs = f.sdgs.slice(0, QCI_V6_LEAD_MAX.sdgs);
    }
    if (has("eventDate")) d.eventDate = f.eventDate;
    if (has("startTime")) d.startTime = f.startTime;
    if (has("endTime")) d.endTime = f.endTime;
    if (has("online")) d.online = f.online;
    if (has("location")) d.location = f.location.slice(0, 180);
    if (has("locationPin")) d.locationPin = readPin(f.locationPin).slice(0, 2000);
    if (has("radiusMeters")) {
        const r = int(f.radiusMeters);
        if (r !== undefined && [100, 150, 300, 500].includes(r)) d.radiusMeters = r;
    }
    if (has("capacity")) {
        const c = int(f.capacity);
        if (c !== undefined && c <= 100000) d.capacity = c;
    }
    if (has("audience")) d.audience = f.audience;
    if (has("breakMinutes")) {
        const b = int(f.breakMinutes);
        if (b !== undefined && b <= 1440) d.breakMinutes = b;
    }
    if (has("timeMode")) d.timeMode = f.timeMode;
    if (has("checkInOpensBefore")) {
        const x = int(f.checkInOpensBefore);
        if (x === 15 || x === 30 || x === 60) d.checkInOpensBefore = x;
    }
    if (has("checkInClosesAfter")) {
        const x = int(f.checkInClosesAfter);
        if (x === 15 || x === 30 || x === 60) d.checkInClosesAfter = x;
    }
    if (has("orgs")) {
        d.orgs = f.orgs.map((o) => {
            const row: NonNullable<SaveQciV6Dto["orgs"]>[number] = {
                role: o.role,
                name: o.name.slice(0, 160),
                contact: o.contact.slice(0, 120),
                email: o.email.trim().slice(0, 200),
            };
            if (o.phone.trim()) row.phone = o.phone.trim().slice(0, 24);
            return row;
        });
    }
    if (has("facultyName")) d.facultyName = f.facultyName.slice(0, 100);
    if (has("facultyEmail")) d.facultyEmail = f.facultyEmail.trim().slice(0, 120);
    return d;
}

/** The form's own window (the summary line under "Attendance settings"). */
export function formWindow(f: Pick<QciV6LeadForm, "startTime" | "endTime" | "timeMode" | "checkInOpensBefore" | "checkInClosesAfter" | "breakMinutes">) {
    const s = mod(f.startTime);
    const e = mod(f.endTime);
    const own = f.timeMode === "own";
    const inOpen = s - Number(f.checkInOpensBefore || 30);
    const inClose = own ? e : Math.min(s + Math.floor((e - s) / 2), s + Number(f.checkInClosesAfter || 30));
    const ok = Number.isFinite(s) && Number.isFinite(e) && e > s;
    const full = ok ? Math.max(0, Math.min(QCI_V6_LEAD_MAX.dailyMin, e - s - (own ? 0 : Number(f.breakMinutes) || 0))) : 0;
    return { ok, s, e, inOpen, inClose, full };
}

export function formWindowLine(f: Parameters<typeof formWindow>[0]): string {
    const w = formWindow(f);
    if (!w.ok) return "Set the start and end time to see when check-in is open.";
    return f.timeMode === "own"
        ? `Students can scan in any time from ${wt(w.inOpen)} to ${wt(w.e)}, and scan out when they leave. They get exactly the time they spent.`
        : `Students scan once, between ${wt(w.inOpen)} and ${wt(w.inClose)}. Everyone who does gets ${durText(w.full)}. No check-out.`;
}

/** Summary beside "Attendance settings". */
export function advSummary(f: Pick<QciV6LeadForm, "checkInOpensBefore" | "online" | "radiusMeters">): string {
    return `Check-in opens ${f.checkInOpensBefore} min before${f.online ? "" : `, within ${f.radiusMeters} m`}`;
}

/** The line beside "Send for approval". */
export function nextAsk(orgs: ReadonlyArray<{ name: string }>): string {
    const n = orgs.map((o) => o.name.trim()).filter(Boolean);
    return `Faculty approves, then registration opens.${n.length ? ` ${n.join(" and ")} must confirm before it is published.` : ""}`;
}

/** "Sent back by …": the faculty member, or CIEL PK. */
export function returnedBy(returnBy: string, facultyName: string): string {
    return returnBy === "ciel" ? "CIEL PK" : facultyName || "faculty";
}

/** "Share on WhatsApp": title, date and the registration link. */
export function whatsappShareUrl(title: string, dateText: string, link: string): string {
    return `https://wa.me/?text=${encodeURIComponent(`${title}, ${dateText}. Register here: ${link}`)}`;
}

/* ---------------- on the day ---------------- */

/** Marshals suggested: one per 50 students. */
export const marshalsWanted = (registered: number) => Math.max(1, Math.ceil(registered / 50));

/** The sentence inside "End the event?". */
export function endEventText(o: { timeMode: "same" | "own"; stats: Pick<QciV6Stats, "onsite">; notArrived: number; leadIn: boolean; leadOnsite: boolean }): string {
    const parts = ["Check-in closes and you write the summary."];
    const out = o.stats.onsite - (o.leadOnsite ? 1 : 0);
    if (o.timeMode === "own" && out > 0) parts.push(`${plural(out, "student")} did not scan out. Each is asked for their leaving time, and you check it.`);
    if (o.notArrived > 0) parts.push(`${plural(o.notArrived, "student")} who did not check in will be no-shows.`);
    if (!o.leadIn) parts.push("You have not checked in yourself. Faculty will have to decide on your attendance.");
    return parts.join(" ");
}

/** Roster search: name or student ID. */
export function rosterMatch(r: Pick<QciV6RosterRow, "name" | "studentId">, q: string): boolean {
    const t = q.trim().toLowerCase();
    return !t || r.name.toLowerCase().includes(t) || r.studentId.toLowerCase().includes(t);
}

/* ---------------- the report ---------------- */

/** Students the lead clears or rejects: checked in, flagged, not the lead, not "no check-out", not rejected by faculty. */
export function flagPool<T extends Pick<QciV6RosterRow, "isLead" | "checkInAt" | "status" | "flags" | "facultyRejected">>(roster: readonly T[]): T[] {
    return roster.filter((r) => !r.isLead && r.checkInAt && r.status !== "noout" && r.flags.length > 0 && !r.facultyRejected);
}

export type QciV6ReportForm = {
    summary: string;
    sdgWhy: Record<string, string>;
    peopleTarget: string;
    peopleReached: string;
    visibility: string;
    evidence: Array<{ url: string; view: string; name: string; type: string; size: number; caption: string }>;
    consent: boolean;
    honest: boolean;
};

const optInt = (s: string): number | null | "bad" => {
    const t = String(s ?? "").trim();
    if (!t) return null;
    return /^\d+$/.test(t) ? Number(t) : "bad";
};

/** The report PATCH body (numbers that are not whole are left out; the check names them). */
export function reportDto(r: QciV6ReportForm, sdgs: readonly number[]) {
    const sdgWhy: Record<string, string> = {};
    for (const n of sdgs) sdgWhy[String(n)] = (r.sdgWhy[String(n)] || "").slice(0, QCI_V6_LEAD_MAX.why);
    const target = optInt(r.peopleTarget);
    const reached = optInt(r.peopleReached);
    return {
        summary: r.summary.slice(0, QCI_V6_LEAD_MAX.summary),
        sdgWhy,
        ...(target === "bad" ? {} : { peopleTarget: target }),
        ...(reached === "bad" ? {} : { peopleReached: reached }),
        visibility: r.visibility,
        evidence: r.evidence.map((e) => ({ url: e.url, name: e.name, type: e.type, size: e.size, caption: e.caption.slice(0, QCI_V6_LEAD_MAX.caption) })),
        consent: r.consent,
        honest: r.honest,
    };
}

/** The same check the backend runs on submit (prototype wording), so the lead sees it before the flashcard. */
export function reportErrors(r: QciV6ReportForm, sdgs: readonly number[], pendingFlags: number): Array<{ field: string; message: string }> {
    const e: Array<{ field: string; message: string }> = [];
    const add = (field: string, message: string) => e.push({ field, message });
    if (!r.summary.trim()) add("summary", "Describe what the group did.");
    for (const n of sdgs) if (!(r.sdgWhy[String(n)] || "").trim()) add(`sdgWhy.${n}`, `Say how the event contributed to SDG ${n}.`);
    if (!r.evidence.length) add("evidence", "Attach at least one group photo or document.");
    if (r.evidence.some((x) => !x.caption.trim())) add("evidence", "Add a short caption to each evidence file.");
    const reached = optInt(r.peopleReached);
    if (reached === "bad") add("peopleReached", "People reached must be a non-negative whole number.");
    const target = optInt(r.peopleTarget);
    if (target === "bad" || target === 0) add("peopleTarget", "People target must be a whole number of 1 or more, or leave it empty.");
    if (pendingFlags > 0) add("flags", `Clear or reject every flagged student: ${pendingFlags} still waiting.`);
    if (!r.consent || !r.honest) add("declaration", "Confirm evidence consent and the attendance declaration.");
    return e;
}

export function fileSizeText(bytes: number): string {
    if (!Number.isFinite(bytes) || bytes <= 0) return "";
    if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Whole hours with up to two decimals ("12.5"). */
export function hoursText(minutes: number): string {
    return Number(((minutes || 0) / 60).toFixed(2)).toLocaleString("en-US", { maximumFractionDigits: 2 });
}
