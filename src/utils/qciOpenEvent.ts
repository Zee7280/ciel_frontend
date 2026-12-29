/**
 * QCI Express V11 (open event): constants, wording and pure helpers shared by the team lead,
 * participant, faculty and CIEL PK screens. The backend repeats every rule; these only give instant
 * feedback while typing.
 *
 * No imports, so the node:test suite loads it directly.
 */

/**
 * Stored stages: draft → endorse → open (registration) → live (event day, check-in open) → proof
 * (team lead wrap-up) → faculty → ciel (CIEL PK) → approved. `rejected` and `cancelled` are final;
 * `host` is a legacy stage shown as CIEL PK review.
 */
export type QciStage = "draft" | "endorse" | "open" | "live" | "proof" | "faculty" | "host" | "ciel" | "approved" | "rejected" | "cancelled";
export type QciAudience = "university" | "any";
export type QciMode = "Physical" | "Online" | "Hybrid";

export const QCI_STAGE_LABEL: Record<QciStage, string> = {
    draft: "Draft",
    endorse: "Faculty endorsement",
    open: "Registration open",
    live: "Event day · check-in open",
    proof: "Team lead wrap-up",
    faculty: "Faculty review",
    host: "CIEL PK review",
    ciel: "CIEL PK review",
    approved: "Approved",
    rejected: "Not endorsed",
    cancelled: "Cancelled",
};

/** The five-step timeline: Create · Register & check in · Wrap up · Verify · Recognize. */
export const QCI_TIMELINE = ["Create", "Register & check in", "Wrap up", "Verify", "Recognize"] as const;
export function qciTimelineAt(stage: QciStage): number {
    switch (stage) {
        case "open":
        case "live":
            return 1;
        case "proof":
            return 2;
        case "faculty":
        case "host":
        case "ciel":
            return 3;
        case "approved":
            return 4;
        default:
            return 0;
    }
}

export const QCI_MAX = {
    participants: 3000,
    sdgs: 3,
    title: 80,
    description: 240,
    need: 200,
    venue: 80,
    city: 50,
    faculty: 60,
    facultyEmail: 80,
    partner: 80,
    hostContact: 60,
    hostReach: 80,
    fundSources: 120,
    changeNote: 160,
    summary: 400,
    resultWhat: 60,
    results: 3,
    difference: 300,
    hostNote: 160,
    next: 200,
    rfSources: 160,
    photos: 3,
    reason: 300,
} as const;

export const QCI_TYPES = [
    "Environmental conservation",
    "Education and literacy",
    "Healthcare and awareness",
    "Food distribution",
    "Fundraising",
    "Digital literacy",
    "Skills development",
    "Inclusion and accessibility",
    "Community research",
    "Infrastructure improvement",
    "Animal welfare",
    "Other",
] as const;
export const QCI_GROUPS = [
    "Children",
    "Youth / students",
    "Women",
    "Older people",
    "Persons with disabilities",
    "Low-income families",
    "Patients",
    "Local community",
    "Animals",
    "Environment",
] as const;
export const QCI_MODES: readonly QciMode[] = ["Physical", "Online", "Hybrid"];
export const QCI_HOST_TYPES = ["University department", "School", "NGO", "Company", "Government", "Community organization", "Other"] as const;
export const QCI_HOST_ROLES = ["Venue", "Supervision", "Materials", "Funding", "Access to beneficiaries"] as const;
export const QCI_FUND_KINDS = ["Cash donations", "Sponsorship", "In-kind goods", "Equipment or venue", "Self-funded by the team"] as const;
export const QCI_PLAN_OPTIONS = ["As planned", "With changes", "Only partly"] as const;
export const QCI_HOST_PART = ["Yes", "Partly", "No"] as const;
export const QCI_AUDIENCES: Array<[QciAudience, string]> = [
    ["university", "Students of my university"],
    ["any", "Any CIEL student with the link"],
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
] as const;
export const QCI_SDG_COLORS = [
    "#E5243B",
    "#DDA63A",
    "#4C9F38",
    "#C5192D",
    "#FF3A21",
    "#26BDE2",
    "#FCC30B",
    "#A21942",
    "#FD6925",
    "#DD1367",
    "#FD9D24",
    "#BF8B2E",
    "#3F7E44",
    "#0A97D9",
    "#56C02B",
    "#00689D",
    "#19486A",
] as const;

