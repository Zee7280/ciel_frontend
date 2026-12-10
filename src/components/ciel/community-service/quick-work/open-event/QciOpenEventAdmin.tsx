"use client";

/**
 * QCI Express V11, CIEL PK quality assurance: every sent event, read-only until faculty approve the
 * collective record; then the final verification (external partner outcome, declaration) that
 * releases recognition and credits the hours. Approved records export as a register and a JSON record.
 */
import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { QCI_SOURCE_LABEL, QCI_STAGE_LABEL, QCI_VIA_LABEL, fmtMinutes, pktTime, toCsv, whenLine, type QciStage } from "@/utils/qciOpenEvent";
import { qciApi, type QciAdminCard, type QciAdminView, type QciParticipant } from "@/utils/qciOpenEventApi";
import {
    Card,
    EventPills,
    Hero,
    Metric,
    Notice,
    QciPage,
    ReviewModal,
    Roster,
    SummaryCard,
    Tag,
    TrailList,
    downloadFile,
    errorsOf,
    useToast,
} from "./QciOpenEventUi";

export const ADMIN_QUICK_WORK_HREF = "/dashboard/admin/quick-work";

const onList = (p: QciParticipant) => p.state === "present" || p.state === "confirmed";
const cielStage = (s: QciStage) => s === "ciel" || s === "host";

const STATUS_TEXT: Record<string, string> = {
    registered: "no check-in",
    present: "checked in",
    confirmed: "confirmed",
    withdrawn: "left before the event",
    removed: "removed",
};

function registerCsv(view: QciAdminView): string {
    const rows: unknown[][] = [
        ["Student ID", "Name", "Department", "Registered (PKT)", "Attendance check", "Hours source", "Verified minutes", "Credited minutes", "Status", "Note"],
        ...view.roster.map((p) => [
            p.studentId,
            p.name,
            p.department,
            pktTime(p.registeredAt),
            onList(p) ? QCI_VIA_LABEL[p.via] || "" : "",
            onList(p) ? QCI_SOURCE_LABEL[p.source] || "" : "",
            p.verifiedMinutes ?? 0,
            p.creditedMinutes ?? 0,
            STATUS_TEXT[p.state] ?? p.state,
            [p.note, p.creditNote].filter(Boolean).join(" — "),
        ]),
    ];
    return toCsv(rows);
}

const fileBase = (v: QciAdminView) => (v.event.title || "qci-event").replace(/[^\w-]+/g, "-").slice(0, 40);

