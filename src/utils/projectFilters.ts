/**
 * Community Service Projects (admin, faculty, university): the Faculty and Date filters and the
 * WhatsApp reminder text. Pure, so every hub filters and words the reminder the same way.
 */

/** The fields a project / report row needs for the filters (all optional on older backends). */
export type FilterableProjectRow = {
    student_faculty?: string | null;
    started_at?: string | null;
    last_activity_at?: string | null;
    updated_at?: string | null;
};

export type ProjectDateBasis = "started" | "activity";

export type ProjectFilterState = {
    /** "" = all faculties. */
    faculty: string;
    dateBasis: ProjectDateBasis;
    /** YYYY-MM-DD (inclusive) or "". */
    from: string;
    to: string;
};

export const EMPTY_PROJECT_FILTERS: ProjectFilterState = { faculty: "", dateBasis: "activity", from: "", to: "" };

export const FACULTY_NOT_SPECIFIED = "Not specified";

export function isProjectFilterActive(f: ProjectFilterState): boolean {
    return Boolean(f.faculty || f.from || f.to);
}

/** A row's faculty; rows from an older backend (no field) count as "Not specified". */
export function rowFaculty(row: FilterableProjectRow): string {
    const v = typeof row.student_faculty === "string" ? row.student_faculty.trim() : "";
    return v || FACULTY_NOT_SPECIFIED;
}

/** The date the filter reads: when the student started, or their last activity. */
export function rowFilterDate(row: FilterableProjectRow, basis: ProjectDateBasis): number | null {
    const raw = basis === "started" ? row.started_at : row.last_activity_at || row.updated_at || row.started_at;
    if (!raw) return null;
    const ms = new Date(raw).getTime();
    return Number.isNaN(ms) ? null : ms;
}

/** "2026-12-07" → that day's local start (or end) in ms; null for anything else. */
function dayBound(value: string, endOfDay: boolean): number | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
    if (!m) return null;
    const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
    if (endOfDay) d.setHours(23, 59, 59, 999);
    return d.getTime();
}

export function matchesProjectFilters(row: FilterableProjectRow, f: ProjectFilterState): boolean {
    if (f.faculty && rowFaculty(row) !== f.faculty) return false;
    const from = f.from ? dayBound(f.from, false) : null;
    const to = f.to ? dayBound(f.to, true) : null;
    if (from === null && to === null) return true;
    const ms = rowFilterDate(row, f.dateBasis);
    if (ms === null) return false;
    if (from !== null && ms < from) return false;
    if (to !== null && ms > to) return false;
    return true;
}

/** Faculties present in the rows, largest first, "Not specified" last, with how many rows each has. */
export function facultyOptions(rows: ReadonlyArray<FilterableProjectRow>): Array<{ faculty: string; count: number }> {
    const counts = new Map<string, number>();
    for (const row of rows) {
        const f = rowFaculty(row);
        counts.set(f, (counts.get(f) ?? 0) + 1);
    }
    return [...counts.entries()]
        .map(([faculty, count]) => ({ faculty, count }))
        .sort(
            (a, b) =>
                Number(a.faculty === FACULTY_NOT_SPECIFIED) - Number(b.faculty === FACULTY_NOT_SPECIFIED) ||
                b.count - a.count ||
                a.faculty.localeCompare(b.faculty),
        );
}

export type ReminderRow = {
    student_name?: string | null;
    project_title?: string | null;
    progress_pct?: number | null;
    sections_complete?: number | null;
    sections_total?: number | null;
    hours?: number | null;
    required_hours?: number | null;
    report_submitted_at?: string | null;
};

/**
 * CIEL PK's standard WhatsApp message to students, wording approved by CIEL PK. Each copy is
 * addressed to the student and opens with where their own report stands.
 */
export const CIEL_STUDENT_REMINDER_STEPS = [
    "✅ Add all group members in Section 1 and complete their personal and academic information.",
    "✅ Complete your fieldwork and record your service hours.",
    "✅ Add all schools, organizations or institutions where you conduct fieldwork under Partnerships.",
    "✅ Record every resource contribution — cash, in-kind, equipment, skills or even discounts — with contributor details and evidence. Even a contribution of PKR 100 or a shopkeeper’s discount counts! Give contributors due credit so CIEL PK can acknowledge them through appreciation certificates.",
    "✅ Complete all report sections, upload evidence and submit on time.",
] as const;

