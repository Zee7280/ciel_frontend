/**
 * QCI open event (CIEL_PK_QCI_Open_Event_v4): constants, wording and pure helpers shared by the lead,
 * faculty and student screens. The backend repeats every rule; these only give instant feedback.
 *
 * No imports, so the node:test suite loads it directly.
 */

/** "rejected": faculty did not endorse it. Final: registration never opens and it cannot be sent again. */
export type QciStage = "draft" | "endorse" | "open" | "live" | "proof" | "faculty" | "host" | "ciel" | "approved" | "rejected";
export type QciAudience = "university" | "any";

export const QCI_MAX = { participants: 500, sdgs: 5 } as const;
export const QCI_TRACK = ["Create", "Endorse", "Register", "Attend", "Proof", "Faculty", "CIEL PK"] as const;
export const QCI_ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;
export const QCI_TRACK_AT: Record<QciStage, number> = { draft: 0, endorse: 1, open: 2, live: 3, proof: 4, faculty: 5, host: 6, ciel: 6, approved: 7, rejected: 1 };
export const QCI_STAGE_LABEL: Record<QciStage, string> = {
    draft: "Draft",
    endorse: "Waiting for faculty endorsement",
    open: "Registration open",
    live: "Check-in live",
    proof: "Proof window open",
    faculty: "With faculty for review",
    host: "Waiting for host acknowledgement",
    ciel: "With CIEL PK for final approval",
    approved: "Approved · hours credited",
    rejected: "Not endorsed by faculty",
};
export const QCI_STAGE_PILL: Record<QciStage, string> = {
    draft: "Draft",
    endorse: "Endorsement",
    open: "Open",
    live: "Live",
    proof: "Proof",
    faculty: "Faculty",
    host: "Host",
    ciel: "CIEL PK",
    approved: "Approved",
    rejected: "Rejected",
};

export const QCI_ACTIVITY_TYPES = [
    "Tree plantation drive",
    "Awareness campaign",
    "Pinktober event",
    "Community clean-up",
    "Donation drive",
    "Community outreach",
    "Other service activity",
] as const;
export const QCI_OTHER = "Other service activity";
export const QCI_TEMPLATES: Array<{ label: string; type: string; sdg: number | null; icon: QciIconName; k: number }> = [
    { label: "Tree drive", type: "Tree plantation drive", sdg: 15, icon: "tree", k: 7 },
    { label: "Awareness campaign", type: "Awareness campaign", sdg: null, icon: "megaphone", k: 2 },
    { label: "Pinktober", type: "Pinktober event", sdg: 3, icon: "ribbon", k: 3 },
    { label: "Clean-up", type: "Community clean-up", sdg: 11, icon: "bin", k: 4 },
    { label: "Donation drive", type: "Donation drive", sdg: 1, icon: "heart", k: 5 },
    { label: "Other", type: QCI_OTHER, sdg: null, icon: "plus", k: 1 },
];
export const QCI_RADII = [100, 150, 300, 500] as const;
export const QCI_IN_BEFORE = [15, 30, 60] as const;
export const QCI_IN_CLOSE: Array<[string, string]> = [
    ["15", "15 minutes after the start"],
    ["30", "30 minutes after the start"],
    ["60", "1 hour after the start"],
    ["end", "When the event ends"],
];
export const QCI_OUT_OPEN: Array<[string, string]> = [
    ["any", "Any time after check-in"],
    ["30", "30 minutes before the end"],
    ["15", "15 minutes before the end"],
];
export const QCI_OUT_AFTER = [15, 30, 60] as const;
export const QCI_AUDIENCES: Array<[QciAudience, string]> = [
    ["university", "Students of my university only"],
    ["any", "Any CIEL student with the link"],
];
export const QCI_DEPARTMENTS = [
    "Computer Science",
    "Software Engineering",
    "Electrical Engineering",
    "Business Administration",
    "Economics",
    "Education",
    "Psychology",
    "Social Work",
    "Environmental Science",
    "Public Health",
    "Mass Communication",
    "English",
    "Law",
    "Pharmacy",
    "Architecture",
];
export const QCI_SDG_NAMES = [
    "No Poverty",
    "Zero Hunger",
    "Good Health and Well-being",
    "Quality Education",
    "Gender Equality",
    "Clean Water and Sanitation",
    "Affordable and Clean Energy",
    "Decent Work and Economic Growth",
    "Industry, Innovation and Infrastructure",
    "Reduced Inequalities",
    "Sustainable Cities and Communities",
    "Responsible Consumption and Production",
    "Climate Action",
    "Life Below Water",
    "Life on Land",
    "Peace, Justice and Strong Institutions",
    "Partnerships for the Goals",
];
const SDG_COLORS = ["#E5243B", "#DDA63A", "#4C9F38", "#C5192D", "#FF3A21", "#26BDE2", "#FCC30B", "#A21942", "#FD6925", "#DD1367", "#FD9D24", "#BF8B2E", "#3F7E44", "#0A97D9", "#56C02B", "#00689D", "#19486A"];
const SDG_INK = new Set([2, 3, 6, 7, 9, 11, 12, 14, 15]);
export function sdgStyle(n: number): { background: string; color: string } {
    return { background: SDG_COLORS[n - 1] || "#999", color: SDG_INK.has(n) ? "#14303B" : "#fff" };
}

