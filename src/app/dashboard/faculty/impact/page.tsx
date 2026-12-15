"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { authenticatedFetch } from "@/utils/api";
import MyResourceContributions from "@/components/ciel/MyResourceContributions";
import CommunityFlashCard from "@/components/ciel/community-service/CommunityFlashCard";
import CourseworkCard from "@/components/ciel/CourseworkCard";
import ThesisCard from "@/components/ciel/ThesisCard";
import ImpactWallRecordFilters from "@/components/ciel/ImpactWallRecordFilters";
import { QuickImpactFlashcard, QuickImpactViewer } from "@/components/ciel/community-service/quick-work/QuickImpactFlashcard";
import {
    CourseworkCrumb,
    CourseworkHero,
    HubBackButton,
    PathFilterBar,
    PathSectionHead,
} from "@/components/ciel/coursework/CourseworkHubChrome";
import { type CommunityAwardCard, reportRowToAwardCard } from "@/utils/communityAwardModel";
import { isFacultyApproved } from "@/utils/courseworkSectionReview";
import { isFacultyCommunityLiveCard } from "@/utils/reviewQueue";
import { isPathEntryApproved } from "@/utils/reviewQueue";
import type { QuickWorkLog } from "@/utils/quickWorkRules";
import {
    DATE_BASES,
    EMPTY_WALL_FILTERS,
    WALL_KIND_LABEL,
    WALL_TABS,
    filtersForTab,
    matchesWallFilters,
    parseWallTab,
    sortWallItems,
    wallCsv,
    wallItemFromCommunity,
    wallItemFromCoursework,
    wallItemFromFyp,
    wallItemFromQci,
    wallItemFromStartup,
    wallMetrics,
    wallTabCounts,
    wallTrend,
    type WallFilters,
    type WallItem,
    type WallKind,
    type WallSort,
    type WallTab,
} from "@/utils/facultyImpactWallFilters";
import { type MeritEntry } from "@/components/ciel/MeritModelPanel";
import { type FypMeritEntry } from "@/components/ciel/FypMeritPanel";

type VentureRow = {
    id?: string;
    ventureName?: string | null;
    ideaInfo?: { sector?: string; pitch?: string } | null;
    student?: { name?: string } | null;
};

/** A wall record plus the API row its card renders from. */
type PageItem = WallItem & { source: CommunityAwardCard | QuickWorkLog | MeritEntry | FypMeritEntry | VentureRow };

const asRecord = (row: unknown) => row as Record<string, unknown>;

/** Impact over time: one colour per pathway (Community Service teal, QCI orange). */
const KIND_COLOR: Record<WallKind, string> = {
    community: "#175c59",
    qci: "#e66b16",
    coursework: "#287db8",
    fyp: "#7a5bc4",
    startup: "#c99a14",
};
const monthLabel = (month: string) => {
    const d = new Date(`${month}-01T00:00:00Z`);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : month;
};