export function QciOpenEventAdmin({ eventId }: { eventId: string }) {
    const [view, setView] = useState<QciAdminView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [toast, setToast] = useToast();
    const [reviewing, setReviewing] = useState<QciParticipant | null>(null);
    const [checked, setChecked] = useState(false);
    const [note, setNote] = useState("");
    const [decision, setDecision] = useState("");
    const [basis, setBasis] = useState("");

    const load = useCallback(() => {
        setLoadError("");
        qciApi.adminGet(eventId).then(
            (v) => {
                setView(v);
                setDecision(v.partner?.decision ?? "");
                setBasis(v.partner?.basis ?? "");
            },
            (e) => setLoadError(errorsOf(e)[0]),
        );
    }, [eventId]);
    useEffect(() => load(), [load]);

    if (loadError) {
        return (
            <QciPage stage={null} backHref={ADMIN_QUICK_WORK_HREF} backLabel="← Quick Community Impact">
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
            <QciPage stage={null} backHref={ADMIN_QUICK_WORK_HREF} backLabel="← Quick Community Impact">
                <p className="muted">Loading…</p>
            </QciPage>
        );
    }

    const e = view.event;
    const run = async (fn: () => Promise<QciAdminView>, done: string) => {
        setBusy(true);
        try {
            const next = await fn();
            setView(next);
            setToast(done);
            return true;
        } catch (err) {
            setToast(errorsOf(err)[0]);
            return false;
        } finally {
            setBusy(false);
        }
    };

    const approve = () => {
        if (!checked) return setToast("Faculty and final review declarations are required.");
        if ((e.partnerRequired && (!decision || !basis.trim())) || (decision && !basis.trim())) {
            return setToast("Document the external verification outcome and its source.");
        }
        void run(
            () => qciApi.adminDecide(e.id, { action: "approve", confirm: true, partnerDecision: decision, partnerBasis: basis.trim() }),
            "Final approval recorded. Recognition released.",
        );
    };
    const returnIt = () => {
        if (!note.trim()) return setToast("Enter correction instructions.");
        void run(() => qciApi.adminDecide(e.id, { action: "return", note: note.trim() }), "Returned to faculty.").then((ok) => ok && setNote(""));
    };

    const head = (
        <Hero kicker="CIEL PK quality assurance" title={e.title} desc="Verify the collective record and release recognition only after approval.">
            <EventPills e={e} />
        </Hero>
    );
    const opened = !["draft", "endorse", "rejected"].includes(e.stage);

    let body: ReactNode;
    if (cielStage(e.stage)) {
        const listed = view.roster.filter(onList);
        body = (
            <>
                {view.report ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified={false} /> : null}
                <Card title="Final verification" testId="qci-ciel-final">
                    <p>
                        Faculty approval recorded. Review the aggregate record, the exceptions and the event photos. Attendance rests on the event-day code, with hand-added records explained by the team lead and seen by faculty.
                    </p>
                    {e.host ? (
                        <>
                            <Notice>
                                Partner: {e.host} · {e.partnerRequired ? "Required confirmation" : "Optional acknowledgement"}
                                {e.hostContact || e.hostReach ? ` · ${[e.hostContact, e.hostReach].filter(Boolean).join(" · ")}` : ""}
                                {view.partner.hostConfirmedAt ? ` · confirmed by the host ${pktTime(view.partner.hostConfirmedAt)} PKT` : ""}
                            </Notice>
                            <div className="field">
                                <label className="lbl" htmlFor="partnerDecision">
                                    External verification result
                                </label>
                                <select id="partnerDecision" value={decision} onChange={(ev) => setDecision(ev.target.value)}>
                                    <option value="">Pending / not required</option>
                                    <option value="confirmed">Partner confirmed</option>
                                    <option value="alternative">Alternative documentary verification accepted</option>
                                </select>
                            </div>
                            <div className="field">
                                <label className="lbl" htmlFor="partnerBasis">
                                    Verification source / explanation
                                </label>
                                <textarea id="partnerBasis" maxLength={400} value={basis} onChange={(ev) => setBasis(ev.target.value)} />
                            </div>
                        </>
                    ) : null}
                    <details>
                        <summary>Review participant records</summary>
                        {listed.slice(0, 100).map((p) => (
                            <p key={p.id} className="mini">
                                {p.name} · {fmtMinutes(p.verifiedMinutes ?? p.minutes)} · {QCI_VIA_LABEL[p.via] || ""}
                                {p.source !== "auto" ? ` · ${QCI_SOURCE_LABEL[p.source]}` : ""}
                                {p.note ? ` — ${p.note}` : ""}
                                {p.flags.length ? ` · ${p.flags.join("; ")}` : ""}
                            </p>
                        ))}
                        {listed.length > 100 ? <p className="muted">Showing 100 of {listed.length}. The complete register is in the export after approval.</p> : null}
                        {!listed.length ? <p className="muted">Nobody is on the attendance list.</p> : null}
                    </details>
                    <details>
                        <summary>Full attendance list</summary>
                        <Roster rows={view.roster} stage={e.stage} canEdit={false} bulk={false} onReview={setReviewing} />
                    </details>
                    <label className="check">
                        <input type="checkbox" checked={checked} onChange={(ev) => setChecked(ev.target.checked)} data-testid="qci-ciel-confirm" />
                        <span>I confirm that the review is complete, evidence and approval history are sufficient, and any external verification requirement is resolved.</span>
                    </label>
                    <div className="field">
                        <label className="lbl" htmlFor="cielReturnNote">
                            Return reason (if required)
                        </label>
                        <textarea id="cielReturnNote" maxLength={400} value={note} onChange={(ev) => setNote(ev.target.value)} />
                    </div>
                    <div className="row">
                        <button type="button" className="btn" disabled={busy} onClick={approve} data-testid="qci-ciel-approve">
                            Final approval and release recognition
                        </button>
                        <button type="button" className="btn outline" disabled={busy} onClick={returnIt} data-testid="qci-ciel-return">
                            Return to faculty
                        </button>
                    </div>
                </Card>
            </>
        );
    } else if (e.stage === "approved") {
        body = (
            <>
                {view.report ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified /> : null}
                <Card title="Finalized" testId="qci-ciel-finalized">
                    <Notice tone="good">Approved record is locked.</Notice>
                    {view.partner.decision ? (
                        <Metric k="External verification">
                            {view.partner.decision === "confirmed" ? "Partner confirmed" : "Alternative documentary verification accepted"}
                            {view.partner.basis ? ` — ${view.partner.basis}` : ""}
                        </Metric>
                    ) : null}
                    <Metric k="Verified participants">{view.stats.credited}</Metric>
                    <Metric k="Verified person-hours">{fmtMinutes(view.stats.minutes)}</Metric>
                    {view.quickWorkLogId ? <Metric k="Linked Quick Impact Log">{view.quickWorkLogId}</Metric> : null}
                    <div className="row no-print" style={{ marginTop: 14 }}>
                        <button type="button" className="btn outline" onClick={() => downloadFile(`${fileBase(view)}-register.csv`, registerCsv(view), "text/csv;charset=utf-8")}>
                            Download register CSV
                        </button>
                        <button type="button" className="btn outline" onClick={() => downloadFile(`${fileBase(view)}-package.json`, JSON.stringify(view, null, 2), "application/json")}>
                            Download complete JSON record
                        </button>
                        <button type="button" className="btn secondary" onClick={() => window.print()}>
                            Print event summary
                        </button>
                    </div>
                    <p className="muted">Restricted outputs. Do not publish identifiable student data or photos without permission.</p>
                </Card>
                <Card title="Participants">
                    <Roster rows={view.roster} stage={e.stage} canEdit={false} bulk={false} onReview={setReviewing} />
                </Card>
            </>
        );
    } else {
        const status =
            e.stage === "faculty"
                ? "With faculty for review. The final review opens once faculty approve the collective event."
                : e.stage === "proof"
                  ? "The team lead is wrapping up the event."
                  : e.stage === "open" || e.stage === "live"
                    ? "The event has not ended yet."
                    : e.stage === "cancelled"
                      ? "The team lead cancelled this event. No hours will be credited."
                      : e.stage === "rejected"
                        ? "Faculty did not endorse this event."
                        : "Not with CIEL PK yet.";
        body = (
            <>
                <Card title="Review queue">
                    <p>
                        <b>{QCI_STAGE_LABEL[e.stage]}.</b> {status} No final review is pending.
                    </p>
                    {view.report?.returnNote ? <Notice tone="warn">Latest return note: {view.report.returnNote}</Notice> : null}
                    {opened ? (
                        <>
                            <Metric k="Registered">{view.stats.registered}</Metric>
                            <Metric k="Checked in">{view.stats.checkedIn}</Metric>
                            <Metric k="Provisional person-hours">{fmtMinutes(view.stats.minutes)}</Metric>
                        </>
                    ) : null}
                </Card>
                {view.report && e.stage === "faculty" ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={view.stats} verified={false} /> : null}
                {opened ? (
                    <Card title="Participants">
                        <Roster rows={view.roster} stage={e.stage} canEdit={false} bulk={false} onReview={setReviewing} />
                    </Card>
                ) : null}
            </>
        );
    }

    return (
        <QciPage stage={e.stage} toast={toast} backHref={ADMIN_QUICK_WORK_HREF} backLabel="← Quick Community Impact">
            {head}
            {body}
            <TrailList trail={view.trail ?? []} />
            {reviewing ? (
                <ReviewModal
                    key={reviewing.id}
                    p={reviewing}
                    stage={e.stage}
                    actor={null}
                    standard={e.standardMinutes}
                    cap={e.scheduledMinutes ?? e.standardMinutes}
                    busy={busy}
                    onClose={() => setReviewing(null)}
                    onAction={() => undefined}
                />
            ) : null}
        </QciPage>
    );
}

