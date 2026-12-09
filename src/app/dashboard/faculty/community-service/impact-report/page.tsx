"use client";

import { useCallback, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { ArrowLeft, Download, Loader2 } from "lucide-react";
import { FACULTY_CS_BASE, useFacultyCommunityServiceData } from "../useFacultyCommunityServiceData";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { readFacultyScopeSession } from "@/utils/facultyScopeSession";
import { awardCardSdgLine } from "@/utils/communityAwardModel";
import {
    EMPTY_IMPACT_WALL_FILTERS,
    applyImpactWallFilters,
    cardCii,
    cardLevel,
    impactWallFilterLabels,
    impactWallFiltersFromQuery,
    impactWallFiltersToQuery,
    impactWallSummary,
    monthLabel,
    type ImpactWallFilters,
} from "@/utils/impactWallFilters";

const subscribeToNothing = () => () => {};

const nf = new Intl.NumberFormat("en-PK");
const n = (v: number | null | undefined) => nf.format(Math.round(Number(v) || 0));

function clean(v: unknown): string {
    const s = typeof v === "string" || typeof v === "number" ? String(v).replace(/\s+/g, " ").trim() : "";
    return s === "—" ? "" : s;
}

function clip(text: string, max: number): string {
    const t = clean(text);
    return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

function today(): { date: string; time: string; file: string } {
    const d = new Date();
    const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Karachi" }).format(d);
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: "Asia/Karachi" }).format(d);
    const file = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Karachi" })
        .format(d)
        .replace(/\./g, "")
        .replace(/\s+/g, "-");
    return { date, time, file };
}