export default function FacultyImpactWallPage() {
    const [community, setCommunity] = useState<CommunityAwardCard[]>([]);
    const [qci, setQci] = useState<QuickWorkLog[]>([]);
    const [coursework, setCoursework] = useState<MeritEntry[]>([]);
    const [fyp, setFyp] = useState<FypMeritEntry[]>([]);
    const [ventures, setVentures] = useState<VentureRow[]>([]);
    /** Faculty reports list rows by report id: dates, academic term and co-faculty of each Community Service card. */
    const [reportMeta, setReportMeta] = useState<Map<string, Record<string, unknown>>>(() => new Map());
    const [loading, setLoading] = useState(true);
    const [tab, setTab] = useState<WallTab>("all");
    const [filters, setFilters] = useState<WallFilters>(EMPTY_WALL_FILTERS);
    const [sort, setSort] = useState<WallSort>("latest");
    const [openQci, setOpenQci] = useState<QuickWorkLog | null>(null);
    const closeQci = useCallback(() => setOpenQci(null), []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        const next = new URLSearchParams(window.location.search).get("tab");
        if (next) setTab(parseWallTab(next));
    }, []);

    useEffect(() => {
        let cancelled = false;
        const json = (path: string) =>
            authenticatedFetch(path, {}, { redirectToLogin: false })
                .then((r) => (r?.ok ? r.json() : null))
                .catch(() => null);
        Promise.all([
            json("/api/v1/faculty/community-service/award-cards"),
            json("/api/v1/faculty/reports"),
            json("/api/v1/paths/course-projects/supervised"),
            json("/api/v1/paths/fyp-thesis/supervised"),
            json("/api/v1/paths/startup-business/supervised"),
            // Quick Community Impact logs that name this faculty member; the wall shows CIEL PK-published ones.
            json("/api/v1/faculty/quick-work"),
        ])
            .then(([award, reports, courses, theses, startups, quick]) => {
                if (cancelled) return;
                const awardCards: CommunityAwardCard[] = Array.isArray(award?.data) ? award.data : [];
                const reportRows = (Array.isArray(reports?.data) ? reports.data : [])
                    .filter((item: unknown) => item && typeof item === "object")
                    .map((item: Record<string, unknown>) => ({
                        id: String(item.id || ""),
                        student_name: String(item.student_name || item.studentName || "Student"),
                        project_title: String(item.project_title || item.projectTitle || "Report"),
                        organization_name: typeof item.organization_name === "string" ? item.organization_name : undefined,
                        faculty_status: typeof item.faculty_status === "string" ? item.faculty_status : undefined,
                        status: typeof item.status === "string" ? item.status : undefined,
                        hours: Math.max(Number((item.metrics as { total_verified_hours?: number } | undefined)?.total_verified_hours) || 0, Number(item.hours) || 0),
                    }))
                    .filter((r: { id: string }) => r.id);
                const live = reportRows.filter((r: { faculty_status?: string; status?: string }) => isFacultyCommunityLiveCard(r));
                const byId = new Map<string, CommunityAwardCard>();
                for (const card of awardCards) {
                    if (isFacultyCommunityLiveCard(card) || live.some((r: { id: string }) => r.id === card.id)) {
                        byId.set(card.id, card);
                    }
                }
                for (const row of live) {
                    if (!byId.has(row.id)) byId.set(row.id, reportRowToAwardCard(row));
                }
                const meta = new Map<string, Record<string, unknown>>();
                for (const item of Array.isArray(reports?.data) ? reports.data : []) {
                    if (item && typeof item === "object" && item.id) meta.set(String(item.id), item as Record<string, unknown>);
                }
                setReportMeta(meta);
                const reviewed: QuickWorkLog[] = Array.isArray(quick?.data?.reviewed) ? quick.data.reviewed : [];
                setCommunity(Array.from(byId.values()));
                setQci(reviewed.filter((log) => log?.status === "approved"));
                setCoursework((Array.isArray(courses?.data) ? courses.data : []).filter(isFacultyApproved));
                setFyp((Array.isArray(theses?.data) ? theses.data : []).filter(isPathEntryApproved));
                setVentures((Array.isArray(startups?.data) ? startups.data : []).filter(isPathEntryApproved));
                setLoading(false);
            })
            .catch(() => {
                if (cancelled) return;
                setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const items: PageItem[] = useMemo(
        () => [
            ...community.map((source) => ({ ...wallItemFromCommunity(asRecord(source), reportMeta.get(source.id)), source })),
            ...qci.map((source) => ({ ...wallItemFromQci(asRecord(source)), source })),
            ...coursework.map((source) => ({ ...wallItemFromCoursework(asRecord(source)), source })),
            ...fyp.map((source) => ({ ...wallItemFromFyp(asRecord(source)), source })),
            ...ventures.map((source) => ({ ...wallItemFromStartup(asRecord(source)), source })),
        ],
        [community, qci, coursework, fyp, ventures, reportMeta],
    );
    const counts = useMemo(() => wallTabCounts(items, filters), [items, filters]);
    const totals = useMemo(() => wallTabCounts(items, EMPTY_WALL_FILTERS), [items]);
    const shownItems = useMemo(
        () => sortWallItems(items.filter((item) => matchesWallFilters(item, filters, tab)), sort),
        [items, filters, tab, sort],
    );
    const metrics = useMemo(() => wallMetrics(shownItems, tab), [shownItems, tab]);
    const trend = useMemo(() => wallTrend(shownItems, filters.dateBasis), [shownItems, filters.dateBasis]);
    const trendMax = Math.max(1, ...trend.rows.map((r) => r.total));
    const trendKinds = (tab === "all" ? (Object.keys(KIND_COLOR) as WallKind[]) : [tab]).filter((k) => trend.rows.some((r) => r.byKind[k]));

    const changeTab = (next: WallTab) => {
        setTab(next);
        setFilters((f) => filtersForTab(f, next));
        if (next === "qci" && sort === "cii") setSort("latest");
    };

    const exportCsv = () => {
        const blob = new Blob([`﻿${wallCsv(shownItems)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ciel-faculty-impact-wall-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const labelOf = (id: WallTab) => WALL_TABS.find((t) => t.id === id)?.label ?? id;
    const tabCounts = Object.fromEntries(WALL_TABS.map((t) => [t.label, counts[t.id]]));

    return (
        <div className="mx-auto max-w-[1240px]">
            <CourseworkCrumb role="Faculty" pathLabel="My Impact Wall" />
            <HubBackButton href="/dashboard/faculty/community-service" label="← Back to Community Service" />
            <CourseworkHero
                kicker="UNIFIED FACULTY IMPACT PORTFOLIO"
                title="My Impact Wall 🏅"
                subtitle="One faculty-level impact wall combining every verified project you supervise or approve across all four pathways, plus Quick Community Impact."
                stats={[
                    { value: String(totals.all), label: "Total Verified Records" },
                    { value: String(totals.coursework + totals.fyp), label: "Academic Records" },
                    { value: String(totals.community + totals.qci + totals.startup), label: "Service & Ventures" },
                ]}
            />

            <MyResourceContributions className="mb-5" />

            <PathSectionHead
                title="Filter verified records"
                subtitle="Filter your approved impact by pathway. The underlying flashcard remains one verified record across stakeholder dashboards."
                pill="ALL VERIFIED IMPACT"
            />
            <PathFilterBar
                filters={WALL_TABS.map((t) => t.label)}
                active={labelOf(tab)}
                counts={tabCounts}
                onChange={(label) => changeTab(WALL_TABS.find((t) => t.label === label)?.id ?? "all")}
            />
            <ImpactWallRecordFilters
                items={items}
                tab={tab}
                value={filters}
                onApply={setFilters}
                sort={sort}
                onSortChange={setSort}
                onExport={exportCsv}
                shown={shownItems.length}
                total={totals[tab]}
            />

            {loading ? null : (
                <>
                    <div className="mb-3.5 grid grid-cols-2 gap-2.5 md:grid-cols-3 xl:grid-cols-6" data-impact-wall-metrics>
                        {metrics.map((m) => (
                            <div key={m.label} className="rounded-[18px] border border-[#dce6ea] bg-white px-4 py-3 shadow-[0_10px_24px_rgba(18,48,65,.05)]">
                                <small className="block text-[11px] font-bold text-[#71828e]">{m.label}</small>
                                <b className="mt-1 block text-[22px] font-black text-[#183140]">{m.value}</b>
                                <small className="text-[10px] text-[#9aa9b1]">Filtered records</small>
                            </div>
                        ))}
                    </div>
                    <section className="mb-3.5 rounded-[18px] border border-[#dce6ea] bg-white p-4" data-impact-wall-trend>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <h3 className="text-[15px] font-black text-[#16313d]">Impact over time</h3>
                            <small className="text-[11px] text-[#71828e]">
                                Records per month by {(DATE_BASES.find((b) => b.id === filters.dateBasis)?.label ?? "date").toLowerCase()}
                            </small>
                        </div>
                        {trend.rows.length === 0 ? (
                            <p className="mt-2 text-[12px] text-[#71828e]">No dated records for these filters.</p>
                        ) : (
                            <div className="mt-3 space-y-1.5">
                                {trend.rows.map((row) => (
                                    <div key={row.month} className="grid grid-cols-[76px_1fr_28px] items-center gap-3">
                                        <small className="text-[11px] font-semibold text-[#526171]">{monthLabel(row.month)}</small>
                                        <div
                                            className="flex h-2.5 overflow-hidden rounded-full bg-[#e7edf2]"
                                            title={trendKinds.map((k) => `${WALL_KIND_LABEL[k]} ${row.byKind[k] ?? 0}`).join(" · ")}
                                        >
                                            {trendKinds.map((k) =>
                                                row.byKind[k] ? (
                                                    <i key={k} className="block h-full" style={{ width: `${(100 * (row.byKind[k] ?? 0)) / trendMax}%`, background: KIND_COLOR[k] }} />
                                                ) : null,
                                            )}
                                        </div>
                                        <b className="text-right text-[12px] text-[#183140]">{row.total}</b>
                                    </div>
                                ))}
                            </div>
                        )}
                        {trendKinds.length ? (
                            <div className="mt-3 flex flex-wrap gap-3">
                                {trendKinds.map((k) => (
                                    <span key={k} className="inline-flex items-center gap-1.5 text-[10.5px] font-bold text-[#526171]">
                                        <i className="inline-block h-2 w-2 rounded-full" style={{ background: KIND_COLOR[k] }} />
                                        {WALL_KIND_LABEL[k]}
                                    </span>
                                ))}
                            </div>
                        ) : null}
                        {trend.hidden || trend.undated ? (
                            <p className="mt-2 text-[10.5px] text-[#9aa9b1]">
                                {trend.hidden ? `Showing the latest ${trend.rows.length} months. ` : ""}
                                {trend.undated ? `${trend.undated} record${trend.undated === 1 ? " has" : "s have"} no date on this basis.` : ""}
                            </p>
                        ) : null}
                    </section>
                </>
            )}

            {loading ? (
                <p className="mt-4 text-sm text-[#71828e]">Loading verified records…</p>
            ) : shownItems.length === 0 ? (
                <p className="rounded-[20px] border border-[#dce6ea] bg-white px-5 py-10 text-sm text-[#71828e]">
                    {totals[tab] === 0
                        ? tab === "qci"
                            ? "Quick Community Impact records appear here after you verify them and CIEL PK publishes them."
                            : "Approved records appear here after you sign them off in each path."
                        : "No verified record matches these filters."}
                </p>
            ) : (
                <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
                    {shownItems.map((item) => {
                        if (item.kind === "community") {
                            const card = item.source as CommunityAwardCard;
                            return (
                                <CommunityFlashCard
                                    key={item.key}
                                    card={card}
                                    href={`/dashboard/faculty/reports/${card.id}`}
                                    viewer="faculty"
                                    packageHrefs={{
                                        detailedPdf: `/dashboard/faculty/reports/${card.id}?view=dossier&doc=report`,
                                        combinedPdf: `/dashboard/faculty/reports/${card.id}?view=dossier`,
                                        verify: card.impact_verify_url || undefined,
                                    }}
                                />
                            );
                        }
                        if (item.kind === "qci") {
                            const log = item.source as QuickWorkLog;
                            return (
                                <div key={item.key} className="flex min-w-0 flex-col">
                                    <div className="flex flex-1 flex-col">
                                        <QuickImpactFlashcard log={log} compact />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setOpenQci(log)}
                                        className="mt-2.5 self-start rounded-[10px] bg-[#287db8] px-3 py-2 text-[11px] font-bold text-white hover:bg-[#1f6ca3]"
                                    >
                                        View Quick Impact Flashcard
                                    </button>
                                </div>
                            );
                        }
                        if (item.kind === "coursework") {
                            const entry = item.source as MeritEntry;
                            return <CourseworkCard key={item.key} entry={entry} studentName={entry.student?.name} hideScore={false} flashcardViewer="faculty" />;
                        }
                        if (item.kind === "fyp") {
                            const entry = item.source as FypMeritEntry;
                            return <ThesisCard key={item.key} entry={entry} studentName={entry.student?.name} />;
                        }
                        const entry = item.source as VentureRow;
                        return (
                            <article
                                key={item.key}
                                className="rounded-[20px] border border-[#dce6ea] bg-white p-[17px] shadow-[0_10px_24px_rgba(18,48,65,.05)]"
                            >
                                <div className="flex items-start justify-between gap-3">
                                    <span className="text-[9px] font-black uppercase text-[#71828e]">Startup / Business</span>
                                    <span className="rounded-full bg-[#e8f8f1] px-2 py-1 text-[9px] font-black text-[#0a7f5a]">✓ Verified</span>
                                </div>
                                <h4 className="mt-3 text-[15px] font-semibold text-[#183140]">{entry.ventureName || "Untitled venture"}</h4>
                                <p className="mt-1.5 text-[11px] leading-relaxed text-[#71828e]">
                                    {entry.ideaInfo?.pitch || entry.student?.name || "Verified student venture."}
                                </p>
                                <div className="mt-3 flex flex-wrap gap-1.5">
                                    {entry.ideaInfo?.sector ? (
                                        <span className="rounded-full border border-[#e4eaee] bg-[#f3f6f8] px-2 py-1 text-[9px]">{entry.ideaInfo.sector}</span>
                                    ) : null}
                                    <span className="rounded-full border border-[#e4eaee] bg-[#f3f6f8] px-2 py-1 text-[9px]">
                                        {entry.student?.name || "Student"}
                                    </span>
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}
            {openQci ? <QuickImpactViewer log={openQci} onClose={closeQci} /> : null}

            <div className="mt-4 rounded-[15px] border border-[#d5eee8] bg-[#eef8f6] px-4 py-3.5 text-[11px] text-[#4b6f68]">
                Projects appear here once you approve them and they&apos;re verified. Quick Community Impact appears after you verify it
                and CIEL PK publishes it. The same card also shows on the student&apos;s and university&apos;s impact walls.
            </div>
        </div>
    );
}
