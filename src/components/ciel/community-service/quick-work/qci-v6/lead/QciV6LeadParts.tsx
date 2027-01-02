"use client";

/**
 * QCI Open Event v6, team lead: pieces several lead screens share (error links, the crowd numbers,
 * partner confirmation with the lead's actions, messages and reminders, the roster, the flashcard,
 * the record trail) and the photo upload helpers.
 */
import { useState, type ReactNode } from "react";
import { Card, Field, Fld, Modal, Notice, Stats, Tag, errorsOf } from "../../open-event/QciOpenEventUi";
import { EventFacts, OrgBlock, SdgDetail, activityLabel, longDate, pktTime } from "../shared/QciV6Shared";
import { QciV6Error, qciV6LeadApi, type QciV6FieldError } from "@/utils/qciV6Api";
import { SDG_NAMES } from "@/utils/qciV6Sdg";
import type { QciV6GpsDto, QciV6HistoryLine, QciV6LeadView, QciV6OrgRow, QciV6ReminderRow, QciV6RosterRow, QciV6Status } from "@/utils/qciV6Types";
import { QCI_V6_LEAD_MAX, hoursText, pktToday, plural, readPin, rosterMatch } from "./qciV6LeadRules";
import "./qci-v6-lead.css";

export type Notify = (msg: string) => void;
/** Runs a lead call, puts the new view on screen and shows `ok` (or the server's message). */
export type Act = (fn: () => Promise<QciV6LeadView>, ok?: string | ((v: QciV6LeadView) => string)) => Promise<QciV6LeadView | null>;

/* ---------------- errors as links ---------------- */

/** The server's field errors (or its plain messages, with no field). */
export function fieldErrorsOf(e: unknown): QciV6FieldError[] {
    if (e instanceof QciV6Error && e.fieldErrors.length) return e.fieldErrors;
    return errorsOf(e).map((message) => ({ field: "", message }));
}

export const errOf = (list: QciV6FieldError[], field: string) => list.find((x) => x.field === field)?.message;

/** Scroll to a field, open the section it sits in, and focus it. */
export function gotoField(field: string) {
    const el = document.getElementById(`f-${field}`) || document.getElementById(field);
    if (!el) return;
    const d = el.closest("details");
    if (d && !d.open) d.open = true;
    el.scrollIntoView({ block: "center" });
    const target = el.matches("input,textarea,select,button") ? el : el.querySelector<HTMLElement>("input,textarea,select,button");
    target?.focus({ preventScroll: true });
}

export function ErrorList({ errors }: { errors: QciV6FieldError[] }) {
    if (!errors.length) return null;
    return (
        <div className="qv6l-errors" role="alert" id="qv6-errors">
            <b>Please check the following:</b>
            <ul>
                {errors.map((x, i) => (
                    <li key={`${x.field}-${i}`}>
                        {x.field ? (
                            <button type="button" onClick={() => gotoField(x.field)}>
                                {x.message}
                            </button>
                        ) : (
                            x.message
                        )}
                    </li>
                ))}
            </ul>
        </div>
    );
}

/* ---------------- event card and numbers ---------------- */

export function EventCard({ view }: { view: QciV6LeadView }) {
    const e = view.event;
    return (
        <Card title={e.title || "Untitled event"} testId="qv6-event-card">
            <EventFacts e={{ ...e, capacity: e.capacity }} w={view.window}>
                {view.orgs.length ? (
                    <p className="mini" style={{ marginTop: 10 }}>
                        {view.orgs.map((o) => `${o.role === "host" ? "Host" : "Partner"}: ${o.name}`).join(" · ")}
                    </p>
                ) : null}
            </EventFacts>
            <div className="line" />
            <h3 style={{ marginBottom: 8 }}>SDGs</h3>
            <SdgDetail sdgs={e.sdgs} why={e.sdgWhy} />
        </Card>
    );
}

