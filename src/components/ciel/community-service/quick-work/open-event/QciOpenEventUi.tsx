"use client";

/**
 * Shared pieces of the QCI open event screens (CIEL_PK_QCI_Open_Event_v4): page shell, stage hero
 * with the seven-stop trail, fields, summary, event card, volunteer pass, crowd and roster. Markup and
 * class names follow the design; every rule is scoped to `.qcio` in qci-open-event.css.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { fraunces } from "@/app/fonts/fraunces";
import {
    QCI_ROMAN,
    QCI_SDG_NAMES,
    QCI_STAGE_LABEL,
    QCI_STAGE_PILL,
    QCI_TRACK,
    QCI_TRACK_AT,
    QCI_STATUS_META,
    activityLabel,
    longDate,
    nameTint,
    qciCheckUrl,
    qciCrowd,
    qciEnded,
    qciFormatHours,
    qciStatusLabel,
    qciStatusOf,
    qciTimeOf,
    qciWhere,
    sdgStyle,
    t12,
    type QciIconName,
    type QciPersonStatus,
    type QciStage,
} from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciAttendance, type QciEventPublic, type QciRecord, type QciReviewRow, type QciRosterRow, type QciStats, type QciTrailLine } from "@/utils/qciOpenEventApi";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import "./qci-open-event.css";

const ICON: Record<QciIconName, ReactNode> = {
    tick: <path d="m5 12.5 4.5 4.5L19 7" />,
    tree: (
        <>
            <path d="M12 22v-5" />
            <path d="M12 3 6.5 10H9l-3.5 5h13L15 10h2.5z" />
        </>
    ),
    megaphone: (
        <>
            <path d="M4 10v4h3l8 4V6l-8 4z" />
            <path d="M18.5 9a4.5 4.5 0 0 1 0 6" />
        </>
    ),
    ribbon: (
        <>
            <path d="M12 13C9.5 10 8 8.2 8 6.5a4 4 0 0 1 8 0c0 1.7-1.5 3.5-4 6.5z" />
            <path d="m12 13-5 8" />
            <path d="m12 13 5 8" />
        </>
    ),
    bin: (
        <>
            <path d="M4 7h16" />
            <path d="m6 7 1 13h10l1-13" />
            <path d="M9 7V4h6v3" />
        </>
    ),
    heart: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
    plus: <path d="M12 5v14M5 12h14" />,
    star: <path d="M12 3l2.7 5.6 6.1 0.8-4.5 4.2 1.1 6.1L12 16.8l-5.4 2.9 1.1-6.1-4.5-4.2 6.1-0.8z" />,
    cap: (
        <>
            <path d="M2 9l10-5 10 5-10 5z" />
            <path d="M6 11.5V16c0 1.5 2.7 3 6 3s6-1.5 6-3v-4.5" />
        </>
    ),
    user: (
        <>
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8" />
        </>
    ),
    shield: (
        <>
            <path d="M12 3L5 6v6c0 4.4 3 7.6 7 9 4-1.4 7-4.6 7-9V6z" />
            <path d="M9 12l2 2 4-4" />
        </>
    ),
    photo: (
        <>
            <rect x="3" y="4" width="18" height="16" rx="3" />
            <circle cx="9" cy="10" r="2" />
            <path d="M3 17l5-5 4 4 3-3 6 6" />
        </>
    ),
    bell: (
        <>
            <path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7" />
            <path d="M10 20a2 2 0 0 0 4 0" />
        </>
    ),
};

export function Icon({ name }: { name: QciIconName }) {
    return (
        <svg className="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {ICON[name]}
        </svg>
    );
}

/** `--k` / `--kd`: one of the seven stage colours. */
export const kvars = (n: number) => ({ "--k": `var(--s${n})`, "--kd": `var(--d${n})` }) as CSSProperties;

export type QciRole = "lead" | "faculty" | "student" | "ciel";
const ROLE_LABEL: Record<QciRole, string> = { lead: "Team lead", faculty: "Faculty", student: "Student", ciel: "CIEL PK" };
const ROLE_ICON: Record<QciRole, QciIconName> = { lead: "star", faculty: "cap", student: "user", ciel: "shield" };

export function Seal({ children }: { children: ReactNode }) {
    return (
        <span className="seal">
            <i />
            <em>{children}</em>
        </span>
    );
}

/** The hero carries the stage colour, the screen title and the seven-stop trail. */
export function Hero({ stage, role, title, intro, step }: { stage: QciStage; role: QciRole; title: ReactNode; intro?: ReactNode; step?: string }) {
    const at = QCI_TRACK_AT[stage];
    return (
        <header className="hero">
            <span className="wm" aria-hidden="true">
                {QCI_ROMAN[Math.min(6, at)]}
            </span>
            <div className="where">
                <span>{step || QCI_STAGE_LABEL[stage]}</span>
                <span className="rolechip">
                    <Icon name={ROLE_ICON[role]} />
                    {ROLE_LABEL[role]}
                </span>
            </div>
            <h2>{title}</h2>
            {intro ? <p className="intro">{intro}</p> : null}
            <ol className="trail" aria-label="Event stages">
                {QCI_TRACK.map((label, i) => (
                    <li key={label} className={i < at ? "done" : i === at ? "now" : ""} style={kvars(i + 1)} aria-current={i === at ? "step" : undefined}>
                        <span className="dot">{i < at ? <Icon name="tick" /> : QCI_ROMAN[i]}</span>
                        <span>{label}</span>
                    </li>
                ))}
            </ol>
        </header>
    );
}

