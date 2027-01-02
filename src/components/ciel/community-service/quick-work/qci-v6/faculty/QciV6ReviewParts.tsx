"use client";

/**
 * QCI Open Event v6: blocks the faculty and CIEL PK screens share (prototype v6: head, eventCard,
 * flashcard, crowdBlock, reviewRow, markerTable, rosterBlock). Builds on ../shared/QciV6Shared and the
 * generic QCI primitives.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Card, Hero, SdgDot, Stats, Tag } from "../../open-event/QciOpenEventUi";
import { EventFacts, StagePill, StageTrail, activityLabel, longDate } from "../shared/QciV6Shared";
import { SDG_NAMES } from "@/utils/qciV6Sdg";
import type { QciV6DeskBase, QciV6EventFields, QciV6HistoryLine, QciV6OrgRow, QciV6RosterRow, QciV6StageInfo, QciV6WindowView } from "@/utils/qciV6Types";
import { liveTotals, markerRows, verificationLine } from "./qciV6Review";
import "./qci-v6-review.css";

const PUBLIC_VISIBILITY = "Public with consent";

/** Stage trail, then the screen's heading (prototype head()) with the stage pill. */
export function ScreenHead({ info, kicker, title, intro, children }: { info: QciV6StageInfo; kicker: string; title: string; intro?: string; children?: ReactNode }) {
    return (
        <>
            <StageTrail info={info} />
            <Hero kicker={kicker} title={title} desc={intro}>
                <div className="row">
                    <StagePill info={info} />
                    {children}
                </div>
            </Hero>
        </>
    );
}

/** A titled part of a card with an optional badge on the right (prototype row-between + h3). */
export function Section({ title, badge, badgeTone = "warn", children, testId }: { title: ReactNode; badge?: ReactNode; badgeTone?: "warn" | "plain"; children: ReactNode; testId?: string }) {
    return (
        <div className="qv6r-sec" data-testid={testId}>
            <div className="qv6r-sechead">
                <h3>{title}</h3>
                {badge !== undefined && badge !== null && badge !== "" ? <span className={`qv6r-badge${badgeTone === "plain" ? " plain" : ""}`}>{badge}</span> : null}
            </div>
            {children}
        </div>
    );
}

function orgFact(o: Pick<QciV6OrgRow, "name" | "status">, asked: boolean): ReactNode {
    if (o.status === "confirmed")
        return (
            <>
                {o.name} <Tag tone="good">✓ confirmed</Tag>
            </>
        );
    if (!asked) return o.name;
    return (
        <>
            {o.name} <Tag tone={o.status === "no" ? "bad" : "warn"}>{o.status === "no" ? "says it is not involved" : "not confirmed yet"}</Tag>
        </>
    );
}

/** The event card: title, facts, host and partners, and the goals (prototype eventCard). */
export function EventCard({
    e,
    w,
    orgs = [],
    asked = false,
}: {
    e: QciV6EventFields;
    w: QciV6WindowView;
    orgs?: ReadonlyArray<Pick<QciV6OrgRow, "id" | "role" | "name" | "status">>;
    asked?: boolean;
}) {
    return (
        <Card title={e.title || "Untitled event"} testId="qv6-event-card">
            <EventFacts e={e} w={w}>
                <dl>
                    {orgs.map((o) => (
                        <div key={o.id}>
                            <dt>{o.role === "host" ? "Host" : "Partner"}</dt>
                            <dd>{orgFact(o, asked)}</dd>
                        </div>
                    ))}
                    {e.sdgs.length ? (
                        <div>
                            <dt>SDGs</dt>
                            <dd>
                                {e.sdgs.map((n) => (
                                    <span key={n} className="qv6r-sdgline" style={{ display: "inline-flex", marginRight: 10 }}>
                                        <SdgDot n={n} /> {SDG_NAMES[n - 1]}
                                    </span>
                                ))}
                            </dd>
                        </div>
                    ) : null}
                    <div>
                        <dt>Capacity</dt>
                        <dd>Up to {e.capacity} students</dd>
                    </div>
                </dl>
            </EventFacts>
        </Card>
    );
}

const lowerFirst = (s: string) => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);

