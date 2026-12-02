"use client";

/**
 * QCI open event, CIEL PK Super Admin (CIEL_PK_QCI_Open_Event_v4, "CIEL PK" view): every sent event,
 * read-only until the record reaches CIEL PK; then the audit view and the final approval, which credits
 * the hours to each verified student's Quick Impact Log. Names, IDs and attendance only.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { QCI_BLANK_FORM, QCI_STAGE_LABEL, QCI_STAGE_PILL, activityLabel, longDate, t12, winShort, qciWhere } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciAdminCard, type QciAdminView } from "@/utils/qciOpenEventApi";
import { CrowdBlock, EventCard, Flashcard, Hero, QciShell, Roster, Summary, TickLi, useToast } from "./QciOpenEventUi";
import { RecordAfter } from "./QciOpenEventClose";
import { stringsOf } from "./QciOpenEventLead";

export const ADMIN_QUICK_WORK_HREF = "/dashboard/admin/quick-work";

export function QciOpenEventAdmin({ eventId }: { eventId: string }) {
    const [view, setView] = useState<QciAdminView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [toast, setToast] = useToast();
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        let alive = true;
        qciApi.adminGet(eventId).then(
            (v) => alive && setView(v),
            (e: unknown) => alive && setLoadError(e instanceof QciApiError ? e.message : "Could not load this event."),
        );
        return () => {
            alive = false;
        };
    }, [eventId]);
    const back = { backHref: ADMIN_QUICK_WORK_HREF, backLabel: "← Quick Community Impact" };

    if (loadError || !view) {
        return (
            <QciShell stage="endorse" title="Open event" sub={loadError || "Loading…"} {...back}>
                <Hero stage="endorse" role="ciel" title={loadError ? "Event not available" : "Opening the event…"} />
                <div className="sheet">
                    <p className={loadError ? "note warn" : "hint"}>{loadError || "Loading…"}</p>
                </div>
            </QciShell>
        );
    }

    const e = view.event;
    const summary = (
        <Summary
            s={{
                stage: e.stage,
                title: e.title,
                activity: activityLabel(e),
                eventDate: e.eventDate,
                startTime: e.startTime,
                endTime: e.endTime,
                location: qciWhere(e),
                checkIn: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "in"),
                checkOut: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "out"),
                sdgs: e.sdgs,
                facultyName: e.facultyName,
                joinCode: e.joinCode,
                capacity: e.capacity,
                registered: view.registered,
                stats: view.stats,
                trail: view.trail,
            }}
        />
    );
    const sub = `${QCI_STAGE_LABEL[e.stage]} · viewing as CIEL PK`;
    const act = async (run: () => Promise<QciAdminView>, ok: string) => {
        setBusy(true);
        try {
            setView(await run());
            setToast(ok);
            window.scrollTo({ top: 0 });
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : "Could not save.");
        } finally {
            setBusy(false);
        }
    };

    /* ---------- VII · Final approval ---------- */
    if (e.stage === "ciel" && view.record && view.review) {
        const r = view.review;
        const n = r.attended || 1;
        const hostAsked = Boolean(view.host?.asked);
        return (
            <QciShell stage="ciel" title={e.title} sub={sub} summary={summary} toast={toast} {...back}>
                <Hero stage="ciel" role="ciel" title="Final approval" intro="The audit view: how each signal held up across everyone who attended." step="Step 7 of 7" />
                <div className="sheet">
                    <Flashcard e={e} record={view.record} leadStudentId={e.leadStudentId} />
                    <hr />
                    <h3>Verification signals, {r.attended} attended</h3>
                    <div className="sig" data-testid="qci-ciel-signals">
                        {r.signals.map((x) => (
                            <div className="srow2" key={x.label}>
                                <b>{x.label}</b>
                                <span>
                                    {x.count} of {r.attended}
                                </span>
                                <div className="bar">
                                    <i style={{ width: `${Math.round((x.count / n) * 100)}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                    <hr />
                    <h3>Exceptions and how they were resolved</h3>
                    {r.reasons.length ? (
                        r.reasons.map((x) => (
                            <div className="person" key={x.reason}>
                                <div className="who">
                                    <b>{x.reason}</b>
                                    <small>
                                        {x.count} {x.count === 1 ? "student" : "students"}: {x.cleared} cleared by the lead, {x.count - x.cleared} not credited or without proof
                                    </small>
                                </div>
                            </div>
                        ))
                    ) : (
                        <p className="hint">No exceptions on this event.</p>
                    )}
                    <hr />
                    <h3>Approvals so far</h3>
                    <ul className="checks">
                        <TickLi ok>{e.facultyName} endorsed the event before registration opened.</TickLi>
                        <TickLi ok>
                            {e.facultyName} approved the record after reviewing the exceptions and a random sample
                            {r.facultyRejected ? `, rejecting ${r.facultyRejected}` : ""}.
                        </TickLi>
                        <TickLi ok={hostAsked ? Boolean(view.record.hostConfirmedAt) : true}>
                            {hostAsked
                                ? `${e.host} confirmed the event through a secure link and one-time code.`
                                : e.host
                                  ? `${e.host} is named without an email, so no confirmation was requested.`
                                  : "No host organisation was named."}
                        </TickLi>
                    </ul>
                    {r.doubleClaims.length ? (
                        <div className="note warn" style={{ marginTop: 14 }} data-testid="qci-double-claims">
                            <b>
                                {r.doubleClaims.length} {r.doubleClaims.length === 1 ? "student is" : "students are"} not credited: the same time is already claimed.
                            </b>
                            <ul style={{ margin: "6px 0 0", paddingLeft: 18 }}>
                                {r.doubleClaims.map((x) => (
                                    <li key={x}>{x}</li>
                                ))}
                            </ul>
                        </div>
                    ) : null}
                    <label className="check" style={{ marginTop: 18 }}>
                        <input type="checkbox" checked={confirm} onChange={(ev) => setConfirm(ev.target.checked)} data-testid="qci-ciel-confirm" />
                        <span>Checked against CIEL PK’s rules: one day, inside the event window, no more than 9 hours per student, and no time claimed twice.</span>
                    </label>
                    <div className="actbar">
                        <button
                            type="button"
                            className="btn primary"
                            disabled={busy}
                            onClick={() => (confirm ? void act(() => qciApi.adminDecide(e.id, { action: "approve", confirm: true }), "Approved. Hours credited.") : setToast("Tick the box to confirm the rule check."))}
                            data-testid="qci-ciel-approve"
                        >
                            Give final approval
                        </button>
                        <button type="button" className="btn" disabled={busy} onClick={() => void act(() => qciApi.adminDecide(e.id, { action: "return" }), "Returned to faculty")}>
                            Return to faculty
                        </button>
                    </div>
                    <hr />
                    <CrowdBlock stage="ciel" capacity={e.capacity} rows={view.roster} />
                    <Roster rows={view.roster} stage="ciel" title="Participants" />
                </div>
            </QciShell>
        );
    }

    if (e.stage === "faculty" || e.stage === "host" || e.stage === "approved") {
        return (
            <QciShell stage={e.stage} title={e.title} sub={sub} summary={summary} toast={toast} {...back}>
                <RecordAfter
                    view={view}
                    role="ciel"
                    leadStudentId={e.leadStudentId}
                    extra={
                        e.stage === "host" ? (
                            <p className="note info" style={{ marginTop: 14 }}>
                                <b>Waiting for {e.host}.</b>{" "}
                                {view.host?.locked
                                    ? "Too many wrong codes were tried. "
                                    : view.host?.expiresAt && Date.parse(view.host.expiresAt) < Date.now()
                                      ? "The code has expired. "
                                      : ""}
                                <button type="button" className="linkbtn" disabled={busy} onClick={() => void act(() => qciApi.adminResendHost(e.id), "A new link and code were sent to the host.")}>
                                    Send the host a new link and code
                                </button>
                            </p>
                        ) : null
                    }
                />
            </QciShell>
        );
    }

    if (e.stage === "draft") {
        return (
            <QciShell stage="draft" title={e.title} sub={sub} summary={summary} {...back}>
                <Hero stage="draft" role="ciel" title="Not with CIEL PK yet" intro="CIEL PK sees the event once faculty has endorsed it, and gives the final approval at the end." />
                <div className="sheet">
                    <p className="hint">Nothing to review.</p>
                </div>
            </QciShell>
        );
    }

    if (e.stage === "endorse") {
        return (
            <QciShell stage="endorse" title={e.title} sub={sub} summary={summary} {...back}>
                <Hero stage="endorse" role="ciel" title="Waiting for faculty" intro="Read-only until the record reaches CIEL PK for final approval." />
                <div className="sheet">
                    <EventCard e={e} leadName={e.leadName} />
                </div>
            </QciShell>
        );
    }

    if (e.stage === "rejected") {
        const reason = [...(view.history ?? [])].reverse().find((h) => h.action === "rejected")?.note || "";
        return (
            <QciShell stage="rejected" title={e.title} sub={sub} summary={summary} {...back}>
                <Hero stage="rejected" role="ciel" title="Not endorsed by faculty" intro="Faculty rejected this event before registration opened. Nothing reaches CIEL PK." />
                <div className="sheet">
                    {reason ? <p className="note warn">Faculty reason: {reason}</p> : null}
                    <EventCard e={e} leadName={e.leadName} />
                </div>
            </QciShell>
        );
    }

    const inProgress = e.stage === "open" || e.stage === "live" || e.stage === "proof";
    return (
        <QciShell stage={e.stage} title={e.title} sub={sub} summary={summary} {...back}>
            <Hero
                stage={e.stage}
                role="ciel"
                title={inProgress ? "Event in progress" : QCI_STAGE_LABEL[e.stage]}
                intro={inProgress ? "Read-only until the record reaches CIEL PK for final approval." : "The final approval opens here with the faculty review."}
            />
            <div className="sheet">
                <CrowdBlock stage={e.stage} capacity={e.capacity} rows={view.roster} />
                <EventCard e={e} leadName={e.leadName} />
                <p className="hint" style={{ marginTop: 12 }}>
                    Coordinating faculty: {e.facultyName}
                    {view.facultyEmail ? ` (${view.facultyEmail})` : ""}
                    {e.host ? ` · Host: ${e.host}${view.hostEmail ? ` (${view.hostEmail})` : ""}` : ""}
                </p>
                {e.stage !== "open" ? (
                    <>
                        <hr />
                        <Roster rows={view.roster} stage={e.stage} title="Participants" />
                    </>
                ) : null}
            </div>
        </QciShell>
    );
}

/** Admin Quick Community Impact page: every open event that has been sent to faculty. */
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
    const live = rows.filter((r) => r.stage === "live").length;
    const toApprove = rows.filter((r) => r.stage === "ciel").length;
    return (
        <section className="rounded-2xl border border-slate-200 bg-white p-5" data-testid="qci-admin-open-events">
            <div className="mb-3 flex items-center justify-between gap-3">
                <div>
                    <h2 className="text-[15px] font-semibold text-slate-900">Open events</h2>
                    <p className="text-xs text-slate-500">Large one-day events students register for and check in to themselves. Read-only until the record reaches CIEL PK for final approval.</p>
                </div>
                <div className="flex gap-2">
                    {toApprove ? <span className="rounded-full bg-rose-50 px-3 py-1 text-[11px] font-bold text-rose-700">{toApprove} to approve</span> : null}
                    {live ? <span className="rounded-full bg-amber-50 px-3 py-1 text-[11px] font-bold text-amber-700">{live} live now</span> : null}
                </div>
            </div>
            <ul className="divide-y divide-slate-100">
                {rows.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                            <b className="block truncate text-sm text-slate-900">{r.title}</b>
                            <small className="text-xs text-slate-500">
                                {longDate(r.eventDate)}, {t12(r.startTime)} to {t12(r.endTime)} · {r.location} · {r.leadName ? `Led by ${r.leadName}` : ""}
                                {r.university ? `, ${r.university}` : ""} · Faculty {r.facultyName} · {r.registered} of {r.capacity} registered
                                {r.checkedIn ? `, ${r.checkedIn} checked in` : ""}
                            </small>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">{QCI_STAGE_PILL[r.stage]}</span>
                            <Link href={`${ADMIN_QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}`} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white">
                                {r.stage === "ciel" ? "Final approval" : "Open"}
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