export function Field({
    id,
    label,
    req,
    opt,
    full,
    hint,
    children,
}: {
    id: string;
    label: string;
    req?: boolean;
    opt?: boolean;
    full?: boolean;
    hint?: ReactNode;
    children: ReactNode;
}) {
    return (
        <div className={full ? "full" : ""}>
            <label className="l" htmlFor={id}>
                {label}
                {req ? (
                    <>
                        {" "}
                        <span className="req">*</span>
                    </>
                ) : null}
                {opt ? (
                    <>
                        {" "}
                        <span className="opt">(optional)</span>
                    </>
                ) : null}
            </label>
            {children}
            {hint ? <p className="hint">{hint}</p> : null}
        </div>
    );
}

export function Errors({ errors, id = "errBox" }: { errors: string[]; id?: string }) {
    if (!errors.length) return null;
    return (
        <div className="errors" role="alert" id={id}>
            <b>Please check the following:</b>
            <ul>
                {errors.map((e) => (
                    <li key={e}>{e}</li>
                ))}
            </ul>
        </div>
    );
}

export function SdgList({ list, names }: { list: number[]; names?: boolean }) {
    return (
        <>
            {list.map((n) => (
                <span key={n} className="sdg" style={sdgStyle(n)}>
                    SDG {n}
                    {names ? ` ${QCI_SDG_NAMES[n - 1]}` : ""}
                </span>
            ))}
        </>
    );
}

export function Row({ k, children }: { k: string; children: ReactNode }) {
    return (
        <div className="srow">
            <dt>{k}</dt>
            <dd>{children || <span style={{ color: "#9aa8b0", fontWeight: 400 }}>Not set</span>}</dd>
        </div>
    );
}

export type QciSummaryInput = {
    stage: QciStage;
    title: string;
    activity: string;
    eventDate: string;
    startTime: string;
    endTime: string;
    location: string;
    checkIn: string;
    checkOut: string;
    sdgs: number[];
    facultyName: string;
    joinCode?: string | null;
    capacity: string | number;
    registered?: number;
    /** Server counts (design): checked in and proof from check-in on; verified and person-hours after the event. */
    stats?: QciStats | null;
    /** The record trail, newest first. */
    trail?: QciTrailLine[] | null;
};

/** When a trail line happened, in Pakistan time: "Wed, 2 Dec 2026 · 9:05 AM". */
function trailAt(iso: string) {
    const d = new Date(iso);
    if (!Number.isFinite(d.getTime())) return "";
    return `${longDate(new Date(d.getTime() + 5 * 3600e3).toISOString().slice(0, 10))} · ${qciTimeOf(iso)}`;
}

export function Summary({ s }: { s: QciSummaryInput }) {
    const at = ["draft", "endorse", "open", "live", "proof", "faculty", "host", "ciel", "approved"].indexOf(s.stage);
    const r = (k: string, val: ReactNode) => (
        <div className="srow" key={k}>
            <dt>{k}</dt>
            <dd className={val ? "" : "empty"}>{val || "Not set"}</dd>
        </div>
    );
    return (
        <aside className="sum" id="summary">
            <div className="top">
                <h3>Summary</h3>
                <span className={`pill ${s.stage === "approved" ? "ok" : "draft"}`}>{QCI_STAGE_PILL[s.stage]}</span>
            </div>
            <dl style={{ margin: 0 }}>
                {r("Event", s.title.trim() || s.activity)}
                {r("Date", longDate(s.eventDate))}
                {r("Time", s.startTime && s.endTime ? `${t12(s.startTime)} to ${t12(s.endTime)}` : "")}
                {r("Venue", s.location)}
                {s.checkIn ? r("Check-in", s.checkIn) : null}
                {s.checkIn ? r("Check-out", s.checkOut) : null}
                {r("SDGs", s.sdgs.length ? <SdgList list={s.sdgs} /> : "")}
                {r("Faculty", s.facultyName)}
                {s.joinCode ? r("Join code", s.joinCode) : null}
            </dl>
            <div className="stats">
                {at < 2 ? (
                    <div className="stat">
                        <b>{s.capacity || "—"}</b>
                        <span>capacity</span>
                    </div>
                ) : (
                    <div className="stat">
                        <b>
                            {s.registered ?? 0} / {s.capacity}
                        </b>
                        <span>registered</span>
                    </div>
                )}
                {at >= 3 && s.stats ? (
                    <>
                        <div className="stat">
                            <b>{s.stats.checkedIn}</b>
                            <span>checked in</span>
                        </div>
                        <div className="stat">
                            <b>{s.stats.proofs}</b>
                            <span>proof received</span>
                        </div>
                    </>
                ) : null}
                {at >= 4 && s.stats ? (
                    <>
                        <div className="stat">
                            <b>{s.stats.credited}</b>
                            <span>verified students</span>
                        </div>
                        <div className="stat">
                            <b>{qciFormatHours(s.stats.minutes)} h</b>
                            <span>person-hours</span>
                        </div>
                    </>
                ) : null}
            </div>
            <p className="hint" style={{ marginTop: 16 }}>
                Hours count only after faculty approval and CIEL PK final approval.
            </p>
            {s.trail?.length ? (
                <details className="trailog" id="trail" data-testid="qci-trail">
                    <summary>Record trail ({s.trail.length})</summary>
                    <ol>
                        {s.trail.map((x, i) => (
                            <li key={`${x.at}-${i}`}>
                                <b>{x.who}</b> {x.what}
                                <br />
                                {trailAt(x.at)}
                            </li>
                        ))}
                    </ol>
                </details>
            ) : null}
        </aside>
    );
}

