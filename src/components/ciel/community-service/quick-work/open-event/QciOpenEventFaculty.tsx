"use client";

/**
 * QCI open event, coordinating faculty (CIEL_PK_QCI_Open_Event_v4): one decision before registration
 * opens (endorse, ask for changes, or reject, each change or rejection with a note), then one review of the event record after the event: the
 * exceptions the lead resolved and a random sample of auto-verified students.
 */
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { QCI_BLANK_FORM, QCI_STAGE_LABEL, QCI_STAGE_PILL, activityLabel, longDate, t12, winShort, qciWhere } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciEndorseAction, type QciFacultyCard, type QciFacultyView } from "@/utils/qciOpenEventApi";
import { FACULTY_QUICK_WORK_HREF, QUICK_WORK_FACULTY_PENDING_EVENT } from "@/utils/quickWorkApi";
import { CrowdBlock, EndorseDecision, Errors, EventCard, Flashcard, Hero, QciShell, ReviewRow, Summary, useToast } from "./QciOpenEventUi";
import { RecordAfter } from "./QciOpenEventClose";
import { stringsOf } from "./QciOpenEventLead";

export function QciOpenEventFaculty({ eventId }: { eventId: string }) {
    const [toast, setToast] = useToast();
    const [view, setView] = useState<QciFacultyView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [note, setNote] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState(false);
    const [excShown, setExcShown] = useState(10);

    const load = useCallback(async () => {
        try {
            setView(await qciApi.facultyGet(eventId));
        } catch (e) {
            setLoadError(e instanceof QciApiError ? e.message : "Could not load this event.");
        }
    }, [eventId]);
    useEffect(() => {
        void load();
    }, [load]);

    const back = { backHref: FACULTY_QUICK_WORK_HREF, backLabel: "← Quick Community Impact" };
    if (loadError || !view) {
        return (
            <QciShell stage="endorse" title="Open event" sub={loadError || "Loading…"} {...back}>
                <div className="sheet">
                    <p className={loadError ? "note warn" : "hint"}>{loadError || "Loading…"}</p>
                </div>
            </QciShell>
        );
    }

    const e = view.event;
    const decide = async (action: QciEndorseAction, text: string) => {
        setBusy(true);
        try {
            setView(await qciApi.endorse(e.id, { action, note: text || undefined }));
            window.dispatchEvent(new CustomEvent(QUICK_WORK_FACULTY_PENDING_EVENT));
            setErrors([]);
            setToast(action === "endorse" ? "Endorsed. Registration is open." : action === "reject" ? "Rejected. The lead has been told why." : "Sent back to the lead for changes.");
            window.dispatchEvent(new Event("ciel:quick-work-faculty-pending"));
        } catch (err) {
            setErrors(err instanceof QciApiError ? err.messages : ["Could not save your decision."]);
        } finally {
            setBusy(false);
        }
    };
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

    const review = async (action: "approve" | "return") => {
        if (action === "approve" && !confirm) return setToast("Tick the box to confirm your review.");
        if (action === "return" && !note.trim()) return setToast("Add a short note so the lead knows what to fix.");
        setBusy(true);
        try {
            const next = await qciApi.facultyReview(e.id, { action, note: note.trim() || undefined, confirm: action === "approve" ? confirm : undefined });
            setView(next);
            window.dispatchEvent(new CustomEvent(QUICK_WORK_FACULTY_PENDING_EVENT));
            setErrors([]);
            setNote("");
            setConfirm(false);
            setToast(action === "return" ? "Sent back to the lead" : next.event.stage === "host" ? "Approved. The host has been asked to confirm." : "Approved. Sent to CIEL PK.");
            window.scrollTo({ top: 0 });
        } catch (err) {
            setErrors(err instanceof QciApiError ? err.messages : ["Could not save your review."]);
        } finally {
            setBusy(false);
        }
    };
    const toggle = async (regId: string, on: boolean) => {
        setBusy(true);
        try {
            setView(await qciApi.facultyReject(e.id, regId, on));
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : "Could not save.");
        } finally {
            setBusy(false);
        }
    };

    /* ---------- VI · Review the event record ---------- */
    if (e.stage === "faculty" && view.review && view.record) {
        const exc = view.review.exceptions;
        const sample = view.review.sample;
        const sampled = sample.filter((p) => !p.isLead).length;
        return (
            <QciShell stage="faculty" title={e.title} sub={`${QCI_STAGE_LABEL.faculty} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
                <Hero
                    stage="faculty"
                    role="faculty"
                    title="Review the event record"
                    intro="You review the event once, the exceptions, and a random sample. Everything else was verified by the system."
                    step="Step 6 of 7"
                />
                <div className="sheet">
                    <Errors errors={errors} />
                    <Flashcard e={e} record={view.record} leadStudentId={e.leadStudentId} />
                    <hr />
                    <div className="row-between">
                        <h3>Exceptions resolved by the lead</h3>
                        <span className="badge">{exc.length}</span>
                    </div>
                    {exc.length ? (
                        <>
                            {exc.slice(0, excShown).map((p) => (
                                <ReviewRow key={p.id} p={p} busy={busy} onToggle={(x) => void toggle(x.id, !x.facultyRejected)} />
                            ))}
                            {exc.length > excShown ? (
                                <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => setExcShown((n) => n + 10)}>
                                    Show more ({exc.length - excShown} left)
                                </button>
                            ) : null}
                        </>
                    ) : (
                        <p className="hint">No exceptions on this event.</p>
                    )}
                    <hr />
                    <div className="row-between">
                        <h3>Random sample of auto-verified students</h3>
                        <span className="badge">
                            {sampled} of {view.review.autoVerified}
                        </span>
                    </div>
                    <p className="hint" style={{ margin: "-6px 0 12px" }}>
                        Drawn by the system, not chosen by the lead. If several look wrong, send the record back for a full check.
                    </p>
                    {sample.map((p) => (
                        <ReviewRow key={p.id} p={p} busy={busy} onToggle={(x) => void toggle(x.id, !x.facultyRejected)} />
                    ))}
                    <hr />
                    <label className="l" htmlFor="uiNote">
                        Note to the lead <span className="opt">(needed only if you send it back)</span>
                    </label>
                    <textarea className="in" id="uiNote" maxLength={400} value={note} onChange={(ev) => setNote(ev.target.value)} />
                    <label className="check">
                        <input type="checkbox" checked={confirm} onChange={(ev) => setConfirm(ev.target.checked)} data-testid="qci-fac-confirm" />
                        <span>I have reviewed the event record, the exceptions and the sample.</span>
                    </label>
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => void review("approve")} data-testid="qci-fac-approve">
                            Approve event record
                        </button>
                        <button type="button" className="btn" disabled={busy} onClick={() => void review("return")}>
                            Send back to lead
                        </button>
                    </div>
                </div>
            </QciShell>
        );
    }

    if (e.stage === "host" || e.stage === "ciel" || e.stage === "approved") {
        return (
            <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
                <RecordAfter view={view} role="faculty" leadStudentId={e.leadStudentId} />
            </QciShell>
        );
    }

    /* ---------- I · A draft (sent back, or withdrawn by the lead) ---------- */
    if (e.stage === "draft") {
        return (
            <QciShell stage="draft" title={e.title} sub={`${QCI_STAGE_LABEL.draft} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
                <Hero stage="draft" role="faculty" title="No request yet" intro="You are asked to endorse the event once the team lead sends it." step="Step 1 of 7" />
                <div className="sheet">
                    <p className="hint">Nothing to review.</p>
                </div>
            </QciShell>
        );
    }

    if (e.stage === "endorse") {
        return (
            <QciShell stage="endorse" title={e.title} sub={`${QCI_STAGE_LABEL.endorse} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
                <Hero
                    stage="endorse"
                    role="faculty"
                    title="Endorse this event?"
                    intro="One decision before registration opens, so students never sign up for an event you would not approve. You review attendance after the event."
                    step="Step 2 of 7"
                />
                <div className="sheet">
                    <EventCard e={e} leadName={e.leadName} />
                    <div style={{ marginTop: 18 }}>
                        <EndorseDecision busy={busy} errors={errors} onDecide={(action, text) => void decide(action, text)} />
                    </div>
                </div>
            </QciShell>
        );
    }

    /* ---------- Rejected: final, registration never opened ---------- */
    if (e.stage === "rejected") {
        return (
            <QciShell stage="rejected" title={e.title} sub={`${QCI_STAGE_LABEL.rejected} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
                <Hero stage="rejected" role="faculty" title="You did not endorse this event" intro="Registration never opened, and the lead cannot send this event again." />
                <div className="sheet">
                    {view.facultyNote ? <p className="note warn">Your reason: {view.facultyNote}</p> : null}
                    <EventCard e={e} leadName={e.leadName} />
                </div>
            </QciShell>
        );
    }

    return (
        <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · viewing as Faculty`} summary={summary} toast={toast} {...back}>
            <Hero stage={e.stage} role="faculty" title="Event endorsed" intro="Nothing for you to do until the lead submits the record after the event." />
            <div className="sheet">
                <CrowdBlock stage={e.stage} capacity={e.capacity} rows={view.roster} />
                <EventCard e={e} leadName={e.leadName} />
            </div>
        </QciShell>
    );
}

/** Faculty Quick Community Impact page: open events that name this faculty member. */
export function QciOpenEventFacultyList() {
    const [rows, setRows] = useState<QciFacultyCard[] | null>(null);
    useEffect(() => {
        qciApi
            .facultyList()
            .then(setRows)
            .catch(() => setRows([]));
    }, []);
    if (!rows || !rows.length) return null;
    const waiting = rows.filter((r) => r.stage === "endorse").length;
    const toReview = rows.filter((r) => r.stage === "faculty").length;
    return (
        <section className="mb-6 rounded-2xl border border-[#d9dcef] bg-white p-5" data-testid="qci-faculty-open-events">
            <div className="mb-3 flex items-center justify-between gap-3">
                <h2 className="text-[15px] font-semibold text-[#1a2238]">Open events</h2>
                {waiting || toReview ? (
                    <span className="rounded-full bg-[#ecedf8] px-3 py-1 text-[11px] font-bold text-[#3b3f8f]">
                        {[waiting ? `${waiting} to endorse` : "", toReview ? `${toReview} to review` : ""].filter(Boolean).join(" · ")}
                    </span>
                ) : null}
            </div>
            <ul className="divide-y divide-[#eceef5]">
                {rows.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                        <div className="min-w-0">
                            <b className="block truncate text-sm text-[#1a2238]">{r.title}</b>
                            <small className="text-xs text-[#5d667c]">
                                {longDate(r.eventDate)}, {t12(r.startTime)} to {t12(r.endTime)} · {r.location} · {r.registered} of {r.capacity} registered
                            </small>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="rounded-full bg-[#f3f4f8] px-2.5 py-1 text-[11px] font-semibold text-[#5d667c]">{QCI_STAGE_PILL[r.stage]}</span>
                            <Link href={`${FACULTY_QUICK_WORK_HREF}?event=${encodeURIComponent(r.id)}`} className="rounded-lg bg-[#3b3f8f] px-3 py-2 text-xs font-semibold text-white">
                                {r.stage === "endorse" ? "Review and endorse" : r.stage === "faculty" ? "Review the record" : "Open"}
                            </Link>
                        </div>
                    </li>
                ))}
            </ul>
        </section>
    );
}
