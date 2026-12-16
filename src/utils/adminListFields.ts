/**
 * Filter fields of the CIEL PK admin list screens (Community Service hub, Quick Community Impact,
 * Coursework). Each builder returns ListFilterField[] for ListFilterPanel / applyListFilters.
 * Pure and import-free apart from type imports, so node:test can load it.
 */
import type { ListFilterField, ListFilterOption, ListFilterValues } from "./listFilters";

type Rec = Record<string, unknown>;
const s = (v: unknown): string => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");
const obj = (v: unknown): Rec => (v && typeof v === "object" ? (v as Rec) : {});
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const sdgList = (...values: unknown[]): string[] =>
    [...new Set(values.flat().map((v) => Number(String(v ?? "").replace(/^sdg\s*/i, ""))).filter((n) => Number.isInteger(n) && n >= 1 && n <= 17))].map(
        (n) => `SDG ${n}`,
    );
const titleCase = (v: string) => v.replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

// ------------------------------------------------------------------ Quick Community Impact (server-side list)

export type QciFacet = { value: string; count: number; label?: string };
export type QciFacets = {
    universities?: QciFacet[];
    departments?: QciFacet[];
    activityTypes?: QciFacet[];
    faculty?: QciFacet[];
};

const facetOptions = (list: QciFacet[] | undefined, withEmail = false): ListFilterOption[] =>
    (list ?? []).map((f) => ({
        id: f.value,
        label: withEmail && f.label && f.label !== f.value ? `${f.label} · ${f.value}` : f.label || f.value,
        count: f.count,
    }));

/** The admin QCI list is paged on the server: the choices come from the API's `facets`. */
export function adminQciFields<T extends object>(facets: QciFacets | undefined): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search activity, student, student ID or faculty",
            placeholder: "Activity, student, ID, faculty…",
            get: (row) => [r(row).title, r(row).leadName, r(row).leadEmail, r(row).facultyName, r(row).facultyEmail],
        },
        {
            kind: "select",
            id: "universityName",
            label: "University",
            allLabel: "All universities",
            options: facetOptions(facets?.universities),
            get: (row) => s(r(row).university),
        },
        {
            kind: "select",
            id: "department",
            label: "Department",
            allLabel: "All departments",
            options: facetOptions(facets?.departments),
            get: (row) => s(r(row).department),
        },
        {
            kind: "select",
            id: "activityType",
            label: "Activity type",
            allLabel: "All activities",
            options: facetOptions(facets?.activityTypes),
            get: (row) => s(r(row).activityType),
        },
        {
            kind: "select",
            id: "facultyEmail",
            label: "Reviewing faculty",
            chipLabel: "Faculty",
            allLabel: "All faculty",
            options: facetOptions(facets?.faculty, true),
            get: (row) => s(r(row).facultyEmail),
        },
        { kind: "dateRange", id: "date", label: "Activity date", get: (row) => r(row).activityDate },
    ];
}

/** Panel values → the API's query parameters (an invalid date range sends no dates). */
export function adminQciQuery(values: ListFilterValues) {
    const v = (k: string) => {
        const x = values[k];
        return typeof x === "string" ? x.trim() : "";
    };
    const from = v("dateFrom");
    const to = v("dateTo");
    const badRange = Boolean(from && to && from > to);
    return {
        search: v("search"),
        universityName: v("universityName"),
        department: v("department"),
        activityType: v("activityType"),
        facultyEmail: v("facultyEmail"),
        from: badRange ? "" : from,
        to: badRange ? "" : to,
    };
}

// ------------------------------------------------------------------ Community Service: reports for review

export function adminCsReportFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search student, email, project, partner, faculty or record ID",
            placeholder: "Student, project, faculty, CIEL-…",
            get: (row) => [
                r(row).student_name,
                r(row).student_email,
                r(row).project_title,
                r(row).organization_name,
                r(row).faculty_name,
                r(row).university,
                r(row).public_id,
                r(row).id,
            ],
        },
        { kind: "select", id: "university", label: "University", allLabel: "All universities", get: (row) => s(r(row).university) },
        { kind: "select", id: "faculty", label: "Faculty", allLabel: "All faculty", get: (row) => s(r(row).faculty_name) },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => s(r(row).organization_name) },
        { kind: "select", id: "project", label: "Project", allLabel: "All projects", get: (row) => s(r(row).project_title) },
        {
            kind: "select",
            id: "type",
            label: "Individual / team",
            allLabel: "Both",
            get: (row) => (s(r(row).participation_type) ? titleCase(s(r(row).participation_type)) : ""),
        },
        { kind: "select", id: "level", label: "CII level", allLabel: "All levels", get: (row) => s(r(row).cii_level_name) },
        { kind: "dateRange", id: "submitted", label: "Submitted", get: (row) => r(row).report_submitted_at || r(row).submission_date },
    ];
}

