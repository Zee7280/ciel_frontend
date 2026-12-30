"use client";

/**
 * QCI Express V11: the shared kit for every open-event screen (team lead, participant, faculty,
 * CIEL PK and the public endorsement page). Layout, form controls with inline errors, the
 * opportunity card and impact snapshot, the event code, the attendance list with its review and
 * bulk dialogs, the calendar card, and faculty's endorsement decision.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import {
    QCI_SDG_COLORS,
    QCI_SDG_NAMES,
    QCI_SOURCE_LABEL,
    QCI_STAGE_LABEL,
    QCI_TIMELINE,
    QCI_VIA_LABEL,
    attendanceLabel,
    fmtMinutes,
    pktInstant,
    pktTime,
    qciIcs,
    qciTimelineAt,
    readHours,
    scheduledMinutes,
    whenLine,
    type QciStage,
} from "@/utils/qciOpenEvent";
import { QciApiError, type QciEventPublic, type QciParticipant, type QciPlannedFunds, type QciReport, type QciStats, type QciTrailLine } from "@/utils/qciOpenEventApi";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import "./qci-open-event.css";
import { sdgLinkProps } from "@/components/ciel/sdg/SdgBadge";
import { sdgNumbers } from "@/utils/sdgContribution";

export { QUICK_WORK_HREF };

/** The server's messages for a failed call (the first is shown as a toast). */
export function errorsOf(e: unknown): string[] {
    if (e instanceof QciApiError) return e.messages;
    return [e instanceof Error ? e.message : "Something went wrong. Try again."];
}

export function useToast(): [string, (msg: string) => void] {
    const [msg, setMsg] = useState("");
    useEffect(() => {
        if (!msg) return;
        const t = window.setTimeout(() => setMsg(""), 3800);
        return () => window.clearTimeout(t);
    }, [msg]);
    return [msg, setMsg];
}

