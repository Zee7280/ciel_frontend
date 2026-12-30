"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { type CommunityAwardCard, reportRowToAwardCard } from "@/utils/communityAwardModel";
import { isFacultyApproved } from "@/utils/courseworkSectionReview";
import { isFacultyCommunityLiveCard, isPathEntryApproved } from "@/utils/reviewQueue";
import type { QuickWorkLog } from "@/utils/quickWorkRules";
import CourseworkCard from "@/components/ciel/CourseworkCard";
import ThesisCard from "@/components/ciel/ThesisCard";
import { type MeritEntry } from "@/components/ciel/MeritModelPanel";
import { type FypMeritEntry } from "@/components/ciel/FypMeritPanel";
import { MY_CONTRIBUTIONS_API, type MyContributionItem } from "@/components/ciel/MyResourceContributions";
import { QuickImpactViewer } from "@/components/ciel/community-service/quick-work/QuickImpactFlashcard";
import { ResourceCardModal } from "@/components/ciel/community-service/ResourceImpactCard";
import { ImpactModal, fieldClass, fmtDay, ghostBtn, labelClass } from "@/components/ciel/community-service/StudentImpactWallParts";
import SdgContributionPanel from "@/components/ciel/sdg/SdgContributionPanel";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";
import { sdgContribution } from "@/utils/sdgContribution";

