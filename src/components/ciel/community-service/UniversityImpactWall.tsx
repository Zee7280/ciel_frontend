"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { UNI_QCI_ENDPOINT } from "@/utils/universityQuickImpact";
import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import { MY_CONTRIBUTIONS_API, type MyContributionItem } from "@/components/ciel/MyResourceContributions";
import { fieldClass, ghostBtn, labelClass, primaryActionClass } from "@/components/ciel/community-service/StudentImpactWallParts";
import {
    UniFiltersModal,
    UniMetrics,
    UniNotificationsModal,
    UniPrintLayer,
    UniQciModal,
    UniRecordCard,
    UniSciModal,
    UniTabs,
    type UniPackageLinks,
} from "@/components/ciel/community-service/UniversityImpactWallParts";
import { ResourceCardModal } from "@/components/ciel/community-service/ResourceImpactCard";
import SdgContributionPanel from "@/components/ciel/sdg/SdgContributionPanel";
import { sdgContribution } from "@/utils/sdgContribution";
import {
    EMPTY_UNI_FILTERS,
    UNI_KIND_SHORT,
    filterUniRecords,
    sortUniRecords,
    uniActiveAdvanced,
    uniContributionRecord,
    uniDepartments,
    uniFilterOptions,
    uniImpactCsv,
    uniImpactMetrics,
    uniQciRecord,
    uniReportDetail,
    uniResourceCardData,
    uniResourceRecords,
    uniSciRecord,
    uniTabCounts,
    uniYears,
    unseenUniKeys,
    uniWallCopy,
    type UniImpactFilters,
    type UniImpactRecord,
    type UniImpactSort,
    type UniImpactTab,
    type UniReportDetail,
    type UniWallViewer,
} from "@/utils/universityImpactWall";

const CS_BASE = "/dashboard/partner/community-service";
/** NGO / partner side: the approved QCI activities that name the organisation as host or partner. */
export const NGO_QCI_ENDPOINT = "/api/v1/partner/quick-impact";
const SEEN_PREFIX: Record<UniWallViewer, string> = {
    university: "ciel.universityImpactWall.seen.",
    ngo: "ciel.ngoImpactWall.seen.",
};
/** Report details read for Section 5 resources: newest projects first, a few at a time. */
const DETAIL_CAP = 120;
const DETAIL_CONCURRENCY = 6;

type LoadState = "loading" | "ok" | "failed";
type Loose = Record<string, unknown>;
type OpenRecord = { key: string };

export function readSeen(storageKey: string): string[] | null {
    try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw == null) return null;
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : null;
    } catch {
        return null;
    }
}

export function writeSeen(storageKey: string, keys: string[]) {
    try {
        window.localStorage.setItem(storageKey, JSON.stringify(keys));
    } catch {
        /* private mode: markers simply reset */
    }
}

const cardDay = (c: CommunityAwardCard) => String((c as unknown as Loose).submitted_at || c.month || "");

export async function runPool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
    let next = 0;
    const worker = async () => {
        while (next < items.length) await fn(items[next++]);
    };
    await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}

export function universityPackageLinks(reportId: string, verify?: string | null): UniPackageLinks {
    const base = `/dashboard/partner/verify/${encodeURIComponent(reportId)}?package=1`;
    return { package: base, report: `${base}&doc=report`, evidence: `${base}&doc=evidence`, verify: verify || "" };
}

const EMPTY_TEXT: Record<UniWallViewer, Record<UniImpactTab, string>> = {
    university: {
        overview: "Only verified records appear here. When CIEL PK publishes a report or approves a Quick Community Impact activity of your students, it lands here.",
        sci: "When CIEL PK publishes a Community Service report of your students, its impact package appears here.",
        qci: "Quick Community Impact activities of your students appear here after CIEL PK approval.",
        resources: "Resources listed in Section 5 of your students' published reports (institution, student team and outside contributors) appear here.",
    },
    ngo: {
        overview: "Only verified records appear here. When CIEL PK publishes a report on one of your projects or approves a Quick Community Impact activity that names your organization, it lands here.",
        sci: "When CIEL PK publishes a student's Community Service report on one of your projects, its impact package appears here.",
        qci: "Quick Community Impact activities that name your organization as host or partner appear here after CIEL PK approval.",
        resources: "Resources listed in Section 5 of the published reports on your projects (your organization's, the student teams' and outside contributors') and your own acknowledged contributions appear here.",
    },
};

