"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { awardCardSdgLine, type CommunityAwardCard } from "@/utils/communityAwardModel";
import {
    cardCii,
    cardLevel,
    impactWallFilterLabels,
    impactWallHasCii,
    impactWallSummary,
    monthLabel,
    type ImpactWallFilters,
} from "@/utils/impactWallFilters";

/** Whose wall the report is for: sets the heading line, intro, sign-off and which breakdowns show. */
export type ImpactWallReportAudience = "faculty" | "admin" | "partner" | "university";

export type ImpactWallReportWho = { name: string; institution: string };
export type ImpactWallReportStamp = { date: string; time: string; file: string };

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

export function impactReportStamp(): ImpactWallReportStamp {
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

/** "CIEL-PK-Impact-Wall-<who>-9-Dec-2026": the file name the browser offers for the PDF. */
export function impactReportFileName(name: string, stamp: ImpactWallReportStamp): string {
    return ["CIEL-PK-Impact-Wall", slug(name), stamp.file].filter(Boolean).join("-");
}

export function impactReportFooter(name: string, stamp: ImpactWallReportStamp): string {
    return `CIEL PK · Community Service Impact${name ? ` · ${name}` : ""} · ${stamp.date}`;
}

function absoluteUrl(url: string | null | undefined): string {
    const u = clean(url);
    if (!u) return "";
    if (/^https?:\/\//i.test(u)) return u;
    return typeof window !== "undefined" ? `${window.location.origin}${u.startsWith("/") ? "" : "/"}${u}` : u;
}

const AUDIENCE: Record<
    ImpactWallReportAudience,
    { whoLabel: string; fallback: string; intro: string; preparedBy: string }
> = {
    faculty: {
        whoLabel: "Faculty supervisor",
        fallback: "Faculty supervisor",
        intro: "Community Service projects supervised by this faculty member that CIEL PK has verified and published on the Impact Wall.",
        preparedBy: "Faculty supervisor",
    },
    admin: {
        whoLabel: "Prepared by",
        fallback: "CIEL PK Admin",
        intro: "Community Service projects that CIEL PK has verified and published on the national Impact Wall.",
        preparedBy: "CIEL PK Admin",
    },
    partner: {
        whoLabel: "Partner organisation",
        fallback: "Partner organisation",
        intro: "Community Service projects linked to this organisation that CIEL PK has verified and published on the Impact Wall.",
        preparedBy: "Partner organisation",
    },
    university: {
        whoLabel: "University",
        fallback: "University",
        intro: "Community Service projects by this university's students that CIEL PK has verified and published on the Impact Wall.",
        preparedBy: "University",
    },
};

/** A4 sheet + print CSS (scoped to .ciel-report), same house style as the admin Impact Summary. */
export function impactReportCss(footer: string): string {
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
.ciel-report .kpis { display: grid; grid-template-columns: repeat(var(--kpis, 6), 1fr); border: 1px solid #d1e5e2; border-radius: 4px; }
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

function CountTable({ title, head, rows }: { title: string; head: string; rows: Array<{ key: string; label: string; projects: number; extra?: string }> }) {
    const withExtra = rows.some((r) => r.extra != null);
    return (
        <div>
            <h2>{title}</h2>
            <table className="sm">
                <thead>
                    <tr>
                        <th>{head}</th>
                        <th className="r">Projects</th>
                        {withExtra ? <th className="r">Verified hours</th> : null}
                    </tr>
                </thead>
                <tbody>
                    {rows.map((r) => (
                        <tr key={r.key}>
                            <td>{r.label}</td>
                            <td className="r">{n(r.projects)}</td>
                            {withExtra ? <td className="r">{r.extra}</td> : null}
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

/**
 * The Impact Wall as an official report: letterhead, filters in force, key figures, breakdowns, a
 * register of every project, short project summaries and sign-off. `cards` are already filtered and
 * sorted. CII columns, the level table and the CII figure only appear when the deck carries CII
 * (partner / NGO decks do not).
 */
export function ImpactWallReportDocument({
    cards,
    filters,
    who,
    stamp,
    audience,
}: {
    cards: readonly CommunityAwardCard[];
    filters: ImpactWallFilters;
    who: ImpactWallReportWho;
    stamp: ImpactWallReportStamp;
    audience: ImpactWallReportAudience;
}) {
    const a = AUDIENCE[audience];
    const s = impactWallSummary(cards);
    const labels = impactWallFilterLabels(filters);
    const hasCii = impactWallHasCii(cards);
    const manyUnis = s.universities.length > 1;
    const sdgRows = s.bySdg.slice(0, 10).map((g) => ({ key: String(g.sdg), label: `SDG ${g.sdg}`, projects: g.projects }));
    const whoLine =
        audience === "admin"
            ? [`${a.whoLabel}: ${who.name || a.fallback}`, who.institution].filter(Boolean).join(" · ")
            : [who.name ? `${a.whoLabel}: ${who.name}` : "", audience === "faculty" ? who.institution : ""].filter(Boolean).join(" · ") ||
              a.fallback;

    return (
        <article className="ciel-report" data-ciel-report data-ciel-report-audience={audience}>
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
            <p className="who">{whoLine}</p>
            <p className="intro">
                {a.intro} Hours are CIEL PK-verified service hours
                {hasCii ? "; the Composite Impact Index (CII) is the locked score on each published Impact Package." : "."}
            </p>
            <div className="chips" data-ciel-report-filters>
                {labels.length ? labels.map((l) => <span key={l}>{l}</span>) : <span>All published records</span>}
            </div>

            <h2>Key figures</h2>
            <div className="kpis" data-ciel-report-kpis style={{ ["--kpis" as string]: hasCii ? 6 : 5 }}>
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
                    <b>{n(manyUnis ? s.universities.length : s.partners)}</b>
                    <span>{manyUnis ? "universities" : "partner organisations"}</span>
                </div>
                <div>
                    <b>{n(s.sdgs.length)}</b>
                    <span>UN SDGs addressed</span>
                </div>
                {hasCii ? (
                    <div>
                        <b>{s.avgCii == null ? "—" : `${s.avgCii}/100`}</b>
                        <span>average CII{s.topCii != null ? ` (highest ${s.topCii})` : ""}</span>
                    </div>
                ) : null}
            </div>
            {s.sdgs.length ? <p className="foot">SDGs: {s.sdgs.map((g) => `SDG ${g}`).join(", ")}.</p> : null}

            {s.projects === 0 ? (
                <p className="intro" style={{ marginTop: 12 }}>
                    No published record matches the selected filters.
                </p>
            ) : (
                <>
                    <div className="two">
                        {hasCii ? (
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
                        ) : (
                            <CountTable
                                title="By programme"
                                head="Programme"
                                rows={s.programmes.map((p) => ({ key: p.programme, label: p.programme, projects: p.projects, extra: n(p.hours) }))}
                            />
                        )}
                        <div>
                            <CountTable title="SDG coverage" head="Goal" rows={sdgRows} />
                            {s.bySdg.length > 10 ? <p className="foot">Top 10 of {s.bySdg.length} goals shown.</p> : null}
                        </div>
                    </div>

                    {manyUnis ? (
                        <CountTable
                            title="By university"
                            head="University"
                            rows={s.universities.map((u) => ({ key: u.university, label: u.university, projects: u.projects, extra: n(u.hours) }))}
                        />
                    ) : null}
                    {hasCii ? (
                        <CountTable
                            title="By programme"
                            head="Programme"
                            rows={s.programmes.map((p) => ({ key: p.programme, label: p.programme, projects: p.projects, extra: n(p.hours) }))}
                        />
                    ) : null}

                    <div className="pb" />
                    <h2 style={{ marginTop: 0 }}>Register of verified projects</h2>
                    <table className="sm" data-ciel-report-register>
                        <thead>
                            <tr>
                                <th className="c">#</th>
                                <th style={{ width: "26%" }}>Project</th>
                                <th>Team lead · {manyUnis ? "university" : "programme"}</th>
                                <th>Partner</th>
                                <th>Date</th>
                                <th className="r">Hours</th>
                                <th>SDGs</th>
                                {hasCii ? <th className="r">CII</th> : null}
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
                                            {hasCii ? <span className="sub">{cardLevel(c)}</span> : null}
                                        </td>
                                        <td>
                                            {clean(c.student_name) || "Student"}
                                            <span className="sub">
                                                {[
                                                    manyUnis ? clean(c.university) : clean(c.department),
                                                    Number(c.teamSize) > 1 ? `team of ${c.teamSize}` : "",
                                                ]
                                                    .filter(Boolean)
                                                    .join(" · ")}
                                            </span>
                                        </td>
                                        <td>{clean(c.organization_name) || "—"}</td>
                                        <td>{clean(c.month) ? monthLabel(clean(c.month)) : clean(c.year) || "—"}</td>
                                        <td className="r">{n(c.hours)}</td>
                                        <td>{awardCardSdgLine(c).replace(/^SDG /, "")}</td>
                                        {hasCii ? <td className="r">{cii == null ? "—" : Math.round(cii)}</td> : null}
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
                                {hasCii ? <td className="r">{s.avgCii == null ? "" : <b>avg {s.avgCii}</b>}</td> : null}
                            </tr>
                        </tfoot>
                    </table>

                    <div className="pb" />
                    <h2 style={{ marginTop: 0 }}>Project summaries</h2>
                    {cards.map((c, i) => {
                        const story = clip(c.story, 420);
                        const change = clip(c.change, 260);
                        const verify = absoluteUrl(c.impact_verify_url);
                        const cii = cardCii(c);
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
                                        hasCii && cii != null ? `CII ${Math.round(cii)}/100 · ${cardLevel(c)}` : "",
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
                    <b>{who.name || a.preparedBy}</b>
                </div>
                <div>
                    Verified by
                    <br />
                    <b>CIEL PK</b>
                </div>
            </div>
        </article>
    );
}

const PRINT_ROOT_CSS = `
@media screen { .ciel-print-root { display: none !important; } }
@media print {
  body > *:not(.ciel-print-root) { display: none !important; }
  .ciel-print-root { display: block !important; }
}`;

/**
 * "Download PDF" without leaving the wall: renders the report into a print-only layer on <body>,
 * opens the browser's save dialog with a dated file name once the logo has loaded, and removes the
 * layer afterwards. Used by every Impact Wall except Faculty's, which has its own preview page.
 */
export function useImpactWallPdf({
    cards,
    filters,
    who,
    audience,
}: {
    cards: readonly CommunityAwardCard[];
    filters: ImpactWallFilters;
    who: ImpactWallReportWho;
    audience: ImpactWallReportAudience;
}): { print: () => void; layer: React.ReactNode } {
    const [stamp, setStamp] = useState<ImpactWallReportStamp | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        if (!stamp) return;
        const previous = document.title;
        document.title = impactReportFileName(who.name || AUDIENCE[audience].fallback, stamp);
        let done = false;
        const finish = () => {
            if (done) return;
            done = true;
            document.title = previous;
            window.removeEventListener("afterprint", finish);
            setStamp(null);
        };
        window.addEventListener("afterprint", finish);
        const logo = rootRef.current?.querySelector<HTMLImageElement>("[data-ciel-report-logo]");
        const go = () => window.setTimeout(() => window.print(), 250);
        if (logo && !logo.complete) {
            logo.addEventListener("load", go, { once: true });
            logo.addEventListener("error", go, { once: true });
        } else go();
        return () => {
            window.removeEventListener("afterprint", finish);
            if (!done) document.title = previous;
        };
    }, [stamp, who.name, audience]);

    const layer =
        stamp && typeof document !== "undefined"
            ? createPortal(
                  <div className="ciel-print-root" ref={rootRef} data-ciel-print-root>
                      <style>{impactReportCss(impactReportFooter(who.name, stamp)) + PRINT_ROOT_CSS}</style>
                      <ImpactWallReportDocument cards={cards} filters={filters} who={who} stamp={stamp} audience={audience} />
                  </div>,
                  document.body,
              )
            : null;

    return { print: () => setStamp(impactReportStamp()), layer };
}