export function EventFacts({ e, leadName }: { e: QciEventPublic; leadName?: string }) {
    return (
        <dl className="fc-body" style={{ margin: 0 }}>
            <Row k="Led by">{[leadName, e.department].filter(Boolean).join(", ")}</Row>
            <Row k="Faculty">{e.facultyName}</Row>
            {e.host.trim() ? <Row k="Host">{`${e.host}${e.hostConfirms ? " (confirms after the event)" : ""}`}</Row> : null}
            {e.sdgs.length ? (
                <Row k="SDGs">
                    <SdgList list={e.sdgs} names />
                </Row>
            ) : null}
            <Row k="Open to">
                {e.audience === "university" ? `Students of ${e.university || "the lead's university"} only` : "Any CIEL student with the link"}, up to {e.capacity} students
            </Row>
            <Row k="Check-in">{e.online ? "Live session code that changes every 30 seconds" : `Live QR at the venue, with GPS inside ${e.radiusMeters} m of the pin`}</Row>
            {e.breakMinutes > 0 ? <Row k="Break">{`${e.breakMinutes} minutes, deducted from everyone`}</Row> : null}
        </dl>
    );
}

export function EventCard({ e, leadName }: { e: QciEventPublic; leadName?: string }) {
    return (
        <div className="fc">
            <div className="fc-head">
                <small>{activityLabel(e)}</small>
                <h3>{e.title}</h3>
                <p>
                    {longDate(e.eventDate)}, {t12(e.startTime)} to {t12(e.endTime)}
                </p>
                <p>{qciWhere(e)}</p>
            </div>
            <EventFacts e={e} leadName={leadName} />
        </div>
    );
}

/** The five-stamp volunteer pass: registered, checked in, checked out (times), proof, credited. */
export function PassCard({
    e,
    name,
    studentId,
    registered,
    walkIn,
    att,
}: {
    e: QciEventPublic;
    name: string;
    studentId: string;
    registered: boolean;
    walkIn?: boolean;
    att?: Partial<QciAttendance> | null;
}) {
    const inAt = att?.checkInAt ?? null;
    const outAt = att?.checkOutAt ?? att?.adjustedOutAt ?? null;
    const credited = e.stage === "approved" && (att?.creditedMinutes ?? 0) > 0;
    const stamps: Array<[string, string, boolean, number, number, string]> = [
        ["reg", "Registered", registered, 3, -7, registered && walkIn ? "walk-in" : ""],
        ["in", "Checked in", Boolean(inAt), 4, 6, inAt ? qciTimeOf(inAt) : ""],
        ["out", "Checked out", Boolean(outAt), 2, -5, outAt ? qciTimeOf(outAt) : ""],
        ["proof", "Proof added", Boolean(att?.hasProof), 5, 8, ""],
        ["credit", "Credited", credited, 7, -6, credited ? `${qciFormatHours(att?.creditedMinutes ?? 0)} h` : ""],
    ];
    const got = stamps.filter((x) => x[2]).length;
    return (
        <section className="pass" aria-label="Your volunteer pass" data-testid="qci-pass">
            <div className="pass-top">
                <small>
                    <span>Volunteer pass</span>
                    <span>{e.joinCode || ""}</span>
                </small>
                <b>{e.title}</b>
                <span className="ln">
                    {longDate(e.eventDate)}, {t12(e.startTime)} to {t12(e.endTime)}
                </span>
                <span className="ln">{qciWhere(e)}</span>
            </div>
            <div className="pass-me">
                <b>{name}</b>
                <span>{studentId || "Student ID"}</span>
            </div>
            <div className="pass-cut" />
            <ol className="stamps">
                {stamps.map(([k, l, on, n, r, sub]) => (
                    <li key={k} className={on ? "on" : ""} data-stamp={k} style={{ ...kvars(n), ["--r" as string]: `${r}deg` } as CSSProperties}>
                        <span className="stamp">
                            <Seal>
                                <Icon name="tick" />
                            </Seal>
                        </span>
                        <span>{l}</span>
                        {sub ? <small>{sub}</small> : null}
                    </li>
                ))}
            </ol>
            <p className="pass-foot">{got === 5 ? "All five stamps collected" : `${got} of 5 stamps collected`}</p>
        </section>
    );
}