function fileExt(name: string, type: string): string {
    const m = /\.([a-z0-9]{1,5})$/i.exec(name || "");
    return (m ? m[1] : type.split("/")[1] || "file").toUpperCase();
}

/** Evidence photos with captions (signed links). */
export function EvidenceStrip({ items }: { items: ReadonlyArray<{ view: string; name: string; type: string; caption: string }> }) {
    if (!items.length) return null;
    return (
        <div className="qv6r-ev" data-testid="qv6-evidence">
            {items.map((ev, i) => (
                <figure key={`${ev.view}-${i}`}>
                    <a href={ev.view} target="_blank" rel="noreferrer">
                        {ev.type.startsWith("image/") && ev.view ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={ev.view} alt={ev.caption || `Event photo ${i + 1}`} />
                        ) : (
                            <span className="file">{fileExt(ev.name, ev.type)}</span>
                        )}
                    </a>
                    <figcaption>{ev.caption}</figcaption>
                </figure>
            ))}
        </div>
    );
}

/** The event record as faculty and CIEL PK review it (prototype flashcard). */
export function Flashcard({ v }: { v: QciV6DeskBase }) {
    const e = v.event;
    const r = v.report;
    const s = v.stats;
    const own = e.timeMode === "own";
    const hcId = v.timers.headcount.orgId;
    const why = { ...e.sdgWhy, ...(r?.sdgWhy ?? {}) };
    const rows: Array<[string, ReactNode]> = [
        ["What we did", r?.summary || "—"],
        ...(e.sdgs.length
            ? [
                  [
                      "SDGs",
                      <>
                          {e.sdgs.map((n) => (
                              <div className="qv6r-sdgline" key={n}>
                                  <SdgDot n={n} />
                                  <span>
                                      <b>
                                          SDG {n}: {SDG_NAMES[n - 1]}
                                      </b>
                                      {why[String(n)] ? <> · {why[String(n)]}</> : null}
                                  </span>
                              </div>
                          ))}
                      </>,
                  ] as [string, ReactNode],
              ]
            : []),
        ...v.orgs.map<[string, ReactNode]>((o) => [
            o.role === "host" ? "Host" : "Partner",
            `${o.name}${o.how ? `, ${lowerFirst(o.how)}` : ""}${o.id === hcId && v.headcountStatus === "confirmed" && v.headcount !== null ? ` · confirmed about ${v.headcount} students` : ""}`,
        ]),
        ["Lead", `${e.leadName}${e.leadStudentId ? `, ${e.leadStudentId}` : ""}`],
        ["Faculty", e.facultyName || "—"],
        ["University", [e.university, e.department].filter(Boolean).join(", ") || "—"],
        ["Verification", verificationLine(s, own)],
        ...(r
            ? [
                  [
                      "Visibility",
                      `${r.visibility || "—"}${r.visibility === PUBLIC_VISIBILITY ? ` · ${r.publicPhotos} students agreed to a public photo; the rest stay internal` : ""}`,
                  ] as [string, ReactNode],
              ]
            : []),
    ];
    return (
        <div className="qv6r-fc" data-testid="qv6-flashcard">
            <div className={`qv6r-fchead${v.published ? " sealed" : ""}`}>
                <small>
                    {activityLabel(e)}
                    {v.published ? " · Published" : ""}
                </small>
                <h3>{e.title}</h3>
                <p>
                    {longDate(e.eventDate)}, {v.window.startText} to {v.window.endText}
                </p>
                <p>{e.location}</p>
            </div>
            <div className="qv6r-kpis">
                <div>
                    <b>{s.minutesText}</b>
                    <span>verified person-hours</span>
                </div>
                <div>
                    <b>{s.credited}</b>
                    <span>students verified of {s.checkedIn} who checked in</span>
                </div>
                <div>
                    <b>{r?.peopleReached != null ? r.peopleReached.toLocaleString("en-US") : "—"}</b>
                    <span>people reached{r?.peopleTarget != null ? ` (target ${r.peopleTarget.toLocaleString("en-US")})` : ""}</span>
                </div>
            </div>
            <dl className="qv6r-dl">
                {rows.map(([k, val], i) => (
                    <div key={`${k}-${i}`}>
                        <dt>{k}</dt>
                        <dd>{val}</dd>
                    </div>
                ))}
            </dl>
            {r ? <EvidenceStrip items={r.evidence} /> : null}
        </div>
    );
}