/** Who sends the WhatsApp reminder; each sends its own approved message. */
export type ReminderSender = {
    kind: "ciel" | "faculty" | "university";
    /** University name for its header; for "ciel", a partner / NGO that shares CIEL PK's message. */
    name?: string;
};

/** A dashboard's reminder label ("CIEL PK", "your faculty supervisor", "your university", …) → sender. */
export function reminderSenderFromLabel(label: string): ReminderSender {
    const l = label.trim();
    if (!l || /^ciel\s*pk$/i.test(l)) return { kind: "ciel" };
    if (/faculty|supervisor/i.test(l)) return { kind: "faculty" };
    if (/^your university$/i.test(l)) return { kind: "university" };
    // Partner / NGO dashboards share CIEL PK's message.
    return { kind: "ciel", name: l };
}

/** "report 70% complete (7 of 10 sections), 10 of 16 service hours recorded" — this student's standing. */
export function reportStanding(row: ReminderRow): string {
    const total = row.sections_total && row.sections_total > 0 ? row.sections_total : 10;
    const done = typeof row.sections_complete === "number" ? row.sections_complete : null;
    const pct = Math.max(0, Math.min(100, Math.round(Number(row.progress_pct) || 0)));
    const report =
        done === null && pct === 0
            ? "report not started yet"
            : done !== null
              ? `report ${pct}% complete (${done} of ${total} sections)`
              : `report ${pct}% complete`;
    const hours = Number(row.hours) || 0;
    const required = Number(row.required_hours) || 0;
    const hoursPart = required > 0 && hours < required ? `, ${Math.round(hours * 10) / 10} of ${required} service hours recorded` : "";
    return `${report}${hoursPart}`;
}

/**
 * The WhatsApp reminder to a student who has not finished: the sender's approved message (CIEL PK,
 * faculty supervisor or university), addressed to the student by name, with the project title and
 * where their report stands.
 */
export function studentReminderText(row: ReminderRow, from: string | ReminderSender): string {
    const sender = typeof from === "string" ? reminderSenderFromLabel(from) : from;
    const first = String(row.student_name || "").trim().split(/\s+/)[0] || "";
    const dear = `Dear ${first || "Student"},`;
    const title = String(row.project_title || "").trim();
    const named = title ? `, ${title}` : "";
    const standing = reportStanding(row);

    if (sender.kind === "faculty") {
        return [
            "Message on Behalf of University",
            "",
            dear,
            "",
            `Congratulations on initiating your community engagement opportunity${named}!`,
            "",
            `Where you stand: ${standing}.`,
            "",
            "You are now just a few steps away from completing your journey. Please prioritize completing your fieldwork and submitting your report on CIEL PK with all supporting evidence at the earliest.",
            "",
            "Do not wait until the deadline. Let your report reflect the dedication, effort and meaningful change you have created.",
            "",
            "Finish strong and make your efforts count!",
            "",
            "Best wishes,",
            "Your Faculty Supervisor",
        ].join("\n");
    }

    if (sender.kind === "university") {
        const uni = sender.name?.trim();
        return [
            `On behalf of ${uni || "the University"}`,
            "",
            dear,
            "",
            `Your community engagement initiative${named}, is an important part of our University’s collective contribution to society.`,
            "",
            `Where you stand: ${standing}.`,
            "",
            "We encourage you to complete your fieldwork and submit your community engagement report on CIEL PK at the earliest.",
            "",
            "Every completed report enables us to measure, recognize and celebrate the impact our students are creating.",
            "",
            "Don’t delay. Your contribution matters, and your achievement is our collective pride!",
            "",
            "University Administration",
        ].join("\n");
    }

    const sharedBy = sender.name?.trim();
    return [
        "Message on behalf of CIEL PK",
        "",
        dear,
        "",
        `Your project${title ? ` “${title}”` : ""}: ${standing}.`,
        "",
        "You are just a few steps away from completing your community engagement journey!",
        "",
        ...CIEL_STUDENT_REMINDER_STEPS.flatMap((step) => [step, ""]),
        "Don’t delay! No contribution is too small. Every effort counts towards creating a national impact. 🇵🇰",
        "",
        "Team CIEL PK",
        ...(sharedBy ? [`(Shared by ${sharedBy})`] : []),
    ].join("\n");
}
