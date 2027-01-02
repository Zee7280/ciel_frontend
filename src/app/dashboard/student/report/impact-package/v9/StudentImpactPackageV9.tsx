"use client";

/**
 * Student impact package v9: one report, three views.
 *   1 Impact flashcard: all nine sections at a glance
 *   2 Detailed report:  every section and subsection ("Not applicable" for a blank answer)
 *   3 Evidence:         every file, filters, and a view-only slideshow
 * After CIEL PK Super Admin approval two more views open, from the same components the published
 * package uses: 4 CII analysis (when the analyser result is attached) and 5 Certificate.
 *
 * Everything on screen comes from `buildStudentPackageV9`, so nothing is typed twice. View only:
 * evidence is added in Section 7 of the form, and downloads unlock after CIEL PK approval.
 */
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import type { ReportData } from "../../context/ReportContext";
import { fraunces } from "@/app/fonts/fraunces";
import {
    buildStudentPackageV9,
    redactV9ForShareable,
    v9FormatDate,
    v9FormatTime,
    type V9Evidence,
    type V9EvidenceGroup,
    type V9EvidenceKind,
    type V9Package,
    type V9Partner,
    type V9Sdg,
} from "./buildStudentPackageV9";
import { ImpactAnalysisPanel } from "../ImpactAnalysisPanel";
import ImpactPackageCertificate from "../ImpactPackageCertificate";
import { shouldShowImpactPackageAnalysis, shouldShowImpactPackageCertificate, type ImpactPackageAudience } from "../buildImpactPackageModel";
import { downloadExhibitionFlashcard } from "../../utils/flashcardExport";
import "./student-package-v9.css";
import "./student-package-v9-print.css";

type Tab = "flash" | "report" | "evidence" | "analysis" | "certificate";
const TABS: Tab[] = ["flash", "report", "evidence"];
const LOCKED_TITLE = "Opens after CIEL PK Super Admin approval";
const HASH: Record<Tab, string> = { flash: "flashcard", report: "report", evidence: "evidence", analysis: "analysis", certificate: "certificate" };

/* ---------- formatting ---------- */

const num = (x: number, dp = 1) => new Intl.NumberFormat("en-US", { maximumFractionDigits: dp }).format(x);
const plural = (n: number, one: string, many?: string) => `${num(n)} ${n === 1 ? one : many || `${one}s`}`;
const filled = (v: unknown) =>
    v !== null && v !== undefined && (Array.isArray(v) ? v.length > 0 : String(v).trim() !== "");
const words = (s: string) => (filled(s) ? s.trim().split(/\s+/).length : 0);
const bytes = (n: number) => (!n ? "" : n >= 1048576 ? `${num(n / 1048576)} MB` : `${num(Math.max(1, n / 1024), 0)} KB`);
const signed = (n: number) => `${n > 0 ? "+" : ""}${num(n)}`;
const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const KIND: Record<V9EvidenceKind, { label: string; many: string }> = {
    image: { label: "Image", many: "Images" },
    pdf: { label: "PDF", many: "PDF" },
    word: { label: "Word", many: "Word" },
    sheet: { label: "Spreadsheet", many: "Spreadsheets" },
    slides: { label: "Presentation", many: "Presentations" },
    video: { label: "Video", many: "Video" },
    audio: { label: "Audio", many: "Audio" },
    text: { label: "Text", many: "Text" },
    other: { label: "File", many: "Other files" },
};

const GROUPS: Record<V9EvidenceGroup, { title: string; short: string }> = {
    s1: { title: "Section 1, attendance sessions", short: "Attendance session" },
    s5: { title: "Section 5, resource proofs", short: "Resource proof" },
    s6: { title: "Section 6, partnership documents", short: "Partnership document" },
    s7: { title: "Section 7, added evidence", short: "Added evidence" },
};
const GROUP_ORDER: V9EvidenceGroup[] = ["s1", "s5", "s6", "s7"];

const SECTION_NAMES = ["Participation", "Context", "SDG mapping", "Activities & outputs", "Resources", "Partnerships", "Evidence", "Reflection", "Sustainability"];

/* ---------- icons ---------- */

const I = {
    open: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M7 17 17 7M8 7h9v9" />
        </svg>
    ),
    play: (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M8 5.5v13l11-6.5z" />
        </svg>
    ),
    pause: (
        <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
        </svg>
    ),
    plus: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
            <path d="M12 5v14M5 12h14" />
        </svg>
    ),
    file: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 3H7a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1V7l-4-4Z" />
            <path d="M14 3v4h4M9 12h6M9 16h6" />
        </svg>
    ),
    audio: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M9 18V6l10-2v12" />
            <circle cx="6.5" cy="18" r="2.5" />
            <circle cx="16.5" cy="16" r="2.5" />
        </svg>
    ),
    lock: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ width: 11, height: 11 }}>
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V8a4 4 0 0 1 8 0v3" />
        </svg>
    ),
    zoom: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="m20 20-4.6-4.6M10.5 7.8v5.4M7.8 10.5h5.4" />
        </svg>
    ),
};

/* ---------- shared bits ---------- */

const NA = () => <span className="na">Not applicable</span>;
const PRIV = () => (
    <span className="priv">
        {I.lock}Private
    </span>
);

function V({ x }: { x: unknown }) {
    return filled(x) ? <>{String(x)}</> : <NA />;
}

function Chips({ items }: { items: string[] }) {
    if (!filled(items)) return null;
    return (
        <div className="chips">
            {items.map((c, i) => (
                <span className="chip" key={`${c}-${i}`}>
                    {c}
                </span>
            ))}
        </div>
    );
}

function Row({ k, children }: { k: string; children: ReactNode }) {
    return (
        <div>
            <dt>{k}</dt>
            <dd>{children}</dd>
        </div>
    );
}

function Fld({ label, children, wide, priv }: { label: string; children: ReactNode; wide?: boolean; priv?: boolean }) {
    return (
        <div className={`fld${wide ? " wide" : ""}`}>
            <dt>
                {label}
                {priv ? <PRIV /> : null}
            </dt>
            <dd>{children}</dd>
        </div>
    );
}

function Txt({ label, s, guide }: { label: string; s: string; guide?: string }) {
    return (
        <Fld label={label} wide>
            {filled(s) ? (
                <>
                    <p className="ans">{s}</p>
                    <small className="ans-meta">
                        {plural(words(s), "word")}
                        {guide ? `, guide ${guide}` : ""}
                    </small>
                </>
            ) : (
                <NA />
            )}
        </Fld>
    );
}

function Pick({ label, items, wide }: { label: string; items: string[]; wide?: boolean }) {
    return (
        <Fld label={label} wide={wide}>
            {filled(items) ? <Chips items={items} /> : <NA />}
        </Fld>
    );
}

const Flds = ({ children }: { children: ReactNode }) => <dl className="flds">{children}</dl>;
const Box = ({ children, className }: { children: ReactNode; className?: string }) => <div className={`sub-box${className ? ` ${className}` : ""}`}>{children}</div>;
const StepH = ({ t }: { t: string }) => <p className="step-h">{t}</p>;

function Sub({ no, title, tag, children }: { no?: string; title: string; tag?: string; children: ReactNode }) {
    return (
        <section className="sub">
            <header>
                {no ? <span className="sub-n">{no}</span> : null}
                <h3>{title}</h3>
                {tag ? <span className="tag">{tag}</span> : null}
            </header>
            {children}
        </section>
    );
}

function ViewBtn({ e, onView }: { e?: V9Evidence; onView: (id: string) => void }) {
    if (!e) return null;
    return (
        <button type="button" className="evlink" onClick={() => onView(e.id)} aria-label={`View ${e.name} in the slideshow`}>
            View {e.id}
        </button>
    );
}

function Ticks({ items, on = "Confirmed", off = "Not yet confirmed" }: { items: Array<{ text: string; checked: boolean }>; on?: string; off?: string }) {
    return (
        <ul className="checks">
            {items.map((d, i) => (
                <li key={i}>
                    <span className={`tick${d.checked ? "" : " off"}`} aria-hidden="true">
                        ✓
                    </span>
                    <span>
                        {d.text}
                        <small>{d.checked ? on : off}</small>
                    </span>
                </li>
            ))}
        </ul>
    );
}

function SdgTile({ g, small }: { g: V9Sdg; small?: boolean }) {
    return (
        <span
            className="sdg-tile"
            style={small ? { background: g.color, width: 38, height: 38, fontSize: 18, borderRadius: 9 } : { background: g.color }}
            aria-hidden="true"
        >
            {g.goal}
        </span>
    );
}

const resLine = (r: V9Package["s5"]["resources"][number]) => r.label || r.what || "Resource";
const contributorName = (r: V9Package["s5"]["resources"][number]) =>
    r.contributor ? r.contributor.organization || r.contributor.contact || "Outside contributor" : "Student team";
const ratingText = (n: number | null) => (n == null ? "Not rated" : `${n.toFixed(1)} / 5`);

/* ============================================================
   TAB 1 · IMPACT FLASHCARD
   ============================================================ */

function FlashSection({
    no,
    title,
    k,
    wide,
    onOpen,
    children,
}: {
    no: string;
    title: string;
    k: string;
    wide?: boolean;
    /** Missing until CIEL PK approval: the detailed report is not open yet. */
    onOpen?: (key: string) => void;
    children: ReactNode;
}) {
    return (
        <section className={`f-sec${wide ? " wide" : ""}`} id={`spv9-f-${k}`} aria-labelledby={`spv9-f-${k}-h`}>
            <div className="f-sec-h">
                <span className="f-num">{no}</span>
                <h2 id={`spv9-f-${k}-h`}>{title}</h2>
                <button
                    type="button"
                    className="f-open"
                    disabled={!onOpen}
                    onClick={onOpen ? () => onOpen(k) : undefined}
                    title={onOpen ? undefined : LOCKED_TITLE}
                    aria-label={onOpen ? `Open the full ${title} section in the detailed report` : `Full ${title} section: ${LOCKED_TITLE}`}
                >
                    <span>Full section</span>
                    {I.open}
                </button>
            </div>
            {children}
        </section>
    );
}