/** Every open event sent to faculty; the ones waiting on CIEL PK first. */
export function QciOpenEventAdminList() {
    const [rows, setRows] = useState<QciAdminCard[] | null>(null);
    useEffect(() => {
        let alive = true;
        qciApi.adminList().then(
            (r) => alive && setRows(r),
            () => alive && setRows([]),
        );
        return () => {
            alive = false;
        };
    }, []);
    if (!rows || !rows.length) return null;
    const sorted = [...rows].sort((a, b) => Number(cielStage(b.stage)) - Number(cielStage(a.stage)));
    const toApprove = rows.filter((r) => cielStage(r.stage)).length;
    const live = rows.filter((r) => r.stage === "live").length;
    return (
        <div className="qcx" style={{ background: "transparent", minHeight: 0 }}>
            <section className="card" data-testid="qci-admin-open-events">
                <div className="row between">
                    <div>
                        <span className="eyebrow">QCI Express</span>
                        <h2>Open events</h2>
                        <p className="muted">Events students register for with one tap and check in to with the event code. Read-only until faculty approve the collective record.</p>
                    </div>
                    <div className="row">
                        {toApprove ? <Tag tone="warn">{toApprove} to approve</Tag> : null}
                        {live ? <Tag>{live} live now</Tag> : null}
                    </div>
                </div>
                <div className="eventlist" style={{ marginTop: 12 }}>
                    {sorted.map((r) => (
                        <Link key={r.id} className="eventrow" href={`${ADMIN_QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}`}>
                            <div style={{ minWidth: 0 }}>
                                <b>{r.title || "Untitled event"}</b>
                                <div className="muted">
                                    {[r.leadName ? `Led by ${r.leadName}` : "", r.facultyName ? `Faculty ${r.facultyName}` : "", r.university, whenLine(r)].filter(Boolean).join(" · ")}
                                </div>
                                <div className="muted mini">
                                    {r.registered} of {r.capacity} registered
                                    {r.checkedIn ? ` · ${r.checkedIn} checked in` : ""}
                                </div>
                            </div>
                            <div className="row" style={{ justifyContent: "flex-end" }}>
                                {cielStage(r.stage) ? <Tag tone="warn">Final approval</Tag> : null}
                                <Tag>{QCI_STAGE_LABEL[r.stage]}</Tag>
                            </div>
                        </Link>
                    ))}
                </div>
            </section>
        </div>
    );
}
