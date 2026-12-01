/**
 * QCI open event (CIEL_PK_QCI_Open_Event_v4): constants, wording and pure helpers shared by the lead,
 * faculty and student screens. The backend repeats every rule; these only give instant feedback.
 *
 * No imports, so the node:test suite loads it directly.
 */

export type QciStage = "draft" | "endorse" | "open" | "live" | "proof" | "faculty" | "host" | "ciel" | "approved";
export type QciAudience = "university" | "any";

export const QCI_MAX = { participants: 500, sdgs: 5 } as const;
export const QCI_TRACK = ["Create", "Endorse", "Register", "Attend", "Proof", "Faculty", "CIEL PK"] as const;
export const QCI_ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"] as const;
export const QCI_TRACK_AT: Record<QciStage, number> = { draft: 0, endorse: 1, open: 2, live: 3, proof: 4, faculty: 5, host: 6, ciel: 6, approved: 7 };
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