function Flashcard({
    p,
    onOpen,
    onGoEvidence,
    audience = "student",
    canAdd,
    onAdd,
}: {
    p: V9Package;
    /** Missing while the detailed report is closed (student, before CIEL PK approval). */
    onOpen?: (key: string) => void;
    /** Missing while the evidence view is closed. */
    onGoEvidence?: () => void;
    /** Who is reading: the student, or faculty / admin / partner on their package page. */
    audience?: ImpactPackageAudience;
    canAdd?: boolean;
    onAdd?: () => void;
}) {
    const evidenceClosed = !onGoEvidence;
    const P = p.project;
    const min = P.minHoursPerMember;
    const scale = Math.max(min, ...p.people.map((x) => x.hours)) || 1;
    const M = p.s4.results.measure;
    const delta = M ? M.after - M.before : null;
    const deltaPct = M && delta != null && M.before ? (delta / M.before) * 100 : null;
    const outputs = p.s4.activities.flatMap((a) => a.outputs.map((o) => `${o.quantity} ${o.unit.toLowerCase()}`.trim()));
    const inKindText = p.s5.inKind.map((r) => `${r.amount} ${r.unit.toLowerCase()}`.trim()).join(", ");
    const ev = p.evidence;
    const g = ev.reduce<Record<string, number>>((m, e) => ((m[e.group] = (m[e.group] || 0) + 1), m), {});
    const typeCounts = ev.reduce<Record<string, number>>((m, e) => ((m[e.kind] = (m[e.kind] || 0) + 1), m), {});
    const allPartners = [...p.s6.partners, ...p.s6.otherPartners];
    const sdgs = p.s3.registered.length ? p.s3.registered : p.s3.student;
    const F = p.s9.followUp;
    const signedCount = p.signoff.declarations.filter((d) => d.checked).length;
    const verifiedMembers = p.s1.members.filter((m) => m.verified).length;
    const s1Declared = p.s1.declaration.filter((d) => d.checked).length;

    const jump = (key: string) => document.getElementById(`spv9-f-${key}`)?.scrollIntoView({ block: "start" });

    return (
        <div className="wrap">
            <article className="flash" aria-label="Impact flashcard">
                <header className="f-head">
                    <div className="f-head-top">
                        <span className="f-kicker">Impact flashcard</span>
                        <span className={`pill ${p.status === "approved" ? "pill-ok" : "pill-gold"}`}>{p.statusLabel}</span>
                    </div>
                    <h1>{P.title}</h1>
                    {filled(p.s4.results.changed) ? <p className="f-lede">{p.s4.results.changed}</p> : null}
                    <dl className="f-facts">
                        <div>
                            <dt>Host organization</dt>
                            <dd>
                                <V x={P.hostOrg} />
                            </dd>
                        </div>
                        <div>
                            <dt>Project site</dt>
                            <dd>
                                <V x={P.site} />
                            </dd>
                        </div>
                        <div>
                            <dt>University</dt>
                            <dd>
                                <V x={[P.university, P.discipline].filter(Boolean).join(", ")} />
                            </dd>
                        </div>
                        <div>
                            <dt>Dates</dt>
                            <dd>
                                <V x={P.dates} />
                            </dd>
                        </div>
                        <div>
                            <dt>Faculty supervisor</dt>
                            <dd>
                                <V x={[P.supervisor, P.supervisorDepartment].filter(Boolean).join(", ")} />
                            </dd>
                        </div>
                        <div>
                            <dt>{p.people.length > 1 ? "Student team" : "Student"}</dt>
                            <dd>
                                <V x={p.teamLine} />
                            </dd>
                        </div>
                    </dl>
                </header>

                <div className="f-kpis">
                    <div className="kpi">
                        <div className="kpi-v">{p.s4.reach.unique ? num(p.s4.reach.unique) : "—"}</div>
                        <div className="kpi-l">People reached</div>
                        <div className="kpi-q">{p.s4.reach.unique ? [p.s2.affectedGroup, "each counted once"].filter(Boolean).join(", ") : "Not recorded"}</div>
                    </div>
                    <div className="kpi">
                        <div className="kpi-v">
                            {num(p.totalHours)}
                            <small>h</small>
                        </div>
                        <div className="kpi-l">{p.people.length > 1 ? "Team hours logged" : "Hours logged"}</div>
                        <div className="kpi-q">
                            {p.metMin} of {p.people.length} {p.people.length === 1 ? "student" : "members"} met the {min} h minimum
                        </div>
                    </div>
                    <div className="kpi">
                        <div className="kpi-v">{num(p.s4.activities.length)}</div>
                        <div className="kpi-l">Activities delivered</div>
                        <div className="kpi-q">{outputs.join(", ") || "No countable output"}</div>
                    </div>
                    {M && delta != null ? (
                        <div className="kpi">
                            <div className="kpi-v">
                                {num(M.before)}
                                <span className="arrow" aria-hidden="true">
                                    →
                                </span>
                                <span className="sr">to</span>
                                {num(M.after)}
                            </div>
                            <div className="kpi-l">{M.what}</div>
                            <div className="kpi-q">{signed(delta)}, student-reported</div>
                        </div>
                    ) : null}
                    <div className="kpi">
                        <div className="kpi-v">
                            <small style={{ margin: "0 5px 0 0" }}>PKR</small>
                            {num(p.s5.cashTotal)}
                        </div>
                        <div className="kpi-l">Cash used</div>
                        <div className="kpi-q">{inKindText ? `Plus ${inKindText} in kind` : "No in-kind resources"}</div>
                    </div>
                </div>

                <nav className="f-jump" aria-label="Sections on this flashcard">
                    <span>All nine sections</span>
                    {SECTION_NAMES.map((t, i) => (
                        <a
                            key={t}
                            href={`#spv9-f-s${i + 1}`}
                            onClick={(e) => {
                                e.preventDefault();
                                jump(`s${i + 1}`);
                            }}
                        >
                            <span>{i + 1}</span>
                            {t}
                        </a>
                    ))}
                </nav>

                <div className="f-grid">
                    <FlashSection no="01" title="Participation" k="s1" onOpen={onOpen}>
                        <p className="f-lead">
                            {plural(p.people.length, "student")} logged {num(p.totalHours)} {p.people.length > 1 ? "team-hours" : "hours"} across{" "}
                            {plural(p.entries.length, "session")}
                            {p.s1.siteName ? " at one site" : ""}.
                        </p>
                        <div className="hbars" role="img" aria-label={`Hours logged by each member against the ${min} hour minimum`}>
                            {p.people.map((x) => (
                                <div className="hbar" key={x.key}>
                                    <span className="hbar-name">
                                        {x.name}
                                        {x.lead && p.people.length > 1 ? <small>lead</small> : null}
                                    </span>
                                    <span className="hbar-track">
                                        <i style={{ width: `${(x.hours / scale) * 100}%` }} />
                                        <em style={{ left: `calc(${(min / scale) * 100}% - 1px)` }} />
                                    </span>
                                    <span className="hbar-val">{num(x.hours)} h</span>
                                </div>
                            ))}
                        </div>
                        <p className="hbar-key">
                            <i />
                            {min} h minimum for each member
                        </p>
                        <dl className="f-rows">
                            <Row k="Minimum hours">
                                Met by {p.metMin} of {p.people.length} {p.people.length === 1 ? "student" : "members"}
                                {p.people.length > 1 ? <small> (team goal {P.teamGoalHours} h)</small> : null}
                            </Row>
                            <Row k="Sessions">
                                {p.s1.sessionCount ? (
                                    <>
                                        {plural(p.s1.sessionCount, "dated session")}
                                        {p.s1.firstDate ? `, ${v9FormatDate(p.s1.firstDate, false)} to ${v9FormatDate(p.s1.lastDate)}` : ""}
                                    </>
                                ) : (
                                    <NA />
                                )}
                            </Row>
                            <Row k="Type of work">{p.workTypes.length ? <Chips items={p.workTypes} /> : <NA />}</Row>
                            <Row k="Identity">
                                {p.s1.lead.verified ? "Team lead verified" : "Team lead not yet verified"}
                                {p.s1.members.length ? `, ${plural(verifiedMembers, "teammate")} verified by email` : ""}
                            </Row>
                            <Row k="Declaration">
                                {s1Declared} of {p.s1.declaration.length} statements confirmed
                            </Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="02" title="Context" k="s2" onOpen={onOpen}>
                        {filled(p.s2.problem) ? <p className="f-lead">{p.s2.problem}</p> : <p className="f-lead"><NA /></p>}
                        <dl className="f-rows">
                            <Row k="Who was affected">
                                {filled(p.s2.affectedGroup) || filled(p.s2.affectedCount) ? (
                                    [p.s2.affectedGroup, p.s2.affectedCount ? `about ${p.s2.affectedCount}` : ""].filter(Boolean).join(", ")
                                ) : (
                                    <NA />
                                )}
                            </Row>
                            <Row k="What was missing">{p.s2.missing.length ? <Chips items={p.s2.missing} /> : <NA />}</Row>
                            <Row k="How the team knew">{p.s2.knownFrom.length ? <Chips items={p.s2.knownFrom} /> : <NA />}</Row>
                            <Row k="Field of study">
                                {filled(p.s2.field) ? <b>{p.s2.field}.</b> : null} {p.s2.fieldHelped}
                                {!filled(p.s2.field) && !filled(p.s2.fieldHelped) ? <NA /> : null}
                            </Row>
                            <Row k="Safeguarding">
                                {p.s2.risks.length ? <Chips items={p.s2.risks} /> : null}
                                {filled(p.s2.riskActions) ? <div style={{ marginTop: 6 }}>{p.s2.riskActions}</div> : null}
                                {!p.s2.risks.length && !filled(p.s2.riskActions) ? "No risk factor recorded" : null}
                            </Row>
                            <Row k="Consent">
                                {filled(p.s2.consent) ? (
                                    <>
                                        {p.s2.consent} <small>(student-reported)</small>
                                    </>
                                ) : (
                                    <NA />
                                )}
                                {filled(p.s2.safeguardingLead) ? (
                                    <>
                                        <br />
                                        On-site lead: {p.s2.safeguardingLead}
                                    </>
                                ) : null}
                            </Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="03" title="SDG mapping" k="s3" wide onOpen={onOpen}>
                        {sdgs.length ? (
                            <div className="f-cols">
                                {sdgs.map((s) => (
                                    <div className="sdg" key={`${s.goal}-${s.contributionNo}`}>
                                        <SdgTile g={s} />
                                        <div>
                                            <h3>
                                                SDG {s.goal}: {s.name}
                                            </h3>
                                            <p className="sdg-meta">
                                                {s.alignment}
                                                {s.target ? (
                                                    <>
                                                        <br />
                                                        Target {s.target}
                                                        {s.targetText ? `: ${s.targetText}` : ""}
                                                    </>
                                                ) : null}
                                                {s.indicator ? (
                                                    <>
                                                        <br />
                                                        Indicator {s.indicator}
                                                        {s.indicatorText ? `: ${s.indicatorText}` : ""}
                                                    </>
                                                ) : null}
                                            </p>
                                        </div>
                                        {filled(s.contribution) ? <p className="sdg-c">{s.contribution}</p> : null}
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="f-lead">
                                <NA />
                            </p>
                        )}
                        <dl className="f-rows">
                            <Row k="Registered by">CIEL PK admin with the opportunity, locked for the student</Row>
                            <Row k="Student-added SDGs">
                                {p.s3.registered.length && p.s3.student.length ? p.s3.student.map((s) => `SDG ${s.goal}`).join(", ") : "None added"}
                            </Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="04" title="Activities & outputs" k="s4" wide onOpen={onOpen}>
                        <div className="f-cols">
                            <div>
                                <p className="f-sub">What the team did</p>
                                {p.s4.activities.length ? (
                                    p.s4.activities.map((a, i) => (
                                        <div className="act" key={`${a.name}-${i}`}>
                                            <div className="act-h">
                                                <h3>{a.name}</h3>
                                                <span className="act-out">
                                                    {a.outputs.map((o) => `${o.quantity} ${o.unit.toLowerCase()}`.trim()).join(", ") || "No countable output"}
                                                </span>
                                            </div>
                                            <p className="act-meta">{[a.status, a.category, a.subcategory].filter(Boolean).join(", ")}</p>
                                        </div>
                                    ))
                                ) : (
                                    <p className="f-lead">
                                        <NA />
                                    </p>
                                )}
                                <dl className="f-rows">
                                    <Row k="People reached">
                                        {p.s4.reach.unique ? (
                                            <>
                                                <b>{num(p.s4.reach.unique)} unique people</b>, each counted once
                                                {p.s4.reach.method ? <small> ({p.s4.reach.method})</small> : null}
                                                {p.s4.reach.engagements > p.s4.reach.unique ? (
                                                    <>
                                                        <br />
                                                        {num(p.s4.reach.engagements)} activity-level engagements
                                                    </>
                                                ) : null}
                                            </>
                                        ) : (
                                            <V x={p.s4.reach.answer} />
                                        )}
                                    </Row>
                                </dl>
                            </div>
                            <div>
                                <p className="f-sub">What changed</p>
                                <p className="f-lead" style={{ marginBottom: 14 }}>
                                    <V x={p.s4.results.changed} />
                                </p>
                                {M && delta != null ? (
                                    <div className="ba">
                                        <p className="ba-title">{M.what}</p>
                                        <div className="ba-nums">
                                            <b>{num(M.before)}</b>
                                            <span aria-hidden="true">→</span>
                                            <b>{num(M.after)}</b>
                                            <em>
                                                {signed(delta)}
                                                {deltaPct == null ? "" : ` (${signed(deltaPct)}%)`}
                                            </em>
                                        </div>
                                        <div className="ba-row">
                                            <span>Before</span>
                                            <div>
                                                <i style={{ width: `${(M.before / (Math.max(M.before, M.after) || 1)) * 100}%` }} />
                                            </div>
                                        </div>
                                        <div className="ba-row after">
                                            <span>After</span>
                                            <div>
                                                <i style={{ width: `${(M.after / (Math.max(M.before, M.after) || 1)) * 100}%` }} />
                                            </div>
                                        </div>
                                        <p>
                                            {M.source ? `${M.source.replace(/\.$/, "")}. ` : ""}
                                            {M.caveat}
                                        </p>
                                    </div>
                                ) : null}
                            </div>
                        </div>
                        <dl className="f-rows">
                            <Row k="How the team knows">
                                {p.s4.results.howKnown.length ? <Chips items={p.s4.results.howKnown} /> : null}
                                {filled(p.s4.results.howKnownNote) ? <div style={{ marginTop: 6 }}>{p.s4.results.howKnownNote}</div> : null}
                                {!p.s4.results.howKnown.length && !filled(p.s4.results.howKnownNote) ? <NA /> : null}
                            </Row>
                            <Row k="Challenges">
                                {p.s4.challenges.selected.length ? <Chips items={p.s4.challenges.selected} /> : null}
                                {filled(p.s4.challenges.text) ? <div style={{ marginTop: 6 }}>{p.s4.challenges.text}</div> : null}
                                {!p.s4.challenges.selected.length && !filled(p.s4.challenges.text) ? <NA /> : null}
                            </Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="05" title="Resources" k="s5" onOpen={onOpen}>
                        <p className="f-lead">
                            {p.s5.resources.length ? (
                                <>
                                    The project ran on {plural(p.s5.resources.length, "resource")}
                                    {p.s5.cashTotal ? `: PKR ${num(p.s5.cashTotal)} in cash` : ""}
                                    {inKindText ? `${p.s5.cashTotal ? " and" : ":"} ${inKindText} in kind` : ""}.
                                </>
                            ) : (
                                <V x={p.s5.ranOn} />
                            )}
                        </p>
                        {p.s5.resources.map((r, i) => (
                            <div className="mini" key={i}>
                                <div className="mini-h">
                                    <b>{resLine(r)}</b>
                                    <span>{r.what}</span>
                                </div>
                                {filled(r.madePossible) ? <p>{r.madePossible}</p> : null}
                                <p>
                                    <small>
                                        {r.contributor
                                            ? `From ${contributorName(r)}${r.contributor.kind ? ` (${r.contributor.kind})` : ""}${r.contributor.estValue ? `, estimated value PKR ${num(r.contributor.estValue)}` : ""}`
                                            : r.by === "team"
                                              ? "Paid for by the student team"
                                              : "Contributor not recorded"}
                                    </small>
                                </p>
                                {r.proof.kind || r.proof.files.length ? (
                                    <div className="chips">
                                        <span className="chip">Proof on file: {r.proof.kind || plural(r.proof.files.length, "file")}</span>
                                    </div>
                                ) : null}
                            </div>
                        ))}
                        <dl className="f-rows">
                            <Row k="Thank-you email">
                                {p.s5.outside.length ? `${plural(p.s5.outside.length, "outside contributor")}. ${p.s5.thankYouStatus}` : "No outside contributor"}
                            </Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="06" title="Partnerships" k="s6" onOpen={onOpen}>
                        <p className="f-lead">
                            {allPartners.length || p.s5.outside.length ? (
                                <>
                                    {plural(allPartners.length, "delivery partner")} and {plural(p.s5.outside.length, "contributing partner")} stood with the team.
                                </>
                            ) : (
                                <V x={p.s6.involvement} />
                            )}
                        </p>
                        {allPartners.map((x, i) => (
                            <div className="mini" key={`${x.name}-${i}`}>
                                <div className="mini-h">
                                    <b>{x.name}</b>
                                    <span>{x.type || "Partner"}</span>
                                </div>
                                {filled(x.contribution) ? <p>{x.contribution}</p> : null}
                                <Chips items={x.roles} />
                            </div>
                        ))}
                        {p.s5.outside.map((r, i) => (
                            <div className="mini" key={`c-${i}`}>
                                <div className="mini-h">
                                    <b>{contributorName(r)}</b>
                                    <span>Contributing partner, from Resources</span>
                                </div>
                                <p>
                                    {resLine(r)}
                                    {r.madePossible ? ` for ${lowerFirst(r.madePossible)}` : ""}
                                </p>
                                <Chips items={["In-kind / resource support"]} />
                            </div>
                        ))}
                        <dl className="f-rows">
                            <Row k="Other partners">{p.s6.otherPartners.length ? `${plural(p.s6.otherPartners.length, "more partner")} added` : "None added"}</Row>
                        </dl>
                    </FlashSection>

                    <FlashSection no="07" title="Evidence" k="s7" onOpen={onOpen}>
                        <p className="f-lead">{ev.length ? `${plural(ev.length, "file")} on record, each with a caption that says what it shows.` : "No evidence file on record yet."}</p>
                        <dl className="f-rows">
                            <Row k="Where they come from">
                                {num(g.s1 || 0)} from attendance sessions, {num(g.s5 || 0)} resource proofs, {num((g.s6 || 0) + (g.s7 || 0))} added in Evidence
                            </Row>
                            <Row k="File types">
                                {Object.keys(typeCounts).length ? (
                                    <Chips items={Object.keys(typeCounts).map((k) => `${KIND[k as V9EvidenceKind].many} ${typeCounts[k]}`)} />
                                ) : (
                                    <NA />
                                )}
                            </Row>
                            <Row k="Added evidence">{p.s7.classes.length ? <Chips items={p.s7.classes} /> : <NA />}</Row>
                            <Row k="Who can see it">
                                <b>{p.s7.privacy}.</b>{" "}
                                {p.s7.visibility === "public"
                                    ? "Everyone can view once the report is approved."
                                    : p.s7.visibility === "private"
                                      ? audience === "student"
                                          ? "Only you and CIEL PK can open the files. Faculty and university see the status, not the files."
                                          : "Only the student and CIEL PK Super Admin can open the files. Faculty and university see the status, not the files."
                                      : "Student, faculty, university and CIEL PK can view. Partners and the public cannot."}
                            </Row>
                            <Row k="Consent">{p.s7.confirmed ? "Authenticity, consent and privacy confirmed by the team" : "Confirmation not yet given"}</Row>
                        </dl>
                        <p style={{ marginTop: 14, display: "flex", flexWrap: "wrap", gap: 8 }}>
                            <button
                                type="button"
                                className="btn btn-small"
                                disabled={evidenceClosed}
                                onClick={onGoEvidence}
                                title={evidenceClosed ? (audience === "student" ? LOCKED_TITLE : "Evidence files are not part of this view") : undefined}
                                data-testid="spv9-flash-evidence"
                            >
                                {I.play} Open the evidence slideshow
                            </button>
                            {evidenceClosed && canAdd && onAdd ? (
                                <button type="button" className="btn btn-small" onClick={onAdd} data-testid="spv9-flash-add-evidence">
                                    Add evidence
                                </button>
                            ) : null}
                        </p>
                    </FlashSection>

                    <FlashSection no="08" title="Reflection" k="s8" onOpen={onOpen}>
                        {filled(p.s8.biggest) ? <p className="f-lead quote">“{p.s8.biggest}”</p> : null}
                        <dl className="f-rows">
                            <Row k="Academic integration">
                                <V x={p.s8.integration} />
                            </Row>
                            <Row k="Skills grown">{p.s8.skills.length ? <Chips items={p.s8.skills} /> : <NA />}</Row>
                            <Row k="A turning point">
                                <V x={p.s8.moment} />
                            </Row>
                            <Row k="Academic skill applied">
                                <V x={p.s8.applied} />
                            </Row>
                        </dl>
                        <div className="comp" role="img" aria-label="Self-rated competencies out of 5">
                            {p.s8.ratings.map((r) => (
                                <div className="comp-row" key={r.group}>
                                    <span>{r.group}</span>
                                    <div>
                                        <i style={{ width: `${((r.avg || 0) / 5) * 100}%` }} />
                                    </div>
                                    <b>{ratingText(r.avg)}</b>
                                </div>
                            ))}
                            <div className="comp-row total">
                                <span>Overall, self-rated</span>
                                <div>
                                    <i style={{ width: `${((p.s8.ratingAll || 0) / 5) * 100}%` }} />
                                </div>
                                <b>{ratingText(p.s8.ratingAll)}</b>
                            </div>
                        </div>
                    </FlashSection>

                    <FlashSection no="09" title="Sustainability" k="s9" wide onOpen={onOpen}>
                        <div className="f-cols">
                            <div>
                                {filled(p.s9.continues) ? (
                                    <p style={{ marginBottom: 10 }}>
                                        <span className="pill pill-ok">
                                            {p.s9.continues}: {p.s9.continuesNote.replace(/\.$/, "").toLowerCase()}
                                        </span>
                                    </p>
                                ) : null}
                                <p className="f-lead">
                                    <V x={p.s9.plan} />
                                </p>
                            </div>
                            <dl className="f-rows" style={{ marginTop: 0 }}>
                                <Row k="What keeps it alive">{p.s9.mechanisms.length ? <Chips items={p.s9.mechanisms} /> : <NA />}</Row>
                                <Row k="Scaling">
                                    <V x={p.s9.scaling} />
                                </Row>
                                <Row k="System influence">
                                    <V x={p.s9.influence.replace(/^Yes\s*[—-]\s*/i, "").replace(/^./, (c) => c.toUpperCase())} />
                                </Row>
                                <Row k="Follow-up check">
                                    {F.on ? (
                                        <>
                                            {F.due ? <b>{v9FormatDate(F.due)}</b> : null} {F.when ? <small>({F.when})</small> : null}
                                            {F.name || F.role ? (
                                                <>
                                                    <br />
                                                    By {F.name || F.role}
                                                    {F.name && F.role ? <small> ({F.role})</small> : null}
                                                </>
                                            ) : null}
                                            {F.check ? (
                                                <>
                                                    <br />
                                                    {F.check}
                                                </>
                                            ) : null}
                                        </>
                                    ) : (
                                        <V x={F.planned} />
                                    )}
                                </Row>
                                <Row k="Consistency review">
                                    {p.s9.consistency.state}. {p.s9.consistency.note}
                                </Row>
                            </dl>
                        </div>
                    </FlashSection>
                </div>

                <footer className="f-foot">
                    <div>
                        <h2>Review and recognition</h2>
                        <dl className="status-grid">
                            <div>
                                <dt>Package status</dt>
                                <dd>{p.statusLabel}</dd>
                            </div>
                            <div>
                                <dt>Still needed</dt>
                                <dd>
                                    {p.stillNeeded}
                                    {p.status === "draft" ? (
                                        <small style={{ display: "block", fontWeight: 400, color: "var(--muted)", fontSize: 13 }}>
                                            {signedCount} of {p.signoff.declarations.length} declarations ticked
                                        </small>
                                    ) : null}
                                </dd>
                            </div>
                            <div>
                                <dt>CIEL PK acceptance</dt>
                                <dd>{p.review.acceptance}</dd>
                            </div>
                            <div>
                                <dt>CII score</dt>
                                <dd>{p.review.cii}</dd>
                            </div>
                            <div>
                                <dt>Badge and rank</dt>
                                <dd>{p.review.badge}</dd>
                            </div>
                            <div>
                                <dt>QR code</dt>
                                <dd>{p.review.qr}</dd>
                            </div>
                        </dl>
                    </div>
                    <div>
                        <h2>Where this report travels</h2>
                        <Travels />
                    </div>
                </footer>
            </article>
            <p className="panel-note">
                {evidenceClosed && audience === "student"
                    ? "All nine sections are on this card. The detailed report and the evidence files open after CIEL PK Super Admin approval."
                    : "All nine sections are on this card. Evidence files are in the Evidence tab."}
            </p>
        </div>
    );
}

const TRAVELS: Array<[string, string]> = [
    ["Flashcard and detailed report", "Both are built from this report. Nothing is re-typed, and both carry the same CII."],
    ["Reviewed once", "One review of the flashcard and the detailed report locks the official CII."],
    ["Who receives what", "You keep the flashcard and the full report. University, partner and HEC receive the flashcard. CIEL PK archives the detailed report."],
];

function Travels({ style }: { style?: CSSProperties }) {
    return (
        <ol className="travel" style={style}>
            {TRAVELS.map((t, i) => (
                <li key={t[0]}>
                    <span>{i + 1}</span>
                    <div>
                        <b>{t[0]}.</b> {t[1]}
                    </div>
                </li>
            ))}
        </ol>
    );
}

/* ============================================================
   TAB 2 · DETAILED REPORT
   ============================================================ */

type ReportSection = { key: string; title: string; summary: string; body: ReactNode };

function PartnerBox({ x, i }: { x: V9Partner; i: number }) {
    return (
        <Box>
            <div className="box-h">
                <span className="idx">{i + 1}</span>
                <span>{x.name}</span>
                {x.origin ? <small>{x.origin}</small> : null}
            </div>
            <Flds>
                <Fld label="Partner name">
                    <V x={x.name} />
                </Fld>
                <Fld label="What kind of partner is this?">
                    <V x={x.type} />
                </Fld>
                <Fld label="Contact person">
                    <V x={x.contact} />
                </Fld>
                <Fld label="Designation / role">
                    <V x={x.designation} />
                </Fld>
                <Fld label="WhatsApp / mobile" priv>
                    <V x={x.whatsapp} />
                </Fld>
                <Fld label="Email" priv>
                    <V x={x.email} />
                </Fld>
                <Fld label="Website / LinkedIn / social" wide>
                    <V x={x.website} />
                </Fld>
                <Pick label="What role did they play?" items={x.roles} wide />
                <Fld label="What did they contribute, in one line?" wide>
                    <V x={x.contribution} />
                </Fld>
            </Flds>
        </Box>
    );
}

function EvTable({ list, onView }: { list: V9Evidence[]; onView: (id: string) => void }) {
    return (
        <div className="tblwrap">
            <table className="tbl stack">
                <thead>
                    <tr>
                        <th>File</th>
                        <th>Type</th>
                        <th>From</th>
                        <th>Caption</th>
                        <th />
                    </tr>
                </thead>
                <tbody>
                    {list.map((e) => (
                        <tr key={e.id}>
                            <td className="lead">
                                {e.id} {e.name}
                            </td>
                            <td>{KIND[e.kind].label}</td>
                            <td>
                                {GROUPS[e.group].short}
                                <small>{e.lines.join(", ")}</small>
                            </td>
                            <td data-l="Caption">
                                <V x={e.caption} />
                            </td>
                            <td>
                                <ViewBtn e={e} onView={onView} />
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}

function reportSections(p: V9Package, onView: (id: string) => void): ReportSection[] {
    const P = p.project;
    const min = P.minHoursPerMember;
    const ev = (id: string) => p.evidence.find((e) => e.id === id);
    const M = p.s4.results.measure;
    const delta = M ? M.after - M.before : null;
    const deltaPct = M && delta != null && M.before ? (delta / M.before) * 100 : null;
    const yes = (b: boolean) => (b ? <span className="yes">Yes</span> : <span className="no">No</span>);
    const lead = p.s1.lead;
    const site = p.s1.siteName;

    /* ---- Section 1 ---- */
    const sec1 = (
        <>
            <StepH t="Step 1 of 3. Identity and team setup" />
            <Sub no="1.1" title="Identity verification" tag="Mandatory">
                <Box>
                    <Flds>
                        <Fld label="Full name">
                            <V x={lead.name} />
                        </Fld>
                        <Fld label="Verification status">{lead.verified ? "Verified" : <NA />}</Fld>
                        <Fld label="University">
                            <V x={lead.university} />
                        </Fld>
                        <Fld label="Field of study">
                            <V x={lead.discipline} />
                        </Fld>
                        <Fld label="CNIC" priv>
                            <V x={lead.cnic} />
                        </Fld>
                        <Fld label="Mobile" priv>
                            <V x={lead.mobile} />
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="1.2" title="Team members" tag="Each member: individual and academic">
                <Box>
                    <div className="tblwrap">
                        <table className="tbl stack">
                            <thead>
                                <tr>
                                    <th>Member</th>
                                    <th>Role</th>
                                    <th>University</th>
                                    <th>Email</th>
                                    <th>Verification</th>
                                </tr>
                            </thead>
                            <tbody>
                                {p.s1.members.length ? (
                                    p.s1.members.map((m, i) => (
                                        <tr key={i}>
                                            <td className="lead" data-l="Member">
                                                <V x={m.name} />
                                            </td>
                                            <td data-l="Role">
                                                <V x={m.role} />
                                            </td>
                                            <td data-l="University">
                                                <V x={m.university} />
                                            </td>
                                            <td data-l="Email (private)">
                                                <V x={m.email} />
                                            </td>
                                            <td data-l="Verification">{m.verified ? "Verified by email OTP" : <NA />}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={5}>{p.s1.isTeam ? <NA /> : "Individual report, no team members."}</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    <p className="note">Each member verifies by OTP to their email. A teammate with no CIEL account yet sees this opportunity in their dashboard once they sign up with that email.</p>
                </Box>
            </Sub>
            <StepH t="Step 2 of 3. Attendance logging" />
            <Sub no="1.3" title="Your crew" tag="Hours for each member">
                <Box>
                    <div className="tblwrap">
                        <table className="tbl stack inline">
                            <thead>
                                <tr>
                                    <th>Member</th>
                                    <th className="r">Sessions</th>
                                    <th className="r">Hours logged</th>
                                    <th className="r">Minimum</th>
                                    <th>Status</th>
                                </tr>
                            </thead>
                            <tbody>
                                {p.people.map((x) => (
                                    <tr key={x.key}>
                                        <td className="lead" data-l="Member">
                                            {x.name}
                                            {x.lead && p.people.length > 1 ? <small> Team lead</small> : null}
                                        </td>
                                        <td className="r" data-l="Sessions">
                                            {x.entries}
                                        </td>
                                        <td className="r" data-l="Hours logged">
                                            {num(x.hours)} h
                                        </td>
                                        <td className="r" data-l="Minimum">
                                            {min} h
                                        </td>
                                        <td data-l="Status">{x.hours >= min ? "Minimum hours met" : `${num(min - x.hours)} h remaining`}</td>
                                    </tr>
                                ))}
                                {p.people.length > 1 ? (
                                    <tr className="sum">
                                        <td className="lead" data-l="Whole team">
                                            Team
                                        </td>
                                        <td className="r" data-l="Sessions">
                                            {p.entries.length}
                                        </td>
                                        <td className="r" data-l="Hours logged">
                                            {num(p.totalHours)} h
                                        </td>
                                        <td className="r" data-l="Team goal">
                                            {P.teamGoalHours} h goal
                                        </td>
                                        <td data-l="Status">
                                            {p.metMin} of {p.people.length} met the minimum
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                    </div>
                </Box>
            </Sub>
            <Sub no="1.4" title="Log a session" tag="Mandatory">
                <Box>
                    <Flds>
                        <Fld label="Organization / location name">
                            <V x={site} />
                        </Fld>
                        <Fld label="Sessions logged">{p.entries.length ? plural(p.entries.length, "record") : <NA />}</Fld>
                    </Flds>
                    {p.entries.length ? (
                        <div className="tblwrap">
                            <table className="tbl stack inline">
                                <thead>
                                    <tr>
                                        <th>Session</th>
                                        <th>Time</th>
                                        <th>Type of work</th>
                                        <th>Logged by</th>
                                        <th className="r">Hours</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {p.entries.map((e) => (
                                        <tr key={e.index}>
                                            <td className="lead nw">
                                                <V x={v9FormatDate(e.date)} />
                                            </td>
                                            <td className="nw" data-l="Time">
                                                {e.from || e.to ? `${v9FormatTime(e.from)} to ${v9FormatTime(e.to)}` : <NA />}
                                            </td>
                                            <td data-l="Type of work">
                                                <V x={e.type} />
                                            </td>
                                            <td data-l="Logged by">{p.people.find((x) => x.key === e.personKey)?.name}</td>
                                            <td className="r" data-l="Hours">
                                                {num(e.hours)} h
                                            </td>
                                        </tr>
                                    ))}
                                    <tr className="sum">
                                        <td className="lead" colSpan={4}>
                                            Total logged
                                        </td>
                                        <td className="r" data-l="Total">
                                            {num(p.totalHours)} h
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    ) : null}
                    <p className="note">
                        Sessions save as they are logged. CIEL PK Admin reviews attendance with the whole report after submission. There is no separate Faculty or Partner session sign-off.
                    </p>
                </Box>
            </Sub>
            <Sub no="1.5" title="Activities log" tag={plural(p.entries.length, "record")}>
                {p.people.map((x) => {
                    const mine = p.entries.filter((e) => e.personKey === x.key);
                    return (
                        <Box key={x.key}>
                            <div className="grp-h">
                                <span>
                                    {x.name}
                                    {x.lead && p.people.length > 1 ? " (team lead)" : ""}
                                </span>
                                <small>
                                    {plural(mine.length, "record")}, {num(x.hours)} h
                                </small>
                            </div>
                            {mine.length ? (
                                <div className="tblwrap">
                                    <table className="tbl stack">
                                        <thead>
                                            <tr>
                                                <th>Date and time</th>
                                                <th>Location</th>
                                                <th>Type of work</th>
                                                <th>What was accomplished</th>
                                                <th>Supporting evidence</th>
                                            </tr>
                                        </thead>
                                        <tbody>
                                            {mine.map((e) => {
                                                const file = e.evidenceId ? ev(e.evidenceId) : undefined;
                                                return (
                                                    <tr key={e.index}>
                                                        <td className="lead nw" data-l="Date and time">
                                                            <V x={v9FormatDate(e.date)} />
                                                            <small>
                                                                {e.from || e.to ? `${v9FormatTime(e.from)} to ${v9FormatTime(e.to)}, ` : ""}
                                                                {num(e.hours)} h
                                                            </small>
                                                        </td>
                                                        <td>
                                                            <V x={e.location || site} />
                                                        </td>
                                                        <td>
                                                            <V x={e.type} />
                                                        </td>
                                                        <td data-l="What was accomplished">
                                                            <V x={e.done} />
                                                        </td>
                                                        <td data-l="Supporting evidence">
                                                            {file ? (
                                                                <>
                                                                    <span className="fname">{file.name}</span>
                                                                    <ViewBtn e={file} onView={onView} />
                                                                </>
                                                            ) : (
                                                                <NA />
                                                            )}
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            ) : (
                                <p className="note">
                                    <NA />
                                </p>
                            )}
                        </Box>
                    );
                })}
            </Sub>
            <StepH t="Step 3 of 3. Review and submit" />
            <Sub title="Hours summary" tag="Automatic">
                <Box>
                    <div className="statrow">
                        <div>
                            <b>{P.teamGoalHours} h</b>
                            <span>Project goal</span>
                        </div>
                        <div>
                            <b>{num(p.totalHours)} h</b>
                            <span>{p.people.length > 1 ? "Team logged" : "Logged"}</span>
                        </div>
                        <div>
                            <b>{min} h</b>
                            <span>For each student</span>
                        </div>
                    </div>
                    <p className="callout">
                        {p.metMin === p.people.length ? "All students have met the minimum hour requirement." : `${p.metMin} of ${p.people.length} students have met the minimum hour requirement.`}
                    </p>
                    <p className="callout gold">
                        <span>
                            <b>Permanent record lock.</b> After submission, all participation records become permanently locked and cannot be edited. Any inaccuracies will appear on your official HEC verification record.
                        </span>
                    </p>
                </Box>
            </Sub>
            <Sub no="1.6" title="Declaration" tag="Required">
                <Box>
                    <Ticks items={p.s1.declaration} />
                </Box>
            </Sub>
        </>
    );

    /* ---- Section 2 ---- */
    const S2 = p.s2;
    const sec2 = (
        <>
            <Sub no="2.1" title="Quick questions" tag="Mandatory">
                <Box>
                    <Flds>
                        <Txt label="1. What problem did you see?" s={S2.problem} guide="10 to 60 words" />
                        <Fld label="2. Who was affected?">
                            <V x={S2.affectedGroup} />
                        </Fld>
                        <Fld label="About how many?">
                            <V x={S2.affectedCount} />
                        </Fld>
                        <Pick label="3. What was missing?" items={S2.missing} />
                        <Pick label="4. How did you know?" items={S2.knownFrom} />
                        <Fld label="5. Your field of study" wide>
                            <V x={S2.field} />
                        </Fld>
                        <Txt label="How your field of study helped" s={S2.fieldHelped} guide="15 to 50 words" />
                    </Flds>
                </Box>
            </Sub>
            <Sub no="2.3" title="Risk, safeguarding and consent" tag="If any risk applies">
                <Box>
                    <Flds>
                        <Pick label="Who could be harmed, and how?" items={S2.risks} wide />
                        <Txt label="What did you do about it?" s={S2.riskActions} />
                        <Fld label="Consent for photos and data">
                            {filled(S2.consent) ? (
                                <>
                                    {S2.consent}
                                    <small className="ans-meta">This is the student&apos;s own declaration. Reviewers see it as student-reported, not as independently verified consent.</small>
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                        <Fld label="Responsible for safeguarding on site">
                            <V x={S2.safeguardingLead} />
                        </Fld>
                        <Fld label="Anything unresolved?" wide>
                            <V x={S2.unresolved} />
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
        </>
    );

    /* ---- Section 3 ---- */
    const sdgBox = (g: V9Sdg) => (
        <Box key={`${g.goal}-${g.contributionNo}`}>
            <div className="box-h">
                <SdgTile g={g} small />
                <span>
                    SDG {g.goal}: {g.name}
                </span>
                <small>{g.alignment}</small>
            </div>
            <Flds>
                <Fld label="Official target">{g.target ? `Target ${g.target}${g.targetText ? `: ${g.targetText}` : ""}` : <NA />}</Fld>
                <Fld label="UN indicator">{g.indicator ? `Indicator ${g.indicator}${g.indicatorText ? `: ${g.indicatorText}` : ""}` : <NA />}</Fld>
                <Txt label={`${g.contributionNo} ${g.contributionLabel}`} s={g.contribution} />
            </Flds>
        </Box>
    );
    const studentPrimary = p.s3.student.find((s) => s.alignment === "Primary alignment");
    const studentSecondary = p.s3.student.filter((s) => s !== studentPrimary);
    const sec3 = (
        <>
            <Sub no="3.1" title="Opportunity's registered SDGs" tag="Locked, from the opportunity">
                {p.s3.registered.length ? (
                    p.s3.registered.map(sdgBox)
                ) : (
                    <Box>
                        <p className="note">
                            <NA />
                        </p>
                    </Box>
                )}
                <p className="note">
                    Local metric linked from Section 4: <V x={p.s3.localMetric} />.
                </p>
            </Sub>
            <Sub no="3.2" title="Optional student SDG mapping" tag="Optional">
                {p.s3.student.length ? (
                    p.s3.student.map(sdgBox)
                ) : (
                    <Box>
                        <Flds>
                            <Fld label="Primary SDG selected by the student" wide>
                                {studentPrimary ? `SDG ${studentPrimary.goal}` : <NA />}
                            </Fld>
                            <Fld label="3.2.1 Actual contribution to this SDG" wide>
                                <NA />
                            </Fld>
                            <Fld label="3.2.2 Secondary SDG mapping (up to two)" wide>
                                {studentSecondary.length ? studentSecondary.map((s) => `SDG ${s.goal}`).join(", ") : <NA />}
                            </Fld>
                        </Flds>
                    </Box>
                )}
            </Sub>
        </>
    );

    /* ---- Section 4 ---- */
    const S4 = p.s4;
    const sec4 = (
        <>
            <Sub no="4.1" title="Activities and outputs" tag="Required">
                {S4.activities.length ? (
                    S4.activities.map((a, i) => (
                        <Box key={`${a.name}-${i}`}>
                            <div className="box-h">
                                <span className="idx">{i + 1}</span>
                                <span>{a.name}</span>
                                <small>Activity {i + 1}</small>
                            </div>
                            <Flds>
                                <Fld label="Activity name">
                                    <V x={a.name} />
                                </Fld>
                                <Fld label="Activity status">
                                    <V x={a.status} />
                                </Fld>
                                <Fld label="Activity category">
                                    <V x={a.category} />
                                </Fld>
                                <Fld label="Activity subcategory">
                                    <V x={a.subcategory} />
                                </Fld>
                                <Txt label="What did I/we actually do?" s={a.did} guide="15 to 60 words" />
                                <Fld label="What did I/we deliver?" wide>
                                    {a.outputs.length ? (
                                        <div className="tblwrap" style={{ margin: "4px 0 0" }}>
                                            <table className="tbl">
                                                <thead>
                                                    <tr>
                                                        <th>Output</th>
                                                        <th className="r">Quantity</th>
                                                        <th>Unit</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {a.outputs.map((o, j) => (
                                                        <tr key={j}>
                                                            <td>
                                                                <V x={o.output} />
                                                            </td>
                                                            <td className="r">
                                                                <V x={o.quantity} />
                                                            </td>
                                                            <td>
                                                                <V x={o.unit} />
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    ) : (
                                        <NA />
                                    )}
                                </Fld>
                                <Fld label="No countable output applies to this activity">
                                    {a.noCountableOutput ? `Yes${a.noOutputReason ? `. ${a.noOutputReason}` : ""}` : "No"}
                                </Fld>
                                <Fld label="Supporting evidence linked here (optional)">
                                    <V x={a.linkedEvidence} />
                                </Fld>
                            </Flds>
                        </Box>
                    ))
                ) : (
                    <Box>
                        <p className="note">
                            <NA />
                        </p>
                    </Box>
                )}
            </Sub>
            <Sub no="4.2" title="Community reach" tag="Required">
                <Box>
                    <Flds>
                        <Fld label="Did the project directly reach people?" wide>
                            <V x={S4.reach.answer} />
                        </Fld>
                        <Fld label="Unique people reached">{S4.reach.unique ? num(S4.reach.unique) : <NA />}</Fld>
                        <Fld label="How was this unique count established?">
                            <V x={S4.reach.method} />
                        </Fld>
                        <Fld label="Reach summary" wide>
                            {S4.reach.unique ? (
                                <>
                                    {num(S4.reach.unique)} unique people{S4.reach.engagements > S4.reach.unique ? `, ${num(S4.reach.engagements)} activity-level engagements` : ""}
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="4.3" title="Results: what changed?" tag="Required">
                <Box>
                    <Flds>
                        <Fld label="Baseline, carried from Section 2" wide>
                            {filled(S2.problem) ? (
                                <p className="ans">
                                    {S2.problem}
                                    {S2.affectedGroup ? ` Affected: ${S2.affectedGroup}${S2.affectedCount ? `, about ${S2.affectedCount}` : ""}.` : ""}
                                </p>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                        <Txt label="What changed as a result of the work (if anything)?" s={S4.results.changed} guide="8 to 100 words" />
                        <Pick label="How do you know?" items={S4.results.howKnown} />
                        <Fld label="Where the proof is">
                            <V x={S4.results.howKnownNote} />
                        </Fld>
                    </Flds>
                </Box>
                <Box>
                    <div className="box-h">
                        <span>One optional measurable result (before and after)</span>
                    </div>
                    {M && delta != null ? (
                        <Flds>
                            <Fld label="What was measured?">
                                <V x={M.what} />
                            </Fld>
                            <Fld label="Unit">
                                <V x={M.unit} />
                            </Fld>
                            <Fld label="Before">{num(M.before)}</Fld>
                            <Fld label="After">{num(M.after)}</Fld>
                            <Fld label="Source of these figures" wide>
                                <V x={M.source} />
                            </Fld>
                            <Fld label="Calculated change" wide>
                                {num(M.before)} to {num(M.after)}, {signed(delta)} {M.unit}
                                {deltaPct == null ? "" : ` (${signed(deltaPct)}%)`}
                                <small className="ans-meta">{M.caveat}</small>
                            </Fld>
                        </Flds>
                    ) : (
                        <p className="note">
                            <NA />
                        </p>
                    )}
                </Box>
            </Sub>
            <Sub no="4.4" title="Challenges and limitations" tag="Required, 15 to 60 words">
                <Box>
                    <Flds>
                        <Pick label="What was hard?" items={S4.challenges.selected} wide />
                        <Txt label="What challenges did you face and how did they affect your work or results?" s={S4.challenges.text} guide="15 to 60 words" />
                    </Flds>
                </Box>
                <p className="note">An observed change does not establish that the project alone caused it. Supporting records are linked in Section 7.</p>
            </Sub>
        </>
    );

    /* ---- Section 5 ---- */
    const S5 = p.s5;
    const mix = S5.resources.reduce<Record<string, number>>((m, r) => {
        const k = r.what || "Resource";
        m[k] = (m[k] || 0) + 1;
        return m;
    }, {});
    const proofEv = (i: number) => p.evidence.find((e) => e.group === "s5" && e.resourceIndex === i);
    const teamNames = p.people.map((x) => x.name).join(", ");
    const sec5 = (
        <>
            <Sub no="5.1" title="What did your project run on?" tag="Required">
                <Box>
                    <Flds>
                        <Fld label="Answer">
                            {filled(S5.ranOn) ? (
                                <>
                                    {S5.ranOn}
                                    {S5.resources.length ? <small className="ans-meta">Money, materials, venue, equipment, or expert help.</small> : null}
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                        <Fld label="Resource mix">{S5.resources.length ? <Chips items={Object.entries(mix).map(([k, n]) => `${k}: ${n}`)} /> : <NA />}</Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="5.2" title="Your resources" tag="One box each">
                {S5.resources.length ? (
                    S5.resources.map((r, i) => {
                        const c = r.contributor;
                        const e = proofEv(i);
                        return (
                            <Box key={i}>
                                <div className="box-h">
                                    <span className="idx">{i + 1}</span>
                                    <span>{[r.what, resLine(r)].filter(Boolean).join(", ")}</span>
                                    <small>{contributorName(r)}</small>
                                </div>
                                <p className="box-step">Step 1. The resource</p>
                                <Flds>
                                    <Fld label="What was it?">
                                        <V x={r.what} />
                                    </Fld>
                                    <Fld label="How much?">
                                        <V x={r.label} />
                                    </Fld>
                                    <Fld label="What did it make possible?" wide>
                                        <V x={r.madePossible} />
                                    </Fld>
                                </Flds>
                                <p className="box-step">Step 2. Who contributed it?</p>
                                {c ? (
                                    <Flds>
                                        <Fld label="Contributed by">
                                            <V x={r.byLabel} />
                                        </Fld>
                                        <Fld label="Who are they?">
                                            <V x={c.kind} />
                                        </Fld>
                                        <Fld label="Contact person's full name">
                                            <V x={c.contact} />
                                        </Fld>
                                        <Fld label="Organization or business">
                                            <V x={c.organization} />
                                        </Fld>
                                        <Fld label="WhatsApp number" priv>
                                            <V x={c.whatsapp} />
                                        </Fld>
                                        <Fld label="Email" priv>
                                            <V x={c.email} />
                                        </Fld>
                                        <Fld label="Estimated value">{c.estValue ? `PKR ${num(c.estValue)}` : <NA />}</Fld>
                                        <Fld label="How was it valued?">
                                            <V x={c.valuedBy} />
                                        </Fld>
                                        <Fld label="Agreed to be named publicly" wide>
                                            {c.namedPublicly ? "Yes. WhatsApp number and email always stay private." : "No"}
                                        </Fld>
                                    </Flds>
                                ) : (
                                    <Flds>
                                        <Fld label="Contributed by">
                                            {filled(r.byLabel) ? (
                                                <>
                                                    {r.byLabel}
                                                    {r.by === "team" ? <small className="ans-meta">Credited to {teamNames}</small> : null}
                                                </>
                                            ) : (
                                                <NA />
                                            )}
                                        </Fld>
                                        <Fld label="Outside contributor details">
                                            <NA />
                                        </Fld>
                                    </Flds>
                                )}
                                <p className="box-step">Step 3. Proof</p>
                                <Flds>
                                    <Fld label="What kind of proof is it?">
                                        <V x={r.proof.kind} />
                                    </Fld>
                                    <Fld label="Receipt, photo or letter">
                                        {r.proof.files.length ? (
                                            <>
                                                {r.proof.files.join(", ")} <ViewBtn e={e} onView={onView} />
                                            </>
                                        ) : (
                                            <NA />
                                        )}
                                    </Fld>
                                    <Fld label="Note about this proof (optional)" wide>
                                        <V x={r.proof.note} />
                                    </Fld>
                                    <Txt label="What does this proof show?" s={r.proof.shows} />
                                </Flds>
                            </Box>
                        );
                    })
                ) : (
                    <Box>
                        <p className="note">
                            <NA />
                        </p>
                    </Box>
                )}
            </Sub>
            <Sub no="5.3" title="Who gave what" tag="Automatic">
                <Box>
                    <div className="tblwrap">
                        <table className="tbl stack">
                            <thead>
                                <tr>
                                    <th>Contributor</th>
                                    <th>WhatsApp and email</th>
                                    <th>What they contributed</th>
                                    <th>Thank-you email</th>
                                </tr>
                            </thead>
                            <tbody>
                                {S5.outside.length ? (
                                    S5.outside.map((r, i) => (
                                        <tr key={i}>
                                            <td className="lead" data-l="Contributor">
                                                {contributorName(r)}
                                                {r.contributor?.contact ? <small>Contact: {r.contributor.contact}</small> : null}
                                            </td>
                                            <td data-l="WhatsApp and email (private)">
                                                <V x={r.contributor?.whatsapp} />
                                                <small>
                                                    <V x={r.contributor?.email} />
                                                </small>
                                            </td>
                                            <td data-l="What they contributed">
                                                {[resLine(r), r.what].filter(Boolean).join(", ")}
                                                {r.madePossible ? <small>{r.madePossible}</small> : null}
                                            </td>
                                            <td data-l="Thank-you email">{S5.thankYouStatus}</td>
                                        </tr>
                                    ))
                                ) : (
                                    <tr>
                                        <td colSpan={4}>
                                            <NA />
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                    {S5.resources
                        .filter((r) => r.by === "team")
                        .map((r, i) => (
                            <p className="callout" key={i}>
                                <span>
                                    <b>Student team&apos;s own contribution.</b> {[resLine(r), r.what].filter(Boolean).join(", ")}
                                    {r.madePossible ? `: ${r.madePossible}` : ""}
                                </span>
                            </p>
                        ))}
                    <p className="note">WhatsApp numbers and emails are used only by authorized CIEL PK reviewers and to contact the contributor. They never appear on public summaries.</p>
                </Box>
            </Sub>
        </>
    );

    /* ---- Section 6 ---- */
    const S6 = p.s6;
    const sec6 = (
        <>
            <Sub title="Did anyone stand with you?" tag="Mandatory">
                <Box>
                    <Flds>
                        <Fld label="Did this project involve any active partners?" wide>
                            {filled(S6.involvement) ? (
                                <>
                                    {S6.involvement}
                                    {S6.partners.length || S6.otherPartners.length ? <small className="ans-meta">One or more organizations actively contributed.</small> : null}
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="6.1" title="Your partner" tag="From project setup, automatic">
                {S6.partners.length ? (
                    S6.partners.map((x, i) => <PartnerBox x={x} i={i} key={i} />)
                ) : (
                    <Box>
                        <p className="note">
                            <NA />
                        </p>
                    </Box>
                )}
            </Sub>
            <Sub no="6.2" title="Any other partners?" tag="Optional">
                {S6.otherPartners.length ? (
                    S6.otherPartners.map((x, i) => <PartnerBox x={x} i={i} key={i} />)
                ) : (
                    <Box>
                        <Flds>
                            <Fld label="Additional partners" wide>
                                <NA />
                            </Fld>
                        </Flds>
                    </Box>
                )}
                {S6.formalization.length ? (
                    <p className="note">
                        Formal agreement: {S6.formalization.join(", ")}.
                    </p>
                ) : null}
            </Sub>
            <Sub no="6.3" title="Contributing partners, from Resources" tag="Automatic">
                {S5.outside.length ? (
                    S5.outside.map((r, i) => (
                        <Box key={i}>
                            <Flds>
                                <Fld label="Contributing partner">{contributorName(r)}</Fld>
                                <Fld label="Role">In-kind / resource support</Fld>
                                <Fld label="Contribution" wide>
                                    {[resLine(r), r.what].filter(Boolean).join(", ")}
                                    {r.madePossible ? `: ${r.madePossible}` : ""}
                                </Fld>
                                <Fld label="Contact person" priv>
                                    <V x={[r.contributor?.contact, r.contributor?.whatsapp ? `WhatsApp ${r.contributor.whatsapp}` : "", r.contributor?.email].filter(Boolean).join(", ")} />
                                </Fld>
                                <Fld label="Thank-you email">
                                    <V x={S5.thankYouStatus} />
                                </Fld>
                            </Flds>
                        </Box>
                    ))
                ) : (
                    <Box>
                        <Flds>
                            <Fld label="Contributing partners" wide>
                                <NA />
                            </Fld>
                        </Flds>
                    </Box>
                )}
            </Sub>
        </>
    );

    /* ---- Section 7 ---- */
    const S7 = p.s7;
    const auto = p.evidence.filter((e) => e.group === "s1" || e.group === "s5" || e.group === "s6");
    const added = p.evidence.filter((e) => e.group === "s7");
    const MATRIX: Array<[string, boolean, boolean, boolean]> = [
        ["Submitting Student", true, true, true],
        ["Assigned Faculty", true, true, false],
        ["Authorized University", true, true, false],
        ["CIEL PK Super Admin", true, true, true],
        ["Associated Partner Organization / NGO", true, false, false],
        ["General Public", true, false, false],
        ["Original downloads: CIEL PK Super Admin", true, true, true],
        ["Original downloads: everyone else", true, false, false],
        ["Privacy status shown to associated stakeholders", true, true, true],
    ];
    const cols = ["Public", "Restricted", "Private"];
    const sec7 = (
        <>
            <Sub no="7.1" title="Evidence already on file" tag="Collected automatically">
                <Box>
                    <div className="statrow">
                        <div>
                            <b>{auto.length}</b>
                            <span>Files on file</span>
                        </div>
                        <div>
                            <b>{auto.filter((e) => e.group === "s1").length}</b>
                            <span>From attendance (Section 1)</span>
                        </div>
                        <div>
                            <b>{auto.filter((e) => e.group === "s5").length}</b>
                            <span>From resources (Section 5)</span>
                        </div>
                    </div>
                    {auto.length ? (
                        <EvTable list={auto} onView={onView} />
                    ) : (
                        <p className="note">
                            <NA />
                        </p>
                    )}
                </Box>
            </Sub>
            <Sub no="7.2" title="Anything else to add?" tag="Mandatory">
                <Box>
                    <Flds>
                        <Fld label="Answer">
                            <V x={S7.more} />
                        </Fld>
                        <Pick label="Classification" items={S7.classes} />
                        <Fld label="Files added" wide>
                            {added.length ? <EvTable list={added} onView={onView} /> : <NA />}
                        </Fld>
                        <Txt label="What does your evidence show?" s={S7.caption} guide="up to 45 words" />
                    </Flds>
                </Box>
                <Box>
                    <Flds>
                        <Fld label="Authenticity, consent and privacy confirmation" wide>
                            {S7.confirmed ? (
                                <>
                                    Confirmed
                                    <small className="ans-meta">
                                        I/We confirm that the submitted evidence is authentic, relates to this project and has been collected with appropriate consent. I/We understand that the
                                        evidence remains accessible to the assigned Faculty, authorized University representatives and CIEL PK Super Admin regardless of the selected privacy level.
                                        The selected privacy level determines access for Partner Organizations, NGOs and the general public.
                                    </small>
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                        <Fld label="Who can see this evidence?" wide>
                            <b>{S7.privacy}</b>
                            <small className="ans-meta">{S7.privacyText} One choice applies to every evidence file in this project.</small>
                        </Fld>
                        <Fld label="Stakeholder access matrix" wide>
                            <div className="tblwrap" style={{ margin: "4px 0 0" }}>
                                <table className="tbl">
                                    <thead>
                                        <tr>
                                            <th>Stakeholder or permission</th>
                                            {cols.map((h) => (
                                                <th key={h} className={`c${h === S7.privacy ? " hl" : ""}`}>
                                                    {h}
                                                </th>
                                            ))}
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {MATRIX.map((m) => (
                                            <tr key={m[0]}>
                                                <td>{m[0]}</td>
                                                {[1, 2, 3].map((k) => (
                                                    <td key={k} className={`c${cols[k - 1] === S7.privacy ? " hl" : ""}`}>
                                                        {yes(m[k] as boolean)}
                                                    </td>
                                                ))}
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
        </>
    );

    /* ---- Section 8 ---- */
    const S8 = p.s8;
    const dots = (n: number) => (
        <span className="dots" aria-hidden="true">
            {[1, 2, 3, 4, 5].map((i) => (
                <i key={i} className={i <= n ? "on" : undefined} />
            ))}
        </span>
    );
    const sec8 = (
        <>
            <Sub no="8.1" title="Academic integration" tag="Carried from the programme">
                <Box>
                    <Flds>
                        <Fld label="How this work fits the programme" wide>
                            <V x={S8.integration} />
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="8.2" title="Your reflection" tag="Mandatory">
                <Box>
                    <Flds>
                        <Pick label="Skills I grew" items={S8.skills} wide />
                        <Txt label="The biggest thing I learned was…" s={S8.biggest} guide="5 to 30 words" />
                        <Txt label="A moment that changed how I see things…" s={S8.moment} guide="5 to 30 words" />
                        <Txt label={`An academic skill I actually applied${S2.field ? ` (discipline: ${S2.field})` : ""}`} s={S8.applied} guide="5 to 30 words" />
                        <Txt label="Personal learning reflection" s={S8.personal} guide="required 40 to 100 words" />
                        <Txt label="Academic application" s={S8.academic} guide="required 25 to 70 words" />
                        <Fld label="Competency radar" wide>
                            <div className="comp" style={{ marginTop: 6, maxWidth: 520 }}>
                                {S8.ratings.map((r) => (
                                    <div className="comp-row" key={r.group}>
                                        <span>{r.group}</span>
                                        <div>
                                            <i style={{ width: `${((r.avg || 0) / 5) * 100}%` }} />
                                        </div>
                                        <b>{ratingText(r.avg)}</b>
                                    </div>
                                ))}
                            </div>
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="8.3" title="Rate yourself, be honest" tag="Mandatory">
                <Box>
                    <p className="note">Scale: 1 just starting, 3 did it independently, 5 could teach it.</p>
                    {S8.ratings.map((gr) => (
                        <Fragment key={gr.group}>
                            <div className="rate-g">
                                <span>{gr.group}</span>
                                <span className="num">{ratingText(gr.avg)}</span>
                            </div>
                            {gr.items.map((it) => (
                                <div className="rate" key={it[0]}>
                                    <span>{it[0]}</span>
                                    <span>
                                        {it[1] != null ? (
                                            <>
                                                {dots(it[1])}
                                                <span className="v">{it[1]} / 5</span>
                                            </>
                                        ) : (
                                            <NA />
                                        )}
                                    </span>
                                </div>
                            ))}
                        </Fragment>
                    ))}
                    <p className="callout" style={{ marginTop: 14 }}>
                        <span>
                            <b>Overall competency {ratingText(S8.ratingAll)}.</b> {S8.ratedCount} of 12 competencies rated.
                        </span>
                    </p>
                </Box>
            </Sub>
        </>
    );

    /* ---- Section 9 ---- */
    const S9 = p.s9;
    const F = S9.followUp;
    const sec9 = (
        <>
            <Sub no="9.1" title="Will the impact continue after you?" tag="Required">
                <Box>
                    <Flds>
                        <Fld label="Answer" wide>
                            {filled(S9.continues) ? (
                                <>
                                    {S9.continues}
                                    <small className="ans-meta">{S9.continuesNote}</small>
                                </>
                            ) : (
                                <NA />
                            )}
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="9.2" title="What continues, what stops?" tag="Mandatory, 60 to 120 words">
                <Box>
                    <Flds>
                        <Txt label="What will continue, what may stop, and what support is required?" s={S9.plan} guide="target 60 to 120 words" />
                    </Flds>
                </Box>
            </Sub>
            <Sub no="9.3" title="What keeps it alive?" tag="Multi-select, required">
                <Box>
                    <Flds>
                        <Pick label="Continuation mechanisms" items={S9.mechanisms} wide />
                    </Flds>
                </Box>
            </Sub>
            <Sub no="9.4" title="Scaling and system influence" tag="Required">
                <Box>
                    <Flds>
                        <Fld label="Scaling potential">
                            <V x={S9.scaling} />
                        </Fld>
                        <Fld label="Did this project influence any long-term system?">
                            <V x={S9.influence} />
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="9.5" title="Follow-up check" tag="Optional">
                <Box>
                    <Flds>
                        <Fld label="Is a follow-up check planned or needed?">
                            <V x={F.planned} />
                        </Fld>
                        <Fld label="Who will check the results?">{F.on ? <V x={F.role} /> : <NA />}</Fld>
                        <Fld label="Responsible person's name">{F.on ? <V x={F.name} /> : <NA />}</Fld>
                        <Fld label="Email for follow-up invitation" priv>
                            {F.on ? <V x={F.email} /> : <NA />}
                        </Fld>
                        <Fld label="Project end date, from the opportunity">
                            <V x={v9FormatDate(P.endDate)} />
                        </Fld>
                        <Fld label="When should results be checked?">{F.on ? <V x={F.when} /> : <NA />}</Fld>
                        <Fld label="Follow-up due date, calculated">{F.on ? <V x={v9FormatDate(F.due)} /> : <NA />}</Fld>
                        <Fld label="What should be checked?">{F.on ? <V x={F.check} /> : <NA />}</Fld>
                        <Fld label="Specific instruction (optional)" wide>
                            {F.on ? <V x={F.instruction} /> : <NA />}
                        </Fld>
                    </Flds>
                    <p className="note">Saving this does not send any email. The person named is only approached after the report is approved, and they can decline or opt out.</p>
                </Box>
            </Sub>
            <Sub no="9.6" title="Automated consistency review" tag="Automatic">
                <Box>
                    <Flds>
                        <Fld label="Result" wide>
                            {S9.consistency.state}
                            <small className="ans-meta">{S9.consistency.note} No score is calculated here.</small>
                        </Fld>
                    </Flds>
                </Box>
            </Sub>
            <Sub no="9.7" title="Where your report travels" tag="Who gets what">
                <Box>
                    <Travels style={{ padding: "10px 0" }} />
                </Box>
            </Sub>
        </>
    );

    const regGoals = p.s3.registered.map((g) => `SDG ${g.goal}${g.target ? ` (${g.target})` : ""}`).join(", ");
    const outputsCount = S4.activities.reduce((n, a) => n + a.outputs.length, 0);
    return [
        {
            key: "s1",
            title: "Participation",
            summary: `${plural(p.people.length, "participant")}, ${num(p.totalHours)} hours logged across ${plural(p.entries.length, "session")}.`,
            body: sec1,
        },
        {
            key: "s2",
            title: "Context",
            summary: [
                S2.affectedCount || S2.affectedGroup ? `About ${[S2.affectedCount, S2.affectedGroup].filter(Boolean).join(" ")} affected.` : "",
                `${plural(S2.missing.length, "gap")} and ${plural(S2.knownFrom.length, "evidence source")} recorded.`,
                `${plural(S2.risks.length, "risk factor")}${S2.consent ? `, ${S2.consent.toLowerCase()}` : ""}.`,
            ]
                .filter(Boolean)
                .join(" "),
            body: sec2,
        },
        {
            key: "s3",
            title: "SDG mapping",
            summary: `${regGoals ? `Registered goals: ${regGoals}.` : "No registered goals."} ${p.s3.registered.length && p.s3.student.length ? "Student-mapped goals added." : "No student-mapped goals added."}`,
            body: sec3,
        },
        {
            key: "s4",
            title: "Activities & outputs",
            summary: `${plural(S4.activities.length, "activity", "activities")} with ${plural(outputsCount, "countable output")}${S4.reach.unique ? `, reaching ${num(S4.reach.unique)} unique people` : ""}.${M ? ` Measured change: ${num(M.before)} to ${num(M.after)}.` : ""}`,
            body: sec4,
        },
        {
            key: "s5",
            title: "Resources",
            summary: `${plural(S5.resources.length, "resource entry", "resource entries")}, PKR ${num(S5.cashTotal)} in cash, ${S5.resources.filter((r) => r.proof.files.length).length} with proof on file.`,
            body: sec5,
        },
        {
            key: "s6",
            title: "Partnerships",
            summary: `${plural(S6.partners.length + S6.otherPartners.length, "partner")} named, ${plural(S5.outside.length, "contributing partner")} from Resources.`,
            body: sec6,
        },
        {
            key: "s7",
            title: "Evidence",
            summary: `${plural(p.evidence.length, "evidence file")} on record. Visibility: ${S7.privacy}${S7.visibility === "public" ? "" : ", not shown publicly"}.`,
            body: sec7,
        },
        {
            key: "s8",
            title: "Reflection",
            summary: `${plural(S8.skills.length, "skill")} grown. Average self-rating ${S8.ratingAll == null ? "not given" : `${S8.ratingAll.toFixed(1)} of 5`}.${S8.integration ? ` Academic integration: ${S8.integration}.` : ""}`,
            body: sec8,
        },
        {
            key: "s9",
            title: "Sustainability",
            summary: [
                S9.continues ? `Continuation: ${S9.continues}.` : "",
                `${plural(S9.mechanisms.length, "mechanism")}.`,
                S9.scaling ? `${S9.scaling.replace(/\.$/, "")}.` : "",
                F.on && F.due ? `Follow-up due ${v9FormatDate(F.due)}.` : "",
            ]
                .filter(Boolean)
                .join(" "),
            body: sec9,
        },
    ];
}

function DetailedReport({ p, onView, openKey }: { p: V9Package; onView: (id: string) => void; openKey: { key: string; n: number } | null }) {
    const secs = useMemo(() => reportSections(p, onView), [p, onView]);
    const ids = useMemo(() => [...secs.map((s) => s.key), "signoff"], [secs]);
    const [open, setOpen] = useState<Record<string, boolean>>(() => Object.fromEntries(ids.map((id) => [id, true])));
    const [current, setCurrent] = useState("s1");
    const tocRef = useRef<HTMLElement | null>(null);

    // Phones start with every section folded, like the design.
    useEffect(() => {
        if (typeof window !== "undefined" && window.matchMedia?.("(max-width: 820px)").matches) {
            setOpen(Object.fromEntries(ids.map((id) => [id, false])));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // "Full section" on the flashcard opens that section here and scrolls to it.
    useEffect(() => {
        if (!openKey) return;
        setOpen((prev) => ({ ...prev, [openKey.key]: true }));
        const raf = requestAnimationFrame(() => document.getElementById(`spv9-r-${openKey.key}`)?.scrollIntoView({ block: "start" }));
        return () => cancelAnimationFrame(raf);
    }, [openKey]);

    useEffect(() => {
        if (typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(
            (entries) => {
                for (const en of entries) if (en.isIntersecting) setCurrent(en.target.id.replace(/^spv9-r-/, ""));
            },
            { rootMargin: "-150px 0px -65% 0px" },
        );
        ids.forEach((id) => {
            const el = document.getElementById(`spv9-r-${id}`);
            if (el) observer.observe(el);
        });
        return () => observer.disconnect();
    }, [ids]);

    useEffect(() => {
        const toc = tocRef.current;
        const a = toc?.querySelector<HTMLAnchorElement>(`a[data-sec="${current}"]`);
        if (toc && a && toc.scrollWidth > toc.clientWidth) toc.scrollTo({ left: a.offsetLeft - 16, behavior: "smooth" });
    }, [current]);

    const setAll = (value: boolean) => setOpen(Object.fromEntries(ids.map((id) => [id, value])));
    const goTo = (id: string) => {
        setOpen((prev) => ({ ...prev, [id]: true }));
        requestAnimationFrame(() => document.getElementById(`spv9-r-${id}`)?.scrollIntoView({ block: "start" }));
    };
    const signedCount = p.signoff.declarations.filter((d) => d.checked).length;
    // Subsections across the nine sections above (1.1–1.6 + hours summary, 2.1, 2.3, 3.1–3.2, 4.1–4.4, 5.1–5.3,
    // 6.0–6.3, 7.1–7.2, 8.1–8.3, 9.1–9.7).
    const subCount = 34;

    return (
        <div className="wrap">
            <div className="r-layout">
                <nav className="toc" aria-label="Sections of the detailed report" ref={tocRef}>
                    <p className="toc-title">In this report</p>
                    {secs.map((s, i) => (
                        <a
                            key={s.key}
                            href={`#spv9-r-${s.key}`}
                            data-sec={s.key}
                            aria-current={current === s.key ? "true" : undefined}
                            onClick={(e) => {
                                e.preventDefault();
                                goTo(s.key);
                            }}
                        >
                            <span>{i + 1}</span>
                            {s.title}
                        </a>
                    ))}
                    <a
                        href="#spv9-r-signoff"
                        data-sec="signoff"
                        aria-current={current === "signoff" ? "true" : undefined}
                        onClick={(e) => {
                            e.preventDefault();
                            goTo("signoff");
                        }}
                    >
                        <span>✓</span>Final declaration
                    </a>
                    <div className="toc-tools">
                        <button type="button" className="btn btn-small" onClick={() => setAll(true)}>
                            Expand all sections
                        </button>
                        <button type="button" className="btn btn-small" onClick={() => setAll(false)}>
                            Collapse all sections
                        </button>
                    </div>
                </nav>
                <div className="r-body">
                    <header className="r-cover">
                        <span className="f-kicker">Detailed report</span>
                        <h1>{p.project.title}</h1>
                        <div className="r-cover-meta">
                            {[p.project.hostOrg, [p.project.university, p.project.discipline].filter(Boolean).join(", "), p.project.dates, p.teamLine, p.statusLabel]
                                .filter(Boolean)
                                .map((t) => (
                                    <span key={t}>{t}</span>
                                ))}
                        </div>
                        <p>
                            All {secs.length} sections and their subsections of the report form, in the order the student filled them in. A field the student left blank reads “Not
                            applicable”.
                        </p>
                    </header>
                    <div className="r-tools-m">
                        <span>Tap a section to open it.</span>
                        <button type="button" className="btn btn-small" onClick={() => setAll(true)}>
                            Expand all
                        </button>
                        <button type="button" className="btn btn-small" onClick={() => setAll(false)}>
                            Collapse all
                        </button>
                    </div>
                    {secs.map((s, i) => (
                        <details
                            className="rsec"
                            id={`spv9-r-${s.key}`}
                            key={s.key}
                            open={open[s.key] !== false}
                            onToggle={(e) => {
                                const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                                setOpen((prev) => (prev[s.key] === isOpen ? prev : { ...prev, [s.key]: isOpen }));
                            }}
                        >
                            <summary>
                                <span className="rsec-n">{String(i + 1).padStart(2, "0")}</span>
                                <span className="rsec-t">
                                    <h2>{s.title}</h2>
                                    <p>{s.summary}</p>
                                </span>
                                <span className={`pill ${p.submitted ? "pill-ok" : "pill-quiet"}`}>{p.submitted ? "Complete" : "Draft"}</span>
                                <span className="chev" aria-hidden="true" />
                            </summary>
                            <div className="rsec-body">{s.body}</div>
                        </details>
                    ))}
                    <details
                        className="rsec signoff"
                        id="spv9-r-signoff"
                        open={open.signoff !== false}
                        onToggle={(e) => {
                            const isOpen = (e.currentTarget as HTMLDetailsElement).open;
                            setOpen((prev) => (prev.signoff === isOpen ? prev : { ...prev, signoff: isOpen }));
                        }}
                    >
                        <summary>
                            <span className="rsec-n" style={{ background: "var(--gold)" }}>
                                ✓
                            </span>
                            <span className="rsec-t">
                                <h2>Final declaration and electronic sign-off</h2>
                                <p>
                                    {signedCount} of {p.signoff.declarations.length} declarations ticked. {filled(p.signoff.signature) ? "Signed." : "Not yet signed."}
                                </p>
                            </span>
                            <span className={`pill ${p.submitted ? "pill-ok" : "pill-gold"}`}>{p.submitted ? "Signed" : "Pending"}</span>
                            <span className="chev" aria-hidden="true" />
                        </summary>
                        <div className="rsec-body">
                            <Sub title="Declarations" tag="Required before submission">
                                <Box>
                                    <Ticks items={p.signoff.declarations} on="Ticked" off="Not yet ticked" />
                                </Box>
                            </Sub>
                            <Sub title="Electronic signature" tag="Full name">
                                <Box>
                                    <Flds>
                                        <Fld label="Signed by">
                                            {filled(p.signoff.signature) ? (
                                                <>
                                                    {p.signoff.signature}
                                                    {p.signoff.signedAt ? <small className="ans-meta">{v9FormatDate(p.signoff.signedAt)}</small> : null}
                                                </>
                                            ) : (
                                                <span className="na">Not yet signed</span>
                                            )}
                                        </Fld>
                                        <Fld label="Review status">
                                            CIEL PK acceptance: {p.review.acceptance}. CII: {p.review.cii}.
                                        </Fld>
                                    </Flds>
                                    <p className="note">After submission, this flashcard is the locked package. Score, badge, QR and downloads unlock when CIEL PK Super Admin approves.</p>
                                </Box>
                            </Sub>
                        </div>
                    </details>
                    <p className="r-end">
                        End of report. {secs.length} sections, {subCount} subsections. Evidence files open in the Evidence tab.
                    </p>
                </div>
            </div>
        </div>
    );
}

/* ============================================================
   TAB 3 · EVIDENCE
   ============================================================ */

type Shown = V9Evidence & { src: string };

function Thumb({ e, onOpen }: { e: Shown; onOpen: (id: string) => void }) {
    const ext = (String(e.name).split(".").pop() || "").toUpperCase().slice(0, 5);
    const pic = e.kind === "image" && e.src ? e.src : "";
    return (
        <button type="button" className="ev-thumb" onClick={() => onOpen(e.id)} aria-label={`Open ${e.name} in the slideshow`}>
            <span className="ev-kind">{KIND[e.kind].label}</span>
            {pic ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={pic} alt="" loading="lazy" />
            ) : (
                <span className="doc-cover">
                    {e.kind === "audio" ? I.audio : e.kind === "video" ? I.play : I.file}
                    <b>{ext || "FILE"}</b>
                </span>
            )}
        </button>
    );
}

function Evidence({
    p,
    files,
    onOpen,
    canAdd,
    onAdd,
}: {
    p: V9Package;
    files: Shown[];
    onOpen: (id: string | null, play: boolean, list: Shown[]) => void;
    canAdd: boolean;
    onAdd?: () => void;
}) {
    const [kind, setKind] = useState<"all" | V9EvidenceKind>("all");
    const [group, setGroup] = useState<"all" | V9EvidenceGroup>("all");
    const kinds = files.reduce<Record<string, number>>((m, e) => ((m[e.kind] = (m[e.kind] || 0) + 1), m), {});
    const groups = files.reduce<Record<string, number>>((m, e) => ((m[e.group] = (m[e.group] || 0) + 1), m), {});
    const list = files.filter((e) => (kind === "all" || e.kind === kind) && (group === "all" || e.group === group));
    const open = (id: string) => onOpen(id, false, list);

    const card = (e: Shown) => (
        <article className="ev-card" key={e.id}>
            <Thumb e={e} onOpen={open} />
            <div className="ev-body">
                <p className="ev-cap">{e.caption}</p>
                <p className="ev-ctx">
                    {e.lines.filter(filled).map((l, i) => (
                        <Fragment key={i}>
                            {i ? <br /> : null}
                            {l}
                        </Fragment>
                    ))}
                </p>
                <p className="ev-file">
                    <span>
                        <b>{e.id}</b> {e.name}
                        {e.size ? `, ${bytes(e.size)}` : ""}
                    </span>
                </p>
            </div>
        </article>
    );

    return (
        <div className="wrap">
            <header className="ev-head">
                <div>
                    <h1>Evidence</h1>
                    <p>
                        {files.length
                            ? `${plural(files.length, "file")} from every section of the report. Each file carries a caption that says what it shows. Open any file, or play them all as a slideshow.`
                            : "No evidence file is attached to this report yet."}
                    </p>
                </div>
                <div className="ev-actions">
                    <button type="button" className="btn btn-primary" disabled={!files.length} onClick={() => onOpen(null, true, list.length ? list : files)}>
                        {I.play} Play slideshow
                    </button>
                    {canAdd && onAdd ? (
                        <button type="button" className="btn" onClick={onAdd} data-testid="spv9-add-evidence">
                            {I.plus} Add evidence
                        </button>
                    ) : null}
                </div>
            </header>
            {canAdd && onAdd ? <p className="ev-note">Add evidence opens Section 7 of your report, where every file is uploaded and captioned.</p> : null}
            <div className="ev-privacy">
                <span className="pill pill-gold">{p.s7.privacy}</span>
                <p>
                    <b>One choice applies to every evidence file in this project.</b> {p.s7.privacyText}
                </p>
            </div>
            {files.length ? (
                <div className="ev-filters">
                    <div className="seg" role="group" aria-label="Filter by file type">
                        <button type="button" aria-pressed={kind === "all"} onClick={() => setKind("all")}>
                            All<b>{files.length}</b>
                        </button>
                        {(Object.keys(KIND) as V9EvidenceKind[])
                            .filter((k) => kinds[k])
                            .map((k) => (
                                <button type="button" key={k} aria-pressed={kind === k} onClick={() => setKind(k)}>
                                    {KIND[k].many}
                                    <b>{kinds[k]}</b>
                                </button>
                            ))}
                    </div>
                    <select className="select" aria-label="Filter by report section" value={group} onChange={(e) => setGroup(e.target.value as "all" | V9EvidenceGroup)}>
                        <option value="all">All report sections</option>
                        {GROUP_ORDER.filter((k) => groups[k]).map((k) => (
                            <option key={k} value={k}>
                                {GROUPS[k].title} ({groups[k]})
                            </option>
                        ))}
                    </select>
                </div>
            ) : null}
            <div>
                {list.length ? (
                    GROUP_ORDER.filter((k) => list.some((e) => e.group === k)).map((k) => {
                        const items = list.filter((e) => e.group === k);
                        return (
                            <section className="ev-group" key={k}>
                                <h2>
                                    {GROUPS[k].title}
                                    <small>{plural(items.length, "file")}</small>
                                </h2>
                                {k === "s1" ? (
                                    // Session evidence is grouped by the member who logged it.
                                    p.people
                                        .filter((x) => items.some((e) => e.personKey === x.key))
                                        .map((x) => {
                                            const mine = items.filter((e) => e.personKey === x.key);
                                            return (
                                                <Fragment key={x.key}>
                                                    <h3 className="ev-sub">
                                                        {x.name}
                                                        {x.lead && p.people.length > 1 ? ", team lead" : ""}
                                                        <small>{plural(mine.length, "file")}</small>
                                                    </h3>
                                                    <div className="ev-grid">{mine.map(card)}</div>
                                                </Fragment>
                                            );
                                        })
                                ) : (
                                    <div className="ev-grid">{items.map(card)}</div>
                                )}
                            </section>
                        );
                    })
                ) : files.length ? (
                    <div className="ev-empty">
                        <p>
                            <b>No files match these filters.</b>
                        </p>
                        <p>Choose “All” or another report section to see more.</p>
                    </div>
                ) : (
                    <div className="ev-empty">
                        <p>
                            <b>No evidence yet.</b>
                        </p>
                        <p>Files added to attendance sessions, resources or Section 7 appear here.</p>
                    </div>
                )}
            </div>
            {files.length ? (
                <p className="panel-note">Images, PDF, video and audio files open in the slideshow. Any other format keeps its place in the slideshow with its caption.</p>
            ) : null}
        </div>
    );
}

/* ---------- slideshow viewer ---------- */

function FileCard({ e, why }: { e: Shown; why?: string }) {
    return (
        <div className="vw-msg">
            {I.file}
            <h3>{e.name}</h3>
            <p>{why || "This file type cannot be previewed in the browser. It stays in the slideshow with its caption, and the original is stored with the report."}</p>
            <p>
                {KIND[e.kind].label}
                {e.size ? `, ${bytes(e.size)}` : ""}
            </p>
        </div>
    );
}

function Slide({ e, zoom, onEnded, onMediaError }: { e: Shown; zoom: boolean; onEnded: () => void; onMediaError: () => void }) {
    // Remounted per file (keyed by id), so a failed file never marks the next one failed.
    const [failed, setFailed] = useState(false);
    if (!e.src) return <FileCard e={e} why="The original file is not attached to this package yet. It uploads when the report is saved." />;
    if (failed) return <FileCard e={e} why="This file could not be shown in this browser. The original is stored with the report." />;
    if (e.kind === "image") {
        // eslint-disable-next-line @next/next/no-img-element
        const img = <img src={e.src} alt={e.caption || e.name} className={zoom ? "vw-page" : undefined} onError={() => setFailed(true)} />;
        return zoom ? <div className="vw-scroll zoomed">{img}</div> : img;
    }
    if (e.kind === "pdf") return <iframe src={e.src} title={e.name} />;
    if (e.kind === "video")
        return (
            <video
                key={e.id}
                controls
                playsInline
                preload="metadata"
                controlsList="nodownload"
                src={e.src}
                onEnded={onEnded}
                onError={() => {
                    setFailed(true);
                    onMediaError();
                }}
            />
        );
    if (e.kind === "audio")
        return (
            <div className="vw-audio">
                {I.audio}
                <audio
                    key={e.id}
                    controls
                    preload="metadata"
                    controlsList="nodownload"
                    src={e.src}
                    onEnded={onEnded}
                    onError={() => {
                        setFailed(true);
                        onMediaError();
                    }}
                />
            </div>
        );
    return <FileCard e={e} />;
}

function Viewer({ list, start, autoplay, onClose }: { list: Shown[]; start: number; autoplay: boolean; onClose: () => void }) {
    const ref = useRef<HTMLDialogElement | null>(null);
    const stripRef = useRef<HTMLDivElement | null>(null);
    const [i, setI] = useState(start);
    const [playing, setPlaying] = useState(autoplay);
    const [zoom, setZoom] = useState(false);
    const [tick, setTick] = useState(0);
    const e = list[i];
    const media = e && (e.kind === "video" || e.kind === "audio") && e.src;

    useEffect(() => {
        const d = ref.current;
        if (!d) return;
        if (typeof d.showModal === "function" && !d.open) d.showModal();
        else d.setAttribute("open", "");
        const onCancel = () => onClose();
        d.addEventListener("close", onCancel);
        return () => d.removeEventListener("close", onCancel);
    }, [onClose]);

    const go = useCallback(
        (d: number) => {
            setZoom(false);
            setI((x) => (x + d + list.length) % list.length);
            setTick((t) => t + 1);
        },
        [list.length],
    );

    // Play: still files advance every 6 s; video and audio advance when they end.
    useEffect(() => {
        if (!playing || media) return;
        const t = window.setTimeout(() => go(1), 6000);
        return () => window.clearTimeout(t);
    }, [playing, media, i, tick, go]);

    useEffect(() => {
        stripRef.current?.querySelector<HTMLElement>('[aria-current="true"]')?.scrollIntoView({ block: "nearest", inline: "center" });
    }, [i]);

    const touch = useRef<{ x: number; y: number } | null>(null);
    if (!e) return null;
    const close = () => {
        const d = ref.current;
        if (d && typeof d.close === "function" && d.open) d.close();
        else onClose();
    };

    return (
        <dialog
            ref={ref}
            className="vw"
            aria-label="Evidence slideshow"
            onKeyDown={(ev) => {
                if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
                    ev.preventDefault();
                    go(ev.key === "ArrowLeft" ? -1 : 1);
                } else if (ev.key === " " && !/^(BUTTON|VIDEO|AUDIO|A)$/.test((ev.target as HTMLElement).tagName)) {
                    ev.preventDefault();
                    setPlaying((x) => !x);
                }
            }}
        >
            <div className="vw-top">
                <div className="vw-title">
                    <small>
                        File {i + 1} of {list.length}, {KIND[e.kind].label}
                    </small>
                    <b>
                        {e.id} {e.name}
                    </b>
                </div>
                {e.kind === "image" && e.src ? (
                    <button type="button" className="vw-btn zoom" aria-pressed={zoom} aria-label="Zoom in on this file" onClick={() => {
                        setZoom((z) => !z);
                        setPlaying(false);
                    }}>
                        {I.zoom}
                        <span>Zoom</span>
                    </button>
                ) : null}
                <button type="button" className="vw-btn play" aria-label={playing ? "Pause the slideshow" : "Play the slideshow"} onClick={() => setPlaying((x) => !x)}>
                    {playing ? I.pause : I.play}
                    <span>{playing ? "Pause" : "Play"}</span>
                </button>
                <button type="button" className="vw-btn" aria-label="Close the slideshow" onClick={close}>
                    Close
                </button>
            </div>
            <div className="vw-stage">
                {playing && !media ? (
                    <div className="vw-progress run" key={`${i}-${tick}`} style={{ animationDuration: "6000ms" }} />
                ) : null}
                <button type="button" className="vw-nav prev" aria-label="Previous slide" onClick={() => go(-1)}>
                    ‹
                </button>
                <div
                    className="vw-slide"
                    onTouchStart={(ev) => {
                        const t = ev.changedTouches[0];
                        touch.current = { x: t.clientX, y: t.clientY };
                    }}
                    onTouchEnd={(ev) => {
                        if (!touch.current) return;
                        const t = ev.changedTouches[0];
                        const dx = t.clientX - touch.current.x;
                        const dy = t.clientY - touch.current.y;
                        touch.current = null;
                        if (Math.abs(dx) > 56 && Math.abs(dy) < 48) go(dx < 0 ? 1 : -1);
                    }}
                >
                    <Slide
                        key={e.id}
                        e={e}
                        zoom={zoom}
                        onEnded={() => {
                            if (playing) go(1);
                        }}
                        onMediaError={() => {
                            if (playing) setTick((t) => t + 1);
                        }}
                    />
                </div>
                <button type="button" className="vw-nav next" aria-label="Next slide" onClick={() => go(1)}>
                    ›
                </button>
            </div>
            <div className="vw-cap">
                <div>
                    <p>{e.caption || "Caption needed"}</p>
                    <small>{[GROUPS[e.group].title, ...e.lines.filter(filled)].join("  |  ")}</small>
                </div>
                <span className="pill">View only</span>
            </div>
            <div className="vw-strip" ref={stripRef} aria-label="All files in this slideshow">
                {list.map((x, k) => (
                    <button
                        type="button"
                        key={x.id}
                        className="vw-th"
                        aria-current={k === i ? "true" : "false"}
                        aria-label={`${x.id}, ${x.name}`}
                        onClick={() => {
                            setZoom(false);
                            setI(k);
                            setTick((t) => t + 1);
                        }}
                    >
                        {x.kind === "image" && x.src ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={x.src} alt="" loading="lazy" />
                        ) : (
                            (String(x.name).split(".").pop() || "").toUpperCase().slice(0, 4)
                        )}
                    </button>
                ))}
            </div>
        </dialog>
    );
}

/* ============================================================
   PACKAGE
   ============================================================ */

/**
 * The v9 flashcard on its own: the "Impact flashcard" tab of the faculty, admin and partner package
 * pages. Rendered outside the old `.ipkg` root so neither stylesheet restyles the other.
 * `id="flashcard-capture"` keeps "Save flashcard PNG" / print working (utils/flashcardExport).
 */
export function PackageFlashcardV9({
    data,
    projectData,
    audience,
    onOpenReport,
    onOpenEvidence,
}: {
    data: ReportData;
    projectData?: unknown;
    audience: ImpactPackageAudience;
    onOpenReport?: () => void;
    onOpenEvidence?: () => void;
}) {
    const pkg = usePackageFor(data, projectData, audience);
    return (
        <div className={`spv9 ${fraunces.variable}`} id="flashcard-capture" data-testid="package-flashcard-v9">
            <div className="spv9-main">
                <Flashcard p={pkg} audience={audience} onOpen={onOpenReport ? () => onOpenReport() : undefined} onGoEvidence={onOpenEvidence} />
            </div>
        </div>
    );
}

/** Partner / NGO / public copies drop personal contact details (see redactV9ForShareable). */
function usePackageFor(data: ReportData, projectData: unknown, audience: ImpactPackageAudience): V9Package {
    return useMemo(() => {
        const p = buildStudentPackageV9(data, projectData);
        return audience === "partner" || audience === "public" ? redactV9ForShareable(p) : p;
    }, [data, projectData, audience]);
}

/**
 * The v9 detailed report on its own: the "Detailed report" tab of the faculty, admin and partner
 * package pages. "View" on a file opens that page's own evidence tab, which keeps its access rules.
 */
export function PackageDetailedReportV9({
    data,
    projectData,
    audience,
    onOpenEvidence,
}: {
    data: ReportData;
    projectData?: unknown;
    audience: ImpactPackageAudience;
    onOpenEvidence?: () => void;
}) {
    const pkg = usePackageFor(data, projectData, audience);
    const onView = useCallback(() => onOpenEvidence?.(), [onOpenEvidence]);
    // Analyser source chips link to one section: "…?view=report#spv9-r-s3" opens and scrolls to it.
    const [openKey] = useState<{ key: string; n: number } | null>(() => {
        if (typeof window === "undefined") return null;
        const m = /^#spv9-r-(s[1-9]|signoff)$/.exec(window.location.hash);
        return m ? { key: m[1], n: 1 } : null;
    });
    return (
        <div className={`spv9 spv9-root ${fraunces.variable}`} data-testid="package-report-v9">
            <div className="spv9-main">
                <DetailedReport p={pkg} onView={onView} openKey={openKey} />
            </div>
        </div>
    );
}

export default function StudentImpactPackageV9({
    data,
    projectData,
    missingLabels,
    canAddEvidence = false,
    onAddEvidence,
}: {
    data: ReportData;
    projectData?: unknown;
    missingLabels?: string[];
    /** The report body is still editable by this viewer (draft / sent back, team lead or solo student). */
    canAddEvidence?: boolean;
    /** Opens Section 7 of the form, where evidence is uploaded and captioned. */
    onAddEvidence?: () => void;
}) {
    const pkg = useMemo(() => buildStudentPackageV9(data, projectData, { missingLabels }), [data, projectData, missingLabels]);
    // Approved package only: the CII analysis (once attached) and the certificate, same rules as before.
    const showAnalysis = shouldShowImpactPackageAnalysis("student", data);
    const showCertificate = shouldShowImpactPackageCertificate("student", pkg.adminApproved);
    // The detailed report and the evidence open after CIEL PK approval; until then only the flashcard.
    const locked = !pkg.adminApproved;
    const tabs = useMemo<Tab[]>(
        () =>
            locked
                ? ["flash"]
                : [...TABS, ...(showAnalysis ? (["analysis"] as Tab[]) : []), ...(showCertificate ? (["certificate"] as Tab[]) : [])],
        [locked, showAnalysis, showCertificate],
    );

    // Files picked but not yet uploaded are shown from a local object URL.
    const localUrls = useMemo(() => {
        const made: Record<string, string> = {};
        pkg.evidence.forEach((e) => {
            if (!e.url && e.file && typeof URL !== "undefined" && URL.createObjectURL) made[e.id] = URL.createObjectURL(e.file);
        });
        return made;
    }, [pkg.evidence]);
    useEffect(() => () => Object.values(localUrls).forEach((u) => URL.revokeObjectURL(u)), [localUrls]);
    const shown = useMemo<Shown[]>(() => pkg.evidence.map((e) => ({ ...e, src: e.url || localUrls[e.id] || "" })), [pkg.evidence, localUrls]);

    // Deep links: #flashcard, #report, #evidence.
    const [tabState, setTabState] = useState<Tab>(() =>
        typeof window === "undefined" ? "flash" : (Object.keys(HASH) as Tab[]).find((k) => `#${HASH[k]}` === window.location.hash || `#${k}` === window.location.hash) || "flash",
    );
    // A view that is not open (yet) falls back to the flashcard.
    const tab: Tab = tabs.includes(tabState) ? tabState : "flash";
    const [openKey, setOpenKey] = useState<{ key: string; n: number } | null>(null);
    const [viewer, setViewer] = useState<{ list: Shown[]; start: number; play: boolean } | null>(null);
    const rootRef = useRef<HTMLDivElement | null>(null);
    const scrollPos = useRef<Partial<Record<Tab, number>>>({});

    const setTab = useCallback(
        (next: Tab, o: { focus?: boolean; keepScroll?: boolean; top?: boolean } = {}) => {
            setTabState((prev) => {
                scrollPos.current[prev] = window.scrollY;
                return next;
            });
            if (o.focus) requestAnimationFrame(() => document.getElementById(`spv9-tab-${next}`)?.focus());
            if (!o.keepScroll) {
                requestAnimationFrame(() => {
                    const root = rootRef.current;
                    const top = root ? root.getBoundingClientRect().top + window.scrollY - 8 : 0;
                    const remembered = scrollPos.current[next];
                    window.scrollTo({ top: o.top || remembered == null ? Math.min(window.scrollY, top) : remembered });
                });
            }
            try {
                history.replaceState(null, "", `#${HASH[next]}`);
            } catch {
                /* history may be blocked */
            }
        },
        [],
    );

    const openSection = useCallback(
        (key: string) => {
            setTab("report", { keepScroll: true });
            setOpenKey((prev) => ({ key, n: (prev?.n || 0) + 1 }));
        },
        [setTab],
    );

    const openViewer = useCallback(
        (id: string | null, play: boolean, list: Shown[]) => {
            const base = list.length ? list : shown;
            let start = id ? base.findIndex((e) => e.id === id) : 0;
            let use = base;
            if (start < 0) {
                use = shown;
                start = Math.max(0, shown.findIndex((e) => e.id === id));
            }
            if (!use.length) return;
            setViewer({ list: use, start, play });
        },
        [shown],
    );
    const viewById = useCallback((id: string) => openViewer(id, false, shown), [openViewer, shown]);
    const closeViewer = useCallback(() => setViewer(null), []);

    const onTabKey = (ev: KeyboardEvent) => {
        if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(ev.key)) return;
        ev.preventDefault();
        const i = tabs.indexOf(tab);
        const next = ev.key === "Home" ? 0 : ev.key === "End" ? tabs.length - 1 : (i + (ev.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length;
        setTab(tabs[next], { focus: true });
    };

    const tabBtn = (id: Tab, n: number, title: string, sub: string, count?: number) => {
        const closed = !tabs.includes(id);
        return (
            <button
                type="button"
                role="tab"
                id={`spv9-tab-${id}`}
                aria-controls={closed ? undefined : `spv9-panel-${id}`}
                aria-selected={tab === id}
                aria-disabled={closed || undefined}
                disabled={closed}
                title={closed ? LOCKED_TITLE : undefined}
                tabIndex={tab === id ? 0 : -1}
                onClick={closed ? undefined : () => setTab(id)}
                onKeyDown={onTabKey}
                data-testid={`spv9-tab-${id}`}
            >
                <span className="tab-n">{closed ? I.lock : n}</span>
                <span className="tab-t">
                    {title}
                    <small>{closed ? "Opens after CIEL PK approval" : sub}</small>
                </span>
                {count != null && !closed ? <span className="tab-count">{count}</span> : null}
            </button>
        );
    };

    // Download PDF prints the package alone: the wizard's stepper and footer stay off the page.
    const printPackage = () => {
        document.body.classList.add("spv9-printing");
        const finish = () => {
            document.body.classList.remove("spv9-printing");
            window.removeEventListener("afterprint", finish);
        };
        window.addEventListener("afterprint", finish);
        window.setTimeout(() => window.print(), 30);
    };

    const lastSaved = data.last_saved || data.last_edited_at;

    return (
        <div className={`spv9 spv9-root ${fraunces.variable}`} data-view={tab} ref={rootRef} data-testid="student-impact-package-v9">
            <header className="top">
                <div className="wrap top-in">
                    <div className="brand">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src="/iel-pk-logo-192.webp" alt="" width={36} height={36} />
                        <span className="brand-name">
                            CIEL <b>PK</b>
                        </span>
                        <span className="brand-sub">Impact package</span>
                    </div>
                    <div className="top-project">
                        Opportunity<strong>{pkg.project.title}</strong>
                    </div>
                    <div className="top-meta">
                        <span className="pill pill-quiet">Student record</span>
                    </div>
                </div>
            </header>
            <div className="tabs-bar">
                <div className="wrap tabs-in">
                    <div className="tabs" role="tablist" aria-label="Views of the impact package" data-n={tabs.length}>
                        {tabBtn("flash", 1, "Impact flashcard", "All nine sections at a glance")}
                        {tabBtn("report", 2, "Detailed report", "Every section and subsection")}
                        {tabBtn("evidence", 3, "Evidence", "Slideshow of every file", shown.length)}
                        {showAnalysis ? tabBtn("analysis", 4, "CII analysis", "Score, badge and feedback") : null}
                        {showCertificate ? tabBtn("certificate", showAnalysis ? 5 : 4, "Certificate", "Your CIEL PK certificate") : null}
                    </div>
                    <div className="tabs-side">
                        {pkg.adminApproved ? (
                            <>
                                <button type="button" className="btn btn-small" onClick={() => void downloadExhibitionFlashcard(pkg.project.title)} data-testid="spv9-save-png" title="Save the flashcard as a PNG image">
                                    Save PNG
                                </button>
                                <button type="button" className="btn btn-small" onClick={printPackage} data-testid="spv9-print">
                                    Download PDF
                                </button>
                            </>
                        ) : (
                            <>
                                <span>
                                    Unlocks after
                                    <br />
                                    CIEL PK approval
                                </span>
                                <button type="button" className="btn btn-small" disabled title="Available after CIEL PK Super Admin approval">
                                    Download PDF
                                </button>
                            </>
                        )}
                    </div>
                </div>
            </div>
            <div className="spv9-main">
                <section role="tabpanel" id="spv9-panel-flash" aria-labelledby="spv9-tab-flash" tabIndex={-1} hidden={tab !== "flash"}>
                    {/* `#flashcard-capture` + its own `.spv9` root: "Save flashcard PNG" clones just the card. */}
                    <div className={`spv9 ${fraunces.variable}`} id="flashcard-capture">
                    <Flashcard
                        p={pkg}
                        onOpen={locked ? undefined : openSection}
                        onGoEvidence={locked ? undefined : () => setTab("evidence", { top: true })}
                        canAdd={canAddEvidence}
                        onAdd={onAddEvidence}
                    />
                    </div>
                </section>
                {locked ? null : (
                    <>
                        <section role="tabpanel" id="spv9-panel-report" aria-labelledby="spv9-tab-report" tabIndex={-1} hidden={tab !== "report"}>
                            <DetailedReport p={pkg} onView={viewById} openKey={openKey} />
                        </section>
                        <section role="tabpanel" id="spv9-panel-evidence" aria-labelledby="spv9-tab-evidence" tabIndex={-1} hidden={tab !== "evidence"}>
                            <Evidence p={pkg} files={shown} onOpen={openViewer} canAdd={canAddEvidence} onAdd={onAddEvidence} />
                        </section>
                    </>
                )}
                {showAnalysis ? (
                    <section role="tabpanel" id="spv9-panel-analysis" aria-labelledby="spv9-tab-analysis" tabIndex={-1} hidden={tab !== "analysis"}>
                        <div className="wrap spv9-hostwrap">
                            <header className="spv9-host-head">
                                <span className="pill pill-ok">Approved by CIEL PK</span>
                                <h2>CII analysis</h2>
                                <p>The analysis behind your approved package: your Community Impact Index, badge and feedback from CIEL PK.</p>
                            </header>
                            <div className="spv9-host" data-testid="spv9-analysis">
                                {tab === "analysis" ? <ImpactAnalysisPanel data={data} title={pkg.project.title} audience="student" /> : null}
                            </div>
                        </div>
                    </section>
                ) : null}
                {showCertificate ? (
                    <section role="tabpanel" id="spv9-panel-certificate" aria-labelledby="spv9-tab-certificate" tabIndex={-1} hidden={tab !== "certificate"}>
                        <div className="wrap spv9-hostwrap">
                            <header className="spv9-host-head">
                                <span className="pill pill-ok">Approved by CIEL PK</span>
                                <h2>Certificate</h2>
                                <p>Issued after CIEL PK Super Admin approval. Use Print to save it as a PDF.</p>
                            </header>
                            <div className="spv9-host spv9-cert" data-testid="spv9-certificate">
                                {tab === "certificate" ? <ImpactPackageCertificate data={data} projectData={projectData} /> : null}
                            </div>
                        </div>
                    </section>
                ) : null}
                <div className="wrap">
                    <div className="foot">
                        <span>CIEL PK, Community Impact Education Lab Pakistan. One opportunity, one report, {tabs.length === 4 ? "four" : tabs.length === 5 ? "five" : "three"} views.</span>
                        <span>{lastSaved ? `Built from your report, last saved ${v9FormatDate(String(lastSaved))}.` : "Built from your report."}</span>
                    </div>
                </div>
            </div>
            {viewer ? <Viewer list={viewer.list} start={viewer.start} autoplay={viewer.play} onClose={closeViewer} /> : null}
        </div>
    );
}