/** Live totals for the stage (prototype crowdBlock). */
export function Totals({ v }: { v: Pick<QciV6DeskBase, "stage" | "stats" | "event"> }) {
    const items = liveTotals(v);
    if (!items.length) return null;
    return <Stats items={items.map(([n, l]) => [n, l] as [ReactNode, string])} />;
}

/** Manual marks per marshal against the cap of 15 (prototype markerTable). */
export function MarkerTable({ marks }: { marks: QciV6DeskBase["manualMarks"] }) {
    const rows = markerRows(marks);
    if (!rows.length) return <p className="muted">No one was marked present by hand.</p>;
    return (
        <>
            <div className="qv6r-bars" data-testid="qv6-marker-table">
                {rows.map((m) => (
                    <div className={`qv6r-bar${m.over ? " over" : ""}`} key={m.key}>
                        <b>{m.name}</b>
                        <span>
                            {m.count} student{m.count === 1 ? "" : "s"}
                        </span>
                        <div>
                            <i style={{ width: `${m.pct}%` }} />
                        </div>
                    </div>
                ))}
            </div>
            <p className="muted mini">Cap: {marks.cap || 15} per marshal. Every manual mark has a photo of the student.</p>
        </>
    );
}

/** The check-in selfie and, for a manual mark, the marshal's photo (open full size in a new tab). */
function Pics({ r }: { r: QciV6RosterRow }) {
    const pics = [
        r.selfieUrl ? { url: r.selfieUrl, alt: `Check-in selfie of ${r.name}` } : null,
        r.markPhotoUrl ? { url: r.markPhotoUrl, alt: `Photo of ${r.name} taken when marked present` } : null,
    ].filter((p): p is { url: string; alt: string } => Boolean(p));
    return (
        <div className="qv6r-pics">
            {pics.length ? (
                pics.map((p) => (
                    <a key={p.url} href={p.url} target="_blank" rel="noreferrer" title="Open full size">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={p.url} alt={p.alt} />
                    </a>
                ))
            ) : (
                <span className="none" aria-hidden="true">
                    {(r.name || "?").slice(0, 1).toUpperCase()}
                </span>
            )}
        </div>
    );
}

/** One student in the faculty review (prototype reviewRow). `rejected` hides the hours. */
export function ReviewRow({ r, own, rejected, children }: { r: QciV6RosterRow; own: boolean; rejected: boolean; children?: ReactNode }) {
    const bits = [
        r.studentId,
        r.inText ? `in ${r.inText}` : "did not check in",
        r.outText ? `${own ? "out" : "left early"} ${r.outText}${r.checkOutMode === "typed" ? " (typed by the student)" : ""}` : "",
        r.checkInMode === "manual" ? `marked by ${r.markedBy || "a marshal"}` : "",
    ].filter(Boolean);
    return (
        <div className="qv6r-person" data-testid="qv6-review-row">
            <Pics r={r} />
            <div className="qv6r-who">
                <b>
                    {r.name}
                    {r.isLead ? " (activity lead)" : ""}
                </b>
                <small>{bits.join(" · ")}</small>
                {r.flags.length ? (
                    <div className="qv6r-flags">
                        {r.flags.map((f) => (
                            <span className="qv6r-flag" key={f}>
                                {f}
                            </span>
                        ))}
                    </div>
                ) : null}
                {r.leadDecision === "approved" && r.clearReason && !r.isLead ? <small>Lead’s reason: {r.clearReason}</small> : null}
            </div>
            <div className="qv6r-side">
                {rejected || r.leadDecision === "rejected" ? null : <span className="qv6r-hrs">{r.minutesText}</span>}
                {children ? <div className="qv6r-acts">{children}</div> : null}
            </div>
        </div>
    );
}

