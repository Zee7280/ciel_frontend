"use client";

import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import MultiSelectFilter from "@/components/admin/MultiSelectFilter";
import {
    ATTENTION_OPTIONS,
    DATE_TYPE_OPTIONS,
    EMPTY_FACULTY_PROJECT_FILTERS,
    HOURS_STATUS_OPTIONS,
    PARTNERSHIP_OPTIONS,
    PROJECT_SORT_OPTIONS,
    PROJECT_STATUS_OPTIONS,
    REPORT_STATUS_OPTIONS,
    facultyProjectChips,
    facultyProjectFilterOptions,
    removeFacultyProjectChip,
    validateDateRange,
    type FacultyFilterRow,
    type FacultyProjectFilters,
    type ProjectSort,
} from "@/utils/facultyProjectFilters";

export const FILTER_FIELD_CLASS = "mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400";

export function SelectField({
    label,
    value,
    onChange,
    options,
    allLabel,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    options: ReadonlyArray<{ id: string; label: string }>;
    allLabel?: string;
}) {
    return (
        <label className="block text-xs font-semibold text-slate-500">
            {label}
            <select value={value} onChange={(e) => onChange(e.target.value)} className={FILTER_FIELD_CLASS}>
                {allLabel !== undefined ? <option value="">{allLabel}</option> : null}
                {options.map((o) => (
                    <option key={o.id} value={o.id}>
                        {o.label}
                    </option>
                ))}
            </select>
        </label>
    );
}

export function Group({ title, count, children }: { title: string; count: number; children: ReactNode }) {
    // Opens by itself when it already holds applied filters; afterwards the user decides.
    const [open, setOpen] = useState(count > 0);
    return (
        <details className="mt-3 border-t border-[#e3eaec] pt-1" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
            <summary className="cursor-pointer py-2 text-[12.5px] font-black text-[#286e69]">
                {title}
                {count > 0 ? (
                    <span className="ml-2 rounded-full bg-[#e5f0ef] px-2 py-0.5 text-[10.5px] font-black text-[#286e69]">{count} set</span>
                ) : null}
            </summary>
            <div className="grid grid-cols-1 gap-2.5 pb-1 sm:grid-cols-2 lg:grid-cols-4">{children}</div>
        </details>
    );
}

/**
 * Faculty Community Service Projects filter panel (Basic, Academic & supervision, SDGs &
 * partnerships, Progress & advanced). Edits stay in the form until "Apply filters"; the chips
 * show what is applied.
 */
