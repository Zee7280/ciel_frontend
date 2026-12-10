"use client";

/**
 * QCI Express V11, faculty workspace: endorse once before registration opens; after the team lead
 * submits, review the collective record, the attendance exceptions and the team lead's own hours,
 * then approve the collective event (on to CIEL PK) or return it for correction.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { QCI_SOURCE_LABEL, QCI_STAGE_LABEL, fmtMinutes, whenLine } from "@/utils/qciOpenEvent";
import { qciApi, type QciFacultyCard, type QciFacultyView, type QciParticipant } from "@/utils/qciOpenEventApi";
import {
    Card,
    EndorseDecision,
    EndorsementRequest,
    EventPills,
    Hero,
    Metric,
    Notice,
    ParticipantBadge,
    QciPage,
    ReviewModal,
    Roster,
    SummaryCard,
    Tag,
    TrailList,
    errorsOf,
    useToast,
} from "./QciOpenEventUi";

export const FACULTY_QUICK_WORK_HREF = "/dashboard/faculty/quick-work";

const onList = (p: QciParticipant) => p.state === "present" || p.state === "confirmed";

/** Why a participant is on the faculty's short list of exceptions. */
function whyListed(p: QciParticipant): string {
    if (p.state === "removed") return `Removed from attendance${p.note ? `: ${p.note}` : ""}`;
    return [...p.flags, p.source !== "auto" ? QCI_SOURCE_LABEL[p.source] : "", p.note].filter(Boolean).join("; ");
}

