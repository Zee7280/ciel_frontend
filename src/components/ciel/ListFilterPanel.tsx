"use client";

import { useMemo, type ReactNode } from "react";
import MultiSelectFilter from "@/components/admin/MultiSelectFilter";
import { FILTER_FIELD_CLASS, SelectField } from "@/components/ciel/community-service/FacultyProjectFilters";
import {
    activeListFilterCount,
    emptyListFilterValues,
    listDateRangeError,
    listFilterChips,
    listFilterOptions,
    removeListFilterChip,
    type ListFilterField,
    type ListFilterOption,
    type ListFilterValues,
} from "@/utils/listFilters";

/**
 * Filters for a faculty list screen: search, drop-downs, date ranges, an optional sort, the
 * "N matching" line and removable chips. Filters apply as you change them. Same look as the
 * Projects and Impact Wall filters.
 */
export default function ListFilterPanel<T>({
    rows,
    fields,
    value,
    onChange,
    shown,
    title = "Filters",
    sort,
    extra,
    testId,
}: {
    /** Every row on the screen (drop-downs offer what exists). */
    rows: ReadonlyArray<T>;
    fields: ReadonlyArray<ListFilterField<T>>;
    value: ListFilterValues;
    onChange: (next: ListFilterValues) => void;
    /** Rows left after the filters. */
    shown: number;
    title?: string;
    sort?: { value: string; options: ListFilterOption[]; onChange: (next: string) => void };
    /** Extra controls (e.g. an export button) shown next to the sort. */
    extra?: ReactNode;
    testId?: string;
}) {
    const options = useMemo(() => Object.fromEntries(fields.map((f) => [f.id, listFilterOptions(rows, f)])), [rows, fields]);
    const chips = listFilterChips(fields, value);
    const error = listDateRangeError(fields, value);
    const set = (key: string, next: string | string[]) => onChange({ ...value, [key]: next });
    const total = rows.length;

    return (
        <section className="mb-3.5 rounded-[18px] border border-[#d8e5e8] bg-white p-3.5 print:hidden" data-testid={testId ?? "list-filters"}>
            <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-black text-[#16313d]">{title}</h3>
                {activeListFilterCount(value) ? (
                    <button
                        type="button"
                        onClick={() => onChange(emptyListFilterValues(fields))}
                        className="text-[11.5px] font-black text-[#b2382b] hover:underline"
                    >
                        Reset all
                    </button>
                ) : null}
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                {fields.map((f) => {
                    if (f.kind === "search") {
                        return (
                            <label key={f.id} className="block text-xs font-semibold text-slate-500 sm:col-span-2">
                                {f.label}
                                <input
                                    type="search"
                                    value={String(value[f.id] ?? "")}
                                    onChange={(e) => set(f.id, e.target.value)}
                                    placeholder={f.placeholder}
                                    className={FILTER_FIELD_CLASS}
                                />
                            </label>
                        );
                    }
                    if (f.kind === "select") {
                        return f.multi ? (
                            <MultiSelectFilter
                                key={f.id}
                                label={f.label}
                                options={options[f.id] ?? []}
                                value={Array.isArray(value[f.id]) ? (value[f.id] as string[]) : []}
                                onChange={(v) => set(f.id, v)}
                                allLabel={f.allLabel ?? "All"}
                            />
                        ) : (
                            <SelectField
                                key={f.id}
                                label={f.label}
                                value={String(value[f.id] ?? "")}
                                onChange={(v) => set(f.id, v)}
                                options={options[f.id] ?? []}
                                allLabel={f.allLabel ?? "All"}
                            />
                        );
                    }
                    const from = String(value[`${f.id}From`] ?? "");
                    const to = String(value[`${f.id}To`] ?? "");
                    return (
                        <div key={f.id} className="grid grid-cols-2 gap-2 sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-500">
                                {f.label} from
                                <input type="date" value={from} max={to || undefined} onChange={(e) => set(`${f.id}From`, e.target.value)} className={FILTER_FIELD_CLASS} />
                            </label>
                            <label className="block text-xs font-semibold text-slate-500">
                                {f.label} to
                                <input type="date" value={to} min={from || undefined} onChange={(e) => set(`${f.id}To`, e.target.value)} className={FILTER_FIELD_CLASS} />
                            </label>
                        </div>
                    );
                })}
            </div>

            {error ? (
                <p role="alert" className="mt-2 text-[12px] font-bold text-[#b2382b]">
                    {error}
                </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-[#e3eaec] pt-3">
                <span className="mr-1 text-[11.5px] font-black text-[#16313d]" data-matching-count>
                    {`${shown} matching record${shown === 1 ? "" : "s"}`}
                    {shown !== total ? <span className="font-semibold text-[#7a8a93]"> (of {total})</span> : null}
                </span>
                {chips.map((chip) => (
                    <button
                        key={`${chip.key}:${chip.value ?? ""}`}
                        type="button"
                        onClick={() => onChange(removeListFilterChip(value, chip))}
                        className="rounded-full border border-[#cbece4] bg-[#e8f7f3] px-2.5 py-1 text-[10.5px] font-bold text-[#08756b]"
                        title="Remove filter"
                    >
                        {chip.label} ×
                    </button>
                ))}
                {chips.length === 0 ? <span className="text-[11px] text-[#7a8a93]">No filters applied.</span> : null}
                <span className="ml-auto flex flex-wrap items-center gap-2">
                    {extra}
                    {sort ? (
                        <label className="flex items-center gap-2 text-xs font-semibold text-slate-500">
                            Sort by
                            <select
                                value={sort.value}
                                onChange={(e) => sort.onChange(e.target.value)}
                                className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700"
                            >
                                {sort.options.map((o) => (
                                    <option key={o.id} value={o.id}>
                                        {o.label}
                                    </option>
                                ))}
                            </select>
                        </label>
                    ) : null}
                </span>
            </div>
        </section>
    );
}