export default function FacultyProjectFilters({
    rows,
    value,
    onApply,
    sort,
    onSortChange,
    onExport,
    shown,
    total,
}: {
    /** Every project card and draft row, so the dropdowns offer what exists. */
    rows: ReadonlyArray<FacultyFilterRow>;
    /** The applied filters. */
    value: FacultyProjectFilters;
    onApply: (next: FacultyProjectFilters) => void;
    sort: ProjectSort;
    onSortChange: (next: ProjectSort) => void;
    onExport: () => void;
    shown: number;
    total: number;
}) {
    const [draft, setDraft] = useState<FacultyProjectFilters>(value);
    const [seen, setSeen] = useState<FacultyProjectFilters>(value);
    const [error, setError] = useState<string | null>(null);
    // A chip removed (or the filters reset) outside the form: the form follows.
    if (seen !== value) {
        setSeen(value);
        setDraft(value);
    }
    const options = useMemo(() => facultyProjectFilterOptions(rows), [rows]);
    const chips = facultyProjectChips(value);
    const set = <K extends keyof FacultyProjectFilters>(key: K, next: FacultyProjectFilters[K]) => setDraft((d) => ({ ...d, [key]: next }));

    const apply = (e?: FormEvent) => {
        e?.preventDefault();
        const message = validateDateRange(draft);
        setError(message);
        if (!message) onApply(draft);
    };
    const clear = () => {
        setError(null);
        setDraft(EMPTY_FACULTY_PROJECT_FILTERS);
        onApply(EMPTY_FACULTY_PROJECT_FILTERS);
    };
    const resetAll = () => {
        clear();
        onSortChange("activity");
    };

    const academicCount =
        Number(Boolean(value.academicYear)) +
        Number(Boolean(value.semester)) +
        value.department.length +
        value.programme.length +
        value.student.length +
        value.faculty.length +
        value.coFaculty.length;
    const impactCount = value.sdg.length + value.partner.length + value.partnerType.length + Number(Boolean(value.partnership));
    const advancedCount =
        Number(Boolean(value.projectStatus)) +
        Number(Boolean(value.reportStatus)) +
        Number(Boolean(value.hours)) +
        value.attention.length +
        value.city.length;

    return (
        <form onSubmit={apply} noValidate className="mb-3.5 rounded-[18px] border border-[#d8e5e8] bg-white p-3.5" data-faculty-project-filters>
            <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-black text-[#16313d]">Filters</h3>
                <button type="button" onClick={resetAll} className="text-[11.5px] font-black text-[#b2382b] hover:underline">
                    Reset all
                </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs font-semibold text-slate-500 sm:col-span-2 lg:col-span-1">
                    Search project, student or ID
                    <input
                        type="search"
                        value={draft.search}
                        onChange={(e) => set("search", e.target.value)}
                        placeholder="Title, student, CS-… or CIEL-…"
                        className={FILTER_FIELD_CLASS}
                    />
                </label>
                <SelectField
                    label="Date type"
                    value={draft.dateType}
                    onChange={(v) => set("dateType", v as FacultyProjectFilters["dateType"])}
                    options={DATE_TYPE_OPTIONS}
                />
                <label className="block text-xs font-semibold text-slate-500">
                    From
                    <input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => set("from", e.target.value)} className={FILTER_FIELD_CLASS} />
                </label>
                <label className="block text-xs font-semibold text-slate-500">
                    To
                    <input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => set("to", e.target.value)} className={FILTER_FIELD_CLASS} />
                </label>
            </div>

            <Group title="Academic & supervision filters" count={academicCount}>
                <SelectField
                    label="Academic year"
                    value={draft.academicYear}
                    onChange={(v) => set("academicYear", v)}
                    options={options.academicYear}
                    allLabel="All academic years"
                />
                <SelectField
                    label="Semester"
                    value={draft.semester}
                    onChange={(v) => set("semester", v as FacultyProjectFilters["semester"])}
                    options={options.semester}
                    allLabel="All semesters"
                />
                <MultiSelectFilter
                    label="Student department"
                    options={options.department}
                    value={draft.department}
                    onChange={(v) => set("department", v)}
                    allLabel="All departments"
                />
                <MultiSelectFilter
                    label="Programme"
                    options={options.programme}
                    value={draft.programme}
                    onChange={(v) => set("programme", v)}
                    allLabel="All programmes"
                />
                <MultiSelectFilter
                    label="Student"
                    options={options.student}
                    value={draft.student}
                    onChange={(v) => set("student", v)}
                    allLabel="All students"
                />
                <MultiSelectFilter
                    label="Primary faculty"
                    options={options.faculty}
                    value={draft.faculty}
                    onChange={(v) => set("faculty", v)}
                    allLabel="All faculty"
                />
                <MultiSelectFilter
                    label="Co-faculty"
                    options={options.coFaculty}
                    value={draft.coFaculty}
                    onChange={(v) => set("coFaculty", v)}
                    allLabel="All co-faculty"
                    emptyText="No co-faculty on these projects"
                />
            </Group>

            <Group title="SDGs & partnerships" count={impactCount}>
                <MultiSelectFilter label="SDGs" options={options.sdg} value={draft.sdg} onChange={(v) => set("sdg", v)} allLabel="All SDGs" />
                <MultiSelectFilter
                    label="Partner organisation"
                    options={options.partner}
                    value={draft.partner}
                    onChange={(v) => set("partner", v)}
                    allLabel="All partners"
                    emptyText="No partner on these projects"
                />
                <MultiSelectFilter
                    label="Partnership type"
                    options={options.partnerType}
                    value={draft.partnerType}
                    onChange={(v) => set("partnerType", v)}
                    allLabel="All partnership types"
                    emptyText="No partner types in these reports yet"
                />
                <SelectField
                    label="Partnership status"
                    value={draft.partnership}
                    onChange={(v) => set("partnership", v as FacultyProjectFilters["partnership"])}
                    options={PARTNERSHIP_OPTIONS}
                    allLabel="All"
                />
            </Group>

            <Group title="Progress & advanced filters" count={advancedCount}>
                <SelectField
                    label="Project status"
                    value={draft.projectStatus}
                    onChange={(v) => set("projectStatus", v as FacultyProjectFilters["projectStatus"])}
                    options={PROJECT_STATUS_OPTIONS}
                    allLabel="All"
                />
                <SelectField
                    label="Report status"
                    value={draft.reportStatus}
                    onChange={(v) => set("reportStatus", v as FacultyProjectFilters["reportStatus"])}
                    options={REPORT_STATUS_OPTIONS}
                    allLabel="All"
                />
                <SelectField
                    label="Individual service hours"
                    value={draft.hours}
                    onChange={(v) => set("hours", v as FacultyProjectFilters["hours"])}
                    options={HOURS_STATUS_OPTIONS}
                    allLabel="All"
                />
                <MultiSelectFilter
                    label="Needs attention"
                    options={ATTENTION_OPTIONS}
                    value={draft.attention}
                    onChange={(v) => set("attention", v)}
                    allLabel="Any"
                />
                <MultiSelectFilter
                    label="City"
                    options={options.city}
                    value={draft.city}
                    onChange={(v) => set("city", v)}
                    allLabel="All cities"
                />
            </Group>

            {error ? (
                <p role="alert" className="mt-2 text-[12px] font-bold text-[#b2382b]">
                    {error}
                </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[#e3eaec] pt-3">
                <button type="submit" className="rounded-[10px] border border-[#203e46] bg-[#203e46] px-3.5 py-2 text-[12px] font-black text-white">
                    Apply filters
                </button>
                <button type="button" onClick={clear} className="rounded-[10px] border border-[#d5e3e8] px-3.5 py-2 text-[12px] font-black text-[#24434d]">
                    Clear filters
                </button>
                <button type="button" onClick={onExport} className="rounded-[10px] border border-[#d5e3e8] px-3.5 py-2 text-[12px] font-black text-[#24434d]">
                    Export CSV
                </button>
                <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-slate-500">
                    Sort by
                    <select
                        value={sort}
                        onChange={(e) => onSortChange(e.target.value as ProjectSort)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700"
                    >
                        {PROJECT_SORT_OPTIONS.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11.5px] font-black text-[#16313d]" data-matching-count>
                    {`${shown} matching project${shown === 1 ? "" : "s"}`}
                    {shown !== total ? <span className="font-semibold text-[#7a8a93]"> (of {total})</span> : null}
                </span>
                {chips.map((chip) => (
                    <button
                        key={`${chip.key}:${chip.value ?? ""}`}
                        type="button"
                        onClick={() => onApply(removeFacultyProjectChip(value, chip))}
                        className="rounded-full border border-[#cbece4] bg-[#e8f7f3] px-2.5 py-1 text-[10.5px] font-bold text-[#08756b]"
                        title="Remove filter"
                    >
                        {chip.label} ×
                    </button>
                ))}
                {chips.length === 0 ? <span className="text-[11px] text-[#7a8a93]">No filters applied.</span> : null}
            </div>
        </form>
    );
}
