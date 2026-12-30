"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
    Activity,
    Banknote,
    Clock,
    Download,
    Gauge,
    Handshake,
    Loader2,
    Package,
    RefreshCw,
    Users,
} from "lucide-react";
import { authenticatedFetch } from "@/utils/api";
import SdgContributionPanel from "@/components/ciel/sdg/SdgContributionPanel";
import { sdgContributionFromLedger } from "@/utils/sdgContribution";
import { programmesLine, type ReportFacultyRow } from "./reportModel";

type InKind = { type: string; unit: string; quantity: number; entries: number; projects: number; items?: string[] };
type ActivityRow = { activity: string; projects: number; hours: number; peopleServed: number };

type SupervisorRow = {
    key: string;
    supervisor: string;
    email: string | null;
    students: number;
    projects: number;
    hours: number;
    peopleServed: number;
};

type ImpactSummary = {
    generated_at: string;
    /** Older backends do not send this (always every faculty). */
    scope?: { faculty: string | null; supervisor?: { key: string; name: string } | null };
    /** engagement is null in a faculty view (attendance is not split by faculty). */
    hours: { verified: number; engagement: number | null };
    partner_organisations: {
        count: number;
        names: string[];
        distinct_count?: number;
        distinct?: { name: string; variants: string[] }[];
        left_out?: string[];
    };
    people_served: number;
    people_serving: number;
    cash: { deployed_pkr: number; out_of_pocket_pkr: number };
    volunteer_time_value_pkr: number;
    dividend_hourly_rate_pkr: number;
    in_kind_resources: InKind[];
    activities: ActivityRow[];
    /** Per goal; a project counts under every goal it is tagged to, with its full hours. Older backends omit partners. */
    sdgs?: { number: number; projects: number; hours: number; people_served: number; partners?: number }[];
    /** Older backends do not send this yet. */
    faculties?: ReportFacultyRow[];
    /** Faculty supervisors (teachers) on record; key "u:<id>", "e:<email>", "n:<name>" or "none". */
    supervisors?: SupervisorRow[];
    verified_records: number;
    verified_by_path: Record<string, number>;
    universities: number;
    cities: {
        name: string;
        verified_hours: number;
        people_served: number;
        people_serving: number;
        cash_pkr: number;
        verified_reports: number;
    }[];
};

const REFRESH_MS = 60_000;

type ImpactFilters = { faculty: string; supervisor: string };

/** "?faculty=…&supervisor=…" for the chosen filters ("" when none). */
function filterQuery(f: ImpactFilters): string {
    const q = new URLSearchParams();
    if (f.faculty) q.set("faculty", f.faculty);
    if (f.supervisor) q.set("supervisor", f.supervisor);
    const s = q.toString();
    return s ? `?${s}` : "";
}

function impactSummaryUrl(f: ImpactFilters): string {
    return `/api/v1/admin/impact-summary${filterQuery(f)}`;
}
const nf = new Intl.NumberFormat("en-PK");
const n = (v: number | null | undefined) => nf.format(Math.round(Number(v) || 0));
const pkr = (v: number | null | undefined) => `PKR ${n(v)}`;
const qty = (v: number) => (Number.isInteger(v) ? nf.format(v) : nf.format(Math.round(v * 100) / 100));

