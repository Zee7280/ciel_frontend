"use client";

/**
 * QCI Open Event v6: pieces every role's screen shares (lead, student, faculty, organisation, CIEL PK).
 * Builds on the generic QCI primitives (QciPage, Card, Notice, Tag, Modal, SdgDot …) in ../open-event/QciOpenEventUi.
 */
import type { ReactNode } from "react";
import { SdgDot, Tag } from "../../open-event/QciOpenEventUi";
import { SDG_NAMES, analyserOpinion } from "@/utils/qciV6Sdg";
import type { QciV6EventFields, QciV6OrgRow, QciV6StageInfo, QciV6WindowView } from "@/utils/qciV6Types";
import "./qci-v6.css";

export const QCI_V6_TRACK = ["Create", "Approve", "Register", "Check in", "Report", "Publish"] as const;

/** The six-stop trail: Create, Approve, Register, Check in, Report, Publish. */
export function StageTrail({ info }: { info: Pick<QciV6StageInfo, "trackIndex" | "published"> }) {
    const at = info.trackIndex;
    return (
        <ol className="qv6-trail no-print" aria-label="Event progress">
            {QCI_V6_TRACK.map((t, n) => {
                const done = n < at || (info.published && n === 5);
                return (
                    <li key={t} className={done ? "done" : n === at ? "now" : ""} aria-current={n === at ? "step" : undefined}>
                        <span>{done ? "✓" : n + 1}</span>
                        {t}
                    </li>
                );
            })}
        </ol>
    );
}

/** Stage pill with the right tone (published ok, on hold wait). */
export function StagePill({ info }: { info: Pick<QciV6StageInfo, "stagePill" | "published" | "onHold" | "stage"> }) {
    const tone = info.published ? "good" : info.onHold || info.stage === "endorse" || info.stage === "host" ? "warn" : "";
    return <Tag tone={tone}>{info.stagePill}</Tag>;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** "Sat, 10 Jan 2027". */
export function longDate(d: string): string {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || "");
    if (!m) return d || "";
    const dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    return `${DAYS[dt.getUTCDay()]}, ${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}`;
}

export function activityLabel(e: Pick<QciV6EventFields, "activityType" | "activityTypeOther">): string {
    return e.activityType === "Other service activity" && e.activityTypeOther.trim() ? `Other: ${e.activityTypeOther.trim()}` : e.activityType;
}