export function CrowdStats({ view }: { view: QciV6LeadView }) {
    const s = view.stats;
    const own = view.event.timeMode === "own";
    let items: Array<[ReactNode, string]>;
    if (view.stage === "open") {
        items = [
            [s.registered, `of ${s.capacity} registered`],
            [s.spotsLeft, "spots left"],
            [s.marshals, plural(s.marshals, "marshal").replace(/^\d+ /, "")],
        ];
    } else if (view.stage === "live") {
        items = [
            [s.checkedIn, `of ${s.registered} checked in`],
            [s.onsite, own ? "here now" : "checked in"],
            [s.left, own ? "checked out" : "left early"],
            [Math.max(0, s.registered - s.checkedIn), "not arrived"],
        ];
    } else {
        const rest: Array<[number, string]> = [
            [s.verified, "auto-verified"],
            [s.cleared, "cleared by lead"],
            [s.flagged, "need review"],
            [s.noout, "no check-out"],
            [s.noshow, "no-show"],
            [s.rejected, "not credited"],
        ];
        items = [[s.credited, view.stage === "approved" ? "students credited" : `verified, of ${s.checkedIn} who checked in`], ...rest.filter(([n]) => n > 0)];
    }
    return <Stats items={items} />;
}

/* ---------------- partner confirmation, with the lead's actions ---------------- */

export function LeadOrgBlock({ view, act }: { view: QciV6LeadView; act: Act }) {
    const [fix, setFix] = useState<QciV6OrgRow | null>(null);
    const [drop, setDrop] = useState<QciV6OrgRow | null>(null);
    const [change, setChange] = useState(false);
    const id = view.event.id;
    if (!view.orgs.length) return null;
    return (
        <Card title="Partner confirmation" testId="qv6-lead-orgs">
            <OrgBlock
                orgs={view.orgs}
                afterApproval={view.stage === "approved"}
                actions={(o) =>
                    o.status === "confirmed" ? null : (
                        <>
                            {o.canChangeDetails && view.can.changeDetails ? (
                                <button type="button" className="btn small" onClick={() => setChange(true)}>
                                    Change the details
                                </button>
                            ) : null}
                            {o.canCorrectContact ? (
                                <button type="button" className="btn outline small" onClick={() => setFix(o)}>
                                    Correct contact
                                </button>
                            ) : null}
                            {o.canRemove ? (
                                <button type="button" className="btn danger small" onClick={() => setDrop(o)}>
                                    Take off the event
                                </button>
                            ) : o.canRemind ? (
                                <button type="button" className="btn outline small" onClick={() => void act(() => qciV6LeadApi.remindOrg(id, o.id), `Reminder sent to ${o.contact}`)}>
                                    Remind
                                </button>
                            ) : null}
                        </>
                    )
                }
            />
            {fix ? <FixContactModal org={fix} onClose={() => setFix(null)} onSave={(b) => act(() => qciV6LeadApi.correctContact(id, fix.id, b), `Sent again to ${b.contact}`)} /> : null}
            {drop ? (
                <Modal title={`Take ${drop.name} off the event?`} onClose={() => setDrop(null)}>
                    <p className="muted">They told you they are not involved, so their name will not appear on the record. Faculty and CIEL PK are told.</p>
                    <div className="row" style={{ marginTop: 16 }}>
                        <button type="button" className="btn outline" onClick={() => setDrop(null)}>
                            Cancel
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() => {
                                const o = drop;
                                const was = view.published;
                                setDrop(null);
                                void act(() => qciV6LeadApi.removeOrg(id, o.id), (v) => (!was && v.published ? "Everything is settled. The event is published." : `${o.name} taken off`));
                            }}
                        >
                            Take them off
                        </button>
                    </div>
                </Modal>
            ) : null}
            {change ? <ChangeDetailsModal view={view} onClose={() => setChange(false)} act={act} /> : null}
        </Card>
    );
}