/** Short record-kind names under each goal of the SDG panel. */
const SDG_KIND_SHORT: Record<string, string> = {
    community: "SCI",
    qci: "QCI",
    coursework: "Coursework",
    fyp: "FYP",
    startup: "Startup",
    resources: "Resources",
};
import { ImpactPrintLayer, UniMetrics, UniSciModal, type UniPackageLinks } from "@/components/ciel/community-service/UniversityImpactWallParts";
import { readSeen, runPool, writeSeen } from "@/components/ciel/community-service/UniversityImpactWall";
import {
    FACULTY_KIND_THEME,
    FACULTY_SOURCE_LABEL,
    FACULTY_TAB_LABEL,
    FacultyFiltersModal,
    FacultyNotificationsModal,
    FacultyRecordCard,
    FacultyTabs,
    advancedFilterCount,
    facultyPrimaryClass,
    isOwnContribution,
} from "@/components/ciel/community-service/FacultyImpactWallParts";
import {
    EMPTY_WALL_FILTERS,
    WALL_KIND_LABEL,
    WALL_SORTS,
    WALL_TABS,
    DATE_BASES,
    filtersForTab,
    matchesWallFilters,
    parseWallTab,
    removeWallChip,
    sortWallItems,
    wallChips,
    wallCsv,
    wallFilterOptions,
    wallItemFromCommunity,
    wallItemFromCoursework,
    wallItemFromFyp,
    wallItemFromQci,
    wallItemFromResource,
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
import {
    uniContributionRecord,
    uniReportDetail,
    uniResourceAmountText,
    uniResourceCardData,
    uniResourceRecords,
    uniSciRecord,
    type UniImpactRecord,
    type UniReportDetail,
} from "@/utils/universityImpactWall";

type VentureRow = {
    id?: string;
    ventureName?: string | null;
    ideaInfo?: { sector?: string; pitch?: string } | null;
    student?: { name?: string } | null;
};

type Source = CommunityAwardCard | QuickWorkLog | MeritEntry | FypMeritEntry | VentureRow | UniImpactRecord;
/** A wall record plus the API row (or, for a resource, the university wall record) it renders from. */
type PageItem = WallItem & { source: Source };
type LoadState = "loading" | "ok" | "failed";
type Loose = Record<string, unknown>;

const asRecord = (row: unknown) => row as Loose;
const SEEN_PREFIX = "ciel.facultyImpactWall.seen.";
/** Report details read for Section 5 resources: newest projects first, a few at a time. */
const DETAIL_CAP = 60;
const DETAIL_CONCURRENCY = 4;

const EMPTY_TEXT: Record<WallTab, string> = {
    all: "Projects appear here once you approve them and CIEL PK verifies them. Quick Community Impact appears after you verify it and CIEL PK publishes it.",
    community: "Community Service projects you supervise appear here after CIEL PK publishes the report.",
    qci: "Quick Community Impact records appear here after you verify them and CIEL PK publishes them.",
    coursework: "Coursework appears here after you sign it off.",
    fyp: "FYP / Thesis records appear here after you sign them off.",
    startup: "Startup / Business ventures appear here after you sign them off.",
    resources:
        "Resources you contribute appear here once CIEL PK publishes the project's report: a contribution acknowledged to your account, or a Section 5 line with your email. The resources of the projects you supervise are inside each package.",
};

const monthLabel = (month: string) => {
    const d = new Date(`${month}-01T00:00:00Z`);
    return Number.isFinite(d.getTime()) ? d.toLocaleDateString("en-GB", { month: "short", year: "numeric", timeZone: "UTC" }) : month;
};

/** Faculty report pages: the package, its detailed report and evidence, and the public QR page. */
export function facultyPackageLinks(reportId: string, verify?: string | null): UniPackageLinks {
    const base = `/dashboard/faculty/reports/${encodeURIComponent(reportId)}`;
    return { package: base, report: `${base}?view=dossier&doc=report`, evidence: `${base}?view=dossier&doc=evidence`, verify: verify || "" };
}

/** Community Service hub: only its own record types (SCI, QCI and the faculty member's resource contributions). */
const COMMUNITY_KINDS: WallKind[] = ["community", "qci", "resources"];

const HERO = {
    all: {
        kicker: "Faculty impact",
        text: "Every verified project you supervise or approve across Community Service, Coursework, FYP / Thesis and Startup / Business, plus Quick Community Impact and your own resource contributions.",
    },
    community: {
        kicker: "Community Service impact",
        text: "Verified Community Service projects you supervise, the Quick Community Impact you verified and your own resource contributions.",
    },
};

/**
 * Faculty · My Impact Wall in the university wall's design: every verified record the faculty member
 * supervises or approves (Community Service, QCI, Coursework, FYP / Thesis, Startup / Business) and the
 * faculty member's own Resource Contributions (contributions acknowledged to their account, and report
 * Section 5 lines naming their email), with the CIEL_Faculty_Impact_Wall filters, analytics, impact
 * over time, CSV, print and NEW markers. Everyone else's resources on a supervised project stay inside
 * that project's package (Resources deployed), not on the wall.
 *
 * `scope="community"` is the Community Service hub's wall: SCI, QCI and Resource Contributions only (the academic
 * pathways are not loaded), its tab read from `?wall=`, and a link to the printable Community Service
 * impact report.
 */
export default function FacultyImpactWall({ scope = "all", reportHref }: { scope?: "all" | "community"; reportHref?: string } = {}) {
    const kinds = useMemo<WallKind[]>(() => (scope === "community" ? COMMUNITY_KINDS : (WALL_TABS.filter((t) => t.id !== "all").map((t) => t.id) as WallKind[])), [scope]);
    const tabs = useMemo(
        () => WALL_TABS.filter((t) => t.id === "all" || kinds.includes(t.id)).map((t) => ({ id: t.id, label: t.id === "all" && scope === "community" ? "Overview" : FACULTY_TAB_LABEL(t.id) })),
        [kinds, scope],
    );
    const [community, setCommunity] = useState<CommunityAwardCard[]>([]);
    const [qci, setQci] = useState<QuickWorkLog[]>([]);
    const [coursework, setCoursework] = useState<MeritEntry[]>([]);
    const [fyp, setFyp] = useState<FypMeritEntry[]>([]);
    const [ventures, setVentures] = useState<VentureRow[]>([]);
    /** Faculty reports list rows by report id: dates, academic term and co-faculty of each Community Service card. */
    const [reportMeta, setReportMeta] = useState<Map<string, Loose>>(() => new Map());
    const [contributions, setContributions] = useState<MyContributionItem[]>([]);
    const [details, setDetails] = useState<Map<string, UniReportDetail>>(() => new Map());
    const [baseState, setBaseState] = useState<LoadState>("loading");
    const [ackState, setAckState] = useState<LoadState>("loading");
    const [detailState, setDetailState] = useState<LoadState>("loading");
    const detailFetched = useRef(new Set<string>());
    const [viewer, setViewer] = useState<{ key: string; email: string; name: string } | null>(null);
    const [tab, setTab] = useState<WallTab>("all");
    const [filters, setFilters] = useState<WallFilters>(EMPTY_WALL_FILTERS);
    const [sort, setSort] = useState<WallSort>("latest");
    const [modal, setModal] = useState<null | "filters" | "notifications">(null);
    const [openKey, setOpenKey] = useState<string | null>(null);
    /** Someone else's resource opened from a package's Resources deployed (it is not on the wall). */
    const [projectResource, setProjectResource] = useState<UniImpactRecord | null>(null);
    /** Keys seen on earlier visits; undefined until read, null when there is no list yet. */
    const [seen, setSeen] = useState<string[] | null | undefined>(undefined);
    const [highlight, setHighlight] = useState<string | null>(null);
    const [printing, setPrinting] = useState(false);
    const metricsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const user = readStoredCurrentUser();
        const id = typeof user?.id === "string" ? user.id : "";
        const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
        const name = typeof user?.name === "string" ? user.name : typeof user?.fullName === "string" ? user.fullName : "";
        // The Community Service hub keeps ?tab= for its own views, so its wall reads ?wall=.
        const next = new URLSearchParams(window.location.search).get(scope === "community" ? "wall" : "tab");
        const wanted = next ? parseWallTab(next) : "all";
        void Promise.resolve().then(() => {
            setViewer({ key: SEEN_PREFIX + (id || email || "faculty"), email, name });
            if (wanted === "all" || kinds.includes(wanted)) setTab(wanted);
        });
    }, [scope, kinds]);

    useEffect(() => {
        let cancelled = false;
        const json = (path: string) =>
            authenticatedFetch(path, {}, { redirectToLogin: false })
                .then((r) => (r?.ok ? r.json() : null))
                .catch(() => null);
        const academic = scope !== "community";
        Promise.all([
            json("/api/v1/faculty/community-service/award-cards"),
            json("/api/v1/faculty/reports"),
            academic ? json("/api/v1/paths/course-projects/supervised") : null,
            academic ? json("/api/v1/paths/fyp-thesis/supervised") : null,
            academic ? json("/api/v1/paths/startup-business/supervised") : null,
            // Quick Community Impact logs that name this faculty member; the wall shows CIEL PK-published ones.
            json("/api/v1/faculty/quick-work"),
        ])
            .then(([award, reports, courses, theses, startups, quick]) => {
                if (cancelled) return;
                const awardCards: CommunityAwardCard[] = Array.isArray(award?.data) ? award.data : [];
                const reportRows = (Array.isArray(reports?.data) ? reports.data : [])
                    .filter((item: unknown) => item && typeof item === "object")
                    .map((item: Loose) => ({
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
                    if (isFacultyCommunityLiveCard(card) || live.some((r: { id: string }) => r.id === card.id)) byId.set(card.id, card);
                }
                for (const row of live) {
                    if (!byId.has(row.id)) byId.set(row.id, reportRowToAwardCard(row));
                }
                const meta = new Map<string, Loose>();
                for (const item of Array.isArray(reports?.data) ? reports.data : []) {
                    if (item && typeof item === "object" && item.id) meta.set(String(item.id), item as Loose);
                }
                setReportMeta(meta);
                const reviewed: QuickWorkLog[] = Array.isArray(quick?.data?.reviewed) ? quick.data.reviewed : [];
                setCommunity(Array.from(byId.values()));
                setQci(reviewed.filter((log) => log?.status === "approved"));
                setCoursework((Array.isArray(courses?.data) ? courses.data : []).filter(isFacultyApproved));
                setFyp((Array.isArray(theses?.data) ? theses.data : []).filter(isPathEntryApproved));
                setVentures((Array.isArray(startups?.data) ? startups.data : []).filter(isPathEntryApproved));
                setBaseState("ok");
            })
            .catch(() => !cancelled && setBaseState("failed"));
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
    }, [scope]);

    // Award cards carry no Section 5: each supervised report's detail supplies its resources, team and
    // community. Newest first, a few at a time; a failure is retried when the list changes.
    useEffect(() => {
        if (baseState === "loading") return;
        const day = (c: CommunityAwardCard) => String(asRecord(c).submitted_at || c.month || "");
        const todo = [...community]
            .sort((a, b) => day(b).localeCompare(day(a)))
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
                const res = await authenticatedFetch(`/api/v1/faculty/reports/${encodeURIComponent(c.id)}`, {}, { redirectToLogin: false });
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
    }, [community, baseState]);

    const cardById = useMemo(() => new Map(community.map((c) => [String(c.id), c])), [community]);
    /** The university wall's SCI record of each supervised project (its modal and its resources' parent). */
    const sciById = useMemo(() => new Map(community.map((c) => [String(c.id), uniSciRecord(asRecord(c), details.get(String(c.id)))])), [community, details]);

    /** Every Section 5 line of each supervised report: shown inside that project's package, not on the wall. */
    const projectResources = useMemo(() => {
        const byReport = new Map<string, UniImpactRecord[]>();
        for (const card of community) {
            const d = details.get(String(card.id));
            const sci = sciById.get(String(card.id));
            if (!d || !sci) continue;
            byReport.set(
                String(card.id),
                uniResourceRecords(sci, d.resources, {
                    university: card.university || "",
                    accountEmail: viewer?.email,
                    teamNames: d.teamNames,
                    community: d.community,
                }),
            );
        }
        return byReport;
    }, [community, details, sciById, viewer]);

    const items: PageItem[] = useMemo(() => {
        const communityItems: PageItem[] = community.map((source) => ({ ...wallItemFromCommunity(asRecord(source), reportMeta.get(source.id)), source }));
        const projectItem = new Map(communityItems.map((i) => [String((i.source as CommunityAwardCard).id), i]));
        // Resource Contributions = only what this faculty member gave: every contribution acknowledged to
        // their account, plus Section 5 lines naming their email on a supervised project that has no
        // acknowledgement yet (the acknowledgement is the same contribution, with its verified page).
        const acks = contributions.map((c) => uniContributionRecord(asRecord(c), viewer?.name || "You"));
        const ackedReports = new Set(acks.map((r) => r.reportId).filter(Boolean));
        const ownLines = [...projectResources.entries()].flatMap(([reportId, lines]) =>
            ackedReports.has(reportId) ? [] : lines.filter((r) => r.resource?.byAccount),
        );
        const resources: PageItem[] = [...ownLines, ...acks].map((r) => ({ ...wallItemFromResource(asRecord(r), projectItem.get(r.reportId) ?? null), source: r }));
        return [
            ...communityItems,
            ...qci.map((source) => ({ ...wallItemFromQci(asRecord(source)), source })),
            ...coursework.map((source) => ({ ...wallItemFromCoursework(asRecord(source)), source })),
            ...fyp.map((source) => ({ ...wallItemFromFyp(asRecord(source)), source })),
            ...ventures.map((source) => ({ ...wallItemFromStartup(asRecord(source)), source })),
            ...resources,
        ];
    }, [community, qci, coursework, fyp, ventures, reportMeta, projectResources, contributions, viewer]);
    const itemByKey = useMemo(() => new Map(items.map((i) => [i.key, i])), [items]);
    /** The Community Service card a resource went to, when it is on this wall. */
    const projectOf = useCallback(
        (item: PageItem): PageItem | undefined => {
            if (item.kind !== "resources") return undefined;
            const reportId = (item.source as UniImpactRecord).reportId;
            return reportId && cardById.has(reportId) ? itemByKey.get(`c-${reportId}`) : undefined;
        },
        [cardById, itemByKey],
    );

    const loading = baseState === "loading" || ackState === "loading" || detailState === "loading";
    const allOk = baseState === "ok" && ackState === "ok" && detailState === "ok";

    const counts = useMemo(() => wallTabCounts(items, filters), [items, filters]);
    const totals = useMemo(() => wallTabCounts(items, EMPTY_WALL_FILTERS), [items]);
    const shownItems = useMemo(() => sortWallItems(items.filter((item) => matchesWallFilters(item, filters, tab)), sort), [items, filters, tab, sort]);
    const metrics = useMemo(
        () =>
            wallMetrics(shownItems, tab)
                .filter((m) => scope !== "community" || m.label !== "Academic & venture records")
                .map((m) => ({ ...m, note: "Filtered records" })),
        [shownItems, tab, scope],
    );
    const trend = useMemo(() => wallTrend(shownItems, filters.dateBasis), [shownItems, filters.dateBasis]);
    // Every filter but the goal itself, so picking a goal never makes the other goals look empty.
    const sdgPanel = useMemo(
        () => sdgContribution(items.filter((item) => matchesWallFilters(item, { ...filters, sdg: [] }, tab))),
        [items, filters, tab],
    );
    const trendMax = Math.max(1, ...trend.rows.map((r) => r.total));
    const trendKinds = (tab === "all" ? kinds : [tab]).filter((k) => trend.rows.some((r) => r.byKind[k]));
    const options = useMemo(() => wallFilterOptions(items), [items]);
    /** Chips for the advanced filters (search, period and year have their own fields above). */
    const chips = wallChips(filters, tab).filter((c) => c.key !== "search" && c.key !== "year" && c.key !== "period");
    const advanced = advancedFilterCount(filters);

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

    const changeTab = useCallback((next: WallTab) => {
        setTab(next);
        setFilters((f) => filtersForTab(f, next));
        setSort((s) => (s === "cii" && (next === "qci" || next === "resources") ? "latest" : s));
    }, []);

    const goToRecord = useCallback(
        (item: WallItem) => {
            setModal(null);
            setOpenKey(null);
            changeTab(item.kind);
            markRead([item.key]);
            setHighlight(item.key);
            window.setTimeout(() => document.getElementById(`faculty-impact-${item.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
            window.setTimeout(() => setHighlight((h) => (h === item.key ? null : h)), 2600);
        },
        [changeTab, markRead],
    );

    // NEW markers against the keys seen on earlier visits. The first visit stores everything as seen
    // (only when every source loaded, so a failed source is not reported as "new" later).
    useEffect(() => {
        if (loading || !viewer || seen !== undefined) return;
        const stored = readSeen(viewer.key);
        const keys = items.map((i) => i.key);
        void Promise.resolve().then(() => {
            if (stored === null) {
                if (allOk) writeSeen(viewer.key, keys);
                setSeen(allOk ? keys : null);
                return;
            }
            setSeen(stored);
            const fresh = items.filter((i) => !stored.includes(i.key));
            if (!fresh.length) return;
            const first = fresh[0];
            toast(fresh.length === 1 ? `New ${WALL_KIND_LABEL[first.kind]} record received` : `${fresh.length} new verified records received`, {
                description: fresh.length === 1 ? `${first.title}. Verified and added to your Impact Wall.` : "Verified since your last visit.",
                action: { label: "View", onClick: () => (fresh.length === 1 ? goToRecord(first) : setModal("notifications")) },
            });
        });
    }, [loading, viewer, seen, items, allOk, goToRecord]);

    const unseen = useMemo(() => new Set(seen ? items.filter((i) => !seen.includes(i.key)).map((i) => i.key) : []), [items, seen]);
    const unseenItems = items.filter((i) => unseen.has(i.key));
    const newCounts = useMemo(() => {
        const out: Partial<Record<WallTab, number>> = {};
        for (const i of items) {
            if (!unseen.has(i.key)) continue;
            out[i.kind] = (out[i.kind] ?? 0) + 1;
            out.all = (out.all ?? 0) + 1;
        }
        return out;
    }, [items, unseen]);

    const exportCsv = () => {
        const blob = new Blob([`﻿${wallCsv(shownItems)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ciel-faculty-impact-wall-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const openItem = (item: PageItem) => {
        markRead([item.key]);
        setOpenKey(item.key);
    };

    const actionsFor = (item: PageItem) => {
        const cls = facultyPrimaryClass(item.kind);
        if (item.kind === "community") {
            const card = item.source as CommunityAwardCard;
            return {
                primary: (
                    <button type="button" className={cls} onClick={() => openItem(item)}>
                        View package →
                    </button>
                ),
                secondary: (
                    <Link href={facultyPackageLinks(card.id).report} className={ghostBtn} onClick={() => markRead([item.key])}>
                        Report
                    </Link>
                ),
            };
        }
        const label = item.kind === "qci" ? "View activity →" : item.kind === "resources" ? "View contribution →" : item.kind === "startup" ? "View venture →" : "View flashcard →";
        return {
            primary: (
                <button type="button" className={cls} onClick={() => openItem(item)}>
                    {label}
                </button>
            ),
            secondary: null,
        };
    };

    const open = openKey ? itemByKey.get(openKey) : undefined;
    const close = () => setOpenKey(null);
    const heading = tab === "resources" ? "Your resource contributions" : "Published impact packages";
    const filtersLine = [tabs.find((t) => t.id === tab)?.label, filters.period, filters.year, filters.search.trim() ? `“${filters.search.trim()}”` : "", ...chips.map((c) => c.label)]
        .filter(Boolean)
        .join(" · ");
    const donePrinting = useCallback(() => setPrinting(false), []);
    const anyFilter = JSON.stringify({ ...filters, dateBasis: "end" }) !== JSON.stringify({ ...EMPTY_WALL_FILTERS, dateBasis: "end" });
    const failed = [baseState === "failed" ? "your records" : "", detailState === "failed" ? "some report resources" : "", ackState === "failed" ? "your own contributions" : ""].filter(Boolean);
    const capped = community.length > DETAIL_CAP;

    return (
        <div className="mt-4 text-[#16383e]" data-ciel-impact-wall={scope === "community" ? "faculty-community" : "faculty"}>
            <div className="flex flex-wrap items-center justify-end gap-2">
                <button type="button" className={ghostBtn} onClick={() => setModal("notifications")} aria-label={`Notifications, ${unseen.size} new`}>
                    Notifications <span className="ml-1 rounded-full bg-[#e7efef] px-2 py-0.5 text-[11px] text-[#28504e]">{unseen.size}</span>
                </button>
            </div>

            <section className="my-5 rounded-[18px] bg-[linear-gradient(110deg,#104d4e,#168d79)] p-[18px] text-white sm:p-[25px]">
                <small className="text-[12px] uppercase tracking-wide text-[#bce8dd]">
                    {viewer?.name || "Faculty"} · {HERO[scope].kicker}
                </small>
                <h2 className="mt-1 text-[30px] font-semibold leading-tight sm:text-[34px]">My Impact Wall</h2>
                <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-[#d0eee7]">{HERO[scope].text}</p>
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
                        disabled={!shownItems.length}
                        className="rounded-[9px] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#105c55] hover:shadow-[0_2px_8px_#143b4020] disabled:opacity-60"
                    >
                        Print / Save PDF
                    </button>
                    {reportHref ? (
                        <Link
                            href={reportHref}
                            className="rounded-[9px] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#105c55] hover:shadow-[0_2px_8px_#143b4020]"
                        >
                            Community Service impact report (PDF)
                        </Link>
                    ) : null}
                    {scope === "community" ? (
                        <Link
                            href="/dashboard/faculty/impact"
                            className="rounded-[9px] border border-white/60 px-3.5 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
                        >
                            All pathways →
                        </Link>
                    ) : null}
                </div>
            </section>

            <FacultyTabs tabs={tabs} tab={tab} counts={counts} newCounts={newCounts} onChange={changeTab} />

            <div ref={metricsRef} className="mb-3 flex scroll-mt-24 flex-wrap items-end justify-between gap-2">
                <h2 className="text-[24px] font-semibold leading-tight sm:text-[27px]">Quick analytics</h2>
                <small className="text-[12px] text-[#657b81]">Updates with applied filters · verified records only</small>
            </div>
            <div data-impact-wall-metrics>
                <UniMetrics metrics={metrics} />
            </div>
            <SdgContributionPanel
                data={sdgPanel}
                title="SDG contribution of my students' work"
                lead="Verified records you supervised on each UN Sustainable Development Goal, for the tab and filters you have chosen."
                kindLabels={SDG_KIND_SHORT}
                pickedGoal={filters.sdg.length === 1 ? Number(filters.sdg[0]) : null}
                onPick={(goal) =>
                    setFilters((f) => ({ ...f, sdg: f.sdg.length === 1 && f.sdg[0] === String(goal) ? [] : [String(goal)] }))
                }
            />

            <section className="mt-3 rounded-[15px] border border-[#dce7e7] bg-white p-5" data-impact-wall-trend>
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <h3 className="text-[17px] font-semibold text-[#16383e]">Impact over time</h3>
                    <small className="text-[12px] text-[#657b81]">
                        Records per month by {(DATE_BASES.find((b) => b.id === filters.dateBasis)?.label ?? "date").toLowerCase()}
                    </small>
                </div>
                {trend.rows.length === 0 ? (
                    <p className="mt-2 text-[13px] text-[#657b81]">No dated records for these filters.</p>
                ) : (
                    <div className="mt-3 space-y-1.5">
                        {trend.rows.map((row) => (
                            <div key={row.month} className="grid grid-cols-[76px_1fr_28px] items-center gap-3">
                                <small className="text-[12px] font-semibold text-[#526171]">{monthLabel(row.month)}</small>
                                <div
                                    className="flex h-2.5 overflow-hidden rounded-full bg-[#e7edf2]"
                                    title={trendKinds.map((k) => `${WALL_KIND_LABEL[k]} ${row.byKind[k] ?? 0}`).join(" · ")}
                                >
                                    {trendKinds.map((k) =>
                                        row.byKind[k] ? (
                                            <i key={k} className="block h-full" style={{ width: `${(100 * (row.byKind[k] ?? 0)) / trendMax}%`, background: FACULTY_KIND_THEME[k].solid }} />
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
                            <span key={k} className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#526171]">
                                <i className="inline-block h-2 w-2 rounded-full" style={{ background: FACULTY_KIND_THEME[k].solid }} />
                                {WALL_KIND_LABEL[k]}
                            </span>
                        ))}
                    </div>
                ) : null}
                {trend.hidden || trend.undated ? (
                    <p className="mt-2 text-[11px] text-[#657b81]">
                        {trend.hidden ? `Showing the latest ${trend.rows.length} months. ` : ""}
                        {trend.undated ? `${trend.undated} record${trend.undated === 1 ? " has" : "s have"} no date on this basis.` : ""}
                    </p>
                ) : null}
            </section>

            <section className="my-[18px] rounded-[15px] border border-[#dce7e7] bg-white p-5" aria-labelledby="facultyImpactFind">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <h2 id="facultyImpactFind" className="text-[22px] font-semibold leading-tight sm:text-[27px]">
                        Find verified impact packages
                    </h2>
                    <button type="button" className={ghostBtn} onClick={() => setModal("filters")}>
                        Advanced filters ▾{advanced ? ` (${advanced})` : ""}
                    </button>
                </div>
                <div className="mt-3 grid grid-cols-2 items-end gap-2.5 lg:grid-cols-[2fr_1fr_1fr_auto]">
                    <div className="col-span-2 lg:col-span-1">
                        <label className={labelClass} htmlFor="faculty-impact-search">
                            Search
                        </label>
                        <input
                            id="faculty-impact-search"
                            type="search"
                            className={fieldClass}
                            placeholder="Project, record ID, student or partner"
                            value={filters.search}
                            onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="faculty-impact-period">
                            Academic period
                        </label>
                        <select id="faculty-impact-period" className={fieldClass} value={filters.period} onChange={(e) => setFilters((f) => ({ ...f, period: e.target.value }))}>
                            <option value="">All periods</option>
                            {options.period.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="faculty-impact-year">
                            Year
                        </label>
                        <select id="faculty-impact-year" className={fieldClass} value={filters.year} onChange={(e) => setFilters((f) => ({ ...f, year: e.target.value }))}>
                            <option value="">All years</option>
                            {options.year.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <button type="button" className={`${ghostBtn} col-span-2 lg:col-span-1`} onClick={() => setFilters(filtersForTab(EMPTY_WALL_FILTERS, tab))} disabled={!anyFilter}>
                        Clear filters
                    </button>
                </div>
                {chips.length ? (
                    <div className="mt-3 flex flex-wrap gap-2">
                        {chips.map((c) => (
                            <button
                                key={`${c.key}:${c.value ?? ""}`}
                                type="button"
                                className={ghostBtn}
                                onClick={() => setFilters((f) => removeWallChip(f, c))}
                                aria-label={`Remove filter ${c.label}`}
                            >
                                {c.label} ×
                            </button>
                        ))}
                    </div>
                ) : null}
            </section>

            <div className="flex flex-wrap items-end justify-between gap-2.5">
                <div>
                    <h2 className="text-[24px] font-semibold leading-tight sm:text-[27px]">{heading}</h2>
                    <small className="text-[12px] text-[#657b81]">
                        Showing {shownItems.length} of {totals[tab]} {totals[tab] === 1 ? "record" : "records"}
                    </small>
                </div>
                <div className="flex flex-wrap gap-2.5">
                    <select aria-label="Sort" className={fieldClass.replace("w-full", "w-auto")} value={sort} onChange={(e) => setSort(e.target.value as WallSort)}>
                        {WALL_SORTS.filter((s) => !(s.id === "cii" && (tab === "qci" || tab === "resources")) && !(s.id === "hours" && tab === "resources")).map((s) => (
                            <option key={s.id} value={s.id}>
                                {s.label}
                            </option>
                        ))}
                    </select>
                    <button type="button" className={ghostBtn} onClick={exportCsv} disabled={!shownItems.length}>
                        Export CSV
                    </button>
                </div>
            </div>

            {tab === "resources" ? (
                <div className="my-3 rounded-[10px] border border-[#f1dbb4] bg-[#fff7e8] p-3 text-[13px] leading-relaxed text-[#78531d]">
                    Only the resources you contributed: contributions acknowledged to your account and Section 5 lines with your email. Students&apos; and outside
                    contributors&apos; resources on the projects you supervise are inside each package (View package → Resources deployed). Resources do not add
                    hours or CII; in-kind values are your own estimates.
                    {capped ? ` Report lines are read for the ${DETAIL_CAP} most recent projects.` : ""}
                </div>
            ) : null}
            {failed.length ? <p className="mt-3 text-[12px] text-[#8a6414]">Could not load {failed.join(", ")} right now. Refresh to try again.</p> : null}

            {loading && !items.length ? (
                <p className="py-10 text-center text-[13px] text-[#657b81]">Loading verified records…</p>
            ) : !totals[tab] ? (
                <div className="mt-4 rounded-2xl border border-dashed border-[#cbe7e3] bg-[#fbfefd] px-5 py-10 text-center text-[13px] text-[#657b81]">
                    {loading ? "Loading verified records…" : EMPTY_TEXT[tab]}
                </div>
            ) : !shownItems.length ? (
                <div className="mt-4 px-5 py-9 text-center text-[13px] text-[#657b81]">No verified record matches these filters. Clear filters to see more.</div>
            ) : (
                <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {shownItems.map((item) => {
                        const { primary, secondary } = actionsFor(item);
                        const project = projectOf(item);
                        return (
                            <FacultyRecordCard
                                key={item.key}
                                item={item}
                                source={item.source}
                                isNew={unseen.has(item.key)}
                                highlighted={highlight === item.key}
                                primary={primary}
                                secondary={secondary}
                                onOpenLinked={project ? () => goToRecord(project) : undefined}
                            />
                        );
                    })}
                </div>
            )}

            <div className="mt-4 rounded-[15px] border border-[#d5eee8] bg-[#eef8f6] px-4 py-3.5 text-[12px] text-[#4b6f68]">
                Projects appear here once you approve them and they&apos;re verified. Quick Community Impact appears after you verify it and CIEL PK publishes it.
                The same card also shows on the student&apos;s and university&apos;s impact walls.
            </div>

            {modal === "filters" ? (
                <FacultyFiltersModal
                    tab={tab}
                    items={items}
                    value={filters}
                    onClose={() => setModal(null)}
                    onApply={(next) => {
                        setFilters(next);
                        setModal(null);
                    }}
                />
            ) : null}
            {modal === "notifications" ? (
                <FacultyNotificationsModal items={unseenItems} onView={goToRecord} onMarkAll={() => markRead(unseenItems.map((i) => i.key))} onClose={() => setModal(null)} />
            ) : null}

            {open?.kind === "community" ? (
                (() => {
                    const card = open.source as CommunityAwardCard;
                    const sci = sciById.get(String(card.id));
                    if (!sci) return null;
                    const lines = projectResources.get(String(card.id)) ?? [];
                    return (
                        <UniSciModal
                            record={sci}
                            card={card}
                            links={facultyPackageLinks(card.id, card.impact_verify_url)}
                            resources={lines}
                            onOpenResource={(r) => {
                                // The faculty member's own line opens its wall card; anyone else's opens on its own.
                                const onWall = itemByKey.get(`res-${r.key}`);
                                if (onWall) setOpenKey(onWall.key);
                                else {
                                    setOpenKey(null);
                                    setProjectResource(r);
                                }
                            }}
                            onClose={close}
                            flashViewer="faculty"
                        />
                    );
                })()
            ) : null}
            {open?.kind === "qci" ? <QuickImpactViewer log={open.source as QuickWorkLog} onClose={close} /> : null}
            {open?.kind === "coursework" ? (
                <ImpactModal title={open.title} onClose={close} wide>
                    <CourseworkCard
                        entry={open.source as MeritEntry}
                        studentName={(open.source as MeritEntry).student?.name}
                        hideScore={false}
                        flashcardViewer="faculty"
                        defaultOpen
                    />
                </ImpactModal>
            ) : null}
            {open?.kind === "fyp" ? (
                <ImpactModal title={open.title} onClose={close} wide>
                    <ThesisCard entry={open.source as FypMeritEntry} studentName={(open.source as FypMeritEntry).student?.name} defaultOpen />
                </ImpactModal>
            ) : null}
            {open?.kind === "startup" ? <VentureModal item={open} venture={open.source as VentureRow} onClose={close} /> : null}
            {open?.kind === "resources"
                ? (() => {
                      const r = open.source as UniImpactRecord;
                      const data = uniResourceCardData(r);
                      const project = projectOf(open);
                      return data ? (
                          <ResourceCardModal
                              title={open.title}
                              data={data}
                              note="Your contribution to a CIEL PK-published project. Resources do not add attendance hours or CII; in-kind values are your own estimates."
                              onOpenLinked={project ? () => goToRecord(project) : undefined}
                              projectUrl={r.resource?.projectUrl}
                              onClose={close}
                          />
                      ) : null;
                  })()
                : null}
            {projectResource
                ? (() => {
                      const data = uniResourceCardData(projectResource);
                      const project = itemByKey.get(`c-${projectResource.reportId}`);
                      return data ? (
                          <ResourceCardModal
                              title={projectResource.title}
                              data={data}
                              note="From Section 5 of the CIEL PK-published report of a project you supervise. Resources do not add attendance hours or CII; in-kind values are the contributor's own estimates."
                              onOpenLinked={
                                  project
                                      ? () => {
                                            setProjectResource(null);
                                            setOpenKey(project.key);
                                        }
                                      : undefined
                              }
                              onClose={() => setProjectResource(null)}
                          />
                      ) : null;
                  })()
                : null}

            {printing ? (
                <ImpactPrintLayer
                    title={`${viewer?.name || "Faculty"} · My Impact Wall`}
                    subtitle={`${heading} · ${filtersLine}`}
                    metrics={metrics}
                    columns={["ID", "Pathway", "Title", "Students", "Department", "Verified", "Hours", "CII", "Resource", "SDGs"]}
                    rows={shownItems.map((i) => {
                        const r = i.kind === "resources" ? (i.source as UniImpactRecord) : null;
                        return {
                            key: i.key,
                            cells: [
                                i.code ?? "",
                                WALL_KIND_LABEL[i.kind],
                                i.title,
                                i.students.join(", "),
                                i.departments.join(", "),
                                fmtDay((i.published || i.date || "").slice(0, 10)),
                                i.hours ? String(i.hours) : "",
                                i.cii != null ? String(i.cii) : "",
                                r?.resource ? `${isOwnContribution(r) ? "You" : FACULTY_SOURCE_LABEL[r.resource.source]} · ${uniResourceAmountText(r.resource)}` : "",
                                i.sdgs.join(", "),
                            ],
                        };
                    })}
                    onDone={donePrinting}
                />
            ) : null}
        </div>
    );
}

/** A Startup / Business venture's facts (the venture has no flashcard of its own). */
function VentureModal({ item, venture, onClose }: { item: WallItem; venture: VentureRow; onClose: () => void }) {
    const rows: [string, ReactNode][] = [
        ["Venture", venture.ventureName || "Untitled venture"],
        ["Sector", venture.ideaInfo?.sector || ""],
        ["Founder / team", item.students.join(", ")],
        ["Department", item.departments.join(", ")],
        ["Programme", item.programmes.join(", ")],
        ["Industry sponsor", item.partners.join(", ")],
        ["SDGs", item.sdgs.length ? <SdgBadges sdgs={item.sdgs} size="xs" /> : ""],
        ["Academic period", item.period ?? ""],
    ];
    return (
        <ImpactModal title={item.title} onClose={onClose}>
            <p className="-mt-1 mb-3 text-[13px] text-[#657b81]">
                {[item.code, "Startup / Business", item.published ? `Signed off ${fmtDay(item.published)}` : ""].filter(Boolean).join(" · ")}
            </p>
            {venture.ideaInfo?.pitch ? <p className="mb-3 text-[14px] leading-relaxed text-[#16383e]">{venture.ideaInfo.pitch}</p> : null}
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2.5 sm:grid-cols-2">
                {rows.map(([k, v]) => (
                    <div key={k} className="min-w-0">
                        <dt className="text-[12px] text-[#657b81]">{k}</dt>
                        <dd className="break-words text-[14px] font-semibold text-[#16383e]">{v || "—"}</dd>
                    </div>
                ))}
            </dl>
        </ImpactModal>
    );
}