function timeLabel(iso: string | null): string {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
        ? ""
        : d.toLocaleTimeString("en-PK", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function StatCard({
    icon: Icon,
    label,
    value,
    note,
}: {
    icon: typeof Clock;
    label: string;
    value: string;
    note?: string;
}) {
    return (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" data-ciel-impact-card={label}>
            <div className="flex items-center gap-2 text-sm font-medium text-slate-500">
                <Icon className="h-4 w-4 text-teal-600" />
                {label}
            </div>
            <div className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">{value}</div>
            {note ? <p className="mt-1 text-xs leading-relaxed text-slate-500">{note}</p> : null}
        </div>
    );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
    return (
        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-base font-semibold text-slate-900">{title}</h2>
            {hint ? <p className="mt-1 text-xs text-slate-500">{hint}</p> : null}
            <div className="mt-4">{children}</div>
        </section>
    );
}

const th = "px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-slate-500";
const thNum = "px-3 py-2 text-right text-xs font-semibold uppercase tracking-wide text-slate-500";
const td = "px-3 py-2 text-sm text-slate-700";
const tdNum = "px-3 py-2 text-right text-sm tabular-nums text-slate-700";

/**
 * Non-cash resources, one row per category and unit. What was given (the students' short notes)
 * stays folded away so the table stays compact; "What was given (N)" opens it across the full width.
 */
function InKindTable({ rows }: { rows: InKind[] }) {
    const [open, setOpen] = useState<Set<string>>(() => new Set());
    const toggle = (key: string) =>
        setOpen((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    return (
        <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] table-fixed divide-y divide-slate-100" data-ciel-impact-inkind>
                <colgroup>
                    <col className="w-[46%]" />
                    <col className="w-[13%]" />
                    <col className="w-[17%]" />
                    <col className="w-[12%]" />
                    <col className="w-[12%]" />
                </colgroup>
                <thead>
                    <tr>
                        <th className={th}>Resource</th>
                        <th className={thNum}>Quantity</th>
                        <th className={th}>Unit</th>
                        <th className={thNum}>Projects</th>
                        <th className={thNum}>Entries</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => {
                        const key = `${r.type}|${r.unit}`;
                        const items = r.items ?? [];
                        const isOpen = open.has(key);
                        return (
                            <Fragment key={key}>
                                <tr className="align-top">
                                    <td className={td}>
                                        <div className="line-clamp-2 font-medium text-slate-800" title={r.type}>
                                            {r.type}
                                        </div>
                                        {items.length ? (
                                            <button
                                                type="button"
                                                onClick={() => toggle(key)}
                                                aria-expanded={isOpen}
                                                className="mt-0.5 text-xs font-medium text-teal-700 hover:underline"
                                                data-ciel-impact-materials-toggle
                                            >
                                                {isOpen ? "Hide details" : `What was given (${items.length})`}
                                            </button>
                                        ) : null}
                                    </td>
                                    <td className={tdNum}>{r.quantity > 0 ? qty(r.quantity) : "—"}</td>
                                    <td className={td}>
                                        <div className="truncate" title={r.unit || undefined}>
                                            {r.unit || "—"}
                                        </div>
                                    </td>
                                    <td className={tdNum}>{n(r.projects)}</td>
                                    <td className={tdNum}>{n(r.entries)}</td>
                                </tr>
                                {isOpen && items.length ? (
                                    <tr>
                                        <td colSpan={5} className="bg-slate-50 px-3 pb-3 pt-1">
                                            <ul
                                                className="grid gap-x-6 gap-y-1 text-xs leading-5 text-slate-600 sm:grid-cols-2"
                                                data-ciel-impact-materials
                                            >
                                                {items.map((item, i) => (
                                                    <li
                                                        key={i}
                                                        className="line-clamp-2 before:mr-1.5 before:text-teal-600 before:content-['•']"
                                                        title={item}
                                                    >
                                                        {item}
                                                    </li>
                                                ))}
                                            </ul>
                                        </td>
                                    </tr>
                                ) : null}
                            </Fragment>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

export default function AdminImpactSummaryPage() {
    const [data, setData] = useState<ImpactSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const inFlight = useRef(false);
    // Faculty (department / school) and faculty-supervisor filters ("" = all), kept in the URL so
    // the view and its PDF can be shared.
    const [filters, setFilters] = useState<ImpactFilters>({ faculty: "", supervisor: "" });
    const filtersRef = useRef<ImpactFilters>({ faculty: "", supervisor: "" });
    const [facultyReady, setFacultyReady] = useState(false);
    const faculty = filters.faculty;
    const supervisor = filters.supervisor;
    useEffect(() => {
        const q = new URLSearchParams(window.location.search);
        const f = { faculty: q.get("faculty")?.trim() || "", supervisor: q.get("supervisor")?.trim() || "" };
        filtersRef.current = f;
        setFilters(f);
        setFacultyReady(true);
    }, []);

    const load = useCallback(async (manual = false, force = false) => {
        if (inFlight.current && !force) return;
        inFlight.current = true;
        if (manual) setRefreshing(true);
        const wanted = filtersRef.current;
        try {
            const res = await authenticatedFetch(impactSummaryUrl(wanted), { cache: "no-store" });
            if (!res?.ok) throw new Error(res?.status === 403 ? "Only CIEL PK admins can see this page." : "Could not load the impact summary.");
            const body = (await res.json()) as { data?: ImpactSummary };
            if (!body?.data) throw new Error("Could not load the impact summary.");
            // The filter changed while this was loading: a newer request is on its way.
            if (wanted !== filtersRef.current) return;
            setData(body.data);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : "Could not load the impact summary.");
        } finally {
            inFlight.current = false;
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    const chooseFilters = (patch: Partial<ImpactFilters>) => {
        const next = { ...filtersRef.current, ...patch };
        filtersRef.current = next;
        setFilters(next);
        const url = new URL(window.location.href);
        for (const k of ["faculty", "supervisor"] as const) {
            if (next[k]) url.searchParams.set(k, next[k]);
            else url.searchParams.delete(k);
        }
        window.history.replaceState(null, "", url.toString());
        setRefreshing(true);
        void load(true, true);
    };
    const chooseFaculty = (next: string) => chooseFilters({ faculty: next });
    const chooseSupervisor = (next: string) => chooseFilters({ supervisor: next });

    useEffect(() => {
        if (!facultyReady) return;
        void load();
        const timer = window.setInterval(() => {
            if (document.visibilityState === "visible") void load();
        }, REFRESH_MS);
        const onVisible = () => {
            if (document.visibilityState === "visible") void load();
        };
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [load, facultyReady]);

    const totalInKindEntries = data?.in_kind_resources.reduce((a, r) => a + r.entries, 0) ?? 0;
    const partnerList =
        data?.partner_organisations.distinct ?? data?.partner_organisations.names.map((name) => ({ name, variants: [] as string[] })) ?? [];
    const partnerCount = data?.partner_organisations.distinct_count ?? data?.partner_organisations.count ?? 0;
    const leftOut = data?.partner_organisations.left_out ?? [];
    const namedActivities = data?.activities.filter((a) => a.activity !== "Not specified") ?? [];
    const scopedFaculty = data?.scope?.faculty || "";
    const facultyChoices = (data?.faculties ?? []).map((f) => f.faculty);
    const scopedSupervisor = data?.scope?.supervisor ?? null;
    const supervisorRows = data?.supervisors ?? [];
    // Two supervisors with one name: tell them apart by email.
    const supervisorLabel = (r: SupervisorRow) =>
        r.email && supervisorRows.filter((x) => x.supervisor === r.supervisor).length > 1 ? `${r.supervisor} (${r.email})` : r.supervisor;
    const filtered = Boolean(scopedFaculty || scopedSupervisor);

    return (
        <div className="min-w-0 max-w-full p-4 sm:p-8">
            <div className="mb-8 flex flex-col gap-4 border-b border-slate-200/80 pb-8">
                <div className="flex min-w-0 items-start gap-4">
                    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-teal-600 to-slate-900 text-white shadow-lg">
                        <Gauge className="h-7 w-7" />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Impact summary</h1>
                        <p className="mt-1 max-w-2xl text-sm text-slate-500 sm:text-base">
                            Live totals from every CIEL PK-verified community service record. Test listings, test
                            organisations and filler partner names are left out.
                            {filtered ? " Clear the filters for the homepage figures." : " Same figures as the public homepage."}
                        </p>
                    </div>
                </div>
                <div className="flex flex-wrap items-center gap-3 sm:pl-[72px]">
                    <label className="inline-flex items-center gap-2 text-sm text-slate-600">
                        <span className="font-medium">Faculty</span>
                        <select
                            value={faculty}
                            onChange={(e) => chooseFaculty(e.target.value)}
                            className="max-w-[260px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm"
                            data-ciel-impact-faculty-filter
                        >
                            <option value="">All faculties</option>
                            {facultyChoices.map((f) => (
                                <option key={f} value={f}>
                                    {f}
                                </option>
                            ))}
                            {faculty && !facultyChoices.includes(faculty) ? <option value={faculty}>{faculty}</option> : null}
                        </select>
                    </label>
                    <label className="inline-flex items-center gap-2 text-sm text-slate-600">
                        <span className="font-medium">Faculty supervisor</span>
                        <select
                            value={supervisor}
                            onChange={(e) => chooseSupervisor(e.target.value)}
                            className="max-w-[260px] rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 shadow-sm"
                            data-ciel-impact-supervisor-filter
                        >
                            <option value="">All supervisors</option>
                            {supervisorRows.map((r) => (
                                <option key={r.key} value={r.key}>
                                    {supervisorLabel(r)}
                                </option>
                            ))}
                            {supervisor && !supervisorRows.some((r) => r.key === supervisor) ? (
                                <option value={supervisor}>{scopedSupervisor?.name || "Selected supervisor"}</option>
                            ) : null}
                        </select>
                    </label>
                    {data ? (
                        <span className="inline-flex items-center gap-1.5 text-xs text-slate-500" data-ciel-impact-updated>
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            Live · updated {timeLabel(data.generated_at)}
                        </span>
                    ) : null}
                    <button
                        type="button"
                        onClick={() => void load(true)}
                        disabled={refreshing || loading}
                        className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
                        data-ciel-impact-refresh
                    >
                        <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
                        Refresh
                    </button>
                    <Link
                        href={`/dashboard/admin/impact-summary/report${filterQuery(filters) ? `${filterQuery(filters)}&print=1` : "?print=1"}`}
                        target="_blank"
                        rel="noopener"
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-3 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
                        data-ciel-impact-download
                    >
                        <Download className="h-4 w-4" />
                        Download PDF
                    </Link>
                </div>
            </div>

            {loading && !data ? (
                <div className="flex items-center gap-2 text-sm text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" /> Loading the latest figures…
                </div>
            ) : null}
            {error ? (
                <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
                    {error}
                    {data ? " Showing the last figures loaded." : ""}
                </div>
            ) : null}

            {data ? (
                <>
                    {filtered ? (
                        <div
                            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-900"
                            data-ciel-impact-faculty-banner
                        >
                            <span>
                                {scopedFaculty ? (
                                    <>
                                        <b>{scopedFaculty}</b> students
                                    </>
                                ) : null}
                                {scopedFaculty && scopedSupervisor ? " supervised by " : null}
                                {scopedSupervisor ? (
                                    <>
                                        {scopedFaculty ? null : "Projects supervised by "}
                                        <b>{scopedSupervisor.name}</b>
                                    </>
                                ) : null}{" "}
                                only: every figure below is for this selection.
                                {scopedFaculty
                                    ? " A team with students from several faculties counts by its share of students from this faculty."
                                    : ""}
                            </span>
                            <button
                                type="button"
                                onClick={() => chooseFilters({ faculty: "", supervisor: "" })}
                                className="rounded-lg border border-teal-300 bg-white px-3 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                            >
                                Show everything
                            </button>
                        </div>
                    ) : null}
                    <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        <StatCard
                            icon={Clock}
                            label="No. of hours"
                            value={n(data.hours.verified)}
                            note={
                                data.hours.engagement == null
                                    ? "Verified hours on approved reports."
                                    : `Verified hours on approved reports. All approved attendance: ${n(data.hours.engagement)} hours.`
                            }
                        />
                        <StatCard
                            icon={Handshake}
                            label="No. of partner organizations"
                            value={n(partnerCount)}
                            note={
                                partnerCount !== data.partner_organisations.count
                                    ? `Distinct organizations on verified work. ${n(data.partner_organisations.count)} names are recorded (the homepage count); duplicate spellings are merged here.`
                                    : "Distinct partners named on verified work (listed below)."
                            }
                        />
                        <StatCard
                            icon={Users}
                            label="People served in community"
                            value={n(data.people_served)}
                            note={`As written on verified reports. ${n(data.people_serving)} students served.`}
                        />
                        <StatCard
                            icon={Banknote}
                            label="Resources in cash"
                            value={pkr(data.cash.deployed_pkr)}
                            note={`Students' own money: ${pkr(data.cash.out_of_pocket_pkr)}. Volunteer time worth ${pkr(data.volunteer_time_value_pkr)} (at PKR ${data.dividend_hourly_rate_pkr}/hour).`}
                        />
                        <StatCard
                            icon={Package}
                            label="Other kinds of resources deployed"
                            value={`${n(data.in_kind_resources.length)} kinds`}
                            note={`${n(totalInKindEntries)} non-cash entries: materials, food, kits, venue, transport and more (below).`}
                        />
                        <StatCard
                            icon={Activity}
                            label="Kind of activities conducted"
                            value={`${n(namedActivities.length)} kinds`}
                            note={
                                namedActivities.length
                                    ? `Most common: ${namedActivities
                                          .slice(0, 3)
                                          .map((a) => a.activity)
                                          .join(", ")}.`
                                    : "No activity kinds recorded yet."
                            }
                        />
                    </div>

                    <Section
                        title="Other kinds of resources deployed"
                        hint="Non-cash resources from Section 6 of verified reports. Open “What was given” for the students’ own short notes. A team’s copies of one report are counted once."
                    >
                        {data.in_kind_resources.length ? (
                            <InKindTable rows={data.in_kind_resources} />
                        ) : (
                            <p className="text-sm text-slate-500">No non-cash resources on verified reports yet.</p>
                        )}
                    </Section>

                    <Section
                        title="Kind of activities conducted"
                        hint="From the activities on each verified report and approved Quick Community Work. A project with several kinds of activity counts under each, so the rows add up to more than the totals."
                    >
                        {data.activities.length ? (
                            <div className="overflow-x-auto">
                                <table className="min-w-full divide-y divide-slate-100" data-ciel-impact-activities>
                                    <thead>
                                        <tr>
                                            <th className={th}>Activity</th>
                                            <th className={thNum}>Projects</th>
                                            <th className={thNum}>Hours</th>
                                            <th className={thNum}>People served</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {data.activities.map((a) => (
                                            <tr key={a.activity}>
                                                <td className={td}>{a.activity}</td>
                                                <td className={tdNum}>{n(a.projects)}</td>
                                                <td className={tdNum}>{n(a.hours)}</td>
                                                <td className={tdNum}>{n(a.peopleServed)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">No activities recorded yet.</p>
                        )}
                    </Section>

                    <SdgContributionPanel
                        className="!my-0 mb-6"
                        data={sdgContributionFromLedger(data.sdgs ?? [])}
                        title="SDG contribution"
                        lead={`Verified Community Service and approved Quick Community Work on each UN Sustainable Development Goal${data.scope?.faculty || data.scope?.supervisor ? ", for the faculty / supervisor chosen above" : " across CIEL PK"}.`}
                        recordWord={["project", "projects"]}
                    />

                    <Section
                        title={`Partner organizations (${n(partnerCount)})`}
                        hint={
                            partnerList.some((p) => p.variants.length) || leftOut.length
                                ? `Other spellings of the same organization are shown in brackets.${leftOut.length ? ` Not counted (lists of people, not an organization): ${leftOut.join("; ")}.` : ""}`
                                : "One name per partner however it was typed."
                        }
                    >
                        <div className="flex flex-wrap gap-2" data-ciel-impact-partners>
                            {partnerList.map((p) => (
                                <span
                                    key={p.name}
                                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs text-slate-700"
                                    title={p.variants.length ? `Also written: ${p.variants.join(", ")}` : undefined}
                                >
                                    {p.name}
                                    {p.variants.length ? <span className="text-slate-400"> ({p.variants.join(", ")})</span> : null}
                                </span>
                            ))}
                        </div>
                    </Section>

                    <Section
                        title="By faculty"
                        hint="From each student’s programme at signup. Click a faculty to see every figure for it alone. A team with students from several faculties counts as a project under each; its hours and people served are shared by how many students each faculty has, so those columns add up to the all-faculty totals."
                    >
                        {data.faculties?.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[620px] table-fixed divide-y divide-slate-100" data-ciel-impact-faculties>
                                    <colgroup>
                                        <col style={{ width: "52%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                    </colgroup>
                                    <thead>
                                        <tr>
                                            <th className={th}>Faculty</th>
                                            <th className={thNum}>Students</th>
                                            <th className={thNum}>Projects</th>
                                            <th className={thNum}>Hours</th>
                                            <th className={thNum}>People served</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {data.faculties.map((f) => (
                                            <tr key={f.faculty} className={f.faculty === scopedFaculty ? "bg-teal-50" : undefined}>
                                                <td className={td + " min-w-0"}>
                                                    <button
                                                        type="button"
                                                        onClick={() => chooseFaculty(f.faculty === scopedFaculty ? "" : f.faculty)}
                                                        className="text-left font-medium text-teal-800 hover:underline"
                                                        title={f.faculty === scopedFaculty ? "Show all faculties" : `Show ${f.faculty} only`}
                                                    >
                                                        {f.faculty}
                                                    </button>
                                                    {f.programmes.length ? (
                                                        <span className="mt-0.5 block truncate text-xs text-slate-500" title={programmesLine(f.programmes, 50)}>
                                                            {programmesLine(f.programmes)}
                                                        </span>
                                                    ) : null}
                                                </td>
                                                <td className={tdNum}>{n(f.students)}</td>
                                                <td className={tdNum}>{n(f.projects)}</td>
                                                <td className={tdNum}>{n(f.hours)}</td>
                                                <td className={tdNum}>{n(f.peopleServed)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">No faculty-wise figures yet.</p>
                        )}
                    </Section>

                    <Section
                        title="By faculty supervisor"
                        hint="The faculty member on record for each verified report (the reviewing faculty, the listing’s faculty or the supervisor named on the report). Click a name to see every figure for their projects."
                    >
                        {supervisorRows.length ? (
                            <div className="overflow-x-auto">
                                <table className="w-full min-w-[620px] table-fixed divide-y divide-slate-100" data-ciel-impact-supervisors>
                                    <colgroup>
                                        <col style={{ width: "52%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                        <col style={{ width: "12%" }} />
                                    </colgroup>
                                    <thead>
                                        <tr>
                                            <th className={th}>Faculty supervisor</th>
                                            <th className={thNum}>Students</th>
                                            <th className={thNum}>Projects</th>
                                            <th className={thNum}>Hours</th>
                                            <th className={thNum}>People served</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                        {supervisorRows.map((r) => (
                                            <tr key={r.key} className={r.key === scopedSupervisor?.key ? "bg-teal-50" : undefined}>
                                                <td className={td + " min-w-0"}>
                                                    <button
                                                        type="button"
                                                        onClick={() => chooseSupervisor(r.key === scopedSupervisor?.key ? "" : r.key)}
                                                        className="text-left font-medium text-teal-800 hover:underline"
                                                        title={r.key === scopedSupervisor?.key ? "Show all supervisors" : `Show ${r.supervisor} only`}
                                                    >
                                                        {supervisorLabel(r)}
                                                    </button>
                                                </td>
                                                <td className={tdNum}>{n(r.students)}</td>
                                                <td className={tdNum}>{n(r.projects)}</td>
                                                <td className={tdNum}>{n(r.hours)}</td>
                                                <td className={tdNum}>{n(r.peopleServed)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="text-sm text-slate-500">No supervisor figures yet.</p>
                        )}
                    </Section>

                    <Section title="By city" hint="Records without a city are in the totals but not in this table.">
                        <div className="overflow-x-auto">
                            <table className="min-w-full divide-y divide-slate-100">
                                <thead>
                                    <tr>
                                        <th className={th}>City</th>
                                        <th className={thNum}>Hours</th>
                                        <th className={thNum}>People served</th>
                                        <th className={thNum}>Students</th>
                                        <th className={thNum}>Cash (PKR)</th>
                                        <th className={thNum}>Records</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {data.cities.map((c) => (
                                        <tr key={c.name}>
                                            <td className={td}>{c.name}</td>
                                            <td className={tdNum}>{n(c.verified_hours)}</td>
                                            <td className={tdNum}>{n(c.people_served)}</td>
                                            <td className={tdNum}>{n(c.people_serving)}</td>
                                            <td className={tdNum}>{n(c.cash_pkr)}</td>
                                            <td className={tdNum}>{n(c.verified_reports)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </Section>
                </>
            ) : null}
        </div>
    );
}
