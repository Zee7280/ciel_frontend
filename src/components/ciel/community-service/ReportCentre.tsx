"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { openWhatsApp } from "@/utils/reminderLinks";
import { studentReminderText } from "@/utils/projectFilters";
import { describeRemindNowResult, postRemindNow } from "@/utils/projectTracking";
import MultiSelectFilter from "@/components/admin/MultiSelectFilter";
import ConfirmDialog from "@/components/admin/ConfirmDialog";
import { EmptyPanel, HubTabs } from "@/components/ciel/community-service/CommunityServiceHubChrome";
import {
    buildReportCentreQuery,
    cardOutcome,
    CREATOR_OPTIONS,
    DATE_FIELD_OPTIONS,
    daysBetween,
    EMPTY_REPORT_CENTRE_FILTERS,
    formatDay,
    hoursMetCount,
    isReportCentreTab,
    MAIN_FILTERS,
    OPEN_STATUSES,
    OWNER_ROLE_OPTIONS,
    parseSavedView,
    PROGRESS_OPTIONS,
    removeReportCentreChip,
    REPORT_CENTRE_QUICK_FILTERS,
    REPORT_CENTRE_SORTS,
    REPORT_CENTRE_TABS,
    REPORT_CENTRE_VIEW_KEY,
    REPORT_SECTION_NAMES,
    reportCentreChips,
    reportCentreCsv,
    reportCentreHref,
    RESOURCE_OPTIONS,
    SDG_OPTIONS,
    STATUS_FILTERS,
    STATUS_LABEL,
    TEAM_SIZE_OPTIONS,
    windowLabels,
    withoutStatusFilters,
    type ListFilterKey,
    type ProjectsTab,
    type ReportCentreFilters,
    type ReportCentreQuick,
    type ReportCentreResponse,
    type ReportCentreRow,
    type ReportCentreSort,
    type ReportCentreTab,
} from "@/utils/reportCentre";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";

const API = "/api/v1/admin/community-service/report-centre";
const PAGE_SIZE = 12;

const opts = (values: Array<string | number>) => values.map((v) => ({ id: String(v), label: String(v) }));

function SelectField({
    label,
    value,
    onChange,
    options,
    allLabel = "All",
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    options: { id: string; label: string }[];
    allLabel?: string;
}) {
    return (
        <label className="block text-xs font-semibold text-slate-500">
            {label}
            <select
                value={value}
                onChange={(e) => onChange(e.target.value)}
                className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-blue-400"
            >
                <option value="">{allLabel}</option>
                {options.map((o) => (
                    <option key={o.id} value={o.id}>
                        {o.label}
                    </option>
                ))}
            </select>
        </label>
    );
}