export type QciIconName = "tick" | "tree" | "megaphone" | "ribbon" | "bin" | "heart" | "plus" | "star" | "cap" | "user" | "shield" | "photo" | "bell";

/** The event fields the lead edits (form state: numbers as typed strings). */
export type QciEventForm = {
    title: string;
    activityType: string;
    activityTypeOther: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    online: boolean;
    location: string;
    locationPin: string;
    radiusMeters: string;
    host: string;
    hostEmail: string;
    sdgs: number[];
    capacity: string;
    audience: QciAudience;
    breakMinutes: string;
    checkInOpensBefore: string;
    checkInCloses: string;
    checkOutOpens: string;
    checkOutClosesAfter: string;
    leadStudentId: string;
    university: string;
    department: string;
    facultyName: string;
    facultyEmail: string;
};

export const QCI_BLANK_FORM: QciEventForm = {
    title: "",
    activityType: "",
    activityTypeOther: "",
    eventDate: "",
    startTime: "",
    endTime: "",
    online: false,
    location: "",
    locationPin: "",
    radiusMeters: "150",
    host: "",
    hostEmail: "",
    sdgs: [],
    capacity: "400",
    audience: "university",
    breakMinutes: "0",
    checkInOpensBefore: "30",
    checkInCloses: "30",
    checkOutOpens: "any",
    checkOutClosesAfter: "30",
    leadStudentId: "",
    university: "",
    department: "",
    facultyName: "",
    facultyEmail: "",
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_RE = /^\s*-?\d{1,2}(\.\d+)?\s*,\s*-?\d{1,3}(\.\d+)?\s*$/;

export function minutesOf(t: string): number {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(t || ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN;
}

/** "9:00 AM" from "09:00" or from minutes of the day. */
export function t12(v: string | number): string {
    const m = typeof v === "number" ? v : minutesOf(v);
    if (!Number.isFinite(m)) return "—";
    const mm = ((m % 1440) + 1440) % 1440;
    const h = Math.floor(mm / 60);
    return `${((h + 11) % 12) + 1}:${String(mm % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export function longDate(d: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    if (!m) return "";
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return `${DAYS[dt.getUTCDay()]}, ${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

export function pktToday(now: Date = new Date()): string {
    return new Date(now.getTime() + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

export function activityLabel(v: { activityType: string; activityTypeOther: string }): string {
    return v.activityType === QCI_OTHER && v.activityTypeOther.trim() ? `Other: ${v.activityTypeOther.trim()}` : v.activityType;
}

type WindowInput = Pick<QciEventForm, "startTime" | "endTime" | "checkInOpensBefore" | "checkInCloses" | "checkOutOpens" | "checkOutClosesAfter">;
export function windowsOf(v: WindowInput) {
    const s = minutesOf(v.startTime);
    const e = minutesOf(v.endTime);
    if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
    return {
        inOpen: s - Number(v.checkInOpensBefore),
        inClose: v.checkInCloses === "end" ? e : Math.min(e, s + Number(v.checkInCloses)),
        outOpen: v.checkOutOpens === "any" ? null : Math.max(s, e - Number(v.checkOutOpens)),
        outClose: e + Number(v.checkOutClosesAfter),
    };
}

export function winLine(v: WindowInput): string {
    const w = windowsOf(v);
    if (!w) return "Set the start and end time to see the check-in and check-out windows.";
    return `Check-in ${t12(w.inOpen)} to ${t12(w.inClose)}. Check-out ${w.outOpen === null ? "any time" : `from ${t12(w.outOpen)}`} until ${t12(w.outClose)}.`;
}

export function winShort(v: WindowInput, kind: "in" | "out"): string {
    const w = windowsOf(v);
    if (!w) return "";
    return kind === "in" ? `${t12(w.inOpen)} to ${t12(w.inClose)}` : `${w.outOpen === null ? "Any time" : `From ${t12(w.outOpen)}`}, until ${t12(w.outClose)}`;
}

/** Same checks as the backend, in the design's wording. `leadEmail` is the lead's own account email. */
export function qciCreateErrors(v: QciEventForm, today: string, leadEmail: string): string[] {
    const e: string[] = [];
    if (!v.title.trim() || !v.activityType || !v.location.trim() || !v.eventDate) e.push("Enter the event title, type, date and venue.");
    if (v.eventDate && v.eventDate < today) e.push("Open events are created before they happen. For work already completed, use the Quick Impact Log.");
    if (v.activityType === QCI_OTHER && !v.activityTypeOther.trim()) e.push("Describe the activity type for “Other”.");
    const s = minutesOf(v.startTime);
    const en = minutesOf(v.endTime);
    if (!Number.isFinite(s) || !Number.isFinite(en) || en <= s) e.push("Choose an end time after the start time on the same day.");
    if (!v.online && !PIN_RE.test(v.locationPin.trim())) e.push("Pin the venue on the map. Check-in uses the pin to confirm students are on site.");
    if (v.sdgs.length > QCI_MAX.sdgs) e.push(`Choose up to ${QCI_MAX.sdgs} SDGs.`);
    if (v.hostEmail.trim() && !EMAIL_RE.test(v.hostEmail.trim())) e.push("Enter a valid host email, or leave it empty.");
    const cap = Number(v.capacity);
    if (!Number.isInteger(cap) || cap < 2 || cap > QCI_MAX.participants) e.push(`Capacity must be a whole number between 2 and ${QCI_MAX.participants}.`);
    const br = Number(v.breakMinutes);
    if (v.breakMinutes === "" || !Number.isInteger(br) || br < 0 || (Number.isFinite(en - s) && br >= en - s)) e.push("Break minutes must be a whole number shorter than the event.");
    if (!v.leadStudentId.trim()) e.push("Enter your student ID.");
    if (!v.university.trim() || !v.department.trim()) e.push("Enter your university and department / programme.");
    if (!v.facultyName.trim() || !EMAIL_RE.test(v.facultyEmail.trim())) e.push("Enter a coordinating faculty name and valid email.");
    if (v.facultyEmail.trim() && v.facultyEmail.trim().toLowerCase() === String(leadEmail || "").trim().toLowerCase()) {
        e.push("The coordinating faculty email cannot be a participant’s email.");
    }
    // The lead cannot confirm their own event as its host; the faculty may also be the host contact.
    const host = v.hostEmail.trim().toLowerCase();
    if (host && String(leadEmail || "").trim().toLowerCase() === host) {
        e.push("The host email must be the host organisation’s, not yours.");
    }
    return e;
}

/** Form state → API body (numbers as numbers). */
export function qciFormToBody(v: QciEventForm) {
    const num = (x: string) => (x.trim() === "" || !Number.isFinite(Number(x)) ? undefined : Math.trunc(Number(x)));
    return {
        title: v.title,
        activityType: v.activityType,
        activityTypeOther: v.activityTypeOther,
        eventDate: v.eventDate,
        startTime: v.startTime,
        endTime: v.endTime,
        online: v.online,
        location: v.location,
        locationPin: v.locationPin,
        radiusMeters: num(v.radiusMeters),
        host: v.host,
        hostEmail: v.hostEmail,
        sdgs: v.sdgs,
        capacity: num(v.capacity),
        audience: v.audience,
        breakMinutes: num(v.breakMinutes),
        checkInOpensBefore: num(v.checkInOpensBefore),
        checkInCloses: v.checkInCloses,
        checkOutOpens: v.checkOutOpens,
        checkOutClosesAfter: num(v.checkOutClosesAfter),
        leadStudentId: v.leadStudentId,
        university: v.university,
        department: v.department,
        facultyName: v.facultyName,
        facultyEmail: v.facultyEmail,
    };
}

/** API draft fields → form state. */
export function qciFormFromDraft(d: Record<string, unknown>): QciEventForm {
    const s = (k: keyof QciEventForm, fb = "") => (d[k] == null ? fb : String(d[k]));
    return {
        ...QCI_BLANK_FORM,
        title: s("title"),
        activityType: s("activityType"),
        activityTypeOther: s("activityTypeOther"),
        eventDate: s("eventDate"),
        startTime: s("startTime"),
        endTime: s("endTime"),
        online: Boolean(d.online),
        location: s("location"),
        locationPin: s("locationPin"),
        radiusMeters: s("radiusMeters", "150"),
        host: s("host"),
        hostEmail: s("hostEmail"),
        sdgs: Array.isArray(d.sdgs) ? (d.sdgs as unknown[]).map(Number).filter((n) => n >= 1 && n <= 17) : [],
        capacity: s("capacity", "400"),
        audience: d.audience === "any" ? "any" : "university",
        breakMinutes: s("breakMinutes", "0"),
        checkInOpensBefore: s("checkInOpensBefore", "30"),
        checkInCloses: s("checkInCloses", "30"),
        checkOutOpens: s("checkOutOpens", "any"),
        checkOutClosesAfter: s("checkOutClosesAfter", "30"),
        leadStudentId: s("leadStudentId"),
        university: s("university"),
        department: s("department"),
        facultyName: s("facultyName"),
        facultyEmail: s("facultyEmail"),
    };
}

/** Stable 1–7 colour index for a name (avatar tint), FNV-1a like the design. */
export function nameTint(name: string): number {
    let h = 2166136261;
    for (let i = 0; i < name.length; i++) {
        h ^= name.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return 1 + ((h >>> 0) % 7);
}

export function qciJoinUrl(origin: string, code: string): string {
    return `${origin.replace(/\/$/, "")}/qci/join/${encodeURIComponent(code)}`;
}

/* ---------------- phase 2: live check-in ---------------- */

export type QciPersonStatus = "reg" | "onsite" | "left" | "noshow" | "noproof" | "verified" | "flagged" | "cleared" | "rejected";

/** Design wording and pill colour for each attendance status. */
export const QCI_STATUS_META: Record<QciPersonStatus, [string, "draft" | "ok" | "wait" | "bad"]> = {
    reg: ["Registered", "draft"],
    onsite: ["On site", "ok"],
    left: ["Checked out", "draft"],
    noshow: ["No-show", "draft"],
    noproof: ["No proof", "wait"],
    verified: ["Auto-verified", "ok"],
    flagged: ["Needs review", "wait"],
    cleared: ["Cleared by lead", "ok"],
    rejected: ["Not credited", "bad"],
};

export const qciEnded = (stage: QciStage) => !["draft", "endorse", "open", "live", "rejected"].includes(stage);
/** Before registration opens (no join code, no roster): draft, waiting for faculty, or rejected. */
export const qciPreOpen = (stage: QciStage) => stage === "draft" || stage === "endorse" || stage === "rejected";

type AttendanceLike = { checkInAt?: string | null; checkOutAt?: string | null; flags?: string[]; status?: string };

/** Before the end: registered / on site / checked out. After: the server's status (no-show, proof, flags, decisions). */
export function qciStatusOf(p: AttendanceLike, stage: QciStage): QciPersonStatus {
    if (!qciEnded(stage)) return !p.checkInAt ? "reg" : p.checkOutAt ? "left" : "onsite";
    if (p.status && p.status in QCI_STATUS_META) return p.status as QciPersonStatus;
    if (!p.checkInAt) return "noshow";
    return "noproof";
}

/** Pill wording: "Proof pending" while the proof window is open, "Hours credited" once approved. */
export function qciStatusLabel(st: QciPersonStatus, stage: QciStage): string {
    if (st === "noproof" && stage === "proof") return "Proof pending";
    if (stage === "approved" && (st === "verified" || st === "cleared")) return "Hours credited";
    return QCI_STATUS_META[st][0];
}

/** Errors before the lead may submit the record (the server checks the same, in the same words). */
export function qciCloseErrors(c: {
    summary: string;
    evidence: Array<{ caption: string }>;
    peopleReached: string;
    peopleTarget: string;
    flaggedWaiting: number;
    consent: boolean;
    honest: boolean;
}): string[] {
    const e: string[] = [];
    if (!c.summary.trim()) e.push("Describe what the group did.");
    if (!c.evidence.length) e.push("Attach at least one event photo or document.");
    if (c.evidence.some((x) => !x.caption.trim())) e.push("Add a short caption to each evidence file.");
    const n = (v: string) => (v.trim() === "" ? null : Number(v));
    const reached = n(c.peopleReached);
    const target = n(c.peopleTarget);
    if (reached !== null && (!Number.isInteger(reached) || reached < 0)) e.push("People reached must be a non-negative whole number.");
    else if (reached !== null && reached > 10_000_000) e.push("People reached cannot be more than 10,000,000.");
    if (target !== null && (!Number.isInteger(target) || target < 1)) e.push("People target must be a whole number of 1 or more, or leave it empty.");
    else if (target !== null && target > 10_000_000) e.push("People target cannot be more than 10,000,000.");
    if (c.flaggedWaiting) e.push(`Clear or reject every flagged student: ${c.flaggedWaiting} still waiting.`);
    if (!c.consent || !c.honest) e.push("Confirm evidence consent and the attendance declaration.");
    return e;
}

export const QCI_VISIBILITY = ["Faculty, University & CIEL PK only", "Public with consent"] as const;
export const QCI_CLOSE_MAX = { summary: 1000, caption: 160, evidence: 10 } as const;

export function qciCrowd(rows: AttendanceLike[], stage: QciStage) {
    const by: Record<QciPersonStatus, number> = { reg: 0, onsite: 0, left: 0, noshow: 0, noproof: 0, verified: 0, flagged: 0, cleared: 0, rejected: 0 };
    let attended = 0;
    for (const p of rows) {
        by[qciStatusOf(p, stage)] += 1;
        if (p.checkInAt) attended += 1;
    }
    return { total: rows.length, attended, by };
}

/** Clock time in Pakistan for an ISO instant ("9:05 AM"). */
export function qciTimeOf(iso: string | null | undefined): string {
    if (!iso) return "";
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const d = new Date(ms + 5 * 3600 * 1000);
    return t12(d.getUTCHours() * 60 + d.getUTCMinutes());
}

export const qciFormatHours = (m: number) => (Number.isFinite(m) ? Number((m / 60).toFixed(2)).toLocaleString("en-US", { maximumFractionDigits: 2 }) : "0");

/** A random id this browser keeps for itself, so one phone used for two accounts can be spotted. */
export function qciDeviceId(): string {
    const KEY = "ciel_qci_device";
    try {
        const have = localStorage.getItem(KEY);
        if (have && /^[A-Za-z0-9_-]{16,80}$/.test(have)) return have;
        const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
        const bytes = new Uint8Array(24);
        crypto.getRandomValues(bytes);
        const id = Array.from(bytes, (b) => abc[b % abc.length]).join("");
        localStorage.setItem(KEY, id);
        return id;
    } catch {
        return "";
    }
}

/** The phone's location for the venue-radius check, or null when refused or unavailable. */
export function qciLocation(timeoutMs = 9000): Promise<{ lat: number; lng: number } | null> {
    return new Promise((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
        let done = false;
        const finish = (v: { lat: number; lng: number } | null) => {
            if (!done) {
                done = true;
                resolve(v);
            }
        };
        const t = setTimeout(() => finish(null), timeoutMs + 500);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                clearTimeout(t);
                finish({ lat: pos.coords.latitude, lng: pos.coords.longitude });
            },
            () => {
                clearTimeout(t);
                finish(null);
            },
            { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 0 },
        );
    });
}

/** The link inside the live QR: the phone's camera opens it and the app checks the student in or out. */
export function qciCheckUrl(origin: string, joinCode: string, liveCode: string): string {
    return `${origin.replace(/\/+$/, "")}/qci/check/${encodeURIComponent(joinCode)}?c=${encodeURIComponent(liveCode)}`;
}

/** Where the event happens: the venue, or for an online event the platform the lead named. */
export function qciWhere(e: { online: boolean; location: string }): string {
    return e.location?.trim() || (e.online ? "Online event" : "");
}