const HERO: Record<UniWallViewer, { kicker: string; text: string }> = {
    university: { kicker: "Institutional impact", text: "Verified projects, quick activities and resources deployed across your university." },
    ngo: { kicker: "Partner impact", text: "Verified projects, quick activities and resources deployed with your organization." },
};

type WallProps = {
    orgName: string;
    cards: CommunityAwardCard[];
    cardsLoading: boolean;
};

/**
 * University · Community Service · My Impact Wall: every verified record of the institution's students
 * — published SCI packages (award cards), approved QCI activities (counts only) and the resources each
 * published report deployed (its Section 5) — with tab analytics, filters, CSV, print and NEW markers.
 */
export default function UniversityImpactWall(props: WallProps) {
    return <OrgImpactWall viewer="university" {...props} />;
}

/**
 * The My Impact Wall of a university or an NGO / partner. The NGO's records are the reports and QCI
 * activities linked to it (students of any university, grouped by university), and its "own" resources
 * are the Section 5 lines that name it or its account email.
 */
export function OrgImpactWall({ viewer: wallViewer, orgName, cards, cardsLoading }: WallProps & { viewer: UniWallViewer }) {
    const copy = useMemo(() => uniWallCopy(wallViewer), [wallViewer]);
    const [qciRows, setQciRows] = useState<Loose[]>([]);
    const [qciDistinct, setQciDistinct] = useState<number | null>(null);
    const [qciState, setQciState] = useState<LoadState>("loading");
    const [contributions, setContributions] = useState<MyContributionItem[]>([]);
    const [ackState, setAckState] = useState<LoadState>("loading");
    const [details, setDetails] = useState<Map<string, UniReportDetail>>(() => new Map());
    const [detailState, setDetailState] = useState<LoadState>("loading");
    const detailFetched = useRef(new Set<string>());
    const [viewer, setViewer] = useState<{ key: string; email: string } | null>(null);
    const [tab, setTab] = useState<UniImpactTab>("overview");
    const [filters, setFilters] = useState<UniImpactFilters>(EMPTY_UNI_FILTERS);
    const [sort, setSort] = useState<UniImpactSort>("recent");
    const [modal, setModal] = useState<null | "filters" | "notifications">(null);
    const [open, setOpen] = useState<OpenRecord | null>(null);
    /** Keys seen on earlier visits; undefined until read, null when there is no list yet. */
    const [seen, setSeen] = useState<string[] | null | undefined>(undefined);
    const [highlight, setHighlight] = useState<string | null>(null);
    const [printing, setPrinting] = useState(false);
    const metricsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const user = readStoredCurrentUser();
        const id = typeof user?.id === "string" ? user.id : "";
        const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
        const wall = new URLSearchParams(window.location.search).get("wall");
        void Promise.resolve().then(() => {
            setViewer({ key: SEEN_PREFIX[wallViewer] + (id || email || wallViewer), email });
            if (wall === "sci" || wall === "qci" || wall === "resources") setTab(wall);
        });
    }, [wallViewer]);

    useEffect(() => {
        let cancelled = false;
        authenticatedFetch(wallViewer === "ngo" ? NGO_QCI_ENDPOINT : UNI_QCI_ENDPOINT, {}, { redirectToLogin: false })
            .then(async (res) => {
                if (!res || !res.ok) throw new Error("qci unavailable");
                const body = (await res.json()) as { data?: Loose[] | { records?: Loose[]; totals?: { students?: number } } };
                if (cancelled) return;
                const data = body.data;
                // The partner feed is a plain list with no distinct student count.
                if (Array.isArray(data)) {
                    setQciRows(data);
                    setQciDistinct(null);
                } else {
                    setQciRows(Array.isArray(data?.records) ? data.records : []);
                    setQciDistinct(typeof data?.totals?.students === "number" ? data.totals.students : null);
                }
                setQciState("ok");
            })
            .catch(() => !cancelled && setQciState("failed"));
        authenticatedFetch(MY_CONTRIBUTIONS_API, {}, { redirectToLogin: false })
            .then(async (res) => {
                if (!res || !res.ok) throw new Error("contributions unavailable");
                const body = (await res.json()) as { items?: MyContributionItem[] };
                if (cancelled) return;
                setContributions((body.items || []).filter((i) => i && i.id));
                setAckState("ok");
            })
            .catch(() => !cancelled && setAckState("failed"));
        return () => {
            cancelled = true;
        };
    }, [wallViewer]);

    // Award cards carry no Section 5: each published report's detail (the package page's own call)
    // supplies its resources, team and approval date. Newest first, a few at a time; a failure is
    // retried when the deck changes.
    useEffect(() => {
        if (cardsLoading) return;
        const todo = [...cards]
            .sort((a, b) => cardDay(b).localeCompare(cardDay(a)))
            .filter((c) => c.id && !detailFetched.current.has(c.id))
            .slice(0, Math.max(0, DETAIL_CAP - detailFetched.current.size));
        if (!todo.length) {
            void Promise.resolve().then(() => setDetailState((s) => (s === "loading" ? "ok" : s)));
            return;
        }
        todo.forEach((c) => detailFetched.current.add(c.id));
        let failed = false;
        const found = new Map<string, UniReportDetail>();
        void runPool(todo, DETAIL_CONCURRENCY, async (c) => {
            try {
                const res = await authenticatedFetch(`/api/v1/partner/reports/${encodeURIComponent(c.id)}`, {}, { redirectToLogin: false });
                if (!res || !res.ok) throw new Error("report unavailable");
                const detail = uniReportDetail(await res.json());
                if (detail) found.set(c.id, detail);
            } catch {
                failed = true;
                detailFetched.current.delete(c.id);
            }
        }).then(() => {
            if (found.size) {
                setDetails((prev) => {
                    const next = new Map(prev);
                    found.forEach((v, k) => next.set(k, v));
                    return next;
                });
            }
            setDetailState(failed ? "failed" : "ok");
        });
    }, [cards, cardsLoading]);

    const cardById = useMemo(() => new Map(cards.map((c) => [String(c.id), c])), [cards]);

    const records = useMemo<UniImpactRecord[]>(() => {
        const sci = cards.map((c) => uniSciRecord(c as unknown as Loose, details.get(String(c.id)), wallViewer));
        const onWall = new Set(sci.map((r) => r.reportId));
        const resources = sci.flatMap((s) => {
            const d = details.get(s.reportId);
            return d
                ? uniResourceRecords(s, d.resources, {
                      university: orgName,
                      accountEmail: viewer?.email,
                      teamNames: d.teamNames,
                      viewer: wallViewer,
                      community: d.community,
                  })
                : [];
        });
        // The viewer's own acknowledged contributions on projects outside this wall (on its projects
        // the report's Section 5 already lists them).
        const acks = contributions
            .filter((c) => !(c.card?.id && onWall.has(String(c.card.id))))
            .map((c) => uniContributionRecord(c as unknown as Loose, orgName, wallViewer));
        return [...sci, ...qciRows.map((q) => uniQciRecord(q, wallViewer)), ...resources, ...acks];
    }, [cards, details, contributions, qciRows, orgName, viewer, wallViewer]);
    const recordByKey = useMemo(() => new Map(records.map((r) => [r.key, r])), [records]);

    const loading = cardsLoading || qciState === "loading" || ackState === "loading" || detailState === "loading";
    const allOk = !cardsLoading && qciState === "ok" && ackState === "ok" && detailState === "ok";

    const markRead = useCallback(
        (keys: string[]) => {
            if (!viewer) return;
            setSeen((prev) => {
                if (!prev) return prev;
                const next = [...new Set([...prev, ...keys])];
                writeSeen(viewer.key, next);
                return next;
            });
        },
        [viewer],
    );

    const changeTab = useCallback((next: UniImpactTab) => {
        setTab(next);
        setFilters(EMPTY_UNI_FILTERS);
        setSort("recent");
    }, []);

    const goToRecord = useCallback(
        (r: UniImpactRecord) => {
            setModal(null);
            setOpen(null);
            changeTab(r.kind);
            markRead([r.key]);
            setHighlight(r.key);
            window.setTimeout(() => document.getElementById(`uni-impact-${r.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
            window.setTimeout(() => setHighlight((h) => (h === r.key ? null : h)), 2600);
        },
        [changeTab, markRead],
    );

    // NEW markers against the keys seen on earlier visits. The first visit stores everything as seen
    // (only when every source loaded, so a failed source is not reported as "new" later).
    useEffect(() => {
        if (loading || !viewer || seen !== undefined) return;
        const stored = readSeen(viewer.key);
        const keys = records.map((r) => r.key);
        void Promise.resolve().then(() => {
            if (stored === null) {
                if (allOk) writeSeen(viewer.key, keys);
                setSeen(allOk ? keys : null);
                return;
            }
            setSeen(stored);
            const fresh = unseenUniKeys(records, stored);
            if (!fresh.length) return;
            const first = records.find((r) => r.key === fresh[0]);
            toast(
                fresh.length === 1 && first
                    ? `New ${first.kind === "resources" ? "resource contribution" : `${first.kind.toUpperCase()} impact package`} received`
                    : `${fresh.length} new verified records received`,
                {
                    description: fresh.length === 1 && first ? `${first.title} · ${first.department}. Verified and added to the Impact Wall.` : "Verified since your last visit.",
                    action: { label: "View", onClick: () => (fresh.length === 1 && first ? goToRecord(first) : setModal("notifications")) },
                },
            );
        });
    }, [loading, viewer, seen, records, allOk, goToRecord]);

    const unseen = useMemo(() => new Set(seen ? unseenUniKeys(records, seen) : []), [records, seen]);
    const base = useMemo(() => filterUniRecords(records, tab, filters), [records, tab, filters]);
    // Every filter but the goal itself, so picking a goal never makes the other goals look empty.
    const sdgPanel = useMemo(() => sdgContribution(filterUniRecords(records, tab, { ...filters, sdg: "" })), [records, tab, filters]);
    const visible = useMemo(() => sortUniRecords(base, sort), [base, sort]);
    const qciTotal = useMemo(() => records.filter((r) => r.kind === "qci").length, [records]);
    const metrics = useMemo(
        () => uniImpactMetrics(base, tab, { records: qciTotal, distinctStudents: qciDistinct }, wallViewer),
        [base, tab, qciTotal, qciDistinct, wallViewer],
    );
    const counts = useMemo(() => uniTabCounts(records), [records]);
    const newCounts = useMemo(() => uniTabCounts(records.filter((r) => unseen.has(r.key))), [records, unseen]);
    const departments = useMemo(() => uniDepartments(records, tab), [records, tab]);
    const years = useMemo(() => uniYears(records, tab), [records, tab]);
    const options = useMemo(() => uniFilterOptions(records, tab, wallViewer), [records, tab, wallViewer]);
    const chips = uniActiveAdvanced(filters, tab, wallViewer);
    const anyFilter = Object.values(filters).some(Boolean);
    const unseenRecords = useMemo(() => sortUniRecords(records.filter((r) => unseen.has(r.key)), "recent"), [records, unseen]);
    const tabCount = counts[tab];
    const capped = cards.length > DETAIL_CAP;
    const failed = [
        qciState === "failed" ? "Quick Community Impact" : "",
        detailState === "failed" ? "some report resources" : "",
        ackState === "failed" ? "your own contributions" : "",
    ].filter(Boolean);

    const setFilter = (key: keyof UniImpactFilters) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [key]: e.target.value }));

    const openRecord = (r: UniImpactRecord) => {
        markRead([r.key]);
        setOpen({ key: r.key });
    };

    const linkedTarget = (r: UniImpactRecord) => (r.resource?.linkedKey ? recordByKey.get(r.resource.linkedKey) : undefined);

    const exportCsv = () => {
        const blob = new Blob([uniImpactCsv(visible, wallViewer)], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `${(orgName || wallViewer).replace(/\s+/g, "_")}-impact-${tab}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const actionsFor = (r: UniImpactRecord) => {
        const primaryCls = primaryActionClass(r.kind);
        if (r.kind === "sci") {
            return {
                primary: (
                    <button type="button" className={primaryCls} onClick={() => openRecord(r)}>
                        View package →
                    </button>
                ),
                secondary: (
                    <Link href={universityPackageLinks(r.reportId).report} className={ghostBtn} onClick={() => markRead([r.key])}>
                        Report
                    </Link>
                ),
            };
        }
        if (r.kind === "qci") {
            return {
                primary: (
                    <button type="button" className={primaryCls} onClick={() => openRecord(r)}>
                        View activity →
                    </button>
                ),
                // Only the university has a QCI dashboard.
                secondary:
                    wallViewer === "university" ? (
                        <Link href={`${CS_BASE}?view=qci`} className={ghostBtn}>
                            QCI dashboard
                        </Link>
                    ) : null,
            };
        }
        return {
            primary: (
                <button type="button" className={primaryCls} onClick={() => openRecord(r)}>
                    View contribution →
                </button>
            ),
            secondary: null,
        };
    };

    const openRec = open ? recordByKey.get(open.key) : undefined;
    const openResourceCard = openRec?.kind === "resources" ? uniResourceCardData(openRec, wallViewer) : null;
    const heading = tab === "resources" ? "Verified resource records" : "Published impact packages";
    const filtersLine = [
        copy.tabs.find((t) => t.id === tab)?.label,
        filters.department,
        filters.year,
        filters.q ? `“${filters.q}”` : "",
        ...chips.map((c) => `${c.label}: ${c.value}`),
    ]
        .filter(Boolean)
        .join(" · ");
    const donePrinting = useCallback(() => setPrinting(false), []);

    return (
        <div className="mt-4 text-[#16383e]" data-ciel-impact-wall={wallViewer}>
            <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" className={ghostBtn} onClick={() => setModal("notifications")} aria-label={`Notifications, ${unseen.size} new`}>
                    Notifications <span className="ml-1 rounded-full bg-[#e7efef] px-2 py-0.5 text-[11px] text-[#28504e]">{unseen.size}</span>
                </button>
            </div>

            <section className="my-5 rounded-[18px] bg-[linear-gradient(110deg,#104d4e,#168d79)] p-[18px] text-white sm:p-[25px]">
                <small className="text-[12px] uppercase tracking-wide text-[#bce8dd]">
                    {orgName || (wallViewer === "ngo" ? "Your organization" : "University")} · {HERO[wallViewer].kicker}
                </small>
                <h2 className="mt-1 text-[30px] font-semibold leading-tight sm:text-[34px]">My Impact Wall</h2>
                <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-[#d0eee7]">{HERO[wallViewer].text}</p>
                <div className="mt-3 flex flex-wrap gap-2.5">
                    <button
                        type="button"
                        onClick={() => metricsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                        className="rounded-[9px] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#105c55] hover:shadow-[0_2px_8px_#143b4020]"
                    >
                        View filtered analytics ↓
                    </button>
                    <button
                        type="button"
                        onClick={() => setPrinting(true)}
                        disabled={!visible.length}
                        className="rounded-[9px] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#105c55] hover:shadow-[0_2px_8px_#143b4020] disabled:opacity-60"
                    >
                        Print / Save PDF
                    </button>
                </div>
            </section>

            <UniTabs tab={tab} counts={counts} newCounts={newCounts} onChange={changeTab} copy={copy} />

            <div ref={metricsRef} className="mb-3 flex scroll-mt-24 flex-wrap items-end justify-between gap-2">
                <h2 className="text-[24px] font-semibold leading-tight sm:text-[27px]">Quick analytics</h2>
                <small className="text-[12px] text-[#657b81]">Updates with applied filters · verified records only</small>
            </div>
            <UniMetrics metrics={metrics} />
            <SdgContributionPanel
                data={sdgPanel}
                title={wallViewer === "ngo" ? "SDG contribution of our partnered work" : "SDG contribution of our students' work"}
                lead={`Verified records connected to ${copy.audience} on each UN Sustainable Development Goal, for the tab and filters you have chosen.`}
                kindLabels={UNI_KIND_SHORT}
                pickedGoal={filters.sdg ? Number(filters.sdg) : null}
                onPick={(goal) => setFilters((f) => ({ ...f, sdg: f.sdg === String(goal) ? "" : String(goal) }))}
            />

            <section className="my-[18px] rounded-[15px] border border-[#dce7e7] bg-white p-5" aria-labelledby="uniImpactFind">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <h2 id="uniImpactFind" className="text-[22px] font-semibold leading-tight sm:text-[27px]">
                        Find verified impact packages
                    </h2>
                    <button type="button" className={ghostBtn} onClick={() => setModal("filters")}>
                        Advanced filters ▾{chips.length ? ` (${chips.length})` : ""}
                    </button>
                </div>
                <div className="mt-3 grid grid-cols-2 items-end gap-2.5 lg:grid-cols-[2fr_1fr_1fr_auto]">
                    <div className="col-span-2 lg:col-span-1">
                        <label className={labelClass} htmlFor="uni-impact-search">
                            Search
                        </label>
                        <input
                            id="uni-impact-search"
                            type="search"
                            className={fieldClass}
                            placeholder="Project, package ID, student, faculty or partner"
                            value={filters.q}
                            onChange={setFilter("q")}
                        />
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="uni-impact-dept">
                            {copy.group}
                        </label>
                        <select id="uni-impact-dept" className={fieldClass} value={filters.department} onChange={setFilter("department")}>
                            <option value="">All</option>
                            {departments.map((d) => (
                                <option key={d} value={d}>
                                    {d}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="uni-impact-year">
                            Year
                        </label>
                        <select id="uni-impact-year" className={fieldClass} value={filters.year} onChange={setFilter("year")}>
                            <option value="">All years</option>
                            {years.map((y) => (
                                <option key={y} value={y}>
                                    {y}
                                </option>
                            ))}
                        </select>
                    </div>
                    <button type="button" className={`${ghostBtn} col-span-2 lg:col-span-1`} onClick={() => setFilters(EMPTY_UNI_FILTERS)} disabled={!anyFilter}>
                        Clear filters
                    </button>
                </div>
                {chips.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {chips.map((c) => (
                            <button
                                key={c.key}
                                type="button"
                                className={ghostBtn}
                                onClick={() => setFilters((f) => ({ ...f, [c.key]: "" }))}
                                aria-label={`Remove filter ${c.label}: ${c.value}`}
                            >
                                {c.label}: {c.value} ×
                            </button>
                        ))}
                    </div>
                ) : null}
            </section>

            <div className="flex flex-wrap items-end justify-between gap-2.5">
                <div>
                    <h2 className="text-[24px] font-semibold leading-tight sm:text-[27px]">{heading}</h2>
                    <small className="text-[12px] text-[#657b81]">
                        Showing {visible.length} of {tabCount} {tabCount === 1 ? "record" : "records"}
                    </small>
                </div>
                <div className="flex flex-wrap gap-2.5">
                    <select aria-label="Sort" className={fieldClass.replace("w-full", "w-auto")} value={sort} onChange={(e) => setSort(e.target.value as UniImpactSort)}>
                        <option value="recent">Most recent</option>
                        <option value="old">Oldest</option>
                        {tab === "overview" || tab === "sci" ? <option value="cii">Highest SCI CII</option> : null}
                        {tab !== "resources" ? <option value="hours">Verified hours</option> : null}
                        {tab === "overview" || tab === "resources" ? <option value="value">Resource value</option> : null}
                    </select>
                    <button type="button" className={ghostBtn} onClick={exportCsv} disabled={!visible.length}>
                        Export CSV
                    </button>
                </div>
            </div>

            {tab === "resources" ? (
                <div className="my-3 rounded-[10px] border border-[#f1dbb4] bg-[#fff7e8] p-3 text-[13px] leading-relaxed text-[#78531d]">
                    Resources come from Section 5 of each CIEL PK-published report: {wallViewer === "ngo" ? "your organization" : "the institution"}&apos;s
                    own, the student teams&apos; and outside contributors&apos;. They do not add hours or CII. In-kind values are the contributors&apos; own estimates; unvalued items are
                    counted separately.{capped ? ` Shown for the ${DETAIL_CAP} most recent projects.` : ""}
                </div>
            ) : null}
            {failed.length ? <p className="mt-3 text-[12px] text-[#8a6414]">Could not load {failed.join(", ")} right now. Refresh to try again.</p> : null}

            {loading && !records.length ? (
                <p className="py-10 text-center text-[13px] text-[#657b81]">Loading verified records…</p>
            ) : !tabCount ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#cbe7e3] bg-[#fbfefd] px-5 py-10 text-center text-[13px] text-[#657b81]">
                    {loading ? "Loading verified records…" : EMPTY_TEXT[wallViewer][tab]}
                </div>
            ) : !visible.length ? (
                <div className="mt-4 px-5 py-9 text-center text-[13px] text-[#657b81]">No matching verified records. Clear filters to see more.</div>
            ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {visible.map((r) => {
                        const { primary, secondary } = actionsFor(r);
                        const target = linkedTarget(r);
                        return (
                            <UniRecordCard
                                key={r.key}
                                record={r}
                                isNew={unseen.has(r.key)}
                                highlighted={highlight === r.key}
                                primary={primary}
                                secondary={secondary}
                                onOpenLinked={target ? () => goToRecord(target) : undefined}
                                copy={copy}
                            />
                        );
                    })}
                </div>
            )}

            {modal === "filters" ? (
                <UniFiltersModal
                    tab={tab}
                    value={filters}
                    options={options}
                    copy={copy}
                    onClose={() => setModal(null)}
                    onApply={(next) => {
                        setFilters((f) => ({ ...f, ...next }));
                        setModal(null);
                    }}
                />
            ) : null}
            {modal === "notifications" ? (
                <UniNotificationsModal
                    records={unseenRecords}
                    onView={goToRecord}
                    onMarkAll={() => markRead(unseenRecords.map((r) => r.key))}
                    onClose={() => setModal(null)}
                />
            ) : null}
            {openRec?.kind === "sci" ? (
                <UniSciModal
                    record={openRec}
                    card={cardById.get(openRec.reportId)}
                    links={universityPackageLinks(openRec.reportId, cardById.get(openRec.reportId)?.impact_verify_url)}
                    resources={records.filter((x) => x.kind === "resources" && x.resource?.linkedKey === openRec.key)}
                    onOpenResource={(x) => setOpen({ key: x.key })}
                    onClose={() => setOpen(null)}
                    copy={copy}
                />
            ) : null}
            {openRec?.kind === "qci" ? (
                <UniQciModal
                    record={openRec}
                    dashboardHref={wallViewer === "university" ? `${CS_BASE}?view=qci` : undefined}
                    onClose={() => setOpen(null)}
                    copy={copy}
                />
            ) : null}
            {openRec?.resource && openResourceCard ? (
                <ResourceCardModal
                    title={openRec.title}
                    data={openResourceCard}
                    note="From Section 5 of the CIEL PK-published report. Resources do not add attendance hours or CII; in-kind values are the contributor's own estimates."
                    onOpenLinked={(() => {
                        const target = linkedTarget(openRec);
                        return target ? () => goToRecord(target) : undefined;
                    })()}
                    projectUrl={openRec.resource.projectUrl}
                    onClose={() => setOpen(null)}
                />
            ) : null}
            {printing ? (
                <UniPrintLayer
                    orgName={orgName || (wallViewer === "ngo" ? "Organization" : "University")}
                    heading={heading}
                    filtersLine={filtersLine}
                    metrics={metrics}
                    records={visible}
                    onDone={donePrinting}
                    copy={copy}
                />
            ) : null}
        </div>
    );
}