function slug(text: string): string {
    return text.replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

function absoluteUrl(url: string | null | undefined): string {
    const u = clean(url);
    if (!u) return "";
    if (/^https?:\/\//i.test(u)) return u;
    return typeof window !== "undefined" ? `${window.location.origin}${u.startsWith("/") ? "" : "/"}${u}` : u;
}

/** A4 sheet + print CSS (scoped to .ciel-report), same house style as the admin Impact Summary. */
function reportCss(footer: string): string {
    const footerText = footer.replace(/["\\]/g, "");
    return `
@page { size: A4; margin: 14mm 13mm 16mm 13mm;
  @bottom-left { content: "${footerText}"; font: 7.5pt -apple-system, "Helvetica Neue", Arial, sans-serif; color: #64748b; }
  @bottom-right { content: "Page " counter(page) " of " counter(pages); font: 7.5pt -apple-system, "Helvetica Neue", Arial, sans-serif; color: #64748b; }
}
@media print {
  html, body, .dashboard-shell { background: #fff !important; }
  .ciel-report-sheet { box-shadow: none !important; border: 0 !important; margin: 0 !important; padding: 0 !important; max-width: none !important; }
}
.ciel-report { font-family: -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif; color: #111827; font-size: 9.4pt; line-height: 1.42; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.ciel-report * { box-sizing: border-box; }
.ciel-report .lh { display: flex; align-items: center; gap: 13px; padding-bottom: 9px; border-bottom: 2px solid #0b5f5a; }
.ciel-report .lh img { width: 58px; height: 58px; }
.ciel-report .org { font-size: 13pt; font-weight: 700; }
.ciel-report .tag { font-size: 8.6pt; color: #4b5563; }
.ciel-report .meta { margin-left: auto; text-align: right; font-size: 8.6pt; color: #4b5563; line-height: 1.55; }
.ciel-report .meta b { color: #111827; }
.ciel-report .subj { margin: 16px 0 2px; font-size: 15pt; font-weight: 700; color: #0b5f5a; }
.ciel-report .who { margin: 0 0 6px; font-size: 10pt; font-weight: 600; color: #374151; }
.ciel-report .intro { margin: 0 0 8px; color: #374151; }
.ciel-report .chips { display: flex; flex-wrap: wrap; gap: 5px; margin: 0 0 6px; }
.ciel-report .chips span { border: 1px solid #c7dfdb; background: #f1f8f7; color: #0b5f5a; border-radius: 999px; padding: 2px 8px; font-size: 8pt; font-weight: 600; }
.ciel-report h2 { font-size: 10pt; text-transform: uppercase; letter-spacing: .6px; color: #0b5f5a; margin: 14px 0 5px; font-weight: 700; }
.ciel-report table { width: 100%; border-collapse: collapse; }
.ciel-report th { background: #0b5f5a; color: #fff; font-size: 7.8pt; font-weight: 600; text-transform: uppercase; letter-spacing: .4px; text-align: left; padding: 5px 6px; }
.ciel-report td { padding: 5px 6px; border-bottom: 1px solid #e5e7eb; vertical-align: top; }
.ciel-report tbody tr:nth-child(even) td { background: #f6faf9; }
.ciel-report tr { break-inside: avoid; }
.ciel-report thead { display: table-header-group; }
.ciel-report .r { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.ciel-report .c { text-align: center; }
.ciel-report .sm td, .ciel-report .sm th { font-size: 8pt; }
.ciel-report .sub { display: block; color: #6b7280; font-size: 7.4pt; margin-top: 1px; }
.ciel-report .kpis { display: grid; grid-template-columns: repeat(6, 1fr); border: 1px solid #d1e5e2; border-radius: 4px; }
.ciel-report .kpis div { padding: 8px 6px; text-align: center; border-right: 1px solid #d1e5e2; }
.ciel-report .kpis div:last-child { border-right: 0; }
.ciel-report .kpis b { display: block; font-size: 13pt; color: #0b5f5a; }
.ciel-report .kpis span { font-size: 7.6pt; color: #4b5563; }
.ciel-report .two { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.ciel-report .foot { font-size: 8pt; color: #4b5563; margin: 5px 0 0; }
.ciel-report .notes { margin: 0; padding-left: 16px; font-size: 8.2pt; color: #374151; list-style: decimal; }
.ciel-report .notes li { margin-bottom: 3px; }
.ciel-report .proj { border: 1px solid #dbe7e5; border-radius: 6px; padding: 8px 10px; margin-bottom: 7px; break-inside: avoid; }
.ciel-report .proj h3 { margin: 0; font-size: 9.6pt; color: #0b5f5a; }
.ciel-report .proj .line { font-size: 8pt; color: #4b5563; margin: 2px 0 4px; }
.ciel-report .proj p { margin: 2px 0 0; font-size: 8.4pt; }
.ciel-report .link { word-break: break-all; color: #0b5f5a; font-size: 7.4pt; }
.ciel-report .sign { display: grid; grid-template-columns: 1fr 1fr; gap: 46px; margin-top: 36px; font-size: 8.8pt; break-inside: avoid; }
.ciel-report .sign div { border-top: 1px solid #6b7280; padding-top: 4px; color: #374151; }
.ciel-report .pb { break-before: page; }
@media screen { .ciel-report .pb { margin-top: 28px; border-top: 1px dashed #cbd5e1; padding-top: 18px; } }
@media screen and (max-width: 640px) {
  .ciel-report .kpis { grid-template-columns: repeat(2, 1fr); }
  .ciel-report .two { grid-template-columns: 1fr; }
  .ciel-report .lh { flex-wrap: wrap; }
  .ciel-report .meta { margin-left: 0; text-align: left; }
}`;
}

/**
 * Faculty · My Impact Wall as an official PDF: the published Community Service records (with the
 * filters chosen on the wall), summary figures, breakdowns, a register of every project and short
 * project summaries. Opened with ?print=1 it brings up the browser's save dialog with a dated file
 * name; A4 size and page numbers come from the print CSS.
 */
export default function FacultyImpactReportPage() {
    const { loading, deckCards } = useFacultyCommunityServiceData();
    // URL, signed-in faculty and time exist only in the browser: read them once the client renders.
    const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false);
    const ctx = useMemo<{
        filters: ImpactWallFilters;
        who: { name: string; institution: string };
        stamp: { date: string; time: string; file: string };
    } | null>(() => {
        if (!isClient) return null;
        const user = readStoredCurrentUser();
        const rec = (user ?? {}) as Record<string, unknown>;
        const name = typeof rec.name === "string" ? rec.name.trim() : "";
        const scope = readFacultyScopeSession()?.organization_name?.trim() || "";
        const fromUser = ["university", "institution", "organization_name", "department"]
            .map((k) => (typeof rec[k] === "string" ? (rec[k] as string).trim() : ""))
            .find(Boolean);
        return {
            filters: impactWallFiltersFromQuery(window.location.search),
            who: { name, institution: scope || fromUser || "" },
            stamp: today(),
        };
    }, [isClient]);
    const printed = useRef(false);
    const filters = ctx?.filters ?? EMPTY_IMPACT_WALL_FILTERS;
    const who = ctx?.who ?? { name: "", institution: "" };
    const stamp = ctx?.stamp ?? null;

    const cards = useMemo(() => applyImpactWallFilters(deckCards, filters), [deckCards, filters]);
    const s = useMemo(() => impactWallSummary(cards), [cards]);
    const labels = impactWallFilterLabels(filters);

    const savePdf = useCallback(() => {
        if (!stamp) return;
        const previous = document.title;
        document.title = ["CIEL-PK-Impact-Wall", slug(who.name), stamp.file].filter(Boolean).join("-");
        const restore = () => {
            document.title = previous;
            window.removeEventListener("afterprint", restore);
        };
        window.addEventListener("afterprint", restore);
        window.print();
    }, [stamp, who.name]);

    // Opened from "Download PDF": offer the save dialog once the records and the logo are ready.
    useEffect(() => {
        if (loading || !stamp || printed.current) return;
        if (new URLSearchParams(window.location.search).get("print") !== "1") return;
        printed.current = true;
        const logo = document.querySelector<HTMLImageElement>("[data-ciel-report-logo]");
        const go = () => window.setTimeout(savePdf, 400);
        if (logo && !logo.complete) {
            logo.addEventListener("load", go, { once: true });
            logo.addEventListener("error", go, { once: true });
        } else go();
    }, [loading, stamp, savePdf]);

    if (loading || !stamp) {
        return (
            <div className="flex items-center gap-2 p-6 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Preparing the report…
            </div>
        );
    }

    const backQuery = impactWallFiltersToQuery(filters);
    const footer = `CIEL PK · Community Service Impact${who.name ? ` · ${who.name}` : ""} · ${stamp.date}`;

    return (
        <div className="min-w-0 p-3 sm:p-6 print:p-0">
            <style>{reportCss(footer)}</style>

            <div className="mx-auto mb-4 flex max-w-[210mm] flex-wrap items-center justify-between gap-3 print:hidden">
                <Link
                    href={`${FACULTY_CS_BASE}?view=impact${backQuery ? `&${backQuery}` : ""}`}
                    className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900"
                >
                    <ArrowLeft className="h-4 w-4" /> Back to My Impact Wall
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
                            Date: <b>{stamp.date}</b>
                            <br />
                            Data as of: <b>{stamp.date}, {stamp.time} PKT</b>
                        </div>
                    </header>

                    <div className="subj">Community Service Impact Report</div>
                    <p className="who">
                        {[who.name ? `Faculty supervisor: ${who.name}` : "", who.institution].filter(Boolean).join(" · ") || "Faculty supervisor"}
                    </p>
                    <p className="intro">
                        Community Service projects supervised by this faculty member that CIEL PK has verified and published on the
                        Impact Wall. Hours are CIEL PK-verified service hours; the Composite Impact Index (CII) is the locked score on
                        each published Impact Package.
                    </p>
                    <div className="chips" data-ciel-report-filters>
                        {labels.length ? labels.map((l) => <span key={l}>{l}</span>) : <span>All published records</span>}
                    </div>

                    <h2>Key figures</h2>
                    <div className="kpis" data-ciel-report-kpis>
                        <div>
                            <b>{n(s.projects)}</b>
                            <span>verified projects</span>
                        </div>
                        <div>
                            <b>{n(s.hours)}</b>
                            <span>verified service hours</span>
                        </div>
                        <div>
                            <b>{n(s.students)}</b>
                            <span>students engaged</span>
                        </div>
                        <div>
                            <b>{n(s.partners)}</b>
                            <span>partner organisations</span>
                        </div>
                        <div>
                            <b>{n(s.sdgs.length)}</b>
                            <span>UN SDGs addressed</span>
                        </div>
                        <div>
                            <b>{s.avgCii == null ? "—" : `${s.avgCii}/100`}</b>
                            <span>average CII{s.topCii != null ? ` (highest ${s.topCii})` : ""}</span>
                        </div>
                    </div>
                    {s.sdgs.length ? <p className="foot">SDGs: {s.sdgs.map((g) => `SDG ${g}`).join(", ")}.</p> : null}

                    {s.projects === 0 ? (
                        <p className="intro" style={{ marginTop: 12 }}>
                            No published record matches the selected filters.
                        </p>
                    ) : (
                        <>
                            <div className="two">
                                <div>
                                    <h2>Impact level</h2>
                                    <table className="sm">
                                        <thead>
                                            <tr>
                                                <th>Level</th>
                                                <th className="r">Projects</th>
                                                <th className="r">Share</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {s.levels.map((l) => (
                                                <tr key={l.level}>
                                                    <td>{l.level}</td>
                                                    <td className="r">{n(l.count)}</td>
                                                    <td className="r">{Math.round((l.count / s.projects) * 100)}%</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div>
                                    <h2>SDG coverage</h2>
                                    <table className="sm">
                                        <thead>
                                            <tr>
                                                <th>Goal</th>
                                                <th className="r">Projects</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {s.bySdg.slice(0, 10).map((g) => (
                                                <tr key={g.sdg}>
                                                    <td>SDG {g.sdg}</td>
                                                    <td className="r">{n(g.projects)}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                    {s.bySdg.length > 10 ? <p className="foot">Top 10 of {s.bySdg.length} goals shown.</p> : null}
                                </div>
                            </div>

                            <h2>By programme</h2>
                            <table className="sm">
                                <thead>
                                    <tr>
                                        <th>Programme</th>
                                        <th className="r">Projects</th>
                                        <th className="r">Verified hours</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {s.programmes.map((p) => (
                                        <tr key={p.programme}>
                                            <td>{p.programme}</td>
                                            <td className="r">{n(p.projects)}</td>
                                            <td className="r">{n(p.hours)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>

                            <div className="pb" />
                            <h2 style={{ marginTop: 0 }}>Register of verified projects</h2>
                            <table className="sm" data-ciel-report-register>
                                <thead>
                                    <tr>
                                        <th className="c">#</th>
                                        <th style={{ width: "28%" }}>Project</th>
                                        <th>Team lead · programme</th>
                                        <th>Partner</th>
                                        <th>Date</th>
                                        <th className="r">Hours</th>
                                        <th>SDGs</th>
                                        <th className="r">CII</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {cards.map((c, i) => {
                                        const cii = cardCii(c);
                                        return (
                                            <tr key={c.id}>
                                                <td className="c">{i + 1}</td>
                                                <td>
                                                    <b>{clean(c.project_title) || "Community service"}</b>
                                                    <span className="sub">{cardLevel(c)}</span>
                                                </td>
                                                <td>
                                                    {clean(c.student_name) || "Student"}
                                                    <span className="sub">
                                                        {[clean(c.department), Number(c.teamSize) > 1 ? `team of ${c.teamSize}` : ""].filter(Boolean).join(" · ")}
                                                    </span>
                                                </td>
                                                <td>{clean(c.organization_name) || "—"}</td>
                                                <td>{clean(c.month) ? monthLabel(clean(c.month)) : clean(c.year) || "—"}</td>
                                                <td className="r">{n(c.hours)}</td>
                                                <td>{awardCardSdgLine(c).replace(/^SDG /, "")}</td>
                                                <td className="r">{cii == null ? "—" : Math.round(cii)}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                                <tfoot>
                                    <tr>
                                        <td />
                                        <td colSpan={4}>
                                            <b>Total · {n(s.projects)} projects</b>
                                        </td>
                                        <td className="r">
                                            <b>{n(s.hours)}</b>
                                        </td>
                                        <td />
                                        <td className="r">{s.avgCii == null ? "" : <b>avg {s.avgCii}</b>}</td>
                                    </tr>
                                </tfoot>
                            </table>

                            <div className="pb" />
                            <h2 style={{ marginTop: 0 }}>Project summaries</h2>
                            {cards.map((c, i) => {
                                const story = clip(c.story, 420);
                                const change = clip(c.change, 260);
                                const verify = absoluteUrl(c.impact_verify_url);
                                return (
                                    <div className="proj" key={c.id}>
                                        <h3>
                                            {i + 1}. {clean(c.project_title) || "Community service"}
                                        </h3>
                                        <div className="line">
                                            {[
                                                clean(c.student_name),
                                                clean(c.university),
                                                clean(c.organization_name) ? `Partner: ${clean(c.organization_name)}` : "",
                                                `${n(c.hours)} verified hours`,
                                                awardCardSdgLine(c),
                                                cardCii(c) == null ? "" : `CII ${Math.round(cardCii(c) as number)}/100 · ${cardLevel(c)}`,
                                            ]
                                                .filter(Boolean)
                                                .join(" · ")}
                                        </div>
                                        {story ? <p>{story}</p> : null}
                                        {change ? (
                                            <p>
                                                <b>Change: </b>
                                                {change}
                                            </p>
                                        ) : null}
                                        {verify ? <p className="link">Verify: {verify}</p> : null}
                                    </div>
                                );
                            })}
                        </>
                    )}

                    <h2>Notes</h2>
                    <ol className="notes">
                        <li>Only records CIEL PK has verified and published are included; rejected or in-review work never appears.</li>
                        <li>Students engaged counts each team member on a project; a student on two projects is counted twice.</li>
                        <li>Each record can be verified online with the link on its Impact Package.</li>
                    </ol>

                    <div className="sign">
                        <div>
                            Prepared by
                            <br />
                            <b>{who.name || "Faculty supervisor"}</b>
                        </div>
                        <div>
                            Verified by
                            <br />
                            <b>CIEL PK</b>
                        </div>
                    </div>
                </article>
            </div>
        </div>
    );
}