function FixContactModal({ org, onClose, onSave }: { org: QciV6OrgRow; onClose: () => void; onSave: (b: { contact: string; email: string }) => Promise<QciV6LeadView | null> }) {
    const [contact, setContact] = useState(org.contact);
    const [email, setEmail] = useState(org.email);
    const [err, setErr] = useState("");
    return (
        <Modal title="Correct the contact" onClose={onClose}>
            <p className="muted">{org.name}. The old link stops working and a new one is sent.</p>
            <Fld id="fixContact" label="Contact person" value={contact} onChange={setContact} max={100} />
            <Fld id="fixEmail" label="Email" type="email" value={email} onChange={setEmail} max={120} inputMode="email" error={err} />
            <div className="row" style={{ marginTop: 12 }}>
                <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                        if (!contact.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr("Enter a name and a valid email.");
                        if (await onSave({ contact: contact.trim(), email: email.trim() })) onClose();
                    }}
                >
                    Save and send again
                </button>
            </div>
        </Modal>
    );
}

function ChangeDetailsModal({ view, onClose, act }: { view: QciV6LeadView; onClose: () => void; act: Act }) {
    const e = view.event;
    const [d, setD] = useState({ eventDate: e.eventDate, startTime: e.startTime.slice(0, 5), endTime: e.endTime.slice(0, 5), location: e.location, locationPin: e.locationPin ?? "" });
    const set = (k: keyof typeof d) => (v: string) => setD((x) => ({ ...x, [k]: v }));
    return (
        <Modal title="Change the details" onClose={onClose} wide>
            <div className="eyebrow">Students and faculty are told what changed</div>
            {view.orgs
                .filter((o) => o.status === "change")
                .map((o) => (
                    <Notice tone="warn" key={o.id}>
                        <b>{o.name}:</b> {o.note}
                    </Notice>
                ))}
            <div className="qv6l-grid">
                <div className="full">
                    <Field id="edDate" label="Date">
                        <input id="edDate" type="date" min={pktToday()} value={d.eventDate} onChange={(ev) => set("eventDate")(ev.target.value)} />
                    </Field>
                </div>
                <Fld id="edStart" label="Starts" type="time" value={d.startTime} onChange={set("startTime")} />
                <Fld id="edEnd" label="Ends" type="time" value={d.endTime} onChange={set("endTime")} />
                <div className="full">
                    <Fld id="edLoc" label={e.online ? "Platform" : "Venue"} value={d.location} onChange={set("location")} max={180} />
                </div>
                {e.online ? null : (
                    <div className="full">
                        <Fld id="edPin" label="Venue pin" value={d.locationPin} onChange={set("locationPin")} hint="If the venue moved, paste its Google Maps link here. Check-in uses this pin." />
                    </div>
                )}
            </div>
            <div className="row" style={{ marginTop: 12 }}>
                <button
                    type="button"
                    className="btn"
                    onClick={async () => {
                        const ok = await act(
                            () =>
                                qciV6LeadApi.changeDetails(e.id, {
                                    eventDate: d.eventDate,
                                    startTime: d.startTime,
                                    endTime: d.endTime,
                                    location: d.location.trim(),
                                    ...(e.online ? {} : { locationPin: readPin(d.locationPin) }),
                                }),
                            "Saved. Everyone was told, and partners were asked again.",
                        );
                        if (ok) onClose();
                    }}
                >
                    Save and tell everyone
                </button>
            </div>
        </Modal>
    );
}

/* ---------------- messages and reminders ---------------- */

export function MessagesBlock({ view, act, notify }: { view: QciV6LeadView; act: Act; notify: Notify }) {
    const [text, setText] = useState("");
    const [to, setTo] = useState<"all" | "onsite" | "notin">("all");
    const live = view.stage === "live";
    const id = view.event.id;
    const on = view.reminders.filter((r) => r.on).length;
    return (
        <details className="card" data-testid="qv6-messages">
            <summary>
                Messages and reminders <span className="muted">{on} sent automatically</span>
            </summary>
            <div className="qv6l-head" style={{ marginTop: 14 }}>
                <h3>Reminders</h3>
                <Tag>{on} automatic</Tag>
            </div>
            <p className="muted" style={{ margin: "0 0 12px" }}>
                Three short ones, in the app and on WhatsApp.
            </p>
            <ol className="qv6l-rems">
                {view.reminders.map((r) => (
                    <ReminderRow key={r.key} r={r} act={act} id={id} />
                ))}
            </ol>
            <div className="line" />
            <h3>Send your own message</h3>
            <Field id="annText" label={<span className="sr">Your message</span>} count={`${text.length}/${QCI_V6_LEAD_MAX.announce}`}>
                <textarea id="annText" value={text} maxLength={QCI_V6_LEAD_MAX.announce} rows={2} placeholder="e.g. Gather at Gate 2. Bring water and a cap." onChange={(ev) => setText(ev.target.value)} />
            </Field>
            <div className="row">
                {live ? (
                    <select aria-label="Send to" value={to} onChange={(ev) => setTo(ev.target.value as typeof to)} style={{ width: "auto" }}>
                        <option value="all">Everyone registered</option>
                        <option value="onsite">Checked in now</option>
                        <option value="notin">Not checked in</option>
                    </select>
                ) : null}
                <button
                    type="button"
                    className="btn small"
                    onClick={async () => {
                        if (!text.trim()) return notify("Write a short message first.");
                        if (await act(() => qciV6LeadApi.announce(id, { text: text.trim(), to: live ? to : "all" }), "Message sent")) setText("");
                    }}
                >
                    Send message
                </button>
            </div>
        </details>
    );
}