/** Everyone on the event as dots: seats while registration is open, arrivals while live, outcomes after. */
export function CrowdBlock({ stage = "open", capacity, rows }: { stage?: QciStage; registered?: number; capacity: number; rows: QciRosterRow[] }) {
    const c = qciCrowd(rows, stage);
    let big: [number, string];
    let items: Array<[string, number, string]>;
    if (stage === "open" || stage === "endorse" || stage === "draft") {
        big = [c.total, `of ${capacity} registered`];
        items = [
            ["d-open", c.total, "registered"],
            ["d-slot", Math.max(0, capacity - c.total), "spots left"],
        ];
    } else if (stage === "live") {
        big = [c.attended, `of ${c.total} checked in`];
        items = [
            ["d-onsite", c.by.onsite, "on site now"],
            ["d-left", c.by.left, "checked out"],
            ["d-reg", c.by.reg, "not arrived"],
        ];
    } else {
        const credited = c.by.verified + c.by.cleared;
        big = [
            credited,
            stage === "approved" ? "students credited" : stage === "proof" ? `ready to credit, of ${c.attended} who attended` : `verified, of ${c.attended} who attended`,
        ];
        items = (
            [
                ["d-verified", c.by.verified, "auto-verified"],
                ["d-cleared", c.by.cleared, "cleared by lead"],
                ["d-flagged", c.by.flagged, "need review"],
                ["d-noproof", c.by.noproof, stage === "proof" ? "proof pending" : "no proof"],
                ["d-noshow", c.by.noshow, "no-show"],
                ["d-rejected", c.by.rejected, "not credited"],
            ] as Array<[string, number, string]>
        ).filter((x) => x[1]);
    }
    const slots = stage === "open" ? Math.max(0, Math.min(capacity, 500) - c.total) : 0;
    const cls = (p: QciRosterRow) => (stage === "open" ? "d-open" : `d-${qciStatusOf(p, stage)}`);
    return (
        <section className="crowd" aria-label="Everyone on this event" data-testid="qci-crowd">
            <p className="big">
                <b>{big[0]}</b>
                <span>{big[1]}</span>
            </p>
            <div className="dots" aria-hidden="true">
                {rows.map((p) => (
                    <i key={p.id} className={`${cls(p)}${p.isLead ? " lead" : ""}`} />
                ))}
                {Array.from({ length: slots }, (_, i) => (
                    <i key={`s${i}`} className="d-slot" />
                ))}
            </div>
            <p className="legend">
                {items.map(([k, n, l]) => (
                    <span key={k}>
                        <i className={k} />
                        <b>{n}</b> {l}
                    </span>
                ))}
            </p>
        </section>
    );
}

const ROSTER_FILTERS = (stage: QciStage): Array<[string, string]> =>
    stage === "open"
        ? [
              ["all", "All"],
              ["marshal", "Marshals"],
          ]
        : stage === "live"
          ? [
                ["all", "All"],
                ["onsite", "On site"],
                ["left", "Checked out"],
                ["reg", "Not arrived"],
            ]
          : [
                ["all", "All"],
                ["verified", "Auto-verified"],
                ["flagged", "Needs review"],
                ["cleared", "Cleared"],
                ["noproof", stage === "proof" ? "Proof pending" : "No proof"],
                ["noshow", "No-show"],
                ["rejected", "Not credited"],
            ];