/** The event card: what, when, where, how time is counted, who it is for. */
export function EventFacts({
    e,
    w,
    showAbout = true,
    children,
}: {
    e: Pick<QciV6EventFields, "title" | "description" | "eventDate" | "online" | "location" | "timeModeLabel" | "audienceLabel" | "university" | "leadName" | "facultyName" | "activityType" | "activityTypeOther"> & { capacity?: number };
    w: Pick<QciV6WindowView, "startText" | "endText" | "hoursText" | "line">;
    showAbout?: boolean;
    children?: ReactNode;
}) {
    const rows: Array<[string, ReactNode]> = [
        ["What", activityLabel(e)],
        ["When", `${longDate(e.eventDate)} · ${w.startText} to ${w.endText}`],
        [e.online ? "Platform" : "Venue", e.location || "—"],
        ["Time", `${e.timeModeLabel}. ${w.hoursText}`],
        ["Who can join", e.audienceLabel],
        ["Led by", `${e.leadName}${e.university ? `, ${e.university}` : ""}`],
        ["Faculty", e.facultyName || "—"],
    ];
    return (
        <div className="qv6-facts">
            {showAbout && e.description ? (
                <p className="qv6-about">
                    <b>About.</b> {e.description}
                </p>
            ) : null}
            <dl>
                {rows.map(([k, v]) => (
                    <div key={k}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {w.line ? <p className="muted mini">{w.line}</p> : null}
            {children}
        </div>
    );
}

/** The chosen goals with the lead's sentence; faculty also sees the analyser's opinion. */
export function SdgDetail({
    sdgs,
    why,
    analysis,
    check = false,
}: {
    sdgs: number[];
    why: Record<string, string>;
    analysis?: QciV6EventFields["sdgAnalysis"];
    check?: boolean;
}) {
    if (!sdgs.length) return <p className="muted">No SDG chosen yet.</p>;
    const items = analysis?.items?.map((i) => ({ sdg: i.n, strength: (i.strength as "strong" | "likely" | "possible") || "possible", target: i.target })) ?? [];
    return (
        <div className="qv6-sdgs">
            {sdgs.map((n, i) => {
                const op = analyserOpinion(n, items);
                return (
                    <div className="qv6-sdg" key={n}>
                        <SdgDot n={n} />
                        <div>
                            <b>
                                SDG {n}: {SDG_NAMES[n - 1]}
                            </b>{" "}
                            {i === 0 ? <Tag tone="good">Main goal</Tag> : null}
                            <p>{why[String(n)] || ""}</p>
                            {check ? <small className={op.agree ? "qv6-agree" : "qv6-unsure"}>{op.text}</small> : null}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}

export function orgTone(status: QciV6OrgRow["status"]): "" | "good" | "warn" | "bad" {
    return status === "confirmed" ? "good" : status === "no" ? "bad" : status === "change" ? "warn" : "";
}

/**
 * Partner confirmation block. The event goes ahead while organisations reply; only publishing waits.
 * `actions(org)` renders the role's buttons for one organisation (lead: change details / correct
 * contact / remind / take off; CIEL PK: "They confirmed by phone").
 */
export function OrgBlock({
    orgs,
    afterApproval,
    actions,
}: {
    orgs: QciV6OrgRow[];
    afterApproval: boolean;
    actions?: (org: QciV6OrgRow) => ReactNode;
}) {
    if (!orgs.length) return null;
    const waiting = orgs.filter((o) => o.status !== "confirmed");
    return (
        <div className="qv6-orgs" data-testid="qv6-org-block">
            {waiting.length ? (
                <p className="qv6-orgnote">
                    {afterApproval ? "Not published yet." : "The event goes ahead, but it cannot be published yet."}{" "}
                    {waiting.map((o) => o.name).join(", ")} {waiting.length === 1 ? "still has" : "still have"} to confirm.
                </p>
            ) : (
                <p className="qv6-orgnote good">Every organisation has confirmed.</p>
            )}
            <ul>
                {orgs.map((o) => (
                    <li key={o.id}>
                        <div>
                            <b>{o.name}</b> <span className="muted mini">{o.roleLabel}</span>
                            <div className="muted mini">
                                {o.contact}
                                {o.email ? ` · ${o.email}` : ""}
                                {o.phone ? ` · ${o.phone}` : ""}
                            </div>
                            {o.how ? <div className="mini">{o.how}</div> : null}
                            {o.note ? <div className="mini qv6-quote">“{o.note}”</div> : null}
                            {o.answeredBy === "ciel" ? <div className="muted mini">Recorded by CIEL PK by phone</div> : null}
                            {o.escalated && o.status === "" ? (
                                <div className="mini qv6-warn">No answer in 96 hours, so CIEL PK can phone them.</div>
                            ) : o.reminded && o.status === "" ? (
                                <div className="muted mini">48 hours without an answer. A reminder went to {o.contact}.</div>
                            ) : null}
                        </div>
                        <div className="qv6-orgside">
                            <Tag tone={orgTone(o.status)}>{o.statusLabel}</Tag>
                            {actions ? <div className="qv6-orgacts">{actions(o)}</div> : null}
                        </div>
                    </li>
                ))}
            </ul>
        </div>
    );
}

/** Who approves, in order, and where the event is now. */
export function ApprovalChain({ steps }: { steps: Array<{ who: string; what: string; state: "done" | "now" | "wait" | "skip" }> }) {
    return (
        <ol className="qv6-chain">
            {steps.map((s, i) => (
                <li key={i} className={s.state}>
                    <b>{s.who}</b>
                    <span>{s.what}</span>
                </li>
            ))}
        </ol>
    );
}

/** "2 h 30 min" / "45 min". */
export function dur(mins: number): string {
    const m = Math.max(0, Math.round(mins || 0));
    const h = Math.floor(m / 60);
    const r = m % 60;
    return h ? `${h} h${r ? ` ${r} min` : ""}` : `${r} min`;
}

/** "11:40 AM" in Pakistan time for an ISO instant. */
export function pktTime(iso: string | null | undefined): string {
    if (!iso) return "";
    const d = new Date(new Date(iso).getTime() + 5 * 3600 * 1000);
    const h = d.getUTCHours();
    return `${((h + 11) % 12) + 1}:${String(d.getUTCMinutes()).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}