function ReminderRow({ r, act, id }: { r: QciV6ReminderRow; act: Act; id: string }) {
    return (
        <li className={r.on ? "" : "off"}>
            <span className="rtime">{r.when}</span>
            <b>{r.title}</b>
            <p>{r.body}</p>
            <div className="qv6l-rmeta">
                <Tag tone={r.sent ? "good" : ""}>{r.sent ? "Sent" : r.on ? `Goes to ${r.audienceLabel}` : "Switched off"}</Tag>
                <label className="qv6l-rtog">
                    <input type="checkbox" checked={r.on} onChange={(ev) => void act(() => qciV6LeadApi.reminders(id, { [r.key]: ev.target.checked }))} />
                    Automatic
                </label>
                {r.canSendNow ? (
                    <button type="button" className="btn small" disabled={!r.count} onClick={() => void act(() => qciV6LeadApi.sendReminder(id, r.key), `Sent to ${plural(r.count, "student")}.`)}>
                        Send now to {r.count}
                    </button>
                ) : null}
            </div>
        </li>
    );
}

/* ---------------- roster ---------------- */

const PILL_TONE: Record<QciV6Status, "" | "good" | "warn" | "bad"> = {
    reg: "",
    onsite: "good",
    left: "",
    noshow: "",
    noout: "warn",
    verified: "good",
    flagged: "warn",
    cleared: "good",
    rejected: "bad",
};

const ENDED = ["close", "faculty", "host", "ciel", "approved"];

export function PersonRow({ r, own, ended, actions }: { r: QciV6RosterRow; own: boolean; ended: boolean; actions?: ReactNode }) {
    return (
        <div className="qv6l-person">
            <span className={`qv6l-av${r.checkInAt ? " in" : ""}`} aria-hidden="true">
                {(r.name || "?").slice(0, 1).toUpperCase()}
            </span>
            <div className="qv6l-who">
                <b>
                    {r.name}
                    {r.isLead ? " (activity lead)" : ""}
                    {r.marshal ? " (marshal)" : ""}
                </b>
                <small>
                    {r.studentId || "Student ID"}
                    {r.department ? `, ${r.department}` : ""} <span className="qv6l-enr" title="Enrollment verified with the university">✓ enrolled</span>
                </small>
                {r.checkInAt ? (
                    <small>
                        In {r.inText}
                        {r.checkInMode === "manual" && r.markedBy ? ` · marked by ${r.markedBy}` : ""}
                        {r.checkOutAt
                            ? ` · ${own ? "out" : "left early"} ${r.outText}${r.checkOutMode === "typed" ? " (typed by student)" : r.checkOutMode === "marshal" ? " (by marshal)" : ""}`
                            : ""}
                    </small>
                ) : null}
                {ended
                    ? r.flags.map((f) => (
                          <span className="qv6l-flag" key={f}>
                              {f}
                          </span>
                      ))
                    : null}
            </div>
            <div className="qv6l-side">
                {ended && r.minutes > 0 && r.status !== "rejected" ? <span className="tag">{r.minutesText}</span> : null}
                <Tag tone={PILL_TONE[r.status] ?? ""}>{r.pill || r.statusLabel}</Tag>
                {actions}
            </div>
        </div>
    );
}

