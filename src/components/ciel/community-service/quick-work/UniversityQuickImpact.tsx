"use client";

import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { recordIdLabel } from "@/utils/recordId";
import {
    EMPTY_UNI_QCI_FILTERS,
    QCI_KIND_LABEL,
    UNI_QCI_ENDPOINT,
    hoursLabel,
    matchesUniversityQci,
    universityQciCsv,
    type UniversityQciData,
    type UniversityQciFilters,
} from "@/utils/universityQuickImpact";
import { sdgLinkProps } from "@/components/ciel/sdg/SdgBadge";

const inputCls = "h-9 rounded-lg border border-slate-200 bg-white px-3 text-[13px] text-slate-800 outline-none focus:border-[#0e7d74]";

/**
 * University → Quick Community Impact: the institution's own students' approved quick-impact records
 * (team logs and QCI open events). Approved after CIEL PK's final decision only; counts only, never
 * students' names, contacts or individual evidence.
 */
export default function UniversityQuickImpact() {
    const [data, setData] = useState<UniversityQciData | null>(null);
    const [failed, setFailed] = useState(false);
    const [filters, setFilters] = useState<UniversityQciFilters>(EMPTY_UNI_QCI_FILTERS);

    useEffect(() => {
        let cancelled = false;
        (async () => {
            try {
                const res = await authenticatedFetch(UNI_QCI_ENDPOINT, {}, { redirectToLogin: false });
                const body = res?.ok ? await res.json().catch(() => null) : null;
                if (cancelled) return;
                if (body?.success && body.data) setData(body.data as UniversityQciData);
                else setFailed(true);
            } catch {
                if (!cancelled) setFailed(true);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const rows = useMemo(() => (data?.records ?? []).filter((r) => matchesUniversityQci(r, filters)), [data, filters]);
    const departments = useMemo(() => [...new Set((data?.records ?? []).map((r) => r.department))].sort((a, b) => a.localeCompare(b)), [data]);
    const filtered = filters.search || filters.kind || filters.department;

    const exportCsv = () => {
        if (!rows.length) return toast.error("No records to export.");
        const blob = new Blob([`﻿${universityQciCsv(rows)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(data?.university || "university").replace(/[^\w-]+/g, "_")}_quick_community_impact.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success("Institutional package exported.");
    };

    if (failed) {
        return <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-[13px] text-amber-900">Quick Community Impact records could not be loaded. Refresh to try again.</p>;
    }
    if (!data) return <p className="mt-4 text-sm text-slate-500">Loading…</p>;

    const t = data.totals;
    const stats: [string, string][] = [
        [String(t.records), "Approved records"],
        [String(t.openEvents), "Open events"],
        [String(t.students), "Verified participants"],
        [hoursLabel(t.hours), "Verified person-hours"],
        [String(t.sdgs), "SDG alignments"],
        [String(t.peopleReached), "People reached"],
    ];

    return (
        <div className="mt-4 space-y-4" data-testid="uni-qci">
            <section className="rounded-2xl bg-gradient-to-br from-[#28307a] to-[#4b5bd6] px-5 py-5 text-white">
                <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">Quick Community Impact · University</p>
                <h2 className="mt-1 text-xl font-extrabold">University impact dashboard</h2>
                <p className="mt-1 max-w-3xl text-[13px] text-white/85">
                    Approved records only: they appear here after CIEL PK’s final approval. Counts only: students’ names, contacts and individual evidence stay restricted.
                </p>
            </section>

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
                {stats.map(([value, label]) => (
                    <div key={label} className="rounded-2xl border border-slate-200 bg-white px-4 py-3">
                        <b className="block text-2xl font-extrabold text-[#155a8b]">{value}</b>
                        <small className="text-[12px] font-semibold text-slate-500">{label}</small>
                    </div>
                ))}
            </div>

            {!t.records ? (
                <section className="rounded-2xl border border-slate-200 bg-white px-5 py-6">
                    <h3 className="text-base font-extrabold text-[#155a8b]">No approved Quick Community Impact yet</h3>
                    <p className="mt-1 text-[13px] text-slate-600">University analytics update only after CIEL PK final approval of a team log or an open event led by your students.</p>
                </section>
            ) : (
                <>
                    <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
                            <h3 className="text-sm font-extrabold text-[#155a8b]">By department</h3>
                            <table className="mt-2 w-full text-[13px]">
                                <thead>
                                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                                        <th className="py-1.5 font-bold">Department</th>
                                        <th className="py-1.5 text-right font-bold">Records</th>
                                        <th className="py-1.5 text-right font-bold">Students</th>
                                        <th className="py-1.5 text-right font-bold">Person-hours</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {data.departments.map((d) => (
                                        <tr key={d.department} className="border-t border-slate-100">
                                            <td className="py-1.5 text-slate-800">{d.department}</td>
                                            <td className="py-1.5 text-right">{d.records}</td>
                                            <td className="py-1.5 text-right">{d.students}</td>
                                            <td className="py-1.5 text-right font-semibold">{hoursLabel(d.hours)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </section>
                        <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
                            <h3 className="text-sm font-extrabold text-[#155a8b]">SDG alignment</h3>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {data.sdgs.map((s) => (
                                    <span key={s.n} {...sdgLinkProps(Number(s.n))} className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-bold text-white hover:brightness-110" style={{ background: s.color }}>
                                        SDG {s.n} · {s.name}
                                        <span className="rounded-full bg-white/25 px-1.5">{s.records}</span>
                                    </span>
                                ))}
                            </div>
                        </section>
                    </div>

                    <section className="rounded-2xl border border-slate-200 bg-white px-5 py-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-sm font-extrabold text-[#155a8b]">Approved records</h3>
                            <button type="button" onClick={exportCsv} className="rounded-lg bg-[#0e7d74] px-3 py-2 text-[12px] font-bold text-white hover:bg-[#0b6a62]">
                                Export institutional package (CSV)
                            </button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2">
                            <input className={`${inputCls} w-64`} placeholder="Search title, record ID, venue, partner" value={filters.search} onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))} aria-label="Search records" />
                            <select className={inputCls} value={filters.kind} onChange={(e) => setFilters((f) => ({ ...f, kind: e.target.value as UniversityQciFilters["kind"] }))} aria-label="Type">
                                <option value="">All types</option>
                                <option value="open_event">Open events</option>
                                <option value="team_log">Team logs</option>
                            </select>
                            <select className={inputCls} value={filters.department} onChange={(e) => setFilters((f) => ({ ...f, department: e.target.value }))} aria-label="Department">
                                <option value="">All departments</option>
                                {departments.map((d) => (
                                    <option key={d} value={d}>
                                        {d}
                                    </option>
                                ))}
                            </select>
                            <span className="text-[12px] text-slate-500">
                                Showing {rows.length} of {data.records.length}
                            </span>
                            {filtered ? (
                                <button type="button" className="text-[12px] font-semibold text-[#0e7d74] underline" onClick={() => setFilters(EMPTY_UNI_QCI_FILTERS)}>
                                    Clear filters
                                </button>
                            ) : null}
                        </div>
                        <div className="mt-3 overflow-x-auto">
                            <table className="w-full min-w-[760px] text-[13px]">
                                <thead>
                                    <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500">
                                        <th className="py-2 font-bold">Record</th>
                                        <th className="py-2 font-bold">Type</th>
                                        <th className="py-2 font-bold">Date</th>
                                        <th className="py-2 font-bold">Department</th>
                                        <th className="py-2 text-right font-bold">Students</th>
                                        <th className="py-2 text-right font-bold">Person-hours</th>
                                        <th className="py-2 font-bold">SDGs</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {rows.map((r) => (
                                        <tr key={r.id} className="border-t border-slate-100 align-top">
                                            <td className="py-2">
                                                <b className="block text-slate-900">{r.title}</b>
                                                <small className="text-slate-500">{[r.publicId ? recordIdLabel(r.publicId) : "", r.activityType, r.venue].filter(Boolean).join(" · ")}</small>
                                            </td>
                                            <td className="py-2">{QCI_KIND_LABEL[r.kind]}</td>
                                            <td className="py-2 whitespace-nowrap">{r.date}</td>
                                            <td className="py-2">{r.department}</td>
                                            <td className="py-2 text-right">{r.students}</td>
                                            <td className="py-2 text-right font-semibold">{hoursLabel(r.hours)}</td>
                                            <td className="py-2">
                                                <div className="flex flex-wrap gap-1">
                                                    {r.sdgs.map((s) => (
                                                        <span key={s.n} className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white" style={{ background: s.color }} title={s.name}>
                                                            {s.n}
                                                        </span>
                                                    ))}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {!rows.length ? (
                                        <tr>
                                            <td colSpan={7} className="py-4 text-center text-slate-500">
                                                No records match these filters.
                                            </td>
                                        </tr>
                                    ) : null}
                                </tbody>
                            </table>
                        </div>
                        {data.truncated ? <p className="mt-2 text-[12px] text-slate-500">Showing the {data.records.length} most recent records; the totals above cover these.</p> : null}
                    </section>
                </>
            )}
        </div>
    );
}