export function PersonRow({ p, stage, actions }: { p: QciRosterRow; stage: QciStage; actions?: ReactNode }) {
    const st: QciPersonStatus = qciStatusOf(p, stage);
    const tone = QCI_STATUS_META[st][1];
    const shownLabel = qciStatusLabel(st, stage);
    const flags = qciEnded(stage) && p.checkInAt ? (p.flags ?? []) : [];
    return (
        <div className="person" data-person={p.id}>
            <span className="av" style={kvars(nameTint(p.name))}>
                {p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="who">
                <b>
                    {p.name}
                    {p.isLead ? " (activity lead)" : ""}
                    {p.marshal ? " (marshal)" : ""}
                </b>
                <small>
                    {p.studentId || "Student ID"}
                    {p.department ? `, ${p.department}` : ""}
                </small>
                {p.checkInAt ? (
                    <small>
                        In {qciTimeOf(p.checkInAt)}
                        {p.checkOutAt ? `, out ${qciTimeOf(p.checkOutAt)}` : p.adjustedOutAt ? `, out ${qciTimeOf(p.adjustedOutAt)} (set by lead)` : ""}
                    </small>
                ) : null}
                {flags.map((f) => (
                    <span key={f} className="flag">
                        {f}
                    </span>
                ))}
            </div>
            <div className="side">
                {qciEnded(stage) && p.minutes && st !== "rejected" && st !== "noshow" ? (
                    <span className="hrs">{qciFormatHours(stage === "approved" ? (p.creditedMinutes ?? 0) : p.minutes)} h</span>
                ) : null}
                <span className={`pill ${stage === "open" && p.walkIn ? "draft" : tone}`}>{stage === "open" ? (p.walkIn ? "Walk-in" : "Registered") : shownLabel}</span>
                {actions}
            </div>
        </div>
    );
}

export function Roster({
    rows,
    stage = "open",
    title = "Roster",
    actions,
}: {
    rows: QciRosterRow[];
    stage?: QciStage;
    title?: string;
    actions?: (p: QciRosterRow) => ReactNode;
}) {
    const [q, setQ] = useState("");
    const [filter, setFilter] = useState("all");
    const [shown, setShown] = useState(25);
    const needle = q.trim().toLowerCase();
    const filters = ROSTER_FILTERS(stage);
    const count = (k: string) => (k === "all" ? rows.length : k === "marshal" ? rows.filter((p) => p.marshal).length : rows.filter((p) => qciStatusOf(p, stage) === k).length);
    const active = filters.some(([k]) => k === filter) ? filter : "all";
    const list = rows.filter((p) => {
        if (active === "marshal" && !p.marshal) return false;
        if (active !== "all" && active !== "marshal" && qciStatusOf(p, stage) !== active) return false;
        return !needle || p.name.toLowerCase().includes(needle) || p.studentId.toLowerCase().includes(needle);
    });
    return (
        <>
            <div className="row-between">
                <h3>{title}</h3>
                <span className="badge">{rows.length} registered</span>
            </div>
            <div className="chips">
                {filters.map(([k, l]) => (
                    <button key={k} type="button" className="tpl" aria-pressed={active === k} onClick={() => setFilter(k)}>
                        {l} {count(k)}
                    </button>
                ))}
            </div>
            <input className="in" id="rosterSearch" aria-label="Search the roster" placeholder="Search by name or student ID" value={q} onChange={(e) => setQ(e.target.value)} />
            <div id="rosterList" style={{ marginTop: 8 }}>
                {!list.length ? <p className="hint">{rows.length ? "No one matches." : "No one has registered yet."}</p> : null}
                {list.slice(0, shown).map((p) => (
                    <PersonRow key={p.id} p={p} stage={stage} actions={actions?.(p)} />
                ))}
                {list.length > shown ? (
                    <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => setShown((n) => n + 25)}>
                        Show 25 more ({list.length - shown} left)
                    </button>
                ) : null}
            </div>
        </>
    );
}

/**
 * The check-in desk QR: a link with the live code that changes every 30 seconds (fetched from the
 * server, never computed here). The phone's camera opens the link and the app records the scan.
 */
/**
 * The live code from the server: one request at a time, the next one only when the code expires
 * (or 10 s after an error), and nothing after the page closes. Never computed here.
 */
function useLiveCode(eventId: string) {
    const [live, setLive] = useState<{ code: string; until: number } | null>(null);
    const [left, setLeft] = useState(30);
    const [error, setError] = useState("");
    useEffect(() => {
        let alive = true;
        let t: number | undefined;
        const load = (delay: number) => {
            t = window.setTimeout(() => {
                qciApi.live(eventId).then(
                    (r) => {
                        if (!alive) return;
                        setLive({ code: r.code, until: Date.now() + r.secondsLeft * 1000 });
                        setError("");
                        load(Math.max(1, r.secondsLeft) * 1000 + 200);
                    },
                    (err: unknown) => {
                        if (!alive) return;
                        setError(err instanceof QciApiError ? err.message : "Could not load the live code.");
                        load(10_000);
                    },
                );
            }, delay);
        };
        load(0);
        return () => {
            alive = false;
            if (t) window.clearTimeout(t);
        };
    }, [eventId]);
    useEffect(() => {
        if (!live) return;
        const tick = () => setLeft(Math.max(0, Math.ceil((live.until - Date.now()) / 1000)));
        const timer = window.setInterval(tick, 500);
        return () => window.clearInterval(timer);
    }, [live]);
    return { live, left, error };
}

/**
 * The check-in desk QR: a link with the live code that changes every 30 seconds (fetched from the
 * server, never computed here). The phone's camera opens the link and the app records the scan.
 */
export function LiveQr({ eventId, joinCode, online, radiusMeters, extra }: { eventId: string; joinCode: string; online: boolean; radiusMeters: number; extra?: ReactNode }) {
    const { live, left, error } = useLiveCode(eventId);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://cielpk.com";
    const url = live ? qciCheckUrl(origin, joinCode, live.code) : "";
    const shown = live ? `${live.code.slice(0, 3)} ${live.code.slice(3)}` : "··· ···";
    return (
        <div className="qrwrap" data-testid="qci-live-qr">
            <div className="qr" id="liveQr" aria-hidden="true">
                {url ? <QRCode value={url} size={156} style={{ width: "100%", height: "auto" }} /> : null}
            </div>
            <div className="qrside">
                <span className="lbl">{online ? "Live session code" : "Live check-in code"}</span>
                <div className="code" id="liveCode" data-testid="qci-live-code">
                    {shown}
                </div>
                <p className="count">
                    <svg className="ring" viewBox="0 0 26 26" aria-hidden="true">
                        <circle className="bg" cx="13" cy="13" r="10" />
                        <circle className="fg" cx="13" cy="13" r="10" strokeDasharray="62.83" strokeDashoffset={(62.83 * (1 - left / 30)).toFixed(2)} />
                    </svg>
                    <span id="liveCount">New code in {left} s</span>
                </p>
                <p className="hint">
                    The code changes every 30 seconds, so a forwarded screenshot does not work.
                    {online ? "" : ` Each scan also checks GPS against the venue pin (${radiusMeters} m).`}
                    {extra}
                </p>
                {error ? <p className="note warn">{error}</p> : null}
            </div>
        </div>
    );
}