type Filter = "all" | "marshal" | QciV6Status;

export function LeadRoster({ view, act, title = "Roster" }: { view: QciV6LeadView; act?: Act; title?: string }) {
    const [filter, setFilter] = useState<Filter>("all");
    const [q, setQ] = useState("");
    const [shown, setShown] = useState(25);
    const own = view.event.timeMode === "own";
    const ended = ENDED.includes(view.stage);
    const id = view.event.id;
    const filters: Array<[Filter, string]> =
        view.stage === "open"
            ? [
                  ["all", "All"],
                  ["marshal", "Marshals"],
              ]
            : view.stage === "live"
              ? [
                    ["all", "All"],
                    ["onsite", own ? "Here now" : "Checked in"],
                    ["left", own ? "Checked out" : "Left early"],
                    ["reg", "Not arrived"],
                ]
              : [
                    ["all", "All"],
                    ["verified", "Auto-verified"],
                    ["flagged", "Needs review"],
                    ["cleared", "Cleared"],
                    ...(own ? ([["noout", "No check-out"]] as Array<[Filter, string]>) : []),
                    ["noshow", "No-show"],
                    ["rejected", "Not credited"],
                ];
    const count = (k: Filter) => (k === "all" ? view.roster.length : k === "marshal" ? view.roster.filter((r) => r.marshal).length : view.roster.filter((r) => r.status === k).length);
    const active = filters.some(([k]) => k === filter) ? filter : "all";
    const rows = view.roster.filter((r) => (active === "all" ? true : active === "marshal" ? r.marshal : r.status === active) && rosterMatch(r, q));

    const actions = (r: QciV6RosterRow): ReactNode => {
        if (!act || r.isLead) return null;
        const marshal = (
            <button
                type="button"
                className="qv6l-link"
                onClick={() => void act(() => qciV6LeadApi.setMarshal(id, r.id, !r.marshal), r.marshal ? `${r.name} is no longer a marshal` : `${r.name} is now a marshal`)}
            >
                {r.marshal ? "Remove marshal" : "Make marshal"}
            </button>
        );
        if (view.stage === "open") return marshal;
        if (view.stage !== "live") return null;
        if (!r.checkInAt) return marshal;
        if (r.checkOutAt) {
            return r.checkOutMode === "marshal" ? (
                <button type="button" className="qv6l-link" onClick={() => void act(() => qciV6LeadApi.left(id, r.id, true), `${r.name} is back on the event`)}>
                    Undo
                </button>
            ) : null;
        }
        return (
            <>
                <button
                    type="button"
                    className="btn outline small"
                    onClick={() =>
                        void act(
                            () => qciV6LeadApi.left(id, r.id),
                            (v) => {
                                const row = v.roster.find((x) => x.id === r.id);
                                return `${r.name} left at ${row?.outText || "now"}. Their hours stop then.`;
                            },
                        )
                    }
                >
                    🚪 {own ? "Check out" : "Left early"}
                </button>
                {marshal}
            </>
        );
    };

    return (
        <Card testId="qv6-roster">
            <div className="qv6l-head">
                <h2 style={{ margin: 0 }}>{title}</h2>
                <Tag>{view.stats.registered} registered</Tag>
            </div>
            <div className="qv6l-chips" role="group" aria-label="Filter the roster">
                {filters.map(([k, l]) => (
                    <button
                        type="button"
                        key={k}
                        aria-pressed={active === k}
                        onClick={() => {
                            setFilter(k);
                            setShown(25);
                        }}
                    >
                        {l} {count(k)}
                    </button>
                ))}
            </div>
            <input aria-label="Search the roster" placeholder="Search by name or student ID" value={q} onChange={(ev) => setQ(ev.target.value)} />
            <div style={{ marginTop: 8 }}>
                {rows.length ? (
                    rows.slice(0, shown).map((r) => <PersonRow key={r.id} r={r} own={own} ended={ended} actions={actions(r)} />)
                ) : (
                    <p className="muted">{view.roster.length ? "No one matches." : "No one has registered yet."}</p>
                )}
                {rows.length > shown ? (
                    <button type="button" className="btn outline small" style={{ marginTop: 8 }} onClick={() => setShown((n) => n + 25)}>
                        Show 25 more ({rows.length - shown} left)
                    </button>
                ) : null}
            </div>
        </Card>
    );
}