/** Where hours came from, and how a check-in was recorded (design wording). */
export const QCI_SOURCE_LABEL: Record<string, string> = {
    auto: "Added automatically",
    self: "Updated by participant",
    lead: "Set by team lead",
    faculty: "Set by faculty",
};
export const QCI_VIA_LABEL: Record<string, string> = {
    code: "Event code",
    host: "Running the event",
    lead: "Added by team lead",
    faculty: "Added by faculty",
};

/** "3h 0m". */
export function fmtMinutes(mins: number | null | undefined): string {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    return `${Math.floor(m / 60)}h ${m % 60}m`;
}

export function minutesOf(time: string): number {
    const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(time ?? ""));
    return m ? Number(m[1]) * 60 + Number(m[2]) : Number.NaN;
}

/** A QCI event gives 1 to 3 hours of volunteer time (end − start − breaks); the backend checks the same. */
export const QCI_EVENT_MIN_MINUTES = 60;
export const QCI_EVENT_MAX_MINUTES = 180;
export const QCI_EVENT_DURATION_MESSAGE =
    "A QCI event gives 1 to 3 hours of volunteer time (end − start − break). For longer work, create a community service opportunity.";

/** Hours each volunteer earns: end − start − breaks (null until both times make sense). */
export function scheduledMinutes(e: { startTime: string; endTime: string; breakMinutes: number | string }): number | null {
    const s = minutesOf(e.startTime);
    const en = minutesOf(e.endTime);
    if (!Number.isFinite(s) || !Number.isFinite(en) || en <= s) return null;
    return Math.max(0, en - s - (Number(e.breakMinutes) || 0));
}

/** The PKT instant (epoch ms) of a date and an HH:MM time. */
export function pktInstant(date: string, time: string): number {
    const mins = minutesOf(time);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date ?? "")) || !Number.isFinite(mins)) return Number.NaN;
    return Date.parse(`${date}T00:00:00Z`) + (mins - 5 * 60) * 60 * 1000;
}

/** Today in Pakistan, YYYY-MM-DD. */
export function pktToday(now = Date.now()): string {
    return new Date(now + 5 * 3600 * 1000).toISOString().slice(0, 10);
}

/** "Mon, 15 Dec 2026 · 09:00–12:00" (PKT). */
export function whenLine(e: { eventDate: string; startTime: string; endTime: string }): string {
    const st = pktInstant(e.eventDate, e.startTime);
    if (!Number.isFinite(st)) return "";
    const day = new Date(st).toLocaleDateString("en-GB", { timeZone: "Asia/Karachi", weekday: "short", day: "numeric", month: "short", year: "numeric" });
    return `${day} · ${e.startTime}–${e.endTime || "?"}`;
}

