"use client";

import { Download, Search, X } from "lucide-react";
import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import {
    EMPTY_IMPACT_WALL_FILTERS,
    impactWallHasCii,
    impactWallOptions,
    impactWallSummary,
    isImpactWallFilterActive,
    monthLabel,
    type ImpactWallFilters,
    type ImpactWallSort,
} from "@/utils/impactWallFilters";

const nf = new Intl.NumberFormat("en-PK");

/**
 * My Impact Wall toolbar: search, programme, year, period, SDG, level, CII, partner, year of study and
 * sort over the published deck, a live summary of what is shown, and "Download PDF" for that
 * selection (a link to a report page, or a callback that prints in place). University and faculty
 * supervisor appear only when the deck spans more than one; CII and level controls only when the
 * deck carries CII (partner / NGO decks do not).
 */
export default function ImpactWallFilterBar({
    cards,
    shown,
    value,
    onChange,
    pdfHref,
    onPdf,
}: {
    /** The whole published deck, so every option is listed. */
    cards: readonly CommunityAwardCard[];
    /** The cards after filters (for the summary). */
    shown: readonly CommunityAwardCard[];
    value: ImpactWallFilters;
    onChange: (next: ImpactWallFilters) => void;
    pdfHref?: string;
    onPdf?: () => void;
}) {
    const o = impactWallOptions(cards);
    const s = impactWallSummary(shown);
    const active = isImpactWallFilterActive(value);
    const hasCii = impactWallHasCii(cards);
    const set = (patch: Partial<ImpactWallFilters>) => onChange({ ...value, ...patch });
    const field = "w-full rounded-[10px] border border-[#dde5ea] bg-white px-2.5 py-2 text-[11px] text-[#16313d] outline-none focus:border-[#0e7d74]";
    const label = "text-[10px] font-extrabold uppercase tracking-wide text-[#6b7c86]";

    const select = (key: keyof ImpactWallFilters, title: string, all: string, options: Array<{ value: string; label: string }>) => (
        <label className="flex min-w-0 flex-col gap-1">
            <span className={label}>{title}</span>
            <select value={value[key]} onChange={(e) => set({ [key]: e.target.value } as Partial<ImpactWallFilters>)} className={field}>
                <option value="">{all}</option>
                {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.label}
                    </option>
                ))}
                {value[key] && !options.some((opt) => opt.value === value[key]) ? <option value={value[key]}>{value[key]}</option> : null}
            </select>
        </label>
    );
    const plain = (list: string[]) => list.map((v) => ({ value: v, label: v }));
    const summaryRows: Array<[string, string]> = [
        [active ? `${s.projects} of ${cards.length}` : String(s.projects), "Verified projects"],
        [nf.format(s.hours), "Verified hours"],
        [nf.format(s.students), "Students"],
        o.universities.length > 1 ? [nf.format(s.universities.length), "Universities"] : [nf.format(s.partners), "Partner organisations"],
        [String(s.sdgs.length), "SDGs addressed"],
        ...(hasCii ? [[s.avgCii == null ? "—" : `${s.avgCii}/100`, "Average CII"] as [string, string]] : []),
    ];
    const pdfClass = "inline-flex items-center gap-2 rounded-[10px] bg-[#0e5c56] px-4 py-2 text-[11px] font-black text-white shadow-sm hover:bg-[#0a4843]";

    return (
        <section className="mt-4 rounded-[18px] border border-[#dde8e5] bg-white p-4 shadow-[0_4px_16px_rgba(20,63,59,.04)]" data-ciel-impact-filters>
            <div className="flex flex-wrap items-end gap-3">
                <label className="flex min-w-[220px] flex-1 flex-col gap-1">
                    <span className={label}>Search</span>
                    <span className="relative">
                        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7a919a]" aria-hidden />
                        <input
                            type="search"
                            value={value.q}
                            onChange={(e) => set({ q: e.target.value })}
                            placeholder="Project, student, partner, programme…"
                            className={`${field} pl-8`}
                        />
                    </span>
                </label>
                <label className="flex min-w-[150px] flex-col gap-1">
                    <span className={label}>Sort by</span>
                    <select value={value.sort} onChange={(e) => set({ sort: e.target.value as ImpactWallSort })} className={field}>
                        <option value="default">Recommended</option>
                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                        {hasCii ? <option value="cii">Highest CII</option> : null}
                        <option value="hours">Most hours</option>
                        <option value="title">Project title (A–Z)</option>
                    </select>
                </label>
                {onPdf ? (
                    <button type="button" onClick={onPdf} className={pdfClass} data-ciel-impact-pdf>
                        <Download className="h-3.5 w-3.5" aria-hidden /> Download PDF
                        {active ? " (filtered)" : ""}
                    </button>
                ) : pdfHref ? (
                    <a href={pdfHref} target="_blank" rel="noopener noreferrer" className={pdfClass} data-ciel-impact-pdf>
                        <Download className="h-3.5 w-3.5" aria-hidden /> Download PDF
                        {active ? " (filtered)" : ""}
                    </a>
                ) : null}
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {o.universities.length > 1 || value.university ? select("university", "University", "All universities", plain(o.universities)) : null}
                {o.faculties.length > 1 || value.faculty ? select("faculty", "Faculty supervisor", "All supervisors", plain(o.faculties)) : null}
                {select("programme", "Programme", "All programmes", plain(o.programmes))}
                {select("year", "Year", "All years", plain(o.years))}
                {select(
                    "from",
                    "From month",
                    "Any",
                    o.months.map((m) => ({ value: m, label: monthLabel(m) })),
                )}
                {select(
                    "to",
                    "To month",
                    "Any",
                    o.months.map((m) => ({ value: m, label: monthLabel(m) })),
                )}
                {select(
                    "sdg",
                    "SDG",
                    "All SDGs",
                    o.sdgs.map((n) => ({ value: String(n), label: `SDG ${n}` })),
                )}
                {hasCii ? select("level", "Level", "All levels", plain(o.levels)) : null}
                {hasCii
                    ? select("minCii", "CII score", "Any score", [
                          { value: "80", label: "80 and above" },
                          { value: "70", label: "70 and above" },
                          { value: "60", label: "60 and above" },
                          { value: "50", label: "50 and above" },
                      ])
                    : null}
                {select("partner", "Partner organisation", "All partners", plain(o.partners))}
                {select("studyYear", "Year of study", "All years of study", plain(o.studyYears))}
                <div className="flex items-end">
                    {active ? (
                        <button
                            type="button"
                            onClick={() => onChange({ ...EMPTY_IMPACT_WALL_FILTERS, sort: value.sort })}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-[#dde5ea] bg-white px-3 py-2 text-[11px] font-extrabold text-[#52636e] hover:border-[#0e7d74]"
                        >
                            <X className="h-3.5 w-3.5" aria-hidden /> Clear filters
                        </button>
                    ) : null}
                </div>
            </div>

            <dl
                className={`mt-4 grid grid-cols-2 gap-2 border-t border-[#eef2f1] pt-3 sm:grid-cols-3 ${hasCii ? "lg:grid-cols-6" : "lg:grid-cols-5"}`}
                data-ciel-impact-summary
            >
                {summaryRows.map(([fig, text]) => (
                    <div key={text} className="rounded-xl bg-[#f3f8f7] px-3 py-2">
                        <dt className="text-[9.5px] font-extrabold uppercase tracking-wide text-[#6b7c86]">{text}</dt>
                        <dd className="mt-0.5 text-[15px] font-black text-[#0e4d4e]">{fig}</dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}
