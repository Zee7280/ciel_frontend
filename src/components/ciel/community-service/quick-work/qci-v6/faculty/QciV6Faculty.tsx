"use client";

/**
 * QCI Open Event v6, faculty: approve the event before registration opens (prototype endorseView),
 * watch it while it runs, then review the record after the lead submits it (renderFacultyReview).
 * The same screens serve the signed-in dashboard (`?qci=<id>`) and the email link (`/qci/approve/<token>`);
 * the caller supplies the handlers.
 */
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Card, Notice, QciPage, Tag, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { ApprovalChain, OrgBlock, SdgDetail, StagePill, longDate } from "../shared/QciV6Shared";
import { qciV6FacultyApi } from "@/utils/qciV6Api";
import type { QciV6DeskBase, QciV6FacultyCard, QciV6FacultyView, QciV6RosterRow } from "@/utils/qciV6Types";
import { EventCard, Flashcard, HistoryTrail, MarkerTable, NoteBox, ReviewRow, RosterTable, ScreenHead, Section, Totals } from "./QciV6ReviewParts";
import { afterText, approvalSteps, creditSteps, namesLine, reviewLists } from "./qciV6Review";

export const FACULTY_QW_HREF = "/dashboard/faculty/quick-work";

export type LeadDecision = "" | "accepted" | "rejected";
type Decision = "approve" | "return";

/** What a faculty screen can do; the dashboard saves each tap, the email link sends them with the decision. */
export type FacultyHandlers = {
    busy: boolean;
    errors: string[];
    toast: (msg: string) => void;
    leadDecision: LeadDecision;
    isRejected: (r: QciV6RosterRow) => boolean;
    canUndoReject: (r: QciV6RosterRow) => boolean;
    onLead: (d: LeadDecision) => void;
    onReject: (r: QciV6RosterRow, reject: boolean) => void;
    onEndorse: (decision: Decision, note: string) => Promise<boolean>;
    onReview: (decision: Decision, note: string) => Promise<boolean>;
};

