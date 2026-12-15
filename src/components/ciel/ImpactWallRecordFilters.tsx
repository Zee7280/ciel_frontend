"use client";

import { useMemo, useState, type FormEvent } from "react";
import MultiSelectFilter from "@/components/admin/MultiSelectFilter";
import { FILTER_FIELD_CLASS, Group, SelectField } from "@/components/ciel/community-service/FacultyProjectFilters";
import {
    DATE_BASES,
    EMPTY_WALL_FILTERS,
    RANKED_OPTIONS,
    WALL_SORTS,
    ciiRangeError,
    dateRangeError,
    removeWallChip,
    wallChips,
    wallFilterOptions,
    type WallFilters,
    type WallItem,
    type WallSort,
    type WallTab,
} from "@/utils/facultyImpactWallFilters";

/**
 * Faculty My Impact Wall filters: search, academic period, date basis with a From / To range and sort,
 * then Academic, Impact / SDGs / partnerships and (outside QCI) CII and ranking. Edits apply on
 * "Apply filters"; chips show what is applied.
 */
export default function ImpactWallRecordFilters({
    items,
    tab,
    value,
    onApply,
    sort,
    onSortChange,
    onExport,
    shown,
    total,
}: {
    /** Every record on the wall, so the dropdowns offer what exists. */
    items: ReadonlyArray<WallItem>;
    tab: WallTab;
    value: WallFilters;
    onApply: (next: WallFilters) => void;
    sort: WallSort;
    onSortChange: (next: WallSort) => void;
    onExport: () => void;
    /** Records on this tab after / before the filters. */
    shown: number;
    total: number;
}) {
    const [draft, setDraft] = useState<WallFilters>(value);
    const [seen, setSeen] = useState<WallFilters>(value);
    const [error, setError] = useState<string | null>(null);
    // A chip removed, a tab switched or a reset outside the form: the form follows.
    if (seen !== value) {
        setSeen(value);
        setDraft(value);
    }
    const options = useMemo(() => wallFilterOptions(items), [items]);
    const chips = wallChips(value, tab);
    const isQci = tab === "qci";
    const set = <K extends keyof WallFilters>(key: K, next: WallFilters[K]) => setDraft((d) => ({ ...d, [key]: next }));

    const apply = (e?: FormEvent) => {
        e?.preventDefault();
        const message = dateRangeError(draft) ?? (isQci ? null : ciiRangeError(draft));
        setError(message);
        if (!message) onApply(draft);
    };
    const resetAll = () => {
        setError(null);
        setDraft(EMPTY_WALL_FILTERS);
        onApply(EMPTY_WALL_FILTERS);
        onSortChange("latest");
    };

    const academicCount = value.department.length + value.programme.length + value.student.length + value.coFaculty.length;
    const impactCount = value.sdg.length + value.partner.length;
    const ciiCount =
        Number(Boolean(value.ranked)) + Number(Boolean(value.level)) + Number(Boolean(value.minCii.trim())) + Number(Boolean(value.maxCii.trim()));

    return (
        <form onSubmit={apply} noValidate className="mb-3.5 rounded-[18px] border border-[#d8e5e8] bg-white p-3.5 print:hidden" data-impact-wall-filters>
            <div className="mb-2 flex items-center justify-between gap-2">
                <h3 className="text-[15px] font-black text-[#16313d]">Filters</h3>
                <button type="button" onClick={resetAll} className="text-[11.5px] font-black text-[#b2382b] hover:underline">
                    Reset all
                </button>
            </div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                <label className="block text-xs font-semibold text-slate-500 sm:col-span-2">
                    Search project, student, ID or partner
                    <input
                        type="search"
                        value={draft.search}
                        onChange={(e) => set("search", e.target.value)}
                        placeholder="Title, student, CIEL-… or partner"
                        className={FILTER_FIELD_CLASS}
                    />
                </label>
                <SelectField label="Year" value={draft.year} onChange={(v) => set("year", v)} options={options.year} allLabel="All years" />
                <SelectField label="Academic period" value={draft.period} onChange={(v) => set("period", v)} options={options.period} allLabel="All periods" />
                <SelectField
                    label="Date basis"
                    value={draft.dateBasis}
                    onChange={(v) => set("dateBasis", v as WallFilters["dateBasis"])}
                    options={DATE_BASES}
                />
                <label className="block text-xs font-semibold text-slate-500">
                    From
                    <input type="date" value={draft.from} max={draft.to || undefined} onChange={(e) => set("from", e.target.value)} className={FILTER_FIELD_CLASS} />
                </label>
                <label className="block text-xs font-semibold text-slate-500">
                    To
                    <input type="date" value={draft.to} min={draft.from || undefined} onChange={(e) => set("to", e.target.value)} className={FILTER_FIELD_CLASS} />
                </label>
                {isQci ? (
                    <SelectField
                        label="QCI activity category"
                        value={draft.category}
                        onChange={(v) => set("category", v)}
                        options={options.category}
                        allLabel="All activities"
                    />
                ) : null}
            </div>

            <Group title="Academic filters" count={academicCount}>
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
                <MultiSelectFilter label="Student" options={options.student} value={draft.student} onChange={(v) => set("student", v)} allLabel="All students" />
                <MultiSelectFilter
                    label="Co-faculty"
                    options={options.coFaculty}
                    value={draft.coFaculty}
                    onChange={(v) => set("coFaculty", v)}
                    allLabel="All co-faculty"
                    emptyText="No co-faculty on these records"
                />
            </Group>

            <Group title="Impact, SDGs & partnerships" count={impactCount}>
                <MultiSelectFilter label="SDG" options={options.sdg} value={draft.sdg} onChange={(v) => set("sdg", v)} allLabel="All SDGs" />
                <MultiSelectFilter
                    label="Partner organisation"
                    options={options.partner}
                    value={draft.partner}
                    onChange={(v) => set("partner", v)}
                    allLabel="All partners"
                    emptyText="No partner on these records"
                />
            </Group>

            {isQci ? null : (
                <Group title="Achievement (Community Service CII & ranking)" count={ciiCount}>
                    <SelectField
                        label="Recognition"
                        value={draft.ranked}
                        onChange={(v) => set("ranked", v as WallFilters["ranked"])}
                        options={RANKED_OPTIONS}
                        allLabel="All records"
                    />
                    <SelectField label="CII level" value={draft.level} onChange={(v) => set("level", v)} options={options.level} allLabel="All levels" />
                    <label className="block text-xs font-semibold text-slate-500">
                        Minimum CII
                        <input
                            type="number"
                            min={0}
                            max={100}
                            inputMode="numeric"
                            value={draft.minCii}
                            onChange={(e) => set("minCii", e.target.value)}
                            placeholder="0"
                            className={FILTER_FIELD_CLASS}
                        />
                    </label>
                    <label className="block text-xs font-semibold text-slate-500">
                        Maximum CII
                        <input
                            type="number"
                            min={0}
                            max={100}
                            inputMode="numeric"
                            value={draft.maxCii}
                            onChange={(e) => set("maxCii", e.target.value)}
                            placeholder="100"
                            className={FILTER_FIELD_CLASS}
                        />
                    </label>
                    <p className="self-end pb-2 text-[11px] text-[#7a8a93]">
                        CII and ranking apply to Community Service records only; these filters show only those.
                    </p>
                </Group>
            )}

            {error ? (
                <p role="alert" className="mt-2 text-[12px] font-bold text-[#b2382b]">
                    {error}
                </p>
            ) : null}

            <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-[#e3eaec] pt-3">
                <button type="submit" className="rounded-[10px] border border-[#175c59] bg-[#175c59] px-3.5 py-2 text-[12px] font-black text-white">
                    Apply filters
                </button>
                <button type="button" onClick={onExport} className="rounded-[10px] border border-[#d5e3e8] px-3.5 py-2 text-[12px] font-black text-[#24434d]">
                    Export CSV
                </button>
                <label className="ml-auto flex items-center gap-2 text-xs font-semibold text-slate-500">
                    Sort by
                    <select
                        value={sort}
                        onChange={(e) => onSortChange(e.target.value as WallSort)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-700"
                    >
                        {WALL_SORTS.filter((o) => !(isQci && o.id === "cii")).map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.label}
                            </option>
                        ))}
                    </select>
                </label>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-1.5">
                <span className="mr-1 text-[11.5px] font-black text-[#16313d]" data-matching-count>
                    {`${shown} matching record${shown === 1 ? "" : "s"}`}
                    {shown !== total ? <span className="font-semibold text-[#7a8a93]"> (of {total})</span> : null}
                </span>
                {chips.map((chip) => (
                    <button
                        key={`${chip.key}:${chip.value ?? ""}`}
                        type="button"
                        onClick={() => onApply(removeWallChip(value, chip))}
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
