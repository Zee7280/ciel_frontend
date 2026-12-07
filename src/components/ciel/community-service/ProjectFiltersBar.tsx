"use client";

import {
    EMPTY_PROJECT_FILTERS,
    facultyOptions,
    isProjectFilterActive,
    type FilterableProjectRow,
    type ProjectDateBasis,
    type ProjectFilterState,
} from "@/utils/projectFilters";

/**
 * Community Service Projects filters (admin, faculty, university): the student's faculty and a date
 * range on when they started or when they were last active. The search box stays the hub's own.
 */
export default function ProjectFiltersBar({
    rows,
    value,
    onChange,
    shown,
    total,
}: {
    /** Every row the hub can show, so each faculty appears in the list. */
    rows: ReadonlyArray<FilterableProjectRow>;
    value: ProjectFilterState;
    onChange: (next: ProjectFilterState) => void;
    /** "Showing 12 of 49" for the open tab, when the hub knows it. */
    shown?: number;
    total?: number;
}) {
    const options = facultyOptions(rows);
    const field = "rounded-[10px] border border-[#dde5ea] bg-white px-2.5 py-2 text-[11px] text-[#16313d]";
    const set = (patch: Partial<ProjectFilterState>) => onChange({ ...value, ...patch });
    return (
        <div className="mb-3 flex flex-wrap items-end gap-2" data-ciel-project-filters>
            <label className="flex min-w-[180px] flex-1 flex-col gap-1 sm:flex-none">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#6b7c86]">Faculty</span>
                <select
                    value={value.faculty}
                    onChange={(e) => set({ faculty: e.target.value })}
                    className={field}
                    data-ciel-filter-faculty
                >
                    <option value="">All faculties</option>
                    {options.map((o) => (
                        <option key={o.faculty} value={o.faculty}>
                            {o.faculty} ({o.count})
                        </option>
                    ))}
                    {value.faculty && !options.some((o) => o.faculty === value.faculty) ? (
                        <option value={value.faculty}>{value.faculty} (0)</option>
                    ) : null}
                </select>
            </label>
            <label className="flex flex-col gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#6b7c86]">Date</span>
                <select
                    value={value.dateBasis}
                    onChange={(e) => set({ dateBasis: e.target.value as ProjectDateBasis })}
                    className={field}
                    data-ciel-filter-date-basis
                >
                    <option value="activity">Last activity</option>
                    <option value="started">Started</option>
                </select>
            </label>
            <label className="flex flex-col gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#6b7c86]">From</span>
                <input
                    type="date"
                    value={value.from}
                    max={value.to || undefined}
                    onChange={(e) => set({ from: e.target.value })}
                    className={field}
                    data-ciel-filter-from
                />
            </label>
            <label className="flex flex-col gap-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#6b7c86]">To</span>
                <input
                    type="date"
                    value={value.to}
                    min={value.from || undefined}
                    onChange={(e) => set({ to: e.target.value })}
                    className={field}
                    data-ciel-filter-to
                />
            </label>
            {isProjectFilterActive(value) ? (
                <button
                    type="button"
                    onClick={() => onChange({ ...EMPTY_PROJECT_FILTERS, dateBasis: value.dateBasis })}
                    className="rounded-[10px] border border-[#dde5ea] bg-white px-3 py-2 text-[11px] font-extrabold text-[#52636e] hover:border-[#0e7d74]"
                    data-ciel-filter-clear
                >
                    Clear filters
                </button>
            ) : null}
            {isProjectFilterActive(value) && shown != null && total != null ? (
                <span className="pb-2 text-[11px] font-semibold text-[#7a919a]" data-ciel-filter-count>
                    Showing {shown} of {total}
                </span>
            ) : null}
        </div>
    );
}
