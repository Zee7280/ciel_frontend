"use client";

/**
 * Shared pieces of the QCI open event screens (CIEL_PK_QCI_Open_Event_v4): page shell, stage hero
 * with the seven-stop trail, fields, summary, event card, volunteer pass, crowd and roster. Markup and
 * class names follow the design; every rule is scoped to `.qcio` in qci-open-event.css.
 */
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { fraunces } from "@/app/fonts/fraunces";
import {
    QCI_ROMAN,
    QCI_SDG_NAMES,
    QCI_STAGE_LABEL,
    QCI_STAGE_PILL,
    QCI_TRACK,
    QCI_TRACK_AT,
    activityLabel,
    longDate,
    nameTint,
    sdgStyle,
    t12,
    type QciIconName,
    type QciStage,
} from "@/utils/qciOpenEvent";
import type { QciEventPublic, QciRosterRow } from "@/utils/qciOpenEventApi";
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

export type QciRole = "lead" | "faculty" | "student";
const ROLE_LABEL: Record<QciRole, string> = { lead: "Team lead", faculty: "Faculty", student: "Student" };
const ROLE_ICON: Record<QciRole, QciIconName> = { lead: "star", faculty: "cap", student: "user" };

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

export function Errors({ errors }: { errors: string[] }) {
    if (!errors.length) return null;
    return (
        <div className="errors" role="alert" id="errBox">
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

function Row({ k, children }: { k: string; children: ReactNode }) {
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
};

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
            </div>
            <p className="hint" style={{ marginTop: 16 }}>
                Hours count only after faculty approval and CIEL PK final approval.
            </p>
        </aside>
    );
}

export function EventFacts({ e, leadName }: { e: QciEventPublic; leadName?: string }) {
    return (
        <dl className="fc-body" style={{ margin: 0 }}>
            <Row k="Led by">{[leadName, e.department].filter(Boolean).join(", ")}</Row>
            <Row k="Faculty">{e.facultyName}</Row>
            {e.host.trim() ? <Row k="Host">{e.host}</Row> : null}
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
                <p>{e.online ? "Online event" : e.location}</p>
            </div>
            <EventFacts e={e} leadName={leadName} />
        </div>
    );
}

/** The five-stamp volunteer pass. Phase 1 stamps "Registered"; the rest light up in later phases. */
export function PassCard({ e, name, studentId, registered, walkIn }: { e: QciEventPublic; name: string; studentId: string; registered: boolean; walkIn?: boolean }) {
    const stamps: Array<[string, string, boolean, number, number, string]> = [
        ["reg", "Registered", registered, 3, -7, registered && walkIn ? "walk-in" : ""],
        ["in", "Checked in", false, 4, 6, ""],
        ["out", "Checked out", false, 2, -5, ""],
        ["proof", "Proof added", false, 5, 8, ""],
        ["credit", "Credited", false, 7, -6, ""],
    ];
    const got = stamps.filter((x) => x[2]).length;
    return (
        <section className="pass" aria-label="Your volunteer pass">
            <div className="pass-top">
                <small>
                    <span>Volunteer pass</span>
                    <span>{e.joinCode || ""}</span>
                </small>
                <b>{e.title}</b>
                <span className="ln">
                    {longDate(e.eventDate)}, {t12(e.startTime)} to {t12(e.endTime)}
                </span>
                <span className="ln">{e.online ? "Online event" : e.location}</span>
            </div>
            <div className="pass-me">
                <b>{name}</b>
                <span>{studentId || "Student ID"}</span>
            </div>
            <div className="pass-cut" />
            <ol className="stamps">
                {stamps.map(([k, l, on, n, r, sub]) => (
                    <li key={k} className={on ? "on" : ""} style={{ ...kvars(n), ["--r" as string]: `${r}deg` } as CSSProperties}>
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

/** Registered vs spots left, one dot per seat (registration stage). */
export function CrowdBlock({ registered, capacity, rows }: { registered: number; capacity: number; rows: QciRosterRow[] }) {
    const slots = Math.max(0, Math.min(capacity, 500) - registered);
    return (
        <section className="crowd" aria-label="Everyone on this event">
            <p className="big">
                <b>{registered}</b>
                <span>of {capacity} registered</span>
            </p>
            <div className="dots" aria-hidden="true">
                {rows.map((p) => (
                    <i key={p.id} className={`d-open${p.isLead ? " lead" : ""}`} />
                ))}
                {Array.from({ length: slots }, (_, i) => (
                    <i key={`s${i}`} className="d-slot" />
                ))}
            </div>
            <p className="legend">
                <span>
                    <i className="d-open" />
                    <b>{registered}</b> registered
                </span>
                <span>
                    <i className="d-slot" />
                    <b>{Math.max(0, capacity - registered)}</b> spots left
                </span>
            </p>
        </section>
    );
}

export function Roster({ rows }: { rows: QciRosterRow[] }) {
    const [q, setQ] = useState("");
    const [shown, setShown] = useState(25);
    const needle = q.trim().toLowerCase();
    const list = rows.filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.studentId.toLowerCase().includes(needle));
    return (
        <>
            <div className="row-between">
                <h3>Roster</h3>
                <span className="badge">{rows.length} registered</span>
            </div>
            <input className="in" id="rosterSearch" aria-label="Search the roster" placeholder="Search by name or student ID" value={q} onChange={(e) => setQ(e.target.value)} />
            <div id="rosterList" style={{ marginTop: 8 }}>
                {!list.length ? <p className="hint">{rows.length ? "No one matches." : "No one has registered yet."}</p> : null}
                {list.slice(0, shown).map((p) => (
                    <div key={p.id} className="person">
                        <span className="av" style={kvars(nameTint(p.name))}>
                            {p.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="who">
                            <b>
                                {p.name}
                                {p.isLead ? " (activity lead)" : ""}
                            </b>
                            <small>
                                {p.studentId || "Student ID"}, {p.department}
                            </small>
                        </div>
                        <div className="side">
                            <span className="pill draft">{p.walkIn ? "Walk-in" : "Registered"}</span>
                        </div>
                    </div>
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