// ------------------------------------------------------------------ Community Service: approved impact (award cards)

export function impactCardFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    return [
        {
            kind: "search",
            id: "search",
            label: "Search project, student, faculty, partner or record ID",
            placeholder: "Project, student, faculty, CIEL-…",
            get: (row) => [
                r(row).project_title,
                r(row).student_name,
                r(row).faculty_name,
                r(row).organization_name,
                r(row).university,
                r(row).department,
                r(row).publicId,
                r(row).public_id,
                r(row).id,
            ],
        },
        { kind: "select", id: "university", label: "University", allLabel: "All universities", get: (row) => s(r(row).university) },
        { kind: "select", id: "department", label: "Department", allLabel: "All departments", get: (row) => s(r(row).department) },
        { kind: "select", id: "faculty", label: "Faculty", allLabel: "All faculty", get: (row) => s(r(row).faculty_name) },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => s(r(row).organization_name) },
        { kind: "select", id: "level", label: "CII level", allLabel: "All levels", get: (row) => s(r(row).level) },
        { kind: "select", id: "sdg", label: "SDG", allLabel: "All SDGs", multi: true, get: (row) => sdgList(arr(r(row).sdg_goals), r(row).sdg) },
        { kind: "select", id: "semester", label: "Semester", allLabel: "All semesters", get: (row) => s(r(row).semester) },
        { kind: "select", id: "year", label: "Year", allLabel: "All years", get: (row) => s(r(row).year) },
    ];
}

// ------------------------------------------------------------------ Community Service: CIEL PK's own opportunities

export function adminOpportunityFields<T extends object>(): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const partner = (row: T) =>
        s(r(row).partner_name) || s(r(row).organization_name) || s(r(row).partnerName) || s(obj(r(row).organization).name);
    const stage = (row: T) => s(r(row).workflow_stage) || s(r(row).status);
    return [
        {
            kind: "search",
            id: "search",
            label: "Search title, partner or ID",
            placeholder: "Title, partner, CIEL-…",
            get: (row) => [r(row).title, partner(row), r(row).public_code, r(row).publicCode, r(row).id, stage(row)],
        },
        { kind: "select", id: "stage", label: "Stage", allLabel: "All stages", get: (row) => (stage(row) ? titleCase(stage(row)) : "") },
        { kind: "select", id: "partner", label: "Partner organisation", allLabel: "All partners", get: (row) => partner(row) },
        { kind: "select", id: "mode", label: "Mode", allLabel: "All modes", get: (row) => (s(r(row).mode) ? titleCase(s(r(row).mode)) : "") },
        {
            kind: "select",
            id: "city",
            label: "City",
            allLabel: "All cities",
            get: (row) => s(obj(r(row).location).city) || s(r(row).city),
        },
        { kind: "dateRange", id: "created", label: "Created", get: (row) => r(row).created_at || r(row).createdAt },
    ];
}

// ------------------------------------------------------------------ Coursework (every university)

/** `base`: the faculty coursework fields (courseworkFields()); adds university and supervising faculty. */
export function adminCourseworkFields<T extends object>(base: ListFilterField<T>[]): ListFilterField<T>[] {
    const r = (row: T) => row as unknown as Rec;
    const info = (row: T) => obj(r(row).studentInfo);
    const student = (row: T) => obj(r(row).student);
    const [search, ...rest] = base;
    const searchField: ListFilterField<T> =
        search.kind === "search"
            ? {
                  ...search,
                  label: "Search student, title, course, faculty or record ID",
                  placeholder: "Student, title, course, faculty, CIEL-…",
                  get: (row) => [...search.get(row), info(row).teacherName, info(row).teacherEmail, student(row).institution, info(row).universityName],
              }
            : search;
    return [
        searchField,
        {
            kind: "select",
            id: "university",
            label: "University",
            allLabel: "All universities",
            get: (row) => s(student(row).institution) || s(info(row).universityName),
        },
        { kind: "select", id: "faculty", label: "Faculty", allLabel: "All faculty", get: (row) => s(info(row).teacherName) || s(info(row).teacherEmail) },
        ...rest,
    ];
}