export function downloadFile(name: string, content: string, type: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------------- layout ---------------- */

export function Timeline({ stage }: { stage: QciStage }) {
    const at = qciTimelineAt(stage);
    return (
        <div className="steps no-print" aria-label="Event progress">
            {QCI_TIMELINE.map((t, n) => (
                <div key={t} className={`step${n < at ? " done" : n === at ? " on" : ""}`}>
                    {String(n + 1).padStart(2, "0")} · {t}
                </div>
            ))}
        </div>
    );
}

/** Page frame: back link, stage tag, timeline, content, toast. */
export function QciPage({
    stage,
    children,
    toast,
    backHref = QUICK_WORK_HREF,
    backLabel = "← Quick Impact",
    narrow = false,
    timeline = true,
}: {
    stage: QciStage | null;
    children: ReactNode;
    toast?: string;
    backHref?: string;
    backLabel?: string;
    narrow?: boolean;
    timeline?: boolean;
}) {
    return (
        <div className="qcx" data-testid="qci-open-event">
            <div className={`wrap${narrow ? " narrow" : ""}`}>
                <div className="top no-print">
                    <div>
                        <span className="eyebrow">CIEL PK · QCI Express</span>
                        <div>
                            <Link className="back" href={backHref}>
                                {backLabel}
                            </Link>
                        </div>
                    </div>
                    {stage ? <span className="tag">{QCI_STAGE_LABEL[stage]}</span> : null}
                </div>
                {stage && timeline ? <Timeline stage={stage} /> : null}
                {children}
            </div>
            {toast ? (
                <div className="toast" role="status" aria-live="polite">
                    {toast}
                </div>
            ) : null}
        </div>
    );
}

export function Hero({ kicker, title, desc, children }: { kicker: string; title: string; desc?: string; children?: ReactNode }) {
    return (
        <section className="hero">
            <div className="eyebrow">{kicker}</div>
            <h1>{title || "New event"}</h1>
            {desc ? <p>{desc}</p> : null}
            {children}
        </section>
    );
}

/** Date, time, venue and goals as pills under the hero title. */
export function EventPills({ e }: { e: Pick<QciEventPublic, "eventDate" | "startTime" | "endTime" | "location" | "sdgs"> }) {
    const items = [e.eventDate, e.startTime && e.endTime ? `${e.startTime}–${e.endTime} PKT` : "", e.location].filter(Boolean);
    return (
        <div className="pillrow">
            {items.map((x) => (
                <span className="tag" key={x}>
                    {x}
                </span>
            ))}
            {sdgNumbers(e.sdgs ?? []).map((n) => (
                <span className="tag cursor-pointer hover:underline" key={`sdg-${n}`} {...sdgLinkProps(n)}>
                    SDG {n}
                </span>
            ))}
        </div>
    );
}

export function Card({ title, children, className = "", testId }: { title?: ReactNode; children: ReactNode; className?: string; testId?: string }) {
    return (
        <section className={`card ${className}`} data-testid={testId}>
            {title ? <h2>{title}</h2> : null}
            {children}
        </section>
    );
}

export function Notice({ tone = "", children }: { tone?: "" | "warn" | "good" | "bad"; children: ReactNode }) {
    return <div className={`notice ${tone}`}>{children}</div>;
}

export function Tag({ tone = "", children }: { tone?: "" | "good" | "warn" | "bad"; children: ReactNode }) {
    return <span className={`tag ${tone}`}>{children}</span>;
}

export function Stats({ items }: { items: Array<[ReactNode, string]> }) {
    return (
        <div className="stats">
            {items.map(([v, l]) => (
                <div className="stat" key={l}>
                    <strong>{v}</strong>
                    <small>{l}</small>
                </div>
            ))}
        </div>
    );
}

export function Metric({ k, children }: { k: ReactNode; children: ReactNode }) {
    return (
        <div className="metric">
            <span>{k}</span>
            <b>{children}</b>
        </div>
    );
}

export function Modal({ title, onClose, wide = false, children }: { title: ReactNode; onClose: () => void; wide?: boolean; children: ReactNode }) {
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => {
            if (ev.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div
            className="backdrop"
            role="presentation"
            onClick={(ev) => {
                if (ev.target === ev.currentTarget) onClose();
            }}
        >
            <div className={`modal${wide ? " wide" : ""}`} role="dialog" aria-modal="true">
                <div className="row between">
                    <h2>{title}</h2>
                    <button type="button" className="btn outline small" onClick={onClose}>
                        Close
                    </button>
                </div>
                {children}
            </div>
        </div>
    );
}

export function TrailList({ trail }: { trail: QciTrailLine[] }) {
    if (!trail.length) return null;
    return (
        <details>
            <summary>Record trail ({trail.length})</summary>
            {trail.map((t, i) => (
                <p className="mini" key={`${t.at}-${i}`}>
                    {pktTime(t.at)} · <b>{t.who}</b> {t.what}
                </p>
            ))}
        </details>
    );
}

/* ---------------- form kit ---------------- */

/** A labelled field with its inline error and optional character count. */
export function Field({
    id,
    label,
    optional,
    hint,
    error,
    count,
    children,
}: {
    id: string;
    label: ReactNode;
    optional?: boolean;
    hint?: ReactNode;
    error?: string;
    count?: string;
    children: ReactNode;
}) {
    return (
        <div className={`field${error ? " invalid" : ""}`} id={`f-${id}`}>
            <label className="lbl" htmlFor={id}>
                {label}
                {optional ? <span className="opt">optional</span> : null}
            </label>
            {hint ? <small className="hint">{hint}</small> : null}
            {children}
            <div className="fieldfoot">
                <small className="err">{error || ""}</small>
                {count ? <small className="count">{count}</small> : null}
            </div>
        </div>
    );
}

/** Text, number, date, time or a textarea, with the design's error and counter. */
export function Fld({
    id,
    label,
    value,
    onChange,
    error,
    max,
    placeholder,
    area = false,
    rows = 2,
    type = "text",
    optional,
    hint,
    inputMode,
    min,
    step,
}: {
    id: string;
    label: ReactNode;
    value: string;
    onChange: (v: string) => void;
    error?: string;
    max?: number;
    placeholder?: string;
    area?: boolean;
    rows?: number;
    type?: string;
    optional?: boolean;
    hint?: ReactNode;
    inputMode?: "numeric" | "decimal" | "email" | "text";
    min?: number;
    step?: number | "any";
}) {
    return (
        <Field id={id} label={label} optional={optional} hint={hint} error={error} count={area && max ? `${value.length}/${max}` : undefined}>
            {area ? (
                <textarea id={id} value={value} maxLength={max} rows={rows} placeholder={placeholder} onChange={(ev) => onChange(ev.target.value)} />
            ) : (
                <input id={id} type={type} value={value} maxLength={max} placeholder={placeholder} inputMode={inputMode} min={min} step={step} onChange={(ev) => onChange(ev.target.value)} />
            )}
        </Field>
    );
}

/** A group of choices (no single input to point a label at). */
export function Group({ id, label, optional, hint, error, children }: { id: string; label: ReactNode; optional?: boolean; hint?: ReactNode; error?: string; children: ReactNode }) {
    return (
        <div className={`field${error ? " invalid" : ""}`} id={`f-${id}`}>
            <span className="lbl" id={`l-${id}`}>
                {label}
                {optional ? <span className="opt">optional</span> : null}
            </span>
            {hint ? <small className="hint">{hint}</small> : null}
            {children}
            <div className="fieldfoot">
                <small className="err">{error || ""}</small>
            </div>
        </div>
    );
}

/** Tap-to-choose chips: many (checkbox) or one (radio, `single`); `seg` for a segmented control. */
export function Chips({
    name,
    options,
    value,
    onChange,
    single = false,
    seg = false,
}: {
    name: string;
    options: readonly string[];
    value: string[];
    onChange: (next: string[]) => void;
    single?: boolean;
    seg?: boolean;
}) {
    return (
        <div className={`chips${seg ? " seg" : ""}`} role="group" aria-labelledby={`l-${name}`}>
            {options.map((o) => (
                <label className="chip" key={o}>
                    <input
                        type={single ? "radio" : "checkbox"}
                        name={name}
                        value={o}
                        checked={value.includes(o)}
                        onChange={() => onChange(single ? [o] : value.includes(o) ? value.filter((x) => x !== o) : [...value, o])}
                    />
                    <span>{o}</span>
                </label>
            ))}
        </div>
    );
}

export function SdgDot({ n }: { n: number }) {
    return (
        <span className="sdgdot" style={{ background: QCI_SDG_COLORS[n - 1] }} title={QCI_SDG_NAMES[n - 1]}>
            {n}
        </span>
    );
}

/** Up to three goals; the first one tapped is the main goal. */
export function SdgPicker({ value, onChange, onLimit, max = 3 }: { value: number[]; onChange: (next: number[]) => void; onLimit?: () => void; max?: number }) {
    return (
        <div className="sdgs" role="group">
            {QCI_SDG_NAMES.map((g, i) => {
                const n = i + 1;
                const at = value.indexOf(n);
                return (
                    <button
                        type="button"
                        key={n}
                        className={`sdg${at >= 0 ? " on" : ""}`}
                        aria-pressed={at >= 0}
                        title={g}
                        onClick={() => {
                            if (at >= 0) onChange(value.filter((x) => x !== n));
                            else if (value.length >= max) onLimit?.();
                            else onChange([...value, n]);
                        }}
                    >
                        <i style={{ background: QCI_SDG_COLORS[i] }}>{n}</i>
                        <span>{g}</span>
                        {at === 0 ? <em>Main</em> : null}
                    </button>
                );
            })}
        </div>
    );
}

export function SdgLine({ list }: { list: number[] }) {
    if (!list.length) return <span className="ph">None chosen yet</span>;
    return (
        <div>
            {list.map((n, i) => (
                <span className="sdgpill" key={n}>
                    <SdgDot n={n} />
                    {QCI_SDG_NAMES[n - 1]}
                    {i === 0 ? <em>Main</em> : null}
                </span>
            ))}
        </div>
    );
}

/** Numbered steps with a tick once a step has nothing missing. */
export function Stepper({ labels, current, done, onGo }: { labels: string[]; current: number; done: boolean[]; onGo: (n: number) => void }) {
    return (
        <div className="stepper">
            {labels.map((t, i) => (
                <button type="button" key={t} className={`${current === i + 1 ? "on" : ""}${done[i] ? " ok" : ""}`} onClick={() => onGo(i + 1)}>
                    <b>{done[i] ? "✓" : i + 1}</b>
                    <span>{t}</span>
                </button>
            ))}
        </div>
    );
}

/** Scroll to the first field with an error and focus its control. */
export function focusFirstError(fields: string[]) {
    const first = fields[0] && document.getElementById(`f-${fields[0]}`);
    if (!first) return;
    first.scrollIntoView({ block: "center" });
    first.querySelector<HTMLElement>("input,textarea,select,button")?.focus({ preventScroll: true });
}

/* ---------------- opportunity card and event context ---------------- */

export type QciOppInput = {
    activityType: string;
    title: string;
    description: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    breakMinutes: number | string;
    mode: string;
    location: string;
    city: string;
    need: string;
    beneficiaryGroups: string[];
    peopleTarget: number | string | null;
    sdgs: number[];
    host: string;
    capacity: number | string;
};

/** The card students see; also the live preview while the team lead types. */
export function OppCard({ e }: { e: QciOppInput }) {
    const m = scheduledMinutes(e);
    const when = whenLine(e);
    const ph = (t: string) => <span className="ph">{t}</span>;
    const cap = Number(e.capacity);
    const reach = e.peopleTarget === "" || e.peopleTarget == null ? "" : String(e.peopleTarget);
    const where = e.location
        ? `${e.location}${e.city && !e.location.toLowerCase().includes(e.city.toLowerCase()) ? `, ${e.city}` : ""}`
        : "";
    const row = (k: string, v: ReactNode) => (
        <div className="opprow">
            <span>{k}</span>
            <div>{v}</div>
        </div>
    );
    return (
        <div className="oppcard" data-testid="qci-opp-card">
            <div className="opphead">
                <span className="tag">{e.activityType || "Type of work"}</span>
                <h3>{e.title || "Your event title"}</h3>
                <p>{e.description || "What volunteers will do appears here."}</p>
            </div>
            <div className="oppbody">
                {row("When", when || ph("Date and time"))}
                {row(
                    "Where",
                    where ? (
                        <>
                            {where} <span className="muted">· {e.mode || "Physical"}</span>
                        </>
                    ) : (
                        ph("Venue")
                    ),
                )}
                {row(
                    "You earn",
                    m != null ? (
                        <>
                            <b>{fmtMinutes(m)}</b> <span className="muted">· check in once with the event code</span>
                        </>
                    ) : (
                        ph("Hours from start and end time")
                    ),
                )}
                {row("Why", e.need || ph("The need it addresses"))}
                {row(
                    "Benefits",
                    e.beneficiaryGroups.length ? (
                        <>
                            {e.beneficiaryGroups.join(", ")}
                            {reach ? <span className="muted"> · about {reach} people</span> : null}
                        </>
                    ) : (
                        ph("Who benefits")
                    ),
                )}
                {row(
                    "Goals",
                    e.sdgs.length ? (
                        <>
                            {e.sdgs.map((n) => (
                                <SdgDot n={n} key={n} />
                            ))}{" "}
                            <span className="muted">{QCI_SDG_NAMES[e.sdgs[0] - 1]}</span>
                        </>
                    ) : (
                        ph("SDGs")
                    ),
                )}
                {e.host ? row("With", e.host) : null}
                {row("Places", Number.isInteger(cap) && cap > 0 ? `${cap} volunteers` : ph("How many can join"))}
            </div>
        </div>
    );
}

export function oppOf(e: QciEventPublic): QciOppInput {
    return {
        activityType: e.activityType,
        title: e.title,
        description: e.description,
        eventDate: e.eventDate,
        startTime: e.startTime,
        endTime: e.endTime,
        breakMinutes: e.breakMinutes,
        mode: e.mode,
        location: e.location,
        city: e.city,
        need: e.need,
        beneficiaryGroups: e.beneficiaryGroups ?? [],
        peopleTarget: e.peopleTarget,
        sdgs: e.sdgs ?? [],
        host: e.host,
        capacity: e.capacity,
    };
}

export function planFundsText(f: QciPlannedFunds | null | undefined): string {
    if (!f?.any) return "None";
    return [f.kinds.join(", "), f.amount !== "" ? `about PKR ${Number(f.amount).toLocaleString()}` : "", f.sources].filter(Boolean).join(" · ");
}

/** Faculty supervisor, host and planned support (team lead, faculty and CIEL PK). */
export function EventContext({ e }: { e: QciEventPublic }) {
    return (
        <>
            <Metric k="Faculty supervisor">{[e.facultyName, e.facultyEmail].filter(Boolean).join(" · ")}</Metric>
            {e.host ? (
                <>
                    <Metric k="Host / partner">{[e.host, e.hostType].filter(Boolean).join(" · ")}</Metric>
                    <Metric k="Contact">{[e.hostContact, e.hostReach].filter(Boolean).join(" · ") || "Not given"}</Metric>
                    <Metric k="They provide">
                        {(e.hostRoles ?? []).join(", ") || "Not specified"}
                        {e.partnerRequired ? " · confirmation required" : ""}
                    </Metric>
                </>
            ) : null}
            <Metric k="Who can register">{e.audienceLabel}</Metric>
            <Metric k="Funds and support planned">{planFundsText(e.plannedFunds)}</Metric>
        </>
    );
}

/* ---------------- impact snapshot and collective record ---------------- */

/** The headline numbers for the event (live preview while wrapping up; every review screen). */
export function Snapshot({
    e,
    volunteers,
    minutes,
    results,
    reached,
    summary,
    sdgs,
}: {
    e: Pick<QciEventPublic, "activityType" | "title" | "eventDate" | "location">;
    volunteers: number;
    minutes: number;
    results: Array<{ n: string; what: string }>;
    reached: number | string | null;
    summary: string;
    sdgs: number[];
}) {
    const res = results.filter((x) => Number(x.n) > 0 && x.what.trim());
    const people = reached === "" || reached == null ? null : Number(reached);
    return (
        <div className="oppcard" data-testid="qci-snapshot">
            <div className="opphead">
                <span className="tag">{e.activityType}</span>
                <h3>{e.title}</h3>
                <p>
                    {e.eventDate} · {e.location}
                </p>
            </div>
            <div className="oppbody">
                <div className="snap">
                    <div>
                        <b>{volunteers}</b>
                        <small>volunteers took part</small>
                    </div>
                    <div>
                        <b>{fmtMinutes(minutes)}</b>
                        <small>person-hours</small>
                    </div>
                    {res.map((x, i) => (
                        <div key={`${x.what}-${i}`}>
                            <b>{Number(x.n).toLocaleString()}</b>
                            <small>{x.what}</small>
                        </div>
                    ))}
                    {people != null && Number.isFinite(people) && people >= 0 ? (
                        <div>
                            <b>{people.toLocaleString()}</b>
                            <small>people reached</small>
                        </div>
                    ) : null}
                </div>
                <p style={{ fontSize: 13 }} className={summary ? "" : "ph"}>
                    {summary || "Your summary appears here."}
                </p>
                <div style={{ marginTop: 10 }}>
                    {sdgs.map((n) => (
                        <SdgDot n={n} key={n} />
                    ))}
                </div>
            </div>
        </div>
    );
}

export function fundsReceivedText(r: QciReport, withSources = true): string {
    const f = r.funds;
    if (!f?.any) return "None reported";
    const cash = Number(f.cash) || 0;
    const ink = Number(f.inkind) || 0;
    return [
        [cash ? `PKR ${cash.toLocaleString()} cash` : "", ink ? `PKR ${ink.toLocaleString()} in kind (estimate)` : ""].filter(Boolean).join(" + "),
        f.kinds.join(", "),
        withSources ? f.sources : "",
        f.records ? "records held" : "",
    ]
        .filter(Boolean)
        .join(" · ");
}

/** "Collective impact record": snapshot, attendance check, hours, plan, partner, funds, difference, photos. */
export function SummaryCard({ e, report, roster, stats, verified }: { e: QciEventPublic; report: QciReport; roster: QciParticipant[]; stats: QciStats; verified: boolean }) {
    const listed = roster.filter((p) => p.state === "present" || p.state === "confirmed");
    const auto = listed.filter((p) => p.source === "auto").length;
    const byCode = listed.filter((p) => p.via === "code").length;
    const byHand = listed.filter((p) => p.via === "lead" || p.via === "faculty").length;
    return (
        <Card title="Collective impact record" testId="qci-summary-card">
            <div className="split">
                <div>
                    <Snapshot e={e} volunteers={stats.checkedIn} minutes={stats.minutes} results={report.results} reached={report.peopleReached} summary={report.summary} sdgs={report.sdgs.length ? report.sdgs : e.sdgs} />
                </div>
                <div>
                    <Metric k={`${verified ? "Verified" : "Provisional"} person-hours`}>{fmtMinutes(stats.minutes)}</Metric>
                    <Metric k="Attendance check">
                        {byCode} by event code · {byHand} added by hand
                    </Metric>
                    <Metric k="Hours">
                        {fmtMinutes(e.standardMinutes)} standard · {auto} automatic, {listed.length - auto} adjusted
                    </Metric>
                    <Metric k="Went as planned?">
                        {report.status || "Not reported"}
                        {report.changeNote ? ` — ${report.changeNote}` : ""}
                    </Metric>
                    {e.host ? (
                        <Metric k={`${e.host} took part`}>
                            {report.hostPart || "Not reported"}
                            {report.hostNote ? ` — ${report.hostNote}` : ""}
                        </Metric>
                    ) : null}
                    <Metric k="Funds and support">{fundsReceivedText(report)}</Metric>
                    <h3 style={{ marginTop: 14 }}>Difference made</h3>
                    <p>{report.difference || "Not reported"}</p>
                    {report.next ? (
                        <>
                            <h3 style={{ marginTop: 12 }}>Next</h3>
                            <p>{report.next}</p>
                        </>
                    ) : null}
                </div>
            </div>
            {report.photos.length ? (
                <div className="gallery">
                    {report.photos.map((p, i) =>
                        p.view ? (
                            <a key={p.url} href={p.view} target="_blank" rel="noopener noreferrer">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={p.view} alt={`Event photo ${i + 1}`} />
                            </a>
                        ) : null,
                    )}
                </div>
            ) : null}
        </Card>
    );
}

/* ---------------- event code ---------------- */

export function CodeDigits({ code, big = false }: { code: string; big?: boolean }) {
    return (
        <div className={`codebox${big ? " big" : ""}`} aria-label={`Event code ${code.split("").join(" ")}`}>
            {code.split("").map((d, i) => (
                <b key={i}>{d}</b>
            ))}
        </div>
    );
}

/** The event code on a big screen, with a QR that opens the event and fills the code in. */
export function BigCodeModal({ title, code, joinCode, onClose }: { title: string; code: string; joinCode: string | null; onClose: () => void }) {
    const link = typeof window !== "undefined" && joinCode ? `${window.location.origin}${QUICK_WORK_HREF}?join=${joinCode}&c=${code}` : "";
    return (
        <Modal title="Event code" onClose={onClose} wide>
            <p className="muted" style={{ textAlign: "center" }}>
                {title}
            </p>
            <CodeDigits code={code} big />
            <p style={{ textAlign: "center" }}>Open CIEL PK → your event → enter this code</p>
            {link ? (
                <div className="qr" aria-label="QR code that opens the event with the code filled in">
                    <QRCode value={link} size={168} />
                    <small>Or scan to open the event with the code filled in</small>
                </div>
            ) : null}
        </Modal>
    );
}

/* ---------------- attendance list ---------------- */

export type RosterFilter = "" | "present" | "waiting" | "asked" | "changed" | "signals" | "out";
const FILTERS: Array<[RosterFilter, string]> = [
    ["present", "Checked in"],
    ["waiting", "No check-in"],
    ["asked", "Asked to be added"],
    ["changed", "Hours adjusted"],
    ["signals", "Needs a look"],
    ["out", "Left or not credited"],
];
const PAGE = 20;
const listedOf = (p: QciParticipant) => p.state === "present" || p.state === "confirmed";

export function rosterMatches(p: QciParticipant, query: string, filter: RosterFilter): boolean {
    if (!`${p.name} ${p.studentId}`.toLowerCase().includes(query.trim().toLowerCase())) return false;
    switch (filter) {
        case "present":
            return listedOf(p);
        case "waiting":
            return p.state === "registered";
        case "asked":
            return p.state === "registered" && p.asked;
        case "changed":
            return listedOf(p) && p.source !== "auto";
        case "signals":
            return listedOf(p) && p.flags.length > 0;
        case "out":
            return p.state === "withdrawn" || p.state === "removed";
        default:
            return true;
    }
}

export function ParticipantBadge({ p, stage }: { p: QciParticipant; stage: QciStage }) {
    const b = attendanceLabel(p.state, stage, p.asked);
    return <Tag tone={b.tone}>{b.label}</Tag>;
}

/** Search, filter, page through and (for the team lead during wrap-up) select participants in bulk. */
export function Roster({
    rows,
    stage,
    canEdit,
    bulk,
    onReview,
    onBulk,
    filter: controlledFilter,
    onFilterChange,
}: {
    rows: QciParticipant[];
    stage: QciStage;
    canEdit: boolean;
    bulk: boolean;
    onReview: (p: QciParticipant) => void;
    onBulk?: (kind: "present" | "hours" | "remove", ids: string[]) => void;
    /** Controlled filter (e.g. "Show" on the asked-to-be-added notice); uncontrolled when omitted. */
    filter?: RosterFilter;
    onFilterChange?: (f: RosterFilter) => void;
}) {
    const [query, setQuery] = useState("");
    const [ownFilter, setOwnFilter] = useState<RosterFilter>("");
    const filter = controlledFilter ?? ownFilter;
    const setFilter = (f: RosterFilter) => (onFilterChange ? onFilterChange(f) : setOwnFilter(f));
    const [page, setPage] = useState(0);
    const [picked, setSelected] = useState<Set<string>>(new Set());
    const matching = useMemo(() => rows.filter((p) => rosterMatches(p, query, filter)), [rows, query, filter]);
    const pages = Math.max(1, Math.ceil(matching.length / PAGE));
    const at = Math.min(page, pages - 1);
    const slice = matching.slice(at * PAGE, at * PAGE + PAGE);
    const canPick = (p: QciParticipant) => !p.isLead && (p.state === "registered" || p.state === "present");
    const toggle = (id: string, on: boolean) =>
        setSelected((s) => {
            const n = new Set(s);
            if (on) n.add(id);
            else n.delete(id);
            return n;
        });
    // Selections never outlive the rows (a refresh after a bulk change).
    const selected = useMemo(() => new Set([...picked].filter((id) => rows.some((r) => r.id === id && canPick(r)))), [picked, rows]);
    return (
        <div data-testid="qci-roster">
            <div className="row" style={{ margin: "14px 0" }}>
                <div style={{ flex: 1, minWidth: 150 }}>
                    <input
                        aria-label="Search participants"
                        placeholder="Search name or ID"
                        value={query}
                        onChange={(ev) => {
                            setQuery(ev.target.value);
                            setPage(0);
                        }}
                    />
                </div>
                <div style={{ flex: 1, minWidth: 140 }}>
                    <select
                        aria-label="Filter participants"
                        value={filter}
                        onChange={(ev) => {
                            setFilter(ev.target.value as RosterFilter);
                            setPage(0);
                        }}
                    >
                        <option value="">Everyone</option>
                        {FILTERS.map(([k, t]) => (
                            <option key={k} value={k}>
                                {t}
                            </option>
                        ))}
                    </select>
                </div>
            </div>
            {bulk && onBulk ? (
                <div className="row between">
                    <small>{selected.size} selected</small>
                    <div className="row">
                        <button
                            type="button"
                            className="btn outline small"
                            onClick={() => setSelected((s) => new Set([...s, ...slice.filter(canPick).map((p) => p.id)]))}
                        >
                            Select page
                        </button>
                        <button type="button" className="btn small" disabled={!selected.size} onClick={() => onBulk("present", [...selected])}>
                            Mark present
                        </button>
                        <button type="button" className="btn outline small" disabled={!selected.size} onClick={() => onBulk("hours", [...selected])}>
                            Set hours
                        </button>
                        <button type="button" className="btn danger small" disabled={!selected.size} onClick={() => onBulk("remove", [...selected])}>
                            Remove
                        </button>
                    </div>
                </div>
            ) : null}
            <div className="tablewrap">
                <table>
                    <thead>
                        <tr>
                            {bulk ? <th>Select</th> : null}
                            <th>Participant</th>
                            <th>Attendance</th>
                            <th>Hours</th>
                            <th>Signals</th>
                            <th />
                        </tr>
                    </thead>
                    <tbody>
                        {slice.map((p) => (
                            <tr key={p.id}>
                                {bulk ? (
                                    <td>
                                        {canPick(p) ? (
                                            <input type="checkbox" aria-label={`Select ${p.name}`} checked={selected.has(p.id)} onChange={(ev) => toggle(p.id, ev.target.checked)} />
                                        ) : (
                                            "—"
                                        )}
                                    </td>
                                ) : null}
                                <td>
                                    <b>{p.name}</b>
                                    {p.isLead ? (
                                        <>
                                            {" "}
                                            <Tag>Team lead</Tag>
                                        </>
                                    ) : null}
                                    <div className="muted">{p.studentId || "—"}</div>
                                </td>
                                <td>
                                    <ParticipantBadge p={p} stage={stage} />
                                    {listedOf(p) && p.via !== "code" ? <div className="muted mini">{QCI_VIA_LABEL[p.via] || ""}</div> : null}
                                </td>
                                <td>
                                    {listedOf(p) ? (
                                        <>
                                            {fmtMinutes(p.minutes)}
                                            {p.source !== "auto" ? <div className="muted mini">{QCI_SOURCE_LABEL[p.source]}</div> : null}
                                        </>
                                    ) : (
                                        "—"
                                    )}
                                </td>
                                <td>{p.flags.join("; ") || "—"}</td>
                                <td>
                                    <button type="button" className="btn outline small" onClick={() => onReview(p)}>
                                        {canEdit && !(bulk && p.isLead) ? "Edit" : "View"}
                                    </button>
                                </td>
                            </tr>
                        ))}
                        {!slice.length ? (
                            <tr>
                                <td colSpan={bulk ? 6 : 5} className="empty">
                                    No matching participants
                                </td>
                            </tr>
                        ) : null}
                    </tbody>
                </table>
            </div>
            <div className="row between" style={{ marginTop: 12 }}>
                <small>
                    {matching.length} records · page {at + 1} of {pages}
                </small>
                <div className="row">
                    <button type="button" className="btn outline small" disabled={at === 0} onClick={() => setPage(at - 1)}>
                        Previous
                    </button>
                    <button type="button" className="btn outline small" disabled={at >= pages - 1} onClick={() => setPage(at + 1)}>
                        Next
                    </button>
                </div>
            </div>
        </div>
    );
}

/**
 * One participant: badge, hours and source, check-in, signals, history. When `actor` may edit:
 * set hours or remove (checked in), mark present or decline a request (no check-in). Always with a reason.
 */
export function ReviewModal({
    p,
    stage,
    actor,
    standard,
    cap,
    busy,
    onAction,
    onMyHours,
    onClose,
}: {
    p: QciParticipant;
    stage: QciStage;
    actor: "lead" | "faculty" | null;
    standard: number;
    cap: number;
    busy: boolean;
    onAction: (action: "hours" | "remove" | "present" | "decline", minutes: number | undefined, reason: string) => void;
    /** The team lead's own record: "My hours were different" (no reason needed; faculty confirms). */
    onMyHours?: (minutes: number) => void;
    onClose: () => void;
}) {
    const on = listedOf(p);
    const h = on ? (p.minutes ?? standard) : standard;
    const [hh, setHh] = useState(String(Math.floor(h / 60)));
    const [mm, setMm] = useState(String(h % 60));
    const [reason, setReason] = useState("");
    const [err, setErr] = useState("");
    const editable = actor && !(actor === "lead" && p.isLead) && (on || p.state === "registered");
    const act = (kind: "hours" | "remove" | "present" | "decline") => {
        if (!reason.trim()) return setErr("Add a short reason.");
        let minutes: number | undefined;
        if (kind === "hours") {
            const r = readHours(hh, mm, cap);
            if ("error" in r) return setErr(r.error);
            if (r.minutes === p.minutes) return setErr("Hours are unchanged.");
            minutes = r.minutes;
        }
        setErr("");
        onAction(kind, minutes, reason.trim());
    };
    const ownRecord = actor === "lead" && p.isLead;
    const ownFixed = p.source === "lead" || p.source === "faculty";
    const saveMine = () => {
        const r = readHours(hh, mm, cap);
        if ("error" in r) return setErr(r.error);
        if (r.minutes === p.minutes) return setErr("Your hours are unchanged.");
        setErr("");
        onMyHours?.(r.minutes);
    };
    return (
        <Modal title={p.name} onClose={onClose}>
            <div className="row">
                <ParticipantBadge p={p} stage={stage} />
                {p.isLead ? <Tag>Team lead</Tag> : null}
                {on ? <Tag>{`${fmtMinutes(p.minutes)} · ${QCI_SOURCE_LABEL[p.source]}`}</Tag> : null}
            </div>
            <Metric k="ID · department">{[p.studentId || "—", p.department || "—"].join(" · ")}</Metric>
            <Metric k="Registered">
                {pktTime(p.registeredAt)} PKT{p.late ? " · after the event" : ""}
                {p.walkIn ? " · walk-in" : ""}
            </Metric>
            <Metric k="Check-in">{on ? `${QCI_VIA_LABEL[p.via] || "Recorded"}${p.checkInAt ? ` · ${pktTime(p.checkInAt)} PKT` : ""}` : "None recorded"}</Metric>
            {p.flags.length ? <Notice tone="warn">{p.flags.join(" · ")}</Notice> : null}
            {p.note ? <p className="muted">Latest note: {p.note}</p> : null}
            {p.creditNote ? <p className="muted">Not credited: {p.creditNote}</p> : null}
            {editable ? (
                <>
                    {on ? (
                        <div className="grid">
                            <Fld id="editH" label="Hours" type="number" value={hh} onChange={setHh} inputMode="numeric" min={0} step={1} />
                            <Fld id="editM" label="Minutes" type="number" value={mm} onChange={setMm} inputMode="numeric" min={0} step={1} />
                        </div>
                    ) : null}
                    <Fld
                        id="decisionReason"
                        label="Reason (required)"
                        area
                        max={300}
                        value={reason}
                        onChange={setReason}
                        placeholder={on ? "What supports this change?" : "E.g. on the supervisor’s paper list; phone had no signal"}
                        error={err}
                    />
                    <div className="row">
                        {on ? (
                            <>
                                <button type="button" className="btn" disabled={busy} onClick={() => act("hours")}>
                                    Save hours
                                </button>
                                <button type="button" className="btn danger" disabled={busy} onClick={() => act("remove")}>
                                    Remove from attendance
                                </button>
                            </>
                        ) : (
                            <>
                                <button type="button" className="btn" disabled={busy} onClick={() => act("present")}>
                                    Mark present
                                </button>
                                {actor === "lead" && p.asked ? (
                                    <button type="button" className="btn outline" disabled={busy} onClick={() => act("decline")}>
                                        Decline request
                                    </button>
                                ) : null}
                            </>
                        )}
                    </div>
                </>
            ) : ownRecord && stage === "proof" && on && onMyHours && !ownFixed ? (
                <>
                    <Notice>You cannot add, remove or set reasons on your own record. If your own hours were different, update them here; faculty sees the change and confirms it.</Notice>
                    <div className="grid">
                        <Fld id="myLeadH" label="My hours" type="number" value={hh} onChange={setHh} inputMode="numeric" min={0} step={1} />
                        <Fld id="myLeadM" label="Minutes" type="number" value={mm} onChange={setMm} inputMode="numeric" min={0} step={1} error={err} />
                    </div>
                    <small>Maximum for this event: {fmtMinutes(cap)}.</small>
                    <div className="row" style={{ marginTop: 12 }}>
                        <button type="button" className="btn" disabled={busy} onClick={saveMine} data-testid="qci-lead-my-hours-save">
                            Update my hours
                        </button>
                    </div>
                </>
            ) : ownRecord ? (
                <Notice>
                    {ownFixed
                        ? `Faculty set your hours${p.note ? `: ${p.note}` : ""}. Contact them if this is wrong.`
                        : stage === "proof"
                          ? "You cannot change your own record here; faculty confirms it."
                          : "You cannot change your own record here. Once the event ends you can update your own hours from this window; faculty confirms them."}
                </Notice>
            ) : null}
            <details>
                <summary>History</summary>
                {p.changes.length ? (
                    p.changes.map((x, i) => (
                        <p className="mini" key={`${x.at}-${i}`}>
                            {pktTime(x.at)} · {x.decision}
                            {x.basis ? ` — ${x.basis}` : ""}
                        </p>
                    ))
                ) : (
                    <p className="muted">No changes.</p>
                )}
            </details>
        </Modal>
    );
}

/** The same change to many participants; only those it applies to are changed. Reason required. */
export function BulkModal({
    kind,
    rows,
    ids,
    standard,
    cap,
    busy,
    onApply,
    onClose,
}: {
    kind: "present" | "hours" | "remove";
    rows: QciParticipant[];
    ids: string[];
    standard: number;
    cap: number;
    busy: boolean;
    onApply: (targets: string[], minutes: number | undefined, reason: string) => void;
    onClose: () => void;
}) {
    const targets = rows.filter((p) => ids.includes(p.id) && !p.isLead && p.state === (kind === "present" ? "registered" : "present"));
    const [hh, setHh] = useState(String(Math.floor(standard / 60)));
    const [mm, setMm] = useState(String(standard % 60));
    const [reason, setReason] = useState("");
    const [err, setErr] = useState("");
    const title = { present: "Add to attendance", hours: "Set hours", remove: "Remove from attendance" }[kind];
    const apply = () => {
        if (!reason.trim()) return setErr("Add a short reason.");
        let minutes: number | undefined;
        if (kind === "hours") {
            const r = readHours(hh, mm, cap);
            if ("error" in r) return setErr(r.error);
            minutes = r.minutes;
        }
        onApply(
            targets.map((t) => t.id),
            minutes,
            reason.trim(),
        );
    };
    return (
        <Modal title={title} onClose={onClose}>
            {targets.length ? (
                <>
                    <p>
                        <b>{targets.length}</b> of {ids.length} selected{" "}
                        {kind === "present"
                            ? "did not check in. They will be marked present with the standard hours."
                            : kind === "hours"
                              ? "are checked in and will get these hours."
                              : "are checked in. They will be removed and get no hours."}
                    </p>
                    {kind === "hours" ? (
                        <>
                            <div className="grid">
                                <Fld id="bulkH" label="Hours" type="number" value={hh} onChange={setHh} inputMode="numeric" min={0} step={1} />
                                <Fld id="bulkM" label="Minutes" type="number" value={mm} onChange={setMm} inputMode="numeric" min={0} step={1} />
                            </div>
                            <small>Maximum for this event: {fmtMinutes(cap)}.</small>
                        </>
                    ) : null}
                    <Fld
                        id="bulkReason"
                        label="Reason (required)"
                        area
                        max={300}
                        value={reason}
                        onChange={setReason}
                        placeholder={kind === "present" ? "E.g. on the supervisor’s paper list; phones had no signal" : kind === "hours" ? "E.g. this group left at 11:00" : "E.g. checked in but left straight away"}
                        error={err}
                    />
                    <button type="button" className={`btn${kind === "remove" ? " danger" : ""}`} disabled={busy} onClick={apply}>
                        Apply
                    </button>
                </>
            ) : (
                <p>{kind === "present" ? "None of the selected people are waiting to be added." : "None of the selected people are checked in."}</p>
            )}
        </Modal>
    );
}

/** Standard hours for everyone whose hours are automatic (when the event ran shorter). */
export function StandardHoursModal({ standard, cap, busy, onSave, onClose }: { standard: number; cap: number; busy: boolean; onSave: (minutes: number) => void; onClose: () => void }) {
    const [hh, setHh] = useState(String(Math.floor(standard / 60)));
    const [mm, setMm] = useState(String(standard % 60));
    const [err, setErr] = useState("");
    return (
        <Modal title="Standard hours for this event" onClose={onClose}>
            <p className="muted">Use this if the event ran shorter than scheduled. It applies to everyone whose hours are automatic; individual changes stay as they are.</p>
            <div className="grid">
                <Fld id="stdH" label="Hours" type="number" value={hh} onChange={setHh} inputMode="numeric" min={0} step={1} />
                <Fld id="stdM" label="Minutes" type="number" value={mm} onChange={setMm} inputMode="numeric" min={0} step={1} error={err} />
            </div>
            <small>Scheduled maximum: {fmtMinutes(cap)}.</small>
            <div className="row" style={{ marginTop: 12 }}>
                <button
                    type="button"
                    className="btn"
                    disabled={busy}
                    onClick={() => {
                        const r = readHours(hh, mm, cap);
                        if ("error" in r) return setErr(r.error);
                        onSave(r.minutes);
                    }}
                >
                    Save standard hours
                </button>
            </div>
        </Modal>
    );
}

/* ---------------- calendar ---------------- */

/** "Add to calendar" (participants), plus the summary-due date for the team lead. */
export function CalendarCard({ e, forLead }: { e: QciEventPublic; forLead: boolean }) {
    const start = pktInstant(e.eventDate, e.startTime);
    const end = pktInstant(e.eventDate, e.endTime);
    if (!Number.isFinite(start) || !Number.isFinite(end)) return null;
    const canSave = e.stage === "open" || e.stage === "live";
    const due = e.summaryDueAt ? Date.parse(e.summaryDueAt) : Number.NaN;
    const canDeadline = forLead && ["open", "live", "proof"].includes(e.stage) && Number.isFinite(due);
    const part = (ms: number, o: Intl.DateTimeFormatOptions) => new Date(ms).toLocaleString("en", { ...o, timeZone: "Asia/Karachi" });
    const save = (kind: "event" | "deadline") => {
        const ics =
            kind === "event"
                ? qciIcs({
                      uid: `${e.id}-event@cielpk.com`,
                      start,
                      end,
                      summary: `${e.title} · CIEL PK QCI`,
                      description: "Take part in the event. Check in once with the event code shown at the venue. No check-out or report. Your hours are added automatically afterwards.",
                      location: e.location,
                      alarms: ["-P1D", "-PT2H"],
                  })
                : qciIcs({
                      uid: `${e.id}-deadline@cielpk.com`,
                      start: due,
                      end: due + 15 * 60000,
                      summary: `QCI: Submit event summary — ${e.title}`,
                      description: "Check attendance and submit the event summary. Participants are credited only after it is submitted.",
                      location: "CIEL PK dashboard",
                      alarms: ["-PT6H"],
                  });
        downloadFile(`${e.title.replace(/[^\w-]+/g, "-").slice(0, 40) || "event"}-${kind}.ics`, ics, "text/calendar;charset=utf-8");
    };
    if (!canSave && !canDeadline) return null;
    return (
        <Card title={forLead ? "Event calendar" : "Your calendar"} className="no-print">
            <div className="calendar-line">
                <div className="calendar-date">
                    <b>{e.eventDate.slice(8, 10)}</b>
                    <small>{part(start, { month: "short" })}</small>
                </div>
                <div>
                    <strong>{e.title}</strong>
                    <div className="muted">
                        {e.eventDate} · {e.startTime}–{e.endTime} PKT
                    </div>
                    <div className="muted">{e.location}</div>
                </div>
            </div>
            {canSave ? (
                <>
                    <button type="button" className="btn outline" onClick={() => save("event")}>
                        Add event to calendar (.ics)
                    </button>
                    <p className="muted mini">Optional calendar alarms: 1 day and 2 hours before.</p>
                </>
            ) : null}
            {canDeadline ? (
                <>
                    <div className="line" />
                    <div className="calendar-line">
                        <div className="calendar-date deadline">
                            <b>{part(due, { day: "2-digit" })}</b>
                            <small>{part(due, { month: "short" })}</small>
                        </div>
                        <div>
                            <strong>Event summary due</strong>
                            <div className="muted">{pktTime(e.summaryDueAt)} PKT</div>
                            <div className="muted">Team lead only · attendance · what happened · support and proof</div>
                        </div>
                    </div>
                    <button type="button" className="btn outline" onClick={() => save("deadline")}>
                        Save summary due date (.ics)
                    </button>
                    <p className="muted mini">Optional alarm 6 hours before. Participants have no deadline.</p>
                </>
            ) : null}
        </Card>
    );
}

/* ---------------- faculty endorsement ---------------- */

export type QciEndorseMode = "" | "return" | "reject";

/**
 * Faculty's one decision before registration opens (dashboard and the no-sign-in email page):
 * endorse, return to the team lead (needs feedback), or reject (final, needs a reason).
 */
export function EndorseDecision({
    busy,
    errors,
    initialMode = "",
    onDecide,
}: {
    busy: boolean;
    errors: string[];
    initialMode?: QciEndorseMode;
    onDecide: (action: "endorse" | "return" | "reject", note: string) => void;
}) {
    const [mode, setMode] = useState<QciEndorseMode>(initialMode);
    const [note, setNote] = useState("");
    const [localErr, setLocalErr] = useState("");
    const send = () => {
        if (!mode) return;
        if (!note.trim()) {
            setLocalErr(mode === "reject" ? "Add a short reason so the team lead knows why." : "Add feedback so the team lead knows what to change.");
            return;
        }
        onDecide(mode, note.trim());
    };
    const shown = localErr ? [localErr, ...errors.filter((e) => e !== localErr)] : errors;
    return (
        <div data-testid="qci-endorse-decision">
            {shown.length ? <Notice tone="bad">{shown.join(" ")}</Notice> : null}
            {mode ? (
                <>
                    <Fld
                        id="facultyReason"
                        label={mode === "reject" ? "Reason for the team lead" : "Feedback for the team lead"}
                        area
                        max={400}
                        value={note}
                        onChange={setNote}
                        placeholder={mode === "reject" ? "For example: this is not a university-coordinated activity." : "For example: please move it to a Saturday and add the host."}
                    />
                    <p className="muted mini">
                        {mode === "reject"
                            ? "Rejecting is final: registration never opens and the event cannot be sent again."
                            : "The event goes back to the team lead as a draft. They edit it and send it again."}
                    </p>
                    <div className="row" style={{ marginTop: 10 }}>
                        <button type="button" className={`btn${mode === "reject" ? " danger" : ""}`} disabled={busy} onClick={send} data-testid={mode === "reject" ? "qci-reject-confirm" : "qci-return-confirm"}>
                            {busy ? "Saving…" : mode === "reject" ? "Reject the event" : "Return to team lead"}
                        </button>
                        <button type="button" className="btn outline" disabled={busy} onClick={() => setMode("")}>
                            Cancel
                        </button>
                    </div>
                </>
            ) : (
                <div className="row">
                    <button type="button" className="btn" disabled={busy} onClick={() => onDecide("endorse", "")} data-testid="qci-endorse">
                        {busy ? "Saving…" : "Endorse and open registration"}
                    </button>
                    <button type="button" className="btn outline" disabled={busy} onClick={() => setMode("return")} data-testid="qci-return">
                        Return to team lead
                    </button>
                    <button type="button" className="btn danger" disabled={busy} onClick={() => setMode("reject")} data-testid="qci-reject">
                        Reject
                    </button>
                </div>
            )}
        </div>
    );
}

/** The endorsement request faculty read: context, hours, how attendance works, and the card students see. */
export function EndorsementRequest({ e, children }: { e: QciEventPublic; children: ReactNode }) {
    return (
        <div className="split">
            <div>
                <Card title="Endorsement request">
                    <p className="muted">Check that this is genuine community work, the timing is right and you can supervise it.</p>
                    <EventContext e={e} />
                    <Metric k="Hours per volunteer">{fmtMinutes(e.scheduledMinutes)}</Metric>
                    <Notice>
                        Attendance check: each participant enters a 4-digit event code shown at the venue on the day. Hours are added only for those who check in; the team lead can add someone by hand, with a reason you will see.
                    </Notice>
                    {children}
                </Card>
            </div>
            <div>
                <OppCard e={oppOf(e)} />
            </div>
        </div>
    );
}