/* ---------------- flashcard ---------------- */

export type FlashReport = {
    summary: string;
    sdgWhy: Record<string, string>;
    peopleTarget: number | null;
    peopleReached: number | null;
    visibility: string;
    evidence: Array<{ view: string; name: string; type: string; caption: string }>;
    publicPhotos: number;
};

export function Flashcard({ view, report }: { view: QciV6LeadView; report: FlashReport }) {
    const e = view.event;
    const s = view.stats;
    const own = e.timeMode === "own";
    const hc = view.orgs.find((o) => o.isHeadcountOrg);
    const rows: Array<[string, ReactNode]> = [
        ["What we did", report.summary || "—"],
        [
            "SDGs",
            e.sdgs.map((n) => (
                <div key={n} style={{ marginBottom: 4 }}>
                    <b>
                        SDG {n}: {SDG_NAMES[n - 1]}
                    </b>{" "}
                    {report.sdgWhy[String(n)] || ""}
                </div>
            )),
        ],
        ...view.orgs.map(
            (o) =>
                [
                    o.role === "host" ? "Host" : "Partner",
                    `${o.name}${o.how ? `, ${o.how.charAt(0).toLowerCase()}${o.how.slice(1)}` : ""}${hc?.id === o.id && view.headcountStatus === "confirmed" && view.headcount !== null ? ` · confirmed about ${view.headcount} students` : ""}`,
                ] as [string, ReactNode],
        ),
        ["Lead", `${e.leadName}${e.leadStudentId ? `, ${e.leadStudentId}` : ""}`],
        ["Faculty", e.facultyName || "—"],
        ["University", [e.university, e.department].filter(Boolean).join(", ") || "—"],
        ["Verification", `${s.verified} auto-verified, ${s.cleared} cleared by lead with a reason, ${s.rejected} not credited, ${own ? `${s.noout} did not check out, ` : ""}${s.noshow} no-show`],
        ["Visibility", `${report.visibility}${report.visibility === "Public with consent" ? ` · ${report.publicPhotos} students agreed to a public photo; the rest stay internal` : ""}`],
    ];
    return (
        <div className="qv6l-fc" data-testid="qv6-flashcard">
            <div className="qv6l-fchead">
                <small>{activityLabel(e)}</small>
                <h3>{e.title}</h3>
                <p>
                    {longDate(e.eventDate)}, {view.window.startText} to {view.window.endText}
                </p>
                <p>{e.location}</p>
            </div>
            <div className="qv6l-kpis">
                <div>
                    <b>{hoursText(s.minutes)} h</b>
                    <span>verified person-hours</span>
                </div>
                <div>
                    <b>{s.credited}</b>
                    <span>students verified of {s.checkedIn} who checked in</span>
                </div>
                <div>
                    <b>{report.peopleReached !== null ? report.peopleReached.toLocaleString("en-US") : "—"}</b>
                    <span>people reached{report.peopleTarget !== null ? ` (target ${report.peopleTarget.toLocaleString("en-US")})` : ""}</span>
                </div>
            </div>
            <dl>
                {rows.map(([k, v], i) => (
                    <div key={`${k}-${i}`}>
                        <dt>{k}</dt>
                        <dd>{v}</dd>
                    </div>
                ))}
            </dl>
            {report.evidence.length ? (
                <div className="qv6l-evgrid" style={{ padding: "0 18px 16px" }}>
                    {report.evidence.map((ev, i) => (
                        <div className="qv6l-ev" key={`${ev.name}-${i}`}>
                            <div className="qv6l-thumb">
                                {/^image\//.test(ev.type) && ev.view ? (
                                    // eslint-disable-next-line @next/next/no-img-element -- signed S3 link
                                    <img src={ev.view} alt="" />
                                ) : (
                                    (ev.name.split(".").pop() || "FILE").toUpperCase()
                                )}
                            </div>
                            <div className="meta">
                                <small>{ev.caption}</small>
                            </div>
                        </div>
                    ))}
                </div>
            ) : null}
        </div>
    );
}

