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
 * The WhatsApp reminder a reviewer sends a student who has not finished: where the report stands
 * and what to do next. `from` names the sender ("CIEL PK", "your faculty supervisor", the university).
 */
export function studentReminderText(row: ReminderRow, from: string): string {
    const first = String(row.student_name || "").trim().split(/\s+/)[0] || "";
    const title = String(row.project_title || "").trim() || "your Community Service project";
    const total = row.sections_total && row.sections_total > 0 ? row.sections_total : 10;
    const done = typeof row.sections_complete === "number" ? row.sections_complete : null;
    const pct = Math.max(0, Math.min(100, Math.round(Number(row.progress_pct) || 0)));
    const status =
        done === null && pct === 0
            ? "You have not started the report yet."
            : done !== null
              ? `Your report is ${pct}% complete (${done} of ${total} sections done).`
              : `Your report is ${pct}% complete.`;
    const hours = Number(row.hours) || 0;
    const required = Number(row.required_hours) || 0;
    const hoursLine = required > 0 && hours < required ? ` Hours logged: ${Math.round(hours * 10) / 10} of ${required}.` : "";
    return [
        `Assalam-o-Alaikum${first ? ` ${first}` : ""},`,
        "",
        `A reminder from ${from} about your Community Service project “${title}”. ${status}${hoursLine}`,
        "",
        "Please log in to cielpk.com and complete and submit your report so it can be reviewed and verified.",
        "",
        "Thank you.",
    ].join("\n");
}