/** The exit sign (design): hold it up at the exit so nobody leaves without scanning out. */
export function ExitSignModal({ eventId, joinCode, online, hoursStop, outCloses, onClose }: { eventId: string; joinCode: string; online: boolean; hoursStop: string; outCloses: string; onClose: () => void }) {
    const { live, error } = useLiveCode(eventId);
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    const origin = typeof window !== "undefined" ? window.location.origin : "https://cielpk.com";
    const url = live ? qciCheckUrl(origin, joinCode, live.code) : "";
    return (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={(e) => e.target === e.currentTarget && onClose()} data-testid="qci-exit-sign">
            <div className="box">
                <header>
                    <h2 id="mTitle">Exit sign</h2>
                    <button type="button" className="x" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </header>
                <div className="sign">
                    <b>
                        Leaving?
                        <br />
                        {online ? "Check out first." : "Scan out first."}
                    </b>
                    <div className="qr" aria-hidden="true">
                        {url ? <QRCode value={url} size={156} style={{ width: "100%", height: "auto" }} /> : null}
                    </div>
                    <div className="code">{live ? `${live.code.slice(0, 3)} ${live.code.slice(3)}` : "··· ···"}</div>
                    <p>
                        Hours stop at {hoursStop}. Check-out closes at {outCloses}.
                    </p>
                </div>
                {error ? <p className="note warn">{error}</p> : null}
                <p className="hint" style={{ marginTop: 12 }}>
                    Hold this up at the exit or put it on a screen. The code keeps changing.
                </p>
                <div style={{ marginTop: 14 }}>
                    <button type="button" className="btn primary" onClick={onClose} autoFocus>
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}

/** "You're checked in / out": the stamp and every check the server made. */
export function ScanResultModal({ kind, at, checks, onClose }: { kind: "in" | "out"; at: string | null; checks: Array<{ ok: boolean; label: string }>; onClose: () => void }) {
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={(e) => e.target === e.currentTarget && onClose()} data-testid="qci-scan-result">
            <div className="box narrow">
                <header>
                    <h2 id="mTitle">{kind === "in" ? "You’re checked in" : "You’re checked out"}</h2>
                    <button type="button" className="x" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </header>
                <div className="bigstamp" style={kvars(kind === "in" ? 4 : 2)}>
                    <span className="seal big">
                        <i />
                        <em>
                            <Icon name="tick" />
                            <b>{qciTimeOf(at)}</b>
                        </em>
                    </span>
                </div>
                <ul className="checks">
                    {checks.map((c) => (
                        <li key={c.label}>
                            <span className={`ic ${c.ok ? "ok" : "no"}`}>{c.ok ? <Icon name="tick" /> : "!"}</span>
                            <span>{c.label}</span>
                        </li>
                    ))}
                </ul>
                <p className="hint" style={{ marginTop: 14 }}>
                    {kind === "in" ? "Scan again when you leave." : "Now add one photo and a caption as your proof."}
                </p>
                <div style={{ marginTop: 16 }}>
                    <button type="button" className="btn primary" onClick={onClose} autoFocus>
                        Done
                    </button>
                </div>
            </div>
        </div>
    );
}

export function ConfirmModal({
    title,
    children,
    confirm,
    cancel,
    busy,
    onConfirm,
    onClose,
}: {
    title: string;
    children: ReactNode;
    confirm: string;
    cancel: string;
    busy?: boolean;
    onConfirm: () => void;
    onClose: () => void;
}) {
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="box narrow">
                <header>
                    <h2 id="mTitle">{title}</h2>
                    <button type="button" className="x" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </header>
                <p style={{ fontSize: 13, color: "var(--muted)", margin: 0 }}>{children}</p>
                <div style={{ display: "flex", gap: 10, marginTop: 16 }}>
                    <button type="button" className="btn" onClick={onClose}>
                        {cancel}
                    </button>
                    <button type="button" className="btn primary" disabled={busy} onClick={onConfirm} data-testid="qci-confirm">
                        {confirm}
                    </button>
                </div>
            </div>
        </div>
    );
}