function StatusTag({ status }: { status: ReportCentreRow["status"] }) {
    const tone =
        status === "verified"
            ? "border-[#bfe6d3] bg-[#e9f8f0] text-[#1f7a46]"
            : status === "action_required"
              ? "border-[#f3c9c4] bg-[#fdeeec] text-[#b2382b]"
              : status === "ready" || status === "under_review"
                ? "border-[#ecd9a8] bg-[#fff8e8] text-[#8a6614]"
                : status === "closed"
                  ? "border-slate-200 bg-slate-100 text-slate-600"
                  : "border-[#cfe1ea] bg-[#f1f7fa] text-[#2c5566]";
    return <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-black ${tone}`}>{STATUS_LABEL[status]}</span>;
}

function Bar({ pct }: { pct: number }) {
    return (
        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#e6eef1]">
            <i className="block h-full rounded-full bg-[#0c8f84]" style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
        </div>
    );
}

function WindowInfo({ row, today }: { row: ReportCentreRow; today: string }) {
    const w = windowLabels(row, today);
    return (
        <div className="mt-2 flex flex-wrap gap-1.5 text-[10.5px] font-bold">
            <span className="rounded-full bg-[#f1f5f7] px-2 py-0.5 text-[#4d606a]">{w.attendance}</span>
            <span
                className={
                    "rounded-full px-2 py-0.5 " +
                    (w.tone === "late" ? "bg-[#fdeeec] text-[#b2382b]" : w.tone === "grace" ? "bg-[#fff8e8] text-[#8a6614]" : "bg-[#f1f5f7] text-[#4d606a]")
                }
            >
                {w.report}
            </span>
        </div>
    );
}

/**
 * CIEL PK Project & Report Centre: the admin Community Service Projects view. Eight report statuses
 * (plus the older In approval and Live progress tabs, rendered by the page), headline cards,
 * main / advanced / status-specific filters, smart monitoring alerts, cards or table, CSV export,
 * a saved view, and reminders through the existing tracking "Remind now" route.
 */
export default function ReportCentre({
    tab,
    onTabChange,
    approvalCount,
    renderOtherTab,
}: {
    tab: ProjectsTab;
    onTabChange: (tab: ProjectsTab) => void;
    approvalCount: number;
    /** Content of the In approval and Live progress tabs. */
    renderOtherTab: (tab: "approval" | "tracking") => ReactNode;
}) {
    const rcTab: ReportCentreTab = isReportCentreTab(tab) ? tab : "all";
    const [filters, setFilters] = useState<ReportCentreFilters>(EMPTY_REPORT_CENTRE_FILTERS);
    const [search, setSearch] = useState("");
    const [quick, setQuick] = useState<ReportCentreQuick | "">("");
    const [sort, setSort] = useState<ReportCentreSort>("recent");
    const [layout, setLayout] = useState<"cards" | "table">("cards");
    const [page, setPage] = useState(1);
    const [showAdvanced, setShowAdvanced] = useState(false);
    const [res, setRes] = useState<ReportCentreResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);
    const [selected, setSelected] = useState<Map<string, ReportCentreRow>>(new Map());
    const [busy, setBusy] = useState<string | null>(null);
    const [bulkOpen, setBulkOpen] = useState(false);
    const [hasSavedView, setHasSavedView] = useState(false);
    const lastTab = useRef(rcTab);

    useEffect(() => {
        setHasSavedView(Boolean(parseSavedView(window.localStorage.getItem(REPORT_CENTRE_VIEW_KEY))));
    }, []);

    // Search waits for a pause in typing.
    useEffect(() => {
        const t = window.setTimeout(() => {
            setFilters((f) => (f.q === search ? f : { ...f, q: search }));
            setPage(1);
        }, 350);
        return () => window.clearTimeout(t);
    }, [search]);

    // A status-specific filter belongs to its tab: a new tab starts without them.
    useEffect(() => {
        if (lastTab.current === rcTab) return;
        lastTab.current = rcTab;
        setFilters((f) => withoutStatusFilters(f));
        setQuick("");
        setPage(1);
        setSelected(new Map());
    }, [rcTab]);

    const query = useMemo(
        () => buildReportCentreQuery(rcTab, filters, { quick, sort, page, pageSize: PAGE_SIZE }),
        [rcTab, filters, quick, sort, page],
    );

    const load = useCallback(
        async (signal?: AbortSignal) => {
            try {
                const r = await authenticatedFetch(`${API}?${query}`, { signal }, { redirectToLogin: false });
                if (!r?.ok) throw new Error(String(r?.status || "network"));
                const json = (await r.json()) as ReportCentreResponse;
                if (signal?.aborted) return;
                setRes(json);
                setFailed(false);
            } catch (error) {
                if (signal?.aborted || (error instanceof DOMException && error.name === "AbortError")) return;
                setFailed(true);
            } finally {
                if (!signal?.aborted) setLoading(false);
            }
        },
        [query],
    );

    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        void load(controller.signal);
        return () => controller.abort();
    }, [load]);
    useLiveRefresh(() => load());

    const today = res?.today || new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10);
    const facets = res?.facets;
    const rows = res?.data ?? [];
    const counts = res?.counts;
    const setFilter = <K extends keyof ReportCentreFilters>(key: K, value: ReportCentreFilters[K]) => {
        setFilters((f) => ({ ...f, [key]: value }));
        setPage(1);
    };
    const chips = reportCentreChips(rcTab, filters);
    const clearAll = () => {
        setFilters(EMPTY_REPORT_CENTRE_FILTERS);
        setSearch("");
        setQuick("");
        setPage(1);
    };

    const saveView = () => {
        window.localStorage.setItem(REPORT_CENTRE_VIEW_KEY, JSON.stringify({ tab: rcTab, filters, quick, sort, layout }));
        setHasSavedView(true);
        toast.success("View saved in this browser.");
    };
    const loadView = () => {
        const view = parseSavedView(window.localStorage.getItem(REPORT_CENTRE_VIEW_KEY));
        if (!view) {
            toast.error("No saved view in this browser yet.");
            return;
        }
        lastTab.current = view.tab;
        setFilters(view.filters);
        setSearch(view.filters.q);
        setQuick(view.quick);
        setSort(view.sort);
        setLayout(view.layout);
        setPage(1);
        onTabChange(view.tab);
        toast.success("Saved view loaded.");
    };

    const fetchAllMatching = async (): Promise<ReportCentreRow[]> => {
        const q = buildReportCentreQuery(rcTab, filters, { quick, sort, exportAll: true });
        const r = await authenticatedFetch(`${API}?${q}`, {}, { redirectToLogin: false });
        if (!r?.ok) throw new Error("Could not load the matching projects.");
        const json = (await r.json()) as ReportCentreResponse;
        return json.data ?? [];
    };

    const exportCsv = async () => {
        setBusy("export");
        try {
            const all = await fetchAllMatching();
            const blob = new Blob([`﻿${reportCentreCsv(all)}`], { type: "text/csv;charset=utf-8" });
            const url = URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.href = url;
            a.download = `ciel-report-centre-${rcTab}-${today}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Export failed.");
        } finally {
            setBusy(null);
        }
    };

    const allMatchingSelected = Boolean(res && res.total > 0 && selected.size >= res.total);
    const toggleAllMatching = async () => {
        if (allMatchingSelected) {
            setSelected(new Map());
            return;
        }
        setBusy("select");
        try {
            const all = await fetchAllMatching();
            setSelected(new Map(all.map((r) => [r.key, r])));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not select every match.");
        } finally {
            setBusy(null);
        }
    };
    const toggleRow = (row: ReportCentreRow) =>
        setSelected((prev) => {
            const next = new Map(prev);
            if (next.has(row.key)) next.delete(row.key);
            else next.set(row.key, row);
            return next;
        });

    /** Reminder targets: a team's report reaches the whole project's open reports, an individual's only theirs. */
    const remindTargets = (list: ReportCentreRow[]) => {
        const seen = new Set<string>();
        const targets: { projectId: string; email: string | null }[] = [];
        for (const row of list) {
            if (!OPEN_STATUSES.includes(row.status) || row.owner_role === "creator") continue;
            const email = row.owner_role === "team_lead" ? null : row.owner_email;
            const key = `${row.project_id}|${email ?? "*"}`;
            if (seen.has(key) || seen.has(`${row.project_id}|*`)) continue;
            seen.add(key);
            targets.push({ projectId: row.project_id, email });
        }
        return targets;
    };
    const remindableSelected = remindTargets([...selected.values()]);

    const remindOne = async (row: ReportCentreRow) => {
        const [target] = remindTargets([row]);
        if (!target) return;
        setBusy(row.key);
        try {
            const { ok, message } = describeRemindNowResult(await postRemindNow("admin", target.projectId, target.email));
            if (ok) toast.success(message);
            else toast.error(message);
            void load();
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Reminder could not be sent.");
        } finally {
            setBusy(null);
        }
    };

    const sendBulk = async () => {
        setBusy("bulk");
        let sent = 0;
        let skipped = 0;
        let failedCount = 0;
        for (const t of remindableSelected) {
            try {
                const r = await postRemindNow("admin", t.projectId, t.email);
                sent += r.sent;
                skipped += r.skipped;
                failedCount += r.failed;
            } catch {
                failedCount += 1;
            }
        }
        setBusy(null);
        setBulkOpen(false);
        if (sent) toast.success(`Reminder sent to ${sent} student${sent === 1 ? "" : "s"}${skipped ? ` · ${skipped} skipped (already reminded today or submitted)` : ""}.`);
        else if (skipped) toast.message("Everyone selected was already reminded today or has submitted.");
        if (failedCount) toast.error(`${failedCount} reminder${failedCount === 1 ? "" : "s"} could not be delivered.`);
        void load();
    };

    const whatsApp = (row: ReportCentreRow) =>
        openWhatsApp(
            studentReminderText(
                {
                    student_name: row.owner_name,
                    project_title: row.title,
                    progress_pct: row.progress_pct,
                    sections_complete: row.sections_complete,
                    sections_total: row.sections_total,
                    hours: row.members[0]?.logged_hours ?? null,
                    required_hours: row.required_hours,
                    report_submitted_at: row.submitted_at,
                },
                "CIEL PK",
            ),
            row.owner_whatsapp || "",
        );

    const listFacet = (key: string): { id: string; label: string }[] => {
        const values = (facets as Record<string, Array<string | number>> | undefined)?.[key];
        return Array.isArray(values) ? opts(values) : [];
    };
    const multi = (key: ListFilterKey, label: string, options: { id: string; label: string }[], allLabel = "All") => (
        <MultiSelectFilter<string> label={label} options={options} value={filters[key]} onChange={(next) => setFilter(key, next)} allLabel={allLabel} />
    );

    const tabs = [
        ...REPORT_CENTRE_TABS.map((t) => ({ id: t.id as string, label: t.label, count: counts?.[t.id] })),
        { id: "approval", label: "In approval", count: approvalCount },
        { id: "tracking", label: "Live progress" },
    ];
    const def = REPORT_CENTRE_TABS.find((t) => t.id === rcTab);
    const statusFilters = rcTab === "all" ? [] : (STATUS_FILTERS[rcTab] ?? []);
    const pageKeys = rows.map((r) => r.key);
    const pageAllSelected = pageKeys.length > 0 && pageKeys.every((k) => selected.has(k));

    const actions = (row: ReportCentreRow, compact = false) => {
        const open = OPEN_STATUSES.includes(row.status);
        return (
            <div className={`flex flex-wrap items-center gap-1.5 ${compact ? "" : "mt-3"}`}>
                <Link
                    href={reportCentreHref(row)}
                    className="rounded-[10px] border border-[#d5e3e8] bg-white px-3 py-1.5 text-[11.5px] font-black text-[#24434d] hover:bg-[#f3f8fa]"
                >
                    {row.report_id ? "View report details" : "View listing"}
                </Link>
                {open && row.owner_role !== "creator" ? (
                    <>
                        <button
                            type="button"
                            disabled={busy === row.key}
                            onClick={() => void remindOne(row)}
                            className="rounded-[10px] bg-[#087c75] px-3 py-1.5 text-[11.5px] font-black text-white hover:bg-[#06655f] disabled:opacity-60"
                        >
                            {busy === row.key ? "Sending…" : "✉ Contact / remind"}
                        </button>
                        <button
                            type="button"
                            onClick={() => whatsApp(row)}
                            className="rounded-[10px] bg-[#e8f8ee] px-3 py-1.5 text-[11.5px] font-black text-[#1f7a46] hover:bg-[#d6f2e1]"
                            title={row.owner_whatsapp ? "Opens WhatsApp in the report owner's chat" : "Opens WhatsApp with the reminder ready; choose the chat"}
                        >
                            💬 WhatsApp
                        </button>
                    </>
                ) : null}
                {row.owner_role === "creator" && row.owner_email && row.status !== "closed" ? (
                    <a
                        href={`mailto:${row.owner_email}?subject=${encodeURIComponent(`CIEL PK · ${row.title}`)}`}
                        className="rounded-[10px] bg-[#087c75] px-3 py-1.5 text-[11.5px] font-black text-white hover:bg-[#06655f]"
                    >
                        ✉ Contact creator
                    </a>
                ) : null}
                {!compact ? (
                    <span className="text-[10.5px] text-[#7a8a93]">
                        {row.last_reminder_at ? `Last reminder ${formatDay(row.last_reminder_at)}` : "No reminder logged"}
                    </span>
                ) : null}
            </div>
        );
    };

    const card = (row: ReportCentreRow) => {
        const outcome = cardOutcome(row, today);
        const idle = daysBetween(row.last_activity_at, today);
        const overdue = OPEN_STATUSES.includes(row.status) && row.report_deadline && row.report_deadline < today;
        return (
            <article key={row.key} className="rounded-[20px] border border-[#d9e3e7] bg-white p-4 shadow-[0_12px_34px_rgba(15,43,54,.06)]" data-report-centre-card={row.status}>
                <div className="flex items-start justify-between gap-2">
                    <label className="flex items-center gap-2 text-[10.5px] font-bold text-[#6b7c86]">
                        <input type="checkbox" checked={selected.has(row.key)} onChange={() => toggleRow(row)} className="h-4 w-4" aria-label={`Select ${row.title}`} />
                        {row.opportunity_code}
                        {row.report_code ? ` · ${row.report_code}` : ""} · {row.category}
                    </label>
                    <StatusTag status={row.status} />
                </div>
                <h3 className="mt-1.5 text-[15px] font-black leading-snug text-[#16313d]">{row.title}</h3>
                <p className="text-[11px] text-[#6b7c86]">{[row.institution, row.department, row.program].filter(Boolean).join(" · ") || "Institution not recorded"}</p>
                <div className="mt-3 flex items-center justify-between text-[11px] text-[#5d6f79]">
                    <span>{row.status === "not_started" ? "Report not initiated" : `${row.sections_complete} of ${row.sections_total} sections complete`}</span>
                    <b className="text-[13px] text-[#16313d]">{row.progress_pct}%</b>
                </div>
                <Bar pct={row.progress_pct} />
                <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-[11px] text-[#3e515b]">
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Report owner</dt>
                        <dd className="font-black text-[#16313d]">
                            {row.owner_name}
                            <span className="font-semibold text-[#7a8a93]"> · {OWNER_ROLE_OPTIONS.find((o) => o.id === row.owner_role)?.label.split(" (")[0]}</span>
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Faculty / supervisor</dt>
                        <dd>{row.instructor || "—"}</dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Last activity</dt>
                        <dd>
                            {formatDay(row.last_activity_at)}
                            {idle !== null ? ` · ${idle}d ago` : ""}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Fieldwork ends</dt>
                        <dd>{formatDay(row.end_date)}</dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Report deadline (+60 days)</dt>
                        <dd>
                            {formatDay(row.report_deadline)}
                            {overdue ? <span className="ml-1 rounded-full bg-[#fdeeec] px-1.5 text-[10px] font-black text-[#b2382b]">Overdue</span> : null}
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Individual hours met</dt>
                        <dd>
                            {hoursMetCount(row)}/{row.members.length} · {row.required_hours}h required
                        </dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">Partner</dt>
                        <dd>{row.partner || "No partner named"}</dd>
                    </div>
                    <div>
                        <dt className="text-[10px] font-bold text-[#8a99a1]">SDGs</dt>
                        <dd>
                            <SdgBadges sdgs={row.sdgs} size="xs" />
                        </dd>
                    </div>
                </dl>
                {row.members.length ? (
                    <p className="mt-2 text-[10.5px] text-[#6b7c86]">
                        {row.members
                            .map((m) => `${m.name}: ${m.approved_hours}h verified${m.logged_hours > m.approved_hours ? ` (+${Math.round((m.logged_hours - m.approved_hours) * 10) / 10}h pending)` : ""}`)
                            .join(" · ")}
                    </p>
                ) : null}
                <WindowInfo row={row} today={today} />
                <div className="mt-3 rounded-[12px] border border-[#e3eaed] bg-[#f8fbfc] px-3 py-2 text-[11px] leading-relaxed text-[#3e515b]">
                    <b className="block text-[10.5px] text-[#16313d]">{outcome.title}</b>
                    {outcome.text}
                </div>
                {actions(row)}
            </article>
        );
    };

    const table = (
        <div className="overflow-x-auto rounded-[16px] border border-[#d9e3e7] bg-white">
            <table className="min-w-[900px] w-full text-left text-[11.5px] text-[#3e515b]">
                <thead className="bg-[#f5f9fa] text-[10.5px] font-black uppercase tracking-wide text-[#6b7c86]">
                    <tr>
                        <th className="px-3 py-2">
                            <input
                                type="checkbox"
                                className="h-4 w-4"
                                aria-label="Select this page"
                                checked={pageAllSelected}
                                onChange={() =>
                                    setSelected((prev) => {
                                        const next = new Map(prev);
                                        if (pageAllSelected) for (const r of rows) next.delete(r.key);
                                        else for (const r of rows) next.set(r.key, r);
                                        return next;
                                    })
                                }
                            />
                        </th>
                        <th className="px-3 py-2">Project / institution</th>
                        <th className="px-3 py-2">Report owner</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Completion</th>
                        <th className="px-3 py-2">Hours met</th>
                        <th className="px-3 py-2">Fieldwork / report deadline</th>
                        <th className="px-3 py-2">Action</th>
                    </tr>
                </thead>
                <tbody>
                    {rows.map((row) => (
                        <tr key={row.key} className="border-t border-[#edf2f4] align-top">
                            <td className="px-3 py-2">
                                <input type="checkbox" className="h-4 w-4" checked={selected.has(row.key)} onChange={() => toggleRow(row)} aria-label={`Select ${row.title}`} />
                            </td>
                            <td className="px-3 py-2">
                                <b className="text-[#16313d]">{row.title}</b>
                                <span className="block text-[10.5px] text-[#7a8a93]">
                                    {row.opportunity_code} · {row.institution || "—"}
                                </span>
                            </td>
                            <td className="px-3 py-2">{row.owner_name}</td>
                            <td className="px-3 py-2">
                                <StatusTag status={row.status} />
                            </td>
                            <td className="w-32 px-3 py-2">
                                {row.progress_pct}%
                                <Bar pct={row.progress_pct} />
                            </td>
                            <td className="px-3 py-2">
                                {hoursMetCount(row)}/{row.members.length}
                            </td>
                            <td className="px-3 py-2">
                                <span className="text-[10.5px] text-[#7a8a93]">Ends {formatDay(row.end_date)}</span>
                                <b className="block">Due {formatDay(row.report_deadline)}</b>
                                <WindowInfo row={row} today={today} />
                            </td>
                            <td className="px-3 py-2">{actions(row, true)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );

    const metric = (label: string, n: number | undefined, target?: ReportCentreTab) => (
        <button
            key={label}
            type="button"
            disabled={!target}
            onClick={() => target && onTabChange(target)}
            className="rounded-[14px] border border-[#dde5ea] bg-white p-3 text-left enabled:hover:border-[#9fd3cb] disabled:cursor-default"
        >
            <span className="block text-[10.5px] font-semibold text-[#70808a]">{label}</span>
            <strong className="block text-lg text-[#16313d]">{n ?? "—"}</strong>
        </button>
    );

    return (
        <div data-report-centre>
            <div className="mb-3.5 grid grid-cols-2 gap-2.5 md:grid-cols-5">
                {metric("Institutions in scope", res?.metrics.institutions)}
                {metric("Published projects", res?.metrics.published, "all")}
                {metric("In progress", res?.metrics.in_progress, "in_progress")}
                {metric("Ready to submit", res?.metrics.ready, "ready")}
                {metric("Verified", res?.metrics.verified, "verified")}
            </div>

            {isReportCentreTab(tab) ? (
                <section className="mb-3.5 rounded-[18px] border border-[#d8e5e8] bg-white p-3.5">
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search project, report code, owner, institution or partner…"
                        className="mb-3 w-full rounded-[10px] border border-[#dde5ea] bg-white px-2.5 py-2 text-[12px]"
                    />
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
                        {MAIN_FILTERS.map((f) => (
                            <div key={f.key}>{multi(f.key, f.label, listFacet(f.facet))}</div>
                        ))}
                    </div>
                    <button
                        type="button"
                        onClick={() => setShowAdvanced((v) => !v)}
                        className="mt-3 text-[11.5px] font-black text-[#087c75] hover:underline"
                        aria-expanded={showAdvanced}
                    >
                        {showAdvanced ? "Hide advanced filters ▲" : "Advanced filters ▼"}
                    </button>
                    {showAdvanced ? (
                        <div className="mt-2 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                            {multi("creator", "Creator type", CREATOR_OPTIONS)}
                            {multi("owner_role", "Report owner role", OWNER_ROLE_OPTIONS)}
                            {multi("work_type", "Community work type", listFacet("work_types"))}
                            {multi("sdg", "SDGs (primary + secondary)", SDG_OPTIONS)}
                            {multi("sdg_target", "SDG target", listFacet("sdg_targets"))}
                            {multi("city", "City", listFacet("cities"))}
                            {multi("mode", "Activity mode", listFacet("modes"))}
                            {multi("visibility", "Visibility", listFacet("visibilities"))}
                            {multi("required_hours", "Required hours", listFacet("required_hours"))}
                            {multi("resource", "Resource declaration", RESOURCE_OPTIONS)}
                            <SelectField label="Team size" value={filters.team_size} onChange={(v) => setFilter("team_size", v)} options={TEAM_SIZE_OPTIONS} />
                            <SelectField label="Section completion" value={filters.progress} onChange={(v) => setFilter("progress", v)} options={PROGRESS_OPTIONS} />
                            <SelectField
                                label="Incomplete section"
                                value={filters.incomplete_section}
                                onChange={(v) => setFilter("incomplete_section", v)}
                                options={REPORT_SECTION_NAMES.map((s) => ({ id: s, label: s }))}
                                allLabel="Any"
                            />
                            <SelectField
                                label="Date type"
                                value={filters.date_field}
                                onChange={(v) => setFilter("date_field", v || "start")}
                                options={DATE_FIELD_OPTIONS.slice(1)}
                                allLabel={DATE_FIELD_OPTIONS[0].label}
                            />
                            <label className="block text-xs font-semibold text-slate-500">
                                From
                                <input
                                    type="date"
                                    value={filters.date_from}
                                    onChange={(e) => setFilter("date_from", e.target.value)}
                                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"
                                />
                            </label>
                            <label className="block text-xs font-semibold text-slate-500">
                                To
                                <input
                                    type="date"
                                    value={filters.date_to}
                                    onChange={(e) => setFilter("date_to", e.target.value)}
                                    className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700"
                                />
                            </label>
                        </div>
                    ) : null}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {chips.map((chip) => (
                            <button
                                key={`${chip.key}:${chip.value ?? ""}`}
                                type="button"
                                onClick={() => {
                                    if (chip.key === "q") setSearch("");
                                    setFilters((f) => removeReportCentreChip(f, chip));
                                    setPage(1);
                                }}
                                className="rounded-full border border-[#cbece4] bg-[#e8f7f3] px-2.5 py-1 text-[10.5px] font-bold text-[#08756b]"
                                title="Remove filter"
                            >
                                {chip.label} ×
                            </button>
                        ))}
                        {chips.length ? (
                            <button type="button" onClick={clearAll} className="text-[11px] font-black text-[#b2382b] hover:underline">
                                Clear all
                            </button>
                        ) : (
                            <span className="text-[11px] text-[#7a8a93]">No filters applied.</span>
                        )}
                        <span className="ml-auto flex gap-2">
                            <button type="button" onClick={saveView} className="rounded-[10px] border border-[#d5e3e8] px-2.5 py-1 text-[11px] font-black text-[#24434d]">
                                Save view
                            </button>
                            <button
                                type="button"
                                onClick={loadView}
                                disabled={!hasSavedView}
                                className="rounded-[10px] border border-[#d5e3e8] px-2.5 py-1 text-[11px] font-black text-[#24434d] disabled:opacity-50"
                            >
                                Load view
                            </button>
                        </span>
                    </div>
                </section>
            ) : null}

            <HubTabs tabs={tabs} active={tab} onChange={(id) => onTabChange(id as ProjectsTab)} />

            {tab === "approval" || tab === "tracking" ? (
                renderOtherTab(tab)
            ) : (
                <>
                    <section className="mb-3.5 rounded-[18px] border border-[#d8e5e8] bg-white p-3.5">
                        <div className="grid grid-cols-1 gap-2 text-[11px] sm:grid-cols-[1fr_auto_1fr]">
                            <div className="rounded-[12px] bg-[#f3f9fb] px-3 py-2">
                                <b className="block text-[#16313d]">01 · Fieldwork</b>
                                <span className="text-[#5d6f79]">Clock in only between project start and end, inclusive.</span>
                            </div>
                            <div className="hidden self-center text-[#9fb1b9] sm:block">→</div>
                            <div className="rounded-[12px] bg-[#f3f9fb] px-3 py-2">
                                <b className="block text-[#16313d]">02 · 60-day reporting window</b>
                                <span className="text-[#5d6f79]">After fieldwork ends, reports remain open until end date + 60 days.</span>
                            </div>
                        </div>
                        {def ? (
                            <p className="mt-2.5 text-[11.5px] leading-relaxed text-[#3e515b]">
                                <b>{def.label}.</b> {def.hint}
                            </p>
                        ) : null}
                        {statusFilters.length ? (
                            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
                                {statusFilters.map((f) =>
                                    f.key === "badge" ? (
                                        <div key={f.key}>{multi("badge", f.label, listFacet("badges"))}</div>
                                    ) : (
                                        <SelectField key={f.key} label={f.label} value={filters[f.key]} onChange={(v) => setFilter(f.key, v)} options={f.options} />
                                    ),
                                )}
                            </div>
                        ) : null}
                        <details className="mt-3" open={Boolean(quick)}>
                            <summary className="cursor-pointer text-[11.5px] font-black text-[#24434d]">Smart monitoring · operational alerts</summary>
                            <div className="mt-2 flex flex-wrap gap-1.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuick("");
                                        setPage(1);
                                    }}
                                    className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${!quick ? "border-[#087c75] bg-[#087c75] text-white" : "border-[#dce6ea] bg-white text-[#52636e]"}`}
                                >
                                    All alerts
                                </button>
                                {REPORT_CENTRE_QUICK_FILTERS.map((q) => (
                                    <button
                                        key={q.id}
                                        type="button"
                                        onClick={() => {
                                            setQuick(quick === q.id ? "" : q.id);
                                            setPage(1);
                                        }}
                                        className={`rounded-full border px-2.5 py-1 text-[10.5px] font-bold ${quick === q.id ? "border-[#087c75] bg-[#087c75] text-white" : "border-[#dce6ea] bg-white text-[#52636e]"}`}
                                    >
                                        {q.label} · {res?.quick_counts?.[q.id] ?? 0}
                                    </button>
                                ))}
                            </div>
                        </details>
                    </section>

                    <div className="mb-2 flex flex-wrap items-center gap-2">
                        <strong className="mr-auto text-[13px] text-[#16313d]">Project results</strong>
                        <select
                            aria-label="Sort"
                            value={sort}
                            onChange={(e) => {
                                setSort(e.target.value as ReportCentreSort);
                                setPage(1);
                            }}
                            className="h-9 rounded-[10px] border border-[#dde5ea] bg-white px-2 text-[11.5px]"
                        >
                            {REPORT_CENTRE_SORTS.map((s) => (
                                <option key={s.id} value={s.id}>
                                    {s.label}
                                </option>
                            ))}
                        </select>
                        {(["cards", "table"] as const).map((l) => (
                            <button
                                key={l}
                                type="button"
                                onClick={() => setLayout(l)}
                                className={`h-9 rounded-[10px] border px-3 text-[11.5px] font-black ${layout === l ? "border-[#087c75] bg-[#087c75] text-white" : "border-[#dde5ea] bg-white text-[#24434d]"}`}
                            >
                                {l === "cards" ? "Cards" : "Table"}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => void exportCsv()}
                            disabled={busy === "export" || !res?.total}
                            className="h-9 rounded-[10px] border border-[#dde5ea] bg-white px-3 text-[11.5px] font-black text-[#24434d] disabled:opacity-50"
                        >
                            {busy === "export" ? "Exporting…" : "Export CSV"}
                        </button>
                    </div>
                    <div className="mb-3 flex flex-wrap items-center gap-3 text-[11.5px] text-[#5d6f79]">
                        <span className="mr-auto">
                            <b className="text-[#16313d]">{(res?.total ?? 0).toLocaleString()}</b> matching projects · {selected.size} selected
                        </span>
                        <label className="flex items-center gap-1.5">
                            <input type="checkbox" className="h-4 w-4" checked={allMatchingSelected} disabled={busy === "select" || !res?.total} onChange={() => void toggleAllMatching()} />
                            Select all matching
                        </label>
                        <button
                            type="button"
                            disabled={!remindableSelected.length || busy === "bulk"}
                            onClick={() => setBulkOpen(true)}
                            className="rounded-[10px] bg-[#087c75] px-3 py-1.5 text-[11.5px] font-black text-white disabled:opacity-50"
                        >
                            Bulk reminder{remindableSelected.length ? ` (${remindableSelected.length})` : ""}
                        </button>
                    </div>

                    {loading && !res ? (
                        <p className="text-sm text-slate-500">Loading…</p>
                    ) : failed && !res ? (
                        <EmptyPanel title="Could not load projects" text="The Project & Report Centre did not respond. Refresh to try again." />
                    ) : rows.length === 0 ? (
                        <EmptyPanel
                            title="No projects match these filters"
                            text="Try another status, remove a filter, or clear the smart monitoring alert."
                        />
                    ) : layout === "cards" ? (
                        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">{rows.map(card)}</div>
                    ) : (
                        table
                    )}

                    {res && res.total_pages > 1 ? (
                        <div className="mt-3 flex items-center justify-center gap-2 text-[11.5px]">
                            <button
                                type="button"
                                disabled={page <= 1}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="rounded-[10px] border border-[#dde5ea] bg-white px-3 py-1.5 font-black disabled:opacity-40"
                            >
                                ← Previous
                            </button>
                            <span>
                                Page {res.page} of {res.total_pages}
                            </span>
                            <button
                                type="button"
                                disabled={page >= res.total_pages}
                                onClick={() => setPage((p) => p + 1)}
                                className="rounded-[10px] border border-[#dde5ea] bg-white px-3 py-1.5 font-black disabled:opacity-40"
                            >
                                Next →
                            </button>
                        </div>
                    ) : null}
                </>
            )}

            <ConfirmDialog
                open={bulkOpen}
                title="Send bulk reminder?"
                description={`CIEL PK's standard "Complete your report ASAP" email and in-app notice goes to the students on ${remindableSelected.length} selected open report${remindableSelected.length === 1 ? "" : "s"}. A team reminder reaches every student with an open report on that project. Anyone already reminded today, or whose report is submitted, is skipped.`}
                confirmLabel="Send reminders"
                loading={busy === "bulk"}
                onConfirm={() => void sendBulk()}
                onCancel={() => setBulkOpen(false)}
            />
        </div>
    );
}