/** The flashcard fields from the saved report (after submit). */
export function flashOfView(view: QciV6LeadView): FlashReport {
    const r = view.report;
    return {
        summary: r?.summary ?? "",
        sdgWhy: r?.sdgWhy && Object.keys(r.sdgWhy).length ? r.sdgWhy : view.event.sdgWhy,
        peopleTarget: r?.peopleTarget ?? null,
        peopleReached: r?.peopleReached ?? null,
        visibility: r?.visibility || "Faculty, University & CIEL PK only",
        evidence: (r?.evidence ?? []).map((x) => ({ view: x.view, name: x.name, type: x.type, caption: x.caption })),
        publicPhotos: r?.publicPhotos ?? 0,
    };
}

/* ---------------- record trail ---------------- */

export function HistoryTrail({ history }: { history: QciV6HistoryLine[] }) {
    if (!history.length) return null;
    const day = (iso: string) => longDate(new Date(Date.parse(iso) + 5 * 3600 * 1000).toISOString().slice(0, 10));
    return (
        <details className="card qv6l-hist" data-testid="qv6-history">
            <summary>Record trail ({history.length})</summary>
            {[...history].reverse().map((h, i) => (
                <p key={`${h.at}-${i}`}>
                    <span className="muted">
                        {day(h.at)} · {pktTime(h.at)}
                    </span>{" "}
                    · {h.who ? <b>{h.who}</b> : null} {h.text}
                    {h.note ? <span className="qv6-quote"> “{h.note}”</span> : null}
                </p>
            ))}
        </details>
    );
}

/* ---------------- photos and location ---------------- */

const PHOTO_OK = /^image\/(jpeg|png|webp)$/;

/** A phone photo as a JPEG no larger than `maxEdge` (HEIC and big pictures shrink; the server takes JPEG, PNG or WebP). */
export async function photoForUpload(file: File, maxEdge = 1600): Promise<Blob> {
    try {
        const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
        const scale = Math.min(1, maxEdge / Math.max(bmp.width, bmp.height));
        const c = document.createElement("canvas");
        c.width = Math.max(1, Math.round(bmp.width * scale));
        c.height = Math.max(1, Math.round(bmp.height * scale));
        const ctx = c.getContext("2d");
        if (!ctx) throw new Error("no canvas");
        ctx.drawImage(bmp, 0, 0, c.width, c.height);
        bmp.close?.();
        const blob = await new Promise<Blob | null>((res) => c.toBlob(res, "image/jpeg", 0.85));
        if (blob) return blob;
    } catch {
        /* fall back to the original picture below */
    }
    if (PHOTO_OK.test(file.type)) return file;
    throw new Error("Take the photo as a JPEG, PNG or WebP picture.");
}

/** PUT a file to a presigned S3 link. */
export async function putToS3(uploadUrl: string, body: Blob, contentType: string): Promise<void> {
    let res: Response;
    try {
        res = await fetch(uploadUrl, { method: "PUT", headers: { "Content-Type": contentType }, body });
    } catch {
        throw new Error("The upload did not go through. Check your connection and try again.");
    }
    if (!res.ok) throw new Error(`The upload failed (HTTP ${res.status}). Try again.`);
}

/** The phone's location, if it gives it within `ms` (never throws). */
export function getGps(ms = 6000): Promise<QciV6GpsDto | undefined> {
    return new Promise((resolve) => {
        if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(undefined);
        const t = window.setTimeout(() => resolve(undefined), ms + 500);
        navigator.geolocation.getCurrentPosition(
            (p) => {
                window.clearTimeout(t);
                resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: p.coords.accuracy });
            },
            () => {
                window.clearTimeout(t);
                resolve(undefined);
            },
            { enableHighAccuracy: true, timeout: ms, maximumAge: 30000 },
        );
    });
}