/** "9:30 AM" from "09:30". */
export function t12(hhmm: string): string {
    const m = /^(\d{1,2}):(\d{2})/.exec(hhmm || "");
    if (!m) return hhmm || "";
    const h = +m[1];
    return `${((h + 11) % 12) + 1}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}

function Errors({ list }: { list: string[] }) {
    if (!list.length) return null;
    return (
        <Notice tone="bad">
            <span role="alert">{list.join(" ")}</span>
        </Notice>
    );
}

/** Approve the event, or send it back with a note (faculty, or CIEL PK after 96 hours). */
export function EndorseView({
    view,
    by,
    kicker,
    busy,
    errors,
    toast,
    onDecide,
}: {
    view: QciV6DeskBase;
    by: "faculty" | "ciel";
    kicker: string;
    busy: boolean;
    errors: string[];
    toast: (msg: string) => void;
    onDecide: (decision: Decision, note: string) => Promise<boolean>;
}) {
    const [note, setNote] = useState("");
    const [local, setLocal] = useState("");
    const e = view.event;
    const decide = async (d: Decision) => {
        if (d === "return" && !note.trim()) {
            const m = "Add a short note so the lead knows what to change.";
            setLocal(m);
            toast(m);
            return;
        }
        setLocal("");
        if (await onDecide(d, note.trim())) setNote("");
    };
    return (
        <>
            <ScreenHead
                info={view}
                kicker={kicker}
                title="Approve this event?"
                intro={
                    by === "ciel"
                        ? "The faculty has not answered in 96 hours, so CIEL PK can approve instead."
                        : "One decision before registration opens, so students never sign up for an event you would not approve."
                }
            />
            <Card>
                <ApprovalChain steps={approvalSteps(view)} />
            </Card>
            <EventCard e={e} w={view.window} orgs={view.orgs} />
            <Card title="SDG link" testId="qv6-sdg-link">
                <p className="muted" style={{ marginBottom: 10 }}>
                    Chosen by the lead. The analyser’s reading is shown for comparison; you decide.
                </p>
                <SdgDetail sdgs={e.sdgs} why={e.sdgWhy} analysis={e.sdgAnalysis} check />
                <NoteBox id="qv6EndorseNote" label="Note to the lead" hint="(needed only if you send it back)" value={note} onChange={setNote} />
                <Errors list={local ? [local] : errors} />
                <div className="qv6r-actbar">
                    <button type="button" className="btn" disabled={busy} onClick={() => void decide("approve")} data-testid="qv6-endorse-approve">
                        Approve and open registration
                    </button>
                    <button type="button" className="btn outline" disabled={busy} onClick={() => void decide("return")} data-testid="qv6-endorse-return">
                        Send back to lead
                    </button>
                </div>
            </Card>
        </>
    );
}

/** Registration is open or the event is running: nothing to do until the report (prototype "Event approved"). */
export function ApprovedView({ view, kicker, title, intro, orgActions }: { view: QciV6DeskBase; kicker: string; title: string; intro: string; orgActions?: Parameters<typeof OrgBlock>[0]["actions"] }) {
    return (
        <>
            <ScreenHead info={view} kicker={kicker} title={title} intro={intro} />
            {view.orgs.length ? (
                <Card title="Partner confirmation">
                    <OrgBlock orgs={view.orgs} afterApproval={view.stage === "approved"} actions={orgActions} />
                </Card>
            ) : null}
            <Totals v={view} />
            <EventCard e={view.event} w={view.window} orgs={view.orgs} asked />
        </>
    );
}

/** After the faculty review: the credit chain, the record and the participants (prototype renderAfter). */
export function AfterView({ view, kicker, orgActions, children }: { view: QciV6DeskBase; kicker: string; orgActions?: Parameters<typeof OrgBlock>[0]["actions"]; children?: ReactNode }) {
    const t = afterText(view);
    return (
        <>
            <ScreenHead info={view} kicker={kicker} title={t.title} intro={t.intro} />
            {children}
            <Card>
                <ApprovalChain steps={creditSteps(view)} />
                {view.orgs.length ? <OrgBlock orgs={view.orgs} afterApproval={view.stage === "approved"} actions={orgActions} /> : null}
                <Flashcard v={view} />
            </Card>
            <Card>
                <Totals v={view} />
                <RosterTable rows={view.roster} own={view.event.timeMode === "own"} />
                <HistoryTrail lines={view.history} />
            </Card>
        </>
    );
}

/** The faculty's review of the submitted record. */
function FacultyReview({ view, h, kicker }: { view: QciV6FacultyView; h: FacultyHandlers; kicker: string }) {
    const { lead, exceptions, sample, autoVerified } = reviewLists(view);
    const own = view.event.timeMode === "own";
    const [note, setNote] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [shown, setShown] = useState(10);
    const [local, setLocal] = useState("");
    const needLead = view.leadNeedsDecision;
    const fail = (m: string) => {
        setLocal(m);
        h.toast(m);
    };
    const approve = async () => {
        if (needLead && !h.leadDecision) return fail("Accept or reject the lead’s attendance first.");
        if (!confirm) return fail("Tick the box to confirm your review.");
        setLocal("");
        await h.onReview("approve", note.trim());
    };
    const sendBack = async () => {
        if (!note.trim()) return fail("Add a short note so the lead knows what to fix.");
        setLocal("");
        if (await h.onReview("return", note.trim())) setNote("");
    };
    const studentActions = (r: QciV6RosterRow): ReactNode => {
        if (h.isRejected(r))
            return (
                <>
                    <Tag tone="bad">Rejected by you</Tag>
                    {h.canUndoReject(r) ? (
                        <button type="button" className="qv6r-link" disabled={h.busy} onClick={() => h.onReject(r, false)}>
                            Undo
                        </button>
                    ) : null}
                </>
            );
        if (r.leadDecision === "rejected") return <Tag tone="bad">Rejected by lead</Tag>;
        if (!r.checkInAt) return null;
        return (
            <button type="button" className="btn danger small" disabled={h.busy} onClick={() => h.onReject(r, true)} data-testid="qv6-reject">
                Reject
            </button>
        );
    };
    const leadActions: ReactNode = !needLead ? null : h.leadDecision === "accepted" ? (
        <>
            <Tag tone="good">Accepted by you</Tag>
            <button type="button" className="qv6r-link" disabled={h.busy} onClick={() => h.onLead("")}>
                Undo
            </button>
        </>
    ) : h.leadDecision === "rejected" ? (
        <>
            <Tag tone="bad">Rejected by you</Tag>
            <button type="button" className="qv6r-link" disabled={h.busy} onClick={() => h.onLead("")}>
                Undo
            </button>
        </>
    ) : (
        <>
            <button type="button" className="btn small" disabled={h.busy} onClick={() => h.onLead("accepted")} data-testid="qv6-lead-accept">
                Accept
            </button>
            <button type="button" className="btn danger small" disabled={h.busy} onClick={() => h.onLead("rejected")} data-testid="qv6-lead-reject">
                Reject
            </button>
        </>
    );
    return (
        <>
            <ScreenHead
                info={view}
                kicker={kicker}
                title="Review the event record"
                intro="The summary, the lead’s own attendance, the exceptions with the lead’s reasons, and a random sample. Everything else was verified by the system."
            />
            {view.returnNote ? (
                <Notice tone="warn">
                    <b>Returned by {view.returnBy === "ciel" ? "CIEL PK" : view.event.facultyName || "faculty"}:</b> {view.returnNote}
                </Notice>
            ) : null}
            <Card>
                <ApprovalChain steps={creditSteps(view)} />
                <Flashcard v={view} />
            </Card>
            <Card>
                <Section title="The lead’s attendance" badge={needLead ? "Needs your decision" : undefined} testId="qv6-lead-attendance">
                    {lead ? (
                        <ReviewRow r={lead} own={own} rejected={needLead ? h.leadDecision === "rejected" : lead.facultyRejected}>
                            {leadActions}
                        </ReviewRow>
                    ) : (
                        <p className="muted">The lead is not on the list.</p>
                    )}
                    {needLead && !h.leadDecision ? <p className="muted mini">The record can be approved once you accept or reject the lead’s attendance.</p> : null}
                </Section>
                <Section title="Exceptions resolved by the lead" badge={String(exceptions.length)} badgeTone="plain" testId="qv6-exceptions">
                    {exceptions.length ? (
                        <>
                            {exceptions.slice(0, shown).map((r) => (
                                <ReviewRow key={r.id} r={r} own={own} rejected={h.isRejected(r)}>
                                    {studentActions(r)}
                                </ReviewRow>
                            ))}
                            {exceptions.length > shown ? (
                                <button type="button" className="btn outline small" style={{ marginTop: 8 }} onClick={() => setShown((n) => n + 10)}>
                                    Show more ({exceptions.length - shown} left)
                                </button>
                            ) : null}
                        </>
                    ) : (
                        <p className="muted">No exceptions on this event.</p>
                    )}
                </Section>
                <Section title="Marked present by hand">
                    <MarkerTable marks={view.manualMarks} />
                </Section>
                <Section title="Random sample of auto-verified students" badge={`${sample.length} of ${autoVerified}`} badgeTone="plain" testId="qv6-sample">
                    <p className="muted" style={{ marginBottom: 8 }}>
                        Drawn by the system, not chosen by the lead. Compare each check-in selfie with the profile. If several look wrong, send the record back.
                    </p>
                    {sample.length ? (
                        sample.map((r) => (
                            <ReviewRow key={r.id} r={r} own={own} rejected={h.isRejected(r)}>
                                {studentActions(r)}
                            </ReviewRow>
                        ))
                    ) : (
                        <p className="muted">No auto-verified students to sample.</p>
                    )}
                </Section>
                <Section title="Your decision">
                    <NoteBox id="qv6ReviewNote" label="Note to the lead" hint="(needed only if you send it back)" value={note} onChange={setNote} />
                    <label className="check">
                        <input type="checkbox" checked={confirm} onChange={(ev) => setConfirm(ev.target.checked)} data-testid="qv6-review-confirm" />
                        <span>I have reviewed the record, the lead’s attendance, the exceptions and the sample.</span>
                    </label>
                    <Errors list={local ? [local] : h.errors} />
                    <div className="qv6r-actbar">
                        <button type="button" className="btn" disabled={h.busy} onClick={() => void approve()} data-testid="qv6-review-approve">
                            Approve event record
                        </button>
                        <button type="button" className="btn outline" disabled={h.busy} onClick={() => void sendBack()} data-testid="qv6-review-return">
                            Send back to lead
                        </button>
                    </div>
                </Section>
                <HistoryTrail lines={view.history} />
            </Card>
        </>
    );
}

/** The faculty screen for the event's current stage. */
export function FacultyBody({ view, h, kicker = "Faculty" }: { view: QciV6FacultyView; h: FacultyHandlers; kicker?: string }) {
    switch (view.stage) {
        case "endorse":
            return <EndorseView view={view} by="faculty" kicker={kicker} busy={h.busy} errors={h.errors} toast={h.toast} onDecide={h.onEndorse} />;
        case "open":
        case "live":
        case "close":
            return <ApprovedView view={view} kicker={kicker} title="Event approved" intro="Nothing for you to do until the lead submits the record after the event." />;
        case "faculty":
            return <FacultyReview view={view} h={h} kicker={kicker} />;
        case "draft":
            return (
                <>
                    <ScreenHead
                        info={view}
                        kicker={kicker}
                        title={view.returnNote ? "Sent back to the lead" : "No request yet"}
                        intro={view.returnNote ? "The lead is changing the event. You are asked again when it is sent back." : "You are asked to approve the event once the team lead sends it."}
                    />
                    {view.returnNote ? (
                        <Notice tone="warn">
                            <b>Note from {view.returnBy === "ciel" ? "CIEL PK" : view.event.facultyName || "faculty"}:</b> {view.returnNote}
                        </Notice>
                    ) : null}
                    <EventCard e={view.event} w={view.window} orgs={view.orgs} />
                </>
            );
        default:
            return <AfterView view={view} kicker={kicker} />;
    }
}

/** The toast after a faculty decision, worded like the prototype. */
export function facultyDoneText(kind: "endorse" | "review", decision: Decision, next: QciV6DeskBase): string {
    if (decision === "return") return "Sent back to the lead";
    if (kind === "endorse") {
        const names = namesLine(next.orgs.map((o) => o.name));
        return `Approved. Registration is open.${names ? ` ${names} asked to confirm.` : ""}`;
    }
    return next.stage === "host" ? `Approved. ${next.timers.headcount.orgName || "The organisation"} asked to confirm the headcount.` : "Approved. Sent to CIEL PK.";
}

/** Signed-in faculty dashboard: `/dashboard/faculty/quick-work?qci=<id>`. */
export function QciV6FacultyDesk({ eventId }: { eventId: string }) {
    const [view, setView] = useState<QciV6FacultyView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [toast, setToast] = useToast();
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        let alive = true;
        qciV6FacultyApi.get(eventId).then(
            (v) => {
                if (!alive) return;
                setView(v);
                setLoadError("");
            },
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This event could not be opened."),
        );
        return () => {
            alive = false;
        };
    }, [eventId, attempt]);

    const frame = (children: ReactNode) => (
        <QciPage stage={null} backHref={FACULTY_QW_HREF} backLabel="← Faculty review" toast={toast}>
            {children}
        </QciPage>
    );
    if (loadError && !view) {
        return frame(
            <Card title="This event could not be opened">
                <p>{loadError}</p>
                <div className="row" style={{ marginTop: 12 }}>
                    <button type="button" className="btn outline" onClick={() => setAttempt((n) => n + 1)}>
                        Try again
                    </button>
                </div>
            </Card>,
        );
    }
    if (!view) return frame(<p className="muted">Loading…</p>);

    const run = async (fn: () => Promise<QciV6FacultyView>, done?: (next: QciV6FacultyView) => string) => {
        setBusy(true);
        setErrors([]);
        try {
            const next = await fn();
            setView(next);
            if (done) setToast(done(next));
            return true;
        } catch (err) {
            const list = errorsOf(err);
            setErrors(list);
            setToast(list[0]);
            return false;
        } finally {
            setBusy(false);
        }
    };
    const id = view.event.id;
    const h: FacultyHandlers = {
        busy,
        errors,
        toast: setToast,
        leadDecision: view.leadAttendance,
        isRejected: (r) => r.facultyRejected,
        canUndoReject: () => true,
        onLead: (d) => void run(() => qciV6FacultyApi.leadAttendance(id, d)),
        onReject: (r, reject) => void run(() => qciV6FacultyApi.reject(id, r.id, reject)),
        onEndorse: (decision, note) => run(() => qciV6FacultyApi.approve(id, { decision, note: note || undefined }), (n) => facultyDoneText("endorse", decision, n)),
        onReview: (decision, note) =>
            run(() => qciV6FacultyApi.review(id, { decision, note: note || undefined, confirm: decision === "approve" }), (n) => facultyDoneText("review", decision, n)),
    };
    return frame(<FacultyBody key={`${view.stage}-${view.event.id}`} view={view} h={h} />);
}

/** The faculty's v6 events on the Quick Impact review page (next to the V11 list). Hidden when there are none. */
export function QciV6FacultyList() {
    const [rows, setRows] = useState<QciV6FacultyCard[] | null>(null);
    useEffect(() => {
        let alive = true;
        qciV6FacultyApi.list().then(
            (r) => alive && setRows(r),
            () => alive && setRows([]),
        );
        return () => {
            alive = false;
        };
    }, []);
    if (!rows || !rows.length) return null;
    const sorted = [...rows].sort((a, b) => Number(b.needsAction) - Number(a.needsAction));
    const waiting = rows.filter((r) => r.needsAction).length;
    return (
        <div className="qcx qv6r-list" style={{ background: "transparent", minHeight: 0, marginBottom: 24 }}>
            <section className="card" data-testid="qv6-faculty-events">
                <div className="row between">
                    <div>
                        <span className="eyebrow">QCI Open Event</span>
                        <h2>Events to approve and review</h2>
                    </div>
                    {waiting ? <Tag tone="warn">{waiting} need your action</Tag> : null}
                </div>
                <div className="eventlist" style={{ marginTop: 12 }}>
                    {sorted.map((r) => (
                        <Link key={r.id} className="eventrow" href={`${FACULTY_QW_HREF}?qci=${encodeURIComponent(r.id)}`}>
                            <div style={{ minWidth: 0 }}>
                                <b>{r.title || "Untitled event"}</b>
                                <div className="muted">
                                    {[r.leadName ? `Led by ${r.leadName}` : "", r.department, `${longDate(r.eventDate)}, ${t12(r.startTime)} to ${t12(r.endTime)}`].filter(Boolean).join(" · ")}
                                </div>
                                <div className="muted mini">
                                    {r.registered} of {r.capacity} registered
                                    {r.checkedIn ? ` · ${r.checkedIn} checked in` : ""}
                                </div>
                            </div>
                            <div className="row">
                                {r.needsAction ? <Tag tone="warn">Needs your action</Tag> : null}
                                <StagePill info={r} />
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    );
}
