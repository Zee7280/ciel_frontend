"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { authenticatedFetch } from "@/utils/api";
import {
    activitiesForReport,
    facultiesForReport,
    inKindByCategory,
    programmesLine,
    reportDate,
    reportFileName,
    type ReportActivityRow,
    type ReportFacultyRow,
    type ReportInKindRow,
} from "../reportModel";

type Summary = {
    generated_at: string;
    scope?: { faculty: string | null; supervisor?: { key: string; name: string } | null };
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
    in_kind_resources: ReportInKindRow[];
    activities: ReportActivityRow[];
    faculties?: ReportFacultyRow[];
    verified_records: number;
    verified_by_path: Record<string, number>;
    cities: { name: string; verified_hours: number }[];
    sdgs?: { number: number }[];
};

const nf = new Intl.NumberFormat("en-PK");
const n = (v: number | null | undefined) => nf.format(Math.round(Number(v) || 0));

function timeLabel(iso: string): string {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Karachi" }).format(d);
}

/** CSS for the report sheet and the printed A4 pages (scoped to .ciel-report). */
function reportCss(footer: string): string {
    const footerText = footer.replace(/["\\]/g, "");
    return `
@page { size: A4; margin: 14mm 15mm 16mm 15mm;
  @bottom-left { content: "${footerText}"; font: 7.5pt -apple-system, "Helvetica Neue", Arial, sans-serif; color: #64748b; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 7.5pt -apple-system, "Helvetica Neue", Arial, sans-serif; color: #64748b; }
}
@media print {
  html, body, .dashboard-shell { background: #fff !important; }
  .ciel-report-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
}
.ciel-report { font-family: -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111827; font-size: 9.6pt; line-height: 1.42; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ciel-report * { box-sizing: border-box; }
.ciel-report .lh { display: flex; align-items: center; gap: 13px; padding-bottom: 9px; border-bottom: 2px solid #0b5f5a; }
.ciel-report .lh img { width: 58px; height: 58px; }
.ciel-report .org { font-size: 13pt; font-weight: 700; }
.ciel-report .tag { font-size: 8.6pt; color: #4b5563; }
.ciel-report .meta { margin-left: auto; text-align: right; font-size: 8.6pt; color: #4b5563; line-height: 1.55; }
.ciel-report .meta b { color: #111827; }
.ciel-report .subj { margin: 16px 0 4px; font-size: 15pt; font-weight: 700; color: #0b5f5a; }
.ciel-report .intro { margin: 0 0 10px; color: #374151; }
.ciel-report h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .6px; color: #0b5f5a; margin: 14px 0 5px; font-weight: 700; }
.ciel-report table { width: 100%; border-collapse: collapse; }
.ciel-report th { background: #0b5f5a; color: #fff; font-size: 8pt; font-weight: 600; text-transform: uppercase; letter-spacing: .4px; text-align: left; padding: 6px 8px; }
.ciel-report td { padding: 6px 8px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
.ciel-report tbody tr:nth-child(even) td { background: #f6faf9; }
.ciel-report tr { break-inside: avoid; }
.ciel-report .kpi td { padding: 8px; }
.ciel-report .c { width: 26px; text-align: center; color: #0b5f5a; font-weight: 700; }
.ciel-report .ind { font-weight: 600; width: 31%; }
.ciel-report .fig { font-size: 13pt; font-weight: 700; white-space: nowrap; width: 22%; }
.ciel-report .basis { color: #4b5563; font-size: 8.8pt; }
.ciel-report .r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ciel-report .sm td, .ciel-report .sm th { font-size: 8.4pt; padding: 3.6px 8px; }
.ciel-report .eg { display: block; color: #6b7280; font-size: 7.6pt; margin-top: 1px; }
.ciel-report .cov { display: grid; grid-template-columns: repeat(5, 1fr); border: 1px solid #d1e5e2; border-radius: 4px; }
.ciel-report .cov div { padding: 8px 6px; text-align: center; border-right: 1px solid #d1e5e2; }
.ciel-report .cov div:last-child { border-right: 0; }
.ciel-report .cov b { display: block; font-size: 13pt; color: #0b5f5a; }
.ciel-report .cov span { font-size: 7.8pt; color: #4b5563; }
.ciel-report .foot { font-size: 8pt; color: #4b5563; margin: 5px 0 0; }
.ciel-report .notes { margin: 0; padding-left: 16px; font-size: 8.4pt; color: #374151; list-style: decimal; }
.ciel-report .notes li { margin-bottom: 3px; }
.ciel-report .partners { columns: 3; column-gap: 14px; margin: 0; padding-left: 24px; font-size: 8.2pt; line-height: 1.38; list-style: decimal; }
.ciel-report .partners li { break-inside: avoid; }
.ciel-report .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 46px; margin-top: 40px; font-size: 8.8pt; break-inside: avoid; }
.ciel-report .sign div { border-top: 1px solid #6b7280; padding-top: 4px; color: #374151; }
.ciel-report .pb { break-before: page; }
.ciel-report .keep { break-inside: avoid; }
@media screen { .ciel-report .pb { margin-top: 28px; border-top: 1px dashed #cbd5e1; padding-top: 18px; } }
@media screen and (max-width: 640px) {
  .ciel-report .cov { grid-template-columns: repeat(2, 1fr); }
  .ciel-report .partners { columns: 1; }
  .ciel-report .lh { flex-wrap: wrap; }
  .ciel-report .meta { margin-left: 0; text-align: left; }
}`;
}

export default function ImpactSummaryReportPage() {
    const [data, setData] = useState<Summary | null>(null);
    const [error, setError] = useState<string | null>(null);
    const printed = useRef(false);

    useEffect(() => {
        let cancelled = false;
        void (async () => {
            try {
                // Opened from a filtered view: the report is for that faculty and / or supervisor only.
                const here = new URLSearchParams(window.location.search);
                const q = new URLSearchParams();
                for (const k of ["faculty", "supervisor"]) {
                    const v = here.get(k)?.trim();
                    if (v) q.set(k, v);
                }
                const res = await authenticatedFetch(
                    `/api/v1/admin/impact-summary${q.toString() ? `?${q.toString()}` : ""}`,
                    { cache: "no-store" },
                );
                if (!res?.ok)
                    throw new Error(res?.status === 403 ? "Only CIEL PK admins can open this report." : "Could not load the figures.");
                const body = (await res.json().catch(() => null)) as { data?: Summary } | null;
                if (!body?.data) throw new Error("Could not load the figures.");
                if (!cancelled) setData(body.data);
            } catch (e) {
                if (!cancelled) setError(e instanceof Error ? e.message : "Could not load the figures.");
            }
        })();
        return () => {
            cancelled = true;
        };
    }, []);

    const savePdf = useCallback(() => {
        if (!data) return;
        const previous = document.title;
        document.title = reportFileName(
            data.generated_at,
            [data.scope?.faculty, data.scope?.supervisor?.name].filter(Boolean).join(" "),
        );
        const restore = () => {
            document.title = previous;
            window.removeEventListener("afterprint", restore);
        };
        window.addEventListener("afterprint", restore);
        window.print();
    }, [data]);

    // Opened from "Download PDF": offer the save dialog once the report and its logo are ready.
    useEffect(() => {
        if (!data || printed.current) return;
        if (new URLSearchParams(window.location.search).get("print") !== "1") return;
        printed.current = true;
        const logo = document.querySelector<HTMLImageElement>("[data-ciel-report-logo]");
        const go = () => window.setTimeout(savePdf, 300);
        if (logo && !logo.complete) {
            logo.addEventListener("load", go, { once: true });
            logo.addEventListener("error", go, { once: true });
        } else go();
    }, [data, savePdf]);

    if (error) {
        return (
            <div className="p-6">
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
            </div>
        );
    }
    if (!data) {
        return (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing the report…
            </div>
        );
    }

    const date = reportDate(data.generated_at);
    const time = timeLabel(data.generated_at);
    const partners = data.partner_organisations;
    const distinct = partners.distinct ?? partners.names.map((name) => ({ name, variants: [] }));
    const distinctCount = partners.distinct_count ?? distinct.length;
    const leftOut = partners.left_out ?? [];
    const inKind = inKindByCategory(data.in_kind_resources);
    const acts = activitiesForReport(data.activities);
    const fac = facultiesForReport(data.faculties);
    const scoped = data.scope?.faculty || "";
    const supervisorName = data.scope?.supervisor?.name || "";
    const anyScope = Boolean(scoped || supervisorName);
    const scopeLabel = [scoped, supervisorName ? `Supervisor: ${supervisorName}` : ""].filter(Boolean).join(" · ");
    const scopedRow = scoped ? (data.faculties ?? []).find((f) => f.faculty === scoped) : undefined;
    const vp = data.verified_by_path ?? {};
    const verifiedProjects = Object.values(vp).reduce((a, b) => a + (Number(b) || 0), 0);
    const sdgCount = data.sdgs?.length ?? 0;
    const topByPeople = [...data.activities].sort((a, b) => b.peopleServed - a.peopleServed)[0];
    const merged = partners.count - distinctCount - leftOut.length;

    const kpis: [string, string, string][] = [
        [
            "No. of hours",
            n(data.hours.verified),
            `Verified service hours on CIEL PK-approved reports${
                data.hours.engagement != null && data.hours.engagement > data.hours.verified
                    ? ` (all approved attendance: ${n(data.hours.engagement)} hours)`
                    : ""
            }`,
        ],
        [
            "No. of partner organizations",
            n(distinctCount),
            `Distinct organizations on verified work (${n(partners.count)} ${partners.count === 1 ? "name" : "names"} recorded${merged > 0 ? "; duplicate spellings merged" : ""})`,
        ],
        ["People served in community", n(data.people_served), `Beneficiaries reported on verified records; served by ${n(data.people_serving)} students`],
        ["Resources in cash", `PKR ${n(data.cash.deployed_pkr)}`, `Cash deployed on verified projects; student out-of-pocket: PKR ${n(data.cash.out_of_pocket_pkr)}`],
        [
            "Other kinds of resources deployed",
            `${n(inKind.totalEntries)} contributions`,
            `${n(inKind.categories.length)} categories (Annex A)${inKind.totalValuePkr > 0 ? `; stated value PKR ${n(inKind.totalValuePkr)}` : ""}`,
        ],
        [
            "Kind of activities conducted",
            `${n(acts.kinds)} types`,
            acts.top.length ? `Led by ${acts.top.slice(0, 3).map((a) => a.activity).join(", ")} (Annex B)` : "See Annex B",
        ],
    ];

    return (
        <div className="min-w-0 p-3 sm:p-6 print:p-0">
            <style>{reportCss(`CIEL PK · Community Impact Summary${scopeLabel ? ` · ${scopeLabel}` : ""} · ${date}`)}</style>

            <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
                <Link
                    href="/dashboard/admin/impact-summary"
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                    <ArrowLeft className="h-4 w-4" /> Back to Impact summary
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                    <span className="text-xs text-slate-500">In the print window choose “Save as PDF”, A4, and turn off “Headers and footers”.</span>
                    <button
                        type="button"
                        onClick={savePdf}
                        className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-teal-800"
                        data-ciel-report-save
                    >
                        <Download className="h-4 w-4" /> Save as PDF
                    </button>
                </div>
            </div>

            <div className="ciel-report-sheet mx-auto max-w-[210mm] rounded-lg border border-slate-200 bg-white p-6 shadow-sm sm:p-10">
                <article className="ciel-report" data-ciel-report>
                    <header className="lh">
                        {/* eslint-disable-next-line @next/next/no-img-element -- printed as-is, no optimisation needed */}
                        <img src="/iel-pk-logo.png" alt="CIEL PK" data-ciel-report-logo />
                        <div>
                            <div className="org">Community Impact Education Lab (CIEL PK)</div>
                            <div className="tag">Youth Empowered Community Impact · cielpk.com</div>
                        </div>
                        <div className="meta">
                            Date: <b>{date}</b>
                            <br />
                            Data as of: <b>{date}, {time} PKT</b>
                        </div>
                    </header>

                    <div className="subj">Community Impact Summary{scopeLabel ? ` · ${scopeLabel}` : ""}</div>
                    <p className="intro">
                        Verified student community engagement recorded on the CIEL PK platform. Only CIEL PK-verified reports and
                        approved Quick Community Work are counted. Test entries are excluded, and team submissions of one project
                        are counted once.
                        {supervisorName ? ` Figures are for projects supervised by ${supervisorName}${scoped ? "" : " only"}.` : ""}
                        {scoped
                            ? ` Figures are for students of ${scoped} only; a team with students from several faculties is counted by its share of students from this faculty.`
                            : ""}
                    </p>

                    <h2>Key indicators</h2>
                    <table className="kpi" data-ciel-report-kpis>
                        <thead>
                            <tr>
                                <th className="c">#</th>
                                <th>Indicator</th>
                                <th>Figure</th>
                                <th>Basis</th>
                            </tr>
                        </thead>
                        <tbody>
                            {kpis.map(([label, figure, basis], i) => (
                                <tr key={label}>
                                    <td className="c">{i + 1}</td>
                                    <td className="ind">{label}</td>
                                    <td className="fig">{figure}</td>
                                    <td className="basis">{basis}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>

                    <h2>Coverage</h2>
                    <div className="cov">
                        <div>
                            <b>{n(data.verified_records)}</b>
                            <span>verified community records</span>
                        </div>
                        <div>
                            <b>{n(verifiedProjects)}</b>
                            <span>{anyScope ? "verified Community Service projects" : "verified projects across all paths"}</span>
                        </div>
                        <div>
                            <b>{n(data.people_serving)}</b>
                            <span>students serving</span>
                        </div>
                        <div>
                            <b>{n(data.cities.length)}</b>
                            <span>cities</span>
                        </div>
                        <div>
                            <b>{n(sdgCount)}</b>
                            <span>UN SDGs addressed</span>
                        </div>
                    </div>
                    <p className="foot">
                        {scoped
                            ? `Programmes: ${scopedRow?.programmes.length ? programmesLine(scopedRow.programmes, 6) : "not recorded"}.`
                            : anyScope
                              ? ""
                              : `Verified projects: Community Service ${n(vp.community_service)}, Course Project ${n(vp.course_project)}, FYP / Thesis ${n(vp.fyp_thesis)}${vp.startup_business ? `, Startup / Business ${n(vp.startup_business)}` : ""}.`}
                        {data.cities.length
                            ? ` Cities: ${data.cities.map((c) => `${c.name} (${n(c.verified_hours)} h)`).join(", ")}.`
                            : ""}
                        {fac.named && !anyScope ? ` Students from ${n(fac.named)} ${fac.named === 1 ? "faculty" : "faculties"} (Annex C).` : ""}{" "}
                        Value of volunteer time: PKR {n(data.volunteer_time_value_pkr)} (at PKR {data.dividend_hourly_rate_pkr}/hour).
                    </p>

                    <h2>Notes</h2>
                    <ol className="notes">
                        <li>Figures are taken from the CIEL PK verified impact ledger at the time shown above.</li>
                        {topByPeople && data.people_served > 0 && topByPeople.peopleServed / data.people_served >= 0.4 ? (
                            <li>
                                People served are as reported on verified records; {topByPeople.activity} projects account for{" "}
                                {n(topByPeople.peopleServed)} of the {n(data.people_served)}.
                            </li>
                        ) : (
                            <li>People served are as reported on verified records.</li>
                        )}
                        <li>Rupee values for non-cash resources are the reporting students&apos; estimates.</li>
                        {leftOut.length ? (
                            <li>
                                {n(leftOut.length)} partner {leftOut.length === 1 ? "entry that lists" : "entries that list"} individuals
                                rather than an organization {leftOut.length === 1 ? "is" : "are"} not counted.
                            </li>
                        ) : null}
                    </ol>

                    <div className="sign">
                        <div>
                            Prepared by
                            <br />
                            <b>CIEL PK</b>
                        </div>
                        <div>
                            Reviewed by
                            <br />
                            &nbsp;
                        </div>
                    </div>

                    <div className="pb" />
                    <h2 style={{ marginTop: 0 }}>Annex A · Other kinds of resources deployed</h2>
                    <table className="sm" data-ciel-report-inkind>
                        <thead>
                            <tr>
                                <th style={{ width: "40%" }}>Category</th>
                                <th>Reported quantity / value</th>
                                <th className="r">Contributions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {inKind.categories.map((c) => (
                                <tr key={c.category}>
                                    <td>
                                        {c.category}
                                        {c.examples.length ? <span className="eg">e.g. {c.examples.join("; ")}</span> : null}
                                    </td>
                                    <td>{c.parts.join("; ")}</td>
                                    <td className="r">{n(c.entries)}</td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot>
                            <tr>
                                <td>
                                    <b>Total</b>
                                </td>
                                <td>{inKind.totalValuePkr > 0 ? <b>Stated value: PKR {n(inKind.totalValuePkr)}</b> : null}</td>
                                <td className="r">
                                    <b>{n(inKind.totalEntries)}</b>
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                    {inKind.hasCountOnly ? <p className="foot">* A count; the specific unit was not given on the report.</p> : null}

                    <h2>
                        Annex B · Kind of activities conducted
                        {acts.kinds > acts.top.length ? ` (top ${acts.top.length} of ${acts.kinds})` : ""}
                    </h2>
                    <table className="sm" data-ciel-report-activities>
                        <thead>
                            <tr>
                                <th>Activity</th>
                                <th className="r">Projects</th>
                                <th className="r">Hours</th>
                                <th className="r">People served</th>
                            </tr>
                        </thead>
                        <tbody>
                            {acts.top.map((a) => (
                                <tr key={a.activity}>
                                    <td>{a.activity}</td>
                                    <td className="r">{n(a.projects)}</td>
                                    <td className="r">{n(a.hours)}</td>
                                    <td className="r">{n(a.peopleServed)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    <p className="foot">
                        {acts.others.length ? `Also conducted: ${acts.others.join("; ")}. ` : ""}
                        {acts.uncategorisedProjects ? `${n(acts.uncategorisedProjects)} projects did not name a category. ` : ""}A project
                        with several activity types is counted under each.
                    </p>

                    {scoped && scopedRow?.programmes.length ? (
                        <>
                            <h2>Annex C · Programmes in {scoped}</h2>
                            <table className="sm" data-ciel-report-programmes>
                                <thead>
                                    <tr>
                                        <th>Programme</th>
                                        <th className="r">Students</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {scopedRow.programmes.map((p) => (
                                        <tr key={p.name}>
                                            <td>{p.name}</td>
                                            <td className="r">{n(p.students)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td>
                                            <b>Total</b>
                                        </td>
                                        <td className="r">
                                            <b>{n(scopedRow.students)}</b>
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                        </>
                    ) : null}
                    {!anyScope && fac.rows.length ? (
                        <>
                            <h2>Annex C · Faculty-wise contribution</h2>
                            <table className="sm" data-ciel-report-faculties>
                                <thead>
                                    <tr>
                                        <th style={{ width: "46%" }}>Faculty</th>
                                        <th className="r">Students</th>
                                        <th className="r">Projects</th>
                                        <th className="r">Hours</th>
                                        <th className="r">People served</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {fac.rows.map((f) => (
                                        <tr key={f.faculty}>
                                            <td>
                                                {f.faculty}
                                                {f.programmes.length ? <span className="eg">{programmesLine(f.programmes, 3)}</span> : null}
                                            </td>
                                            <td className="r">{n(f.students)}</td>
                                            <td className="r">{n(f.projects)}</td>
                                            <td className="r">{n(f.hours)}</td>
                                            <td className="r">{n(f.peopleServed)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td>
                                            <b>Total</b>
                                        </td>
                                        <td className="r">
                                            <b>{n(fac.rows.reduce((a, f) => a + f.students, 0))}</b>
                                        </td>
                                        <td />
                                        <td className="r">
                                            <b>{n(fac.totalHours)}</b>
                                        </td>
                                        <td className="r">
                                            <b>{n(fac.rows.reduce((a, f) => a + f.peopleServed, 0))}</b>
                                        </td>
                                    </tr>
                                </tfoot>
                            </table>
                            <p className="foot">
                                Faculty is taken from each student&apos;s degree programme on CIEL PK. A team with students from several
                                faculties counts as a project under each; its hours and people served are shared by the number of students
                                from each faculty.
                                {fac.unassignedHours > 0
                                    ? ` “Not specified” covers students with no programme on record and team members who are not CIEL PK accounts.`
                                    : ""}
                            </p>
                        </>
                    ) : null}

                    <div className="keep">
                        <h2>{`Annex ${(scoped ? scopedRow?.programmes.length : !anyScope && fac.rows.length) ? "D" : "C"} · Partner organizations (${n(distinctCount)})`}</h2>
                        <ol className="partners" data-ciel-report-partners>
                            {distinct.map((p) => (
                                <li key={p.name}>{p.name}</li>
                            ))}
                        </ol>
                    </div>
                </article>
            </div>
        </div>
    );
}