/** "15 Dec, 09:00 am" in Pakistan time, for an ISO instant. */
export function pktTime(iso: string | null | undefined): string {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleString("en-GB", { timeZone: "Asia/Karachi", day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit", hour12: true });
}

export function parseSdgs(list: unknown): number[] {
    return (Array.isArray(list) ? list : []).map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 17);
}

const EMAIL_RE = /^\S+@\S+\.\S+$/;

/** The create form as the screen holds it (numbers as typed). */
export type QciEventForm = {
    title: string;
    activityType: string;
    description: string;
    need: string;
    beneficiaryGroups: string[];
    peopleTarget: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    breakMinutes: string;
    mode: QciMode;
    location: string;
    city: string;
    capacity: string;
    audience: QciAudience;
    facultyName: string;
    facultyEmail: string;
    hasHost: boolean;
    host: string;
    hostType: string;
    hostContact: string;
    hostEmail: string;
    hostRoles: string[];
    partnerRequired: boolean;
    sdgs: number[];
    fundsAny: boolean;
    fundKinds: string[];
    fundAmount: string;
    fundSources: string;
};

export type QciFieldError = [field: string, message: string];

const wholeOrEmpty = (v: string) => v === "" || (Number.isInteger(Number(v)) && Number(v) >= 0);

/** Missing or invalid fields for each of the three create steps, as [field, message] pairs. */
export function eventStepErrors(e: QciEventForm, today = ""): [QciFieldError[], QciFieldError[], QciFieldError[]] {
    const a: QciFieldError[] = [];
    const b: QciFieldError[] = [];
    const c: QciFieldError[] = [];
    if (!e.title.trim()) a.push(["title", "Give the event a short title."]);
    if (!e.activityType) a.push(["activityType", "Choose the closest type."]);
    if (!e.description.trim()) a.push(["description", "Say what volunteers will do."]);
    if (!e.need.trim()) a.push(["need", "Say what need this addresses."]);
    if (!e.beneficiaryGroups.length) a.push(["beneficiaryGroups", "Choose at least one."]);
    if (!wholeOrEmpty(e.peopleTarget)) a.push(["peopleTarget", "Use a whole number, or leave it empty."]);

    const s = minutesOf(e.startTime);
    const en = minutesOf(e.endTime);
    const breaks = e.breakMinutes === "" ? 0 : Number(e.breakMinutes);
    if (!e.eventDate) b.push(["eventDate", "Choose the date."]);
    else if (today && e.eventDate < today) b.push(["eventDate", "Choose a date from today on. Past work goes in the Quick Impact Log."]);
    if (!e.startTime) b.push(["startTime", "Add a start time."]);
    if (!e.endTime) b.push(["endTime", "Add an end time."]);
    else if (Number.isFinite(s) && Number.isFinite(en) && en <= s) b.push(["endTime", "Must be after the start."]);
    if (!Number.isInteger(breaks) || breaks < 0 || (Number.isFinite(s) && Number.isFinite(en) && en > s && breaks >= en - s)) {
        b.push(["breakMinutes", "Must be shorter than the event."]);
    } else {
        const m = scheduledMinutes({ startTime: e.startTime, endTime: e.endTime, breakMinutes: breaks });
        if (m != null && (m < QCI_EVENT_MIN_MINUTES || m > QCI_EVENT_MAX_MINUTES)) b.push(["endTime", QCI_EVENT_DURATION_MESSAGE]);
    }
    if (!e.location.trim()) b.push(["location", "Say where it takes place."]);
    const cap = Number(e.capacity);
    if (e.capacity === "" || !Number.isInteger(cap) || cap < 1 || cap > QCI_MAX.participants) b.push(["capacity", `Enter a number from 1 to ${QCI_MAX.participants}.`]);
    if (!e.facultyName.trim()) b.push(["facultyName", "Name the faculty supervisor."]);
    if (!EMAIL_RE.test(e.facultyEmail.trim())) b.push(["facultyEmail", "Enter a valid email."]);
    if (e.hasHost && !e.host.trim()) b.push(["host", "Name the organization."]);
    if (e.hasHost && e.partnerRequired && !e.hostEmail.trim()) b.push(["hostEmail", "Needed to ask for their confirmation."]);

    if (!e.sdgs.length) c.push(["sdgs", "Choose at least one goal."]);
    if (e.fundsAny && !e.fundKinds.length) c.push(["fundKinds", "Choose at least one."]);
    if (e.fundsAny && e.fundAmount !== "" && !(Number(e.fundAmount) >= 0)) c.push(["fundAmount", "Use a number, or leave it empty."]);
    return [a, b, c];
}

/** The wrap-up form as the screen holds it. */
export type QciReportForm = {
    status: string;
    changeNote: string;
    summary: string;
    results: Array<{ n: string; what: string }>;
    peopleReached: string;
    difference: string;
    sdgs: number[];
    hostPart: string;
    hostNote: string;
    next: string;
    fundsAny: boolean;
    fundKinds: string[];
    cash: string;
    inkind: string;
    sources: string;
    records: boolean;
    photos: number;
    listChecked: boolean;
};

/** Missing items for the wrap-up steps (step 1, attendance, has none of its own). */
export function reportStepErrors(r: QciReportForm, ctx: { hasPartner: boolean; onList: number }): [QciFieldError[], QciFieldError[], QciFieldError[]] {
    const b: QciFieldError[] = [];
    const c: QciFieldError[] = [];
    if (r.status !== QCI_PLAN_OPTIONS[0] && !r.changeNote.trim()) b.push(["changeNote", "Say briefly what changed."]);
    if (!r.summary.trim()) b.push(["summary", "Add a short summary."]);
    const res = r.results.filter((x) => x.n !== "" || x.what.trim());
    if (!res.length) b.push(["results", "Add at least one result in numbers."]);
    else if (res.some((x) => !(Number(x.n) > 0) || !x.what.trim())) b.push(["results", "Each result needs a number above zero and what was counted."]);
    if (!wholeOrEmpty(r.peopleReached)) b.push(["peopleReached", "Use a whole number, or leave it empty."]);
    if (!r.difference.trim()) b.push(["difference", "Say what difference it made, or that it is too early to tell."]);
    if (!r.sdgs.length) b.push(["rsdgs", "Choose at least one goal."]);
    if (ctx.hasPartner && !r.hostPart) b.push(["hostPart", "Choose one."]);
    if (r.fundsAny) {
        const cash = r.cash === "" ? 0 : Number(r.cash);
        const ink = r.inkind === "" ? 0 : Number(r.inkind);
        if (!r.fundKinds.length) c.push(["rfKinds", "Choose at least one."]);
        if (!(cash >= 0)) c.push(["rfCash", "Use a number."]);
        else if (!(ink >= 0)) c.push(["rfInkind", "Use a number."]);
        else if (cash + ink <= 0) c.push(["rfCash", "Enter the cash received or the value of donated items."]);
        if (!r.sources.trim()) c.push(["rfSources", "Say who gave it."]);
        if (!r.records) c.push(["rfRecords", "Confirm that you hold receipts or records."]);
    }
    if (!r.photos) c.push(["photos", "Add at least one photo."]);
    if (!ctx.onList) c.push(["listChecked", "Nobody is on the attendance list."]);
    else if (!r.listChecked) c.push(["listChecked", "Tick to confirm the attendance list."]);
    return [[], b, c];
}

/** Hours typed as hours + minutes: a whole number of minutes from 1 to the maximum, or an error. */
export function readHours(h: string, m: string, max: number): { minutes: number } | { error: string } {
    const hh = Number(h);
    const mm = Number(m);
    const mins = hh * 60 + mm;
    if (h === "" || m === "" || !Number.isInteger(hh) || !Number.isInteger(mm) || hh < 0 || mm < 0 || mm > 59 || mins <= 0 || mins > max) {
        return { error: `Enter a time between 1 minute and ${fmtMinutes(max)}.` };
    }
    return { minutes: mins };
}

/** A participant's attendance badge (design wording). */
export function attendanceLabel(state: string, stage: QciStage, asked: boolean): { label: string; tone: "" | "good" | "warn" | "bad" } {
    const before = stage === "open" || stage === "live";
    switch (state) {
        case "registered":
            return { label: before ? "Registered" : asked ? "Asked to be added" : "No check-in", tone: before ? "" : "warn" };
        case "present":
            return { label: "Checked in", tone: "good" };
        case "confirmed":
            return { label: "Confirmed", tone: "good" };
        case "withdrawn":
            return { label: "Left before the event", tone: "warn" };
        default:
            return { label: "Not credited", tone: "bad" };
    }
}

/** A spreadsheet cell that cannot run as a formula. */
export function csvCell(x: unknown): string {
    let s = String(x ?? "");
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
}

export function toCsv(rows: unknown[][]): string {
    return rows.map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/* ---------------- calendar (.ics) ---------------- */

function icsStamp(ms: number): string {
    return new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
}
function icsEscape(v: string): string {
    return String(v ?? "")
        .replace(/\\/g, "\\\\")
        .replace(/\r?\n/g, "\\n")
        .replace(/,/g, "\\,")
        .replace(/;/g, "\\;");
}
/** Lines longer than 75 bytes are folded (RFC 5545). */
function icsFold(line: string): string {
    const out: string[] = [];
    let part = "";
    let bytes = 0;
    const enc = new TextEncoder();
    for (const ch of line) {
        const n = enc.encode(ch).length;
        if (bytes + n > 75) {
            out.push(part);
            part = " ";
            bytes = 1;
        }
        part += ch;
        bytes += n;
    }
    out.push(part);
    return out.join("\r\n");
}

/** One calendar entry with display alarms (e.g. ["-P1D", "-PT2H"]). Times are epoch ms. */
export function qciIcs(input: { uid: string; start: number; end: number; summary: string; description: string; location: string; alarms: string[]; now?: number }): string {
    const lines = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//CIEL PK//QCI Express//EN",
        "CALSCALE:GREGORIAN",
        "METHOD:PUBLISH",
        "BEGIN:VEVENT",
        `UID:${icsEscape(input.uid)}`,
        `DTSTAMP:${icsStamp(input.now ?? Date.now())}`,
        `DTSTART:${icsStamp(input.start)}`,
        `DTEND:${icsStamp(input.end)}`,
        `SUMMARY:${icsEscape(input.summary)}`,
        `DESCRIPTION:${icsEscape(input.description)}`,
        `LOCATION:${icsEscape(input.location)}`,
        "STATUS:CONFIRMED",
    ];
    for (const trigger of input.alarms) lines.push("BEGIN:VALARM", "ACTION:DISPLAY", `TRIGGER:${trigger}`, `DESCRIPTION:${icsEscape(input.summary)}`, "END:VALARM");
    lines.push("END:VEVENT", "END:VCALENDAR");
    return `${lines.map(icsFold).join("\r\n")}\r\n`;
}
