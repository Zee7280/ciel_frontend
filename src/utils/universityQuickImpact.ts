/**
 * University → Quick Community Impact: the institution's approved quick-impact records (team logs and
 * QCI open events), counts only. Rows come from GET /api/v1/partner/quick-impact/university.
 * Pure, so the page and the tests share one rule set.
 */

export type UniversityQciRecord = {
    id: string;
    publicId: string | null;
    title: string;
    activityType: string;
    date: string;
    activityDate: string | null;
    venue: string;
    summary: string;
    minutes: number;
    hours: number;
    students: number;
    peopleReached: number | null;
    evidenceCount: number;
    sdgs: { n: number; name: string; color: string; main: boolean }[];
    host: string | null;
    partners: string[];
    department: string;
    kind: "open_event" | "team_log";
};

export type UniversityQciData = {
    university: string | null;
    totals: {
        records: number;
        openEvents: number;
        teamLogs: number;
        students: number;
        minutes: number;
        hours: number;
        sdgs: number;
        peopleReached: number;
        departments: number;
    };
    departments: { department: string; records: number; minutes: number; hours: number; students: number }[];
    sdgs: { n: number; name: string; color: string; records: number }[];
    records: UniversityQciRecord[];
    truncated: boolean;
};

export const UNI_QCI_ENDPOINT = "/api/v1/partner/quick-impact/university";

export const QCI_KIND_LABEL: Record<UniversityQciRecord["kind"], string> = {
    open_event: "Open event",
    team_log: "Team log",
};

export type UniversityQciFilters = { search: string; kind: "" | UniversityQciRecord["kind"]; department: string };
export const EMPTY_UNI_QCI_FILTERS: UniversityQciFilters = { search: "", kind: "", department: "" };

export function matchesUniversityQci(r: UniversityQciRecord, f: UniversityQciFilters): boolean {
    const q = f.search.trim().toLowerCase();
    if (q && ![r.title, r.publicId, r.venue, r.activityType, r.host, ...r.partners].some((v) => String(v || "").toLowerCase().includes(q))) {
        return false;
    }
    if (f.kind && r.kind !== f.kind) return false;
    if (f.department && r.department !== f.department) return false;
    return true;
}

/** "12.5" → "12.5h"; whole numbers without a decimal. */
export const hoursLabel = (hours: number) => `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`;

const csvCell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n\r]/.test(text) || /^[=+\-@\t\r]/.test(text) ? `"${text.replace(/^([=+\-@\t\r])/, "'$1").replace(/"/g, '""')}"` : text;
};

export const UNI_QCI_CSV_HEADER = [
    "Record ID",
    "Title",
    "Type",
    "Activity",
    "Date",
    "Department",
    "Venue",
    "Verified students",
    "Verified person-hours",
    "People reached",
    "SDGs",
    "Host / partners",
] as const;

/** Institutional package: one row per approved record, counts only (no student names). */
export function universityQciCsv(rows: ReadonlyArray<UniversityQciRecord>): string {
    const lines = rows.map((r) =>
        [
            r.publicId || "",
            r.title,
            QCI_KIND_LABEL[r.kind] ?? r.kind,
            r.activityType,
            r.activityDate || r.date,
            r.department,
            r.venue,
            r.students,
            r.hours,
            r.peopleReached ?? "",
            r.sdgs.map((s) => `SDG ${s.n}`).join("; "),
            [r.host, ...r.partners].filter(Boolean).join("; "),
        ]
            .map(csvCell)
            .join(","),
    );
    return [UNI_QCI_CSV_HEADER.join(","), ...lines].join("\n");
}