export function QciOpenEventFaculty({ eventId }: { eventId: string }) {
    const [view, setView] = useState<QciFacultyView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [errors, setErrors] = useState<string[]>([]);
    const [toast, setToast] = useToast();
    const [reviewing, setReviewing] = useState<QciParticipant | null>(null);
    const [checked, setChecked] = useState(false);
    const [note, setNote] = useState("");

    const load = useCallback(() => {
        setLoadError("");
        qciApi.facultyGet(eventId).then(setView, (e) => setLoadError(errorsOf(e)[0]));
    }, [eventId]);
    useEffect(() => load(), [load]);

    if (loadError) {
        return (
            <QciPage stage={null} backHref={FACULTY_QUICK_WORK_HREF} backLabel="← Faculty review">
                <Card title="This event could not be opened">
                    <p>{loadError}</p>
                    <div className="row" style={{ marginTop: 12 }}>
                        <button type="button" className="btn outline" onClick={load}>
                            Try again
                        </button>
                    </div>
                </Card>
            </QciPage>
        );
    }
    if (!view) {
        return (
            <QciPage stage={null} backHref={FACULTY_QUICK_WORK_HREF} backLabel="← Faculty review">
                <p className="muted">Loading…</p>
            </QciPage>
        );
    }

    const e = view.event;
    const run = async (fn: () => Promise<QciFacultyView>, done?: string) => {
        setBusy(true);
        setErrors([]);
        try {
            const next = await fn();
            setView(next);
            if (done) setToast(done);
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

    const head = (
        <Hero kicker="Faculty workspace" title={e.title} desc="Endorse once, check the exceptions, approve the collective event.">
            <EventPills e={e} />
        </Hero>
    );

    let body: ReactNode;
    if (e.stage === "endorse") {
        body = (
            <EndorsementRequest e={e}>
                <EndorseDecision
                    busy={busy}
                    errors={errors}
                    onDecide={(action, n) =>
                        void run(
                            () => qciApi.endorse(e.id, { action, note: n || undefined }),
                            action === "endorse" ? "Endorsed. Registration is open." : action === "return" ? "Returned to the team lead." : "Event rejected.",
                        )
                    }
                />
            </EndorsementRequest>
        );
    } else if (e.stage === "faculty") {
        const listed = view.roster.filter(onList);
        const lead = view.roster.find((p) => p.isLead);
        const exceptions = view.roster
            .filter((p) => !p.isLead && ((onList(p) && (p.flags.length > 0 || p.source !== "auto")) || p.state === "removed"))
            .sort((a, b) => Number(onList(b)) - Number(onList(a)));
        const approve = () => {
            if (!checked) return setToast("Complete the review declaration.");
            void run(() => qciApi.facultyReview(e.id, { action: "approve", confirm: true }), "Approved. The event is with CIEL PK for final approval.");
        };
        const returnIt = () => {
            if (!note.trim()) return setToast("Enter correction instructions.");
            void run(() => qciApi.facultyReview(e.id, { action: "return", note: note.trim() }), "Returned to the team lead for correction.").then((ok) => ok && setNote(""));
        };
        body = (
            <>
                {view.report?.returnNote ? <Notice tone="warn">Returned by CIEL PK: {view.report.returnNote}</Notice> : null}
                {view.report ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified={false} /> : null}
                <Card title="Attendance check" testId="qci-faculty-attendance">
                    <p>
                        Most people checked in with the event code and have automatic hours. Review the team lead’s own record and the exceptions below: anyone added by hand, flags, and hours the team lead changed.
                    </p>
                    <Metric k="Checked in with the event code">{listed.filter((p) => p.via === "code").length}</Metric>
                    <Metric k="Added by hand, no code">{listed.filter((p) => p.via === "lead" || p.via === "faculty").length}</Metric>
                    <Metric k="Hours adjusted">{listed.filter((p) => p.source !== "auto").length}</Metric>
                    <Metric k="Registered, no check-in (no hours)">{view.roster.filter((p) => p.state === "registered").length}</Metric>
                    {lead ? (
                        <div className="metric">
                            <span>Team lead · {lead.name}</span>
                            <span className="row">
                                {onList(lead) ? <b>{fmtMinutes(lead.minutes)}</b> : <ParticipantBadge p={lead} stage={e.stage} />}
                                <button type="button" className="btn outline small" onClick={() => setReviewing(lead)}>
                                    Review
                                </button>
                            </span>
                        </div>
                    ) : null}
                    <h3 style={{ marginTop: 16 }}>Exceptions ({exceptions.length})</h3>
                    <div className="tablewrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>Participant</th>
                                    <th>Hours</th>
                                    <th>Why listed</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {exceptions.slice(0, 50).map((p) => (
                                    <tr key={p.id}>
                                        <td>
                                            {p.name}
                                            <div className="muted">{p.studentId || "—"}</div>
                                        </td>
                                        <td>{onList(p) ? fmtMinutes(p.minutes) : "—"}</td>
                                        <td>{whyListed(p)}</td>
                                        <td>
                                            <button type="button" className="btn outline small" onClick={() => setReviewing(p)}>
                                                Review
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {!exceptions.length ? (
                                    <tr>
                                        <td colSpan={4} className="empty">
                                            No exceptions to review.
                                        </td>
                                    </tr>
                                ) : null}
                            </tbody>
                        </table>
                    </div>
                    {exceptions.length > 50 ? <p className="muted">Showing 50 of {exceptions.length}. Use the full list to filter the rest.</p> : null}
                    <details>
                        <summary>Full attendance list</summary>
                        <Roster rows={view.roster} stage={e.stage} canEdit bulk={false} onReview={setReviewing} />
                    </details>
                    <label className="check">
                        <input type="checkbox" checked={checked} onChange={(ev) => setChecked(ev.target.checked)} data-testid="qci-fac-confirm" />
                        <span>I reviewed the event summary, the attendance exceptions and the team lead’s own hours, and I am satisfied the list reflects the event.</span>
                    </label>
                    <div className="field">
                        <label className="lbl" htmlFor="facultyReturnNote">
                            Faculty feedback / return reason
                        </label>
                        <textarea id="facultyReturnNote" maxLength={400} value={note} onChange={(ev) => setNote(ev.target.value)} />
                    </div>
                    <div className="row">
                        <button type="button" className="btn" disabled={busy} onClick={approve} data-testid="qci-fac-approve">
                            Approve collective event
                        </button>
                        <button type="button" className="btn outline" disabled={busy} onClick={returnIt} data-testid="qci-fac-return">
                            Return for correction
                        </button>
                    </div>
                </Card>
            </>
        );
    } else if (e.stage === "approved" && view.report) {
        body = (
            <>
                <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified />
                <Card title="Review status">
                    <Notice tone="good">This event is finalized. Approved participation and hours are available.</Notice>
                </Card>
            </>
        );
    } else {
        const status =
            e.stage === "draft"
                ? "The team lead is editing this event. It comes back to you when they send it again."
                : e.stage === "rejected"
                  ? "You did not endorse this event. Registration will not open."
                  : e.stage === "cancelled"
                    ? "The team lead cancelled this event. No hours will be credited."
                    : e.stage === "open" || e.stage === "live" || e.stage === "proof"
                      ? "No faculty review is pending at this stage. You review the event once the team lead submits the event summary."
                      : "No faculty review is pending at this stage.";
        body = (
            <>
                <Card title="Review status">
                    <p>
                        <b>{QCI_STAGE_LABEL[e.stage]}.</b> {status}
                    </p>
                    {(e.stage === "draft" || e.stage === "rejected") && view.facultyNote ? <Notice tone="warn">Your note: {view.facultyNote}</Notice> : null}
                    {view.stats && !["draft", "rejected", "endorse"].includes(e.stage) ? (
                        <>
                            <Metric k="Registered">{view.stats.registered}</Metric>
                            <Metric k="Checked in">{view.stats.checkedIn}</Metric>
                        </>
                    ) : null}
                </Card>
                {view.report && (e.stage === "ciel" || e.stage === "host") ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified={false} /> : null}
            </>
        );
    }

    const editable = e.stage === "faculty";
    return (
        <QciPage stage={e.stage} toast={toast} backHref={FACULTY_QUICK_WORK_HREF} backLabel="← Faculty review">
            {head}
            {body}
            <TrailList trail={view.trail ?? []} />
            {reviewing ? (
                <ReviewModal
                    key={reviewing.id}
                    p={reviewing}
                    stage={e.stage}
                    actor={editable ? "faculty" : null}
                    standard={e.standardMinutes}
                    cap={e.scheduledMinutes ?? e.standardMinutes}
                    busy={busy}
                    onClose={() => setReviewing(null)}
                    onAction={(action, minutes, reason) =>
                        void run(() => qciApi.facultyParticipant(e.id, reviewing.id, { action, minutes, reason }), "Saved. The participant has been told.").then((ok) => {
                            if (!ok) return;
                            setChecked(false);
                            setReviewing(null);
                        })
                    }
                />
            ) : null}
        </QciPage>
    );
}

/** Open events that name this faculty member; the ones waiting on them first. */
export function QciOpenEventFacultyList() {
    const [rows, setRows] = useState<QciFacultyCard[] | null>(null);
    useEffect(() => {
        let alive = true;
        qciApi.facultyList().then(
            (r) => alive && setRows(r),
            () => alive && setRows([]),
        );
        return () => {
            alive = false;
        };
    }, []);
    if (!rows || !rows.length) return null;
    const needs = (r: QciFacultyCard) => r.stage === "endorse" || r.stage === "faculty";
    const sorted = [...rows].sort((a, b) => Number(needs(b)) - Number(needs(a)));
    const waiting = rows.filter(needs).length;
    return (
        <div className="qcx" style={{ background: "transparent", minHeight: 0, marginBottom: 24 }}>
            <section className="card" data-testid="qci-faculty-open-events">
                <div className="row between">
                    <div>
                        <span className="eyebrow">QCI Express</span>
                        <h2>Open events</h2>
                    </div>
                    {waiting ? <Tag tone="warn">{waiting} need your action</Tag> : null}
                </div>
                <div className="eventlist" style={{ marginTop: 12 }}>
                    {sorted.map((r) => (
                        <Link key={r.id} className="eventrow" href={`${FACULTY_QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}`}>
                            <div style={{ minWidth: 0 }}>
                                <b>{r.title || "Untitled event"}</b>
                                <div className="muted">
                                    {[r.leadName ? `Led by ${r.leadName}` : "", r.department, whenLine(r)].filter(Boolean).join(" · ")}
                                </div>
                                <div className="muted mini">
                                    {r.registered} of {r.capacity} registered
                                </div>
                            </div>
                            <div className="row" style={{ justifyContent: "flex-end" }}>
                                {needs(r) ? <Tag tone="warn">Needs your action</Tag> : null}
                                <Tag>{QCI_STAGE_LABEL[r.stage]}</Tag>
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    );
}