/** The event flashcard (design): KPIs, what we did, verification counts and the event evidence. */
export function Flashcard({ e, record, leadName, leadStudentId }: { e: QciEventPublic; record: QciRecord; leadName?: string; leadStudentId?: string }) {
    const k = record.kpis;
    const by = (x: string) => k.by[x] ?? 0;
    const fmt = (n: number | null) => (n == null ? "—" : n.toLocaleString("en-US"));
    return (
        <div className="fc" data-testid="qci-flashcard">
            <div className={`fc-head${e.stage === "approved" ? " sealed" : ""}`}>
                {e.stage === "approved" ? (
                    <Seal>
                        <Icon name="tick" />
                    </Seal>
                ) : null}
                <small>{activityLabel(e)}</small>
                <h3>{e.title}</h3>
                <p>
                    {longDate(e.eventDate)}, {t12(e.startTime)} to {t12(e.endTime)}
                </p>
                <p>{qciWhere(e)}</p>
            </div>
            <div className="fc-kpis">
                <div>
                    <b>{qciFormatHours(k.minutes)} h</b>
                    <span>verified person-hours</span>
                </div>
                <div>
                    <b>{k.credited}</b>
                    <span>students verified of {k.attended} attended</span>
                </div>
                <div>
                    <b>{fmt(record.peopleReached)}</b>
                    <span>people reached{record.peopleTarget != null ? ` (target ${fmt(record.peopleTarget)})` : ""}</span>
                </div>
            </div>
            <dl className="fc-body" style={{ margin: 0 }}>
                <Row k="What we did">{record.summary}</Row>
                <Row k="SDGs">{e.sdgs.length ? <SdgList list={e.sdgs} names /> : ""}</Row>
                <Row k="Host">{e.host}</Row>
                <Row k="Lead">{[leadName || e.leadName, leadStudentId].filter(Boolean).join(", ")}</Row>
                <Row k="Faculty">{e.facultyName}</Row>
                <Row k="University">{[e.university, e.department].filter(Boolean).join(", ")}</Row>
                <Row k="Verification">
                    {`${by("verified")} auto-verified, ${by("cleared")} cleared by lead, ${by("rejected")} not credited, ${by("noproof")} no proof, ${by("noshow")} no-show`}
                </Row>
            </dl>
            {record.evidence.length ? (
                <div className="fc-ev">
                    {record.evidence.map((ev) => (
                        <div key={ev.url || ev.name}>
                            {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 links of uploaded evidence */}
                            <div className="t">{ev.type.startsWith("image/") && ev.url ? <img src={ev.url} alt="" /> : ev.name.split(".").pop()?.toUpperCase()}</div>
                            {ev.caption}
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

/** A student in the faculty review: photo, times, flags, caption, hours and the reject toggle. */
export function ReviewRow({ p, busy, onToggle }: { p: QciReviewRow; busy?: boolean; onToggle?: (p: QciReviewRow) => void }) {
    const out = p.checkOutAt || p.adjustedOutAt;
    const leadRejected = p.leadDecision === "rejected";
    return (
        <div className="person top" data-review={p.id}>
            <span className="av lg" style={kvars(nameTint(p.name))}>
                {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 links of uploaded evidence */}
                {p.proofUrl ? <img src={p.proofUrl} alt="" /> : p.name.slice(0, 1).toUpperCase()}
            </span>
            <div className="who">
                <b>
                    {p.name}
                    {p.isLead ? " (activity lead)" : ""}
                </b>
                <small>{p.studentId || "Student ID"}</small>
                <small>
                    In {qciTimeOf(p.checkInAt)}, out {qciTimeOf(out)}
                    {p.adjustedOutAt && !p.checkOutAt ? " (set by lead)" : ""}
                </small>
                {(p.flags ?? []).map((f) => (
                    <span key={f} className="flag">
                        {f}
                    </span>
                ))}
                <small>{p.isLead ? "Proof: the event evidence above" : `“${p.proofCaption || ""}”`}</small>
            </div>
            <div className="side">
                {p.facultyRejected || leadRejected ? null : <span className="hrs">{qciFormatHours(p.minutes ?? 0)} h</span>}
                {p.facultyRejected ? (
                    <>
                        <span className="pill bad">Rejected by you</span>
                        {onToggle ? (
                            <button type="button" className="rm" disabled={busy} onClick={() => onToggle(p)}>
                                Undo
                            </button>
                        ) : null}
                    </>
                ) : leadRejected ? (
                    <span className="pill bad">Rejected by lead</span>
                ) : onToggle ? (
                    <button type="button" className="btn sm danger" disabled={busy} onClick={() => onToggle(p)}>
                        Reject
                    </button>
                ) : null}
            </div>
        </div>
    );
}

export function TickLi({ ok, children }: { ok: boolean; children: ReactNode }) {
    return (
        <li>
            <span className={`ic${ok ? "" : " no"}`}>{ok ? <Icon name="tick" /> : "!"}</span>
            <span>{children}</span>
        </li>
    );
}

/** SHA-256 of a file, so the same photo used by two students can be spotted (empty if unavailable). */
export async function qciFileHash(file: File): Promise<string> {
    try {
        const buf = await file.arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", buf);
        return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    } catch {
        return "";
    }
}

export function RouteModal({ onClose }: { onClose: () => void }) {
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={(e) => e.target === e.currentTarget && onClose()}>
            <div className="box narrow">
                <header>
                    <h2 id="mTitle">Which route should I use?</h2>
                    <button type="button" className="x" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </header>
                <ul className="checks">
                    <li>
                        <span className="ic num">1</span>
                        <span>
                            <b>Quick log.</b> A one-day activity already completed, alone or with a small team. The lead enters everyone.
                        </span>
                    </li>
                    <li>
                        <span className="ic num">2</span>
                        <span>
                            <b>Open event.</b> A large one-day activity set up before the day. Students register, check in and add proof themselves.
                        </span>
                    </li>
                    <li>
                        <span className="ic num">3</span>
                        <span>
                            <b>Structured project.</b> Multi-week work with a full report.
                        </span>
                    </li>
                </ul>
                <div style={{ marginTop: 16 }}>
                    <button type="button" className="btn primary" onClick={onClose} autoFocus>
                        Got it
                    </button>
                </div>
            </div>
        </div>
    );
}

/** Page shell: ribbon, back link, title, the form card and the summary aside. */
export function QciShell({
    stage,
    title,
    sub,
    backHref = QUICK_WORK_HREF,
    backLabel = "← Quick Impact Log",
    summary,
    footer,
    children,
    toast,
}: {
    stage: QciStage;
    title: string;
    sub: string;
    backHref?: string;
    backLabel?: string;
    summary?: ReactNode;
    footer?: ReactNode;
    children: ReactNode;
    toast?: string;
}) {
    const [route, setRoute] = useState(false);
    return (
        <div className={`qcio ${fraunces.variable}`} data-track={Math.min(6, QCI_TRACK_AT[stage])} data-testid="qci-open-event">
            <div className="ribbon" aria-hidden="true" />
            <div className="wrap">
                <div className="topbar">
                    <Link className="back" href={backHref}>
                        {backLabel}
                    </Link>
                    <button type="button" className="linkbtn" onClick={() => setRoute(true)}>
                        Which route should I use?
                    </button>
                </div>
                <section className="head">
                    <h1 id="pageTitle">{title || "Open event"}</h1>
                    <p id="pageSub">{sub}</p>
                </section>
                <div className={summary ? "grid" : "grid one"}>
                    <section className="card" id="formCard">
                        <div id="body">{children}</div>
                        {footer ? <footer className="f">{footer}</footer> : null}
                    </section>
                    {summary}
                </div>
                <p className="foot">CIEL PK Quick Community Impact (QCI), open event. Hours count only after faculty approval and CIEL PK final approval.</p>
            </div>
            {route ? <RouteModal onClose={() => setRoute(false)} /> : null}
            <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">
                {toast}
            </div>
        </div>
    );
}

export function useToast(): [string, (msg: string) => void] {
    const [msg, setMsg] = useState("");
    useEffect(() => {
        if (!msg) return;
        const t = window.setTimeout(() => setMsg(""), 3400);
        return () => window.clearTimeout(t);
    }, [msg]);
    return [msg, setMsg];
}

export type QciEndorseMode = "" | "return" | "reject";

/**
 * Faculty's one decision before registration opens, on the dashboard and on the no-sign-in email
 * page: endorse, ask for changes (the lead revises and sends again), or reject (final). Asking for
 * changes and rejecting each need a note for the lead.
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
    const pick = (m: QciEndorseMode) => {
        setMode(m);
        setLocalErr("");
    };
    const send = () => {
        if (!mode) return;
        if (!note.trim()) {
            setLocalErr(mode === "reject" ? "Add a short reason so the lead knows why." : "Add a short note so the lead knows what to change.");
            return;
        }
        onDecide(mode, note.trim());
    };
    const shown = localErr ? [localErr, ...errors.filter((e) => e !== localErr)] : errors;
    return (
        <div data-testid="qci-endorse-decision">
            <Errors errors={shown} />
            {mode ? (
                <>
                    <label className="l" htmlFor="uiNote">
                        {mode === "reject" ? "Reason for the lead" : "What should the lead change?"} <span className="req">*</span>
                    </label>
                    <textarea
                        className="in"
                        id="uiNote"
                        autoFocus
                        maxLength={400}
                        value={note}
                        onChange={(ev) => setNote(ev.target.value)}
                        placeholder={mode === "reject" ? "For example: this is not a university-coordinated activity." : "For example: please move it to a Saturday and add the host email."}
                    />
                    <p className="hint">
                        {mode === "reject"
                            ? "Rejecting is final: registration never opens and the lead cannot send this event again."
                            : "The event goes back to the lead as a draft. They edit it and send it to you again."}
                    </p>
                    <div className="actbar">
                        <button type="button" className={`btn${mode === "reject" ? " danger" : " primary"}`} disabled={busy} onClick={send} data-testid={mode === "reject" ? "qci-reject-confirm" : "qci-return-confirm"}>
                            {busy ? "Saving…" : mode === "reject" ? "Reject the event" : "Send back for changes"}
                        </button>
                        <button type="button" className="btn" disabled={busy} onClick={() => pick("")}>
                            Cancel
                        </button>
                    </div>
                </>
            ) : (
                <div className="actbar">
                    <button type="button" className="btn primary" disabled={busy} onClick={() => onDecide("endorse", "")} data-testid="qci-endorse">
                        {busy ? "Saving…" : "Endorse and open registration"}
                    </button>
                    <button type="button" className="btn" disabled={busy} onClick={() => pick("return")} data-testid="qci-return">
                        Ask for changes
                    </button>
                    <button type="button" className="btn danger" disabled={busy} onClick={() => pick("reject")} data-testid="qci-reject">
                        Reject
                    </button>
                </div>
            )}
        </div>
    );
}