/** Everyone registered, with a search (prototype rosterBlock). Totals and statuses only; photos stay in the review lists. */
export function RosterTable({ rows, own, title = "Participants" }: { rows: QciV6RosterRow[]; own: boolean; title?: string }) {
    const [q, setQ] = useState("");
    const live = useMemo(() => rows.filter((r) => r.registration === "registered"), [rows]);
    const shown = useMemo(() => {
        const t = q.trim().toLowerCase();
        return t ? live.filter((r) => `${r.name} ${r.studentId} ${r.department}`.toLowerCase().includes(t)) : live;
    }, [live, q]);
    if (!live.length) return null;
    return (
        <Section title={title} badge={`${live.length} registered`} badgeTone="plain" testId="qv6-roster">
            <input className="qv6r-search" aria-label="Search the roster" placeholder="Search by name or student ID" value={q} onChange={(ev) => setQ(ev.target.value)} />
            <div className="tablewrap">
                <table>
                    <thead>
                        <tr>
                            <th>Student</th>
                            <th>Status</th>
                            <th>In</th>
                            <th>{own ? "Out" : "Left"}</th>
                            <th>Hours</th>
                        </tr>
                    </thead>
                    <tbody>
                        {shown.slice(0, 300).map((r) => (
                            <tr key={r.id}>
                                <td>
                                    {r.name}
                                    {r.isLead ? " (lead)" : ""}
                                    {r.marshal ? " · marshal" : ""}
                                    <div className="muted">{[r.studentId, r.department].filter(Boolean).join(" · ") || "—"}</div>
                                    {r.flags.length ? <div className="muted">{r.flags.join("; ")}</div> : null}
                                </td>
                                <td>
                                    {r.pill || r.statusLabel}
                                    {r.facultyRejected ? <div className="muted">Rejected by faculty</div> : null}
                                </td>
                                <td>
                                    {r.inText || "—"}
                                    {r.checkInMode === "manual" ? <div className="muted">marked by {r.markedBy || "a marshal"}</div> : null}
                                </td>
                                <td>{r.outText || "—"}</td>
                                <td>{r.minutesText}</td>
                            </tr>
                        ))}
                        {!shown.length ? (
                            <tr>
                                <td colSpan={5} className="empty">
                                    No one matches.
                                </td>
                            </tr>
                        ) : null}
                    </tbody>
                </table>
            </div>
            {shown.length > 300 ? <p className="muted mini">Showing 300 of {shown.length}. Search to find the rest.</p> : null}
        </Section>
    );
}

/** "Note to the lead (needed only if you send it back)". */
export function NoteBox({ id, label, hint, value, onChange, placeholder }: { id: string; label: string; hint: string; value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <div className="field" style={{ marginTop: 14 }}>
            <label className="lbl" htmlFor={id}>
                {label} <span className="opt">{hint}</span>
            </label>
            <textarea id={id} className="qv6r-note" maxLength={400} value={value} placeholder={placeholder} onChange={(ev) => onChange(ev.target.value)} />
            <div className="fieldfoot">
                <small className="err" />
                <small className="count">{value.length}/400</small>
            </div>
        </div>
    );
}

/** Ticks and warnings (prototype tickLi). */
export function Ticks({ items }: { items: Array<{ ok: boolean; text: string }> }) {
    return (
        <ul className="qv6r-ticks">
            {items.map((t, i) => (
                <li key={i} className={t.ok ? "" : "no"}>
                    <span aria-hidden="true">{t.ok ? "✓" : "!"}</span>
                    <span>{t.text}</span>
                </li>
            ))}
        </ul>
    );
}

function pkt(iso: string): string {
    const d = new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
    if (Number.isNaN(d.getTime())) return "";
    const h = d.getUTCHours();
    return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}, ${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** What happened, in order (collapsed). */
export function HistoryTrail({ lines }: { lines: QciV6HistoryLine[] }) {
    if (!lines.length) return null;
    return (
        <details>
            <summary>Record trail ({lines.length})</summary>
            {lines.map((h, i) => (
                <p className="mini" key={`${h.at}-${i}`}>
                    {pkt(h.at)} · <b>{h.who}</b> {h.text}
                    {h.note ? <span className="muted"> · “{h.note}”</span> : null}
                </p>
            ))}
        </details>
    );
}
