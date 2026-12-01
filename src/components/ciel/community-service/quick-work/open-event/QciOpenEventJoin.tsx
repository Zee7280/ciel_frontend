"use client";

/**
 * QCI open event, student (CIEL_PK_QCI_Open_Event_v4): opened from the join link. One tap to register
 * with the CIEL profile, then the volunteer pass. Check-in, check-out and proof come in later phases.
 */
import { useCallback, useEffect, useState } from "react";
import { QCI_BLANK_FORM, QCI_STAGE_LABEL, activityLabel, winShort } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciJoinView } from "@/utils/qciOpenEventApi";
import { Errors, EventFacts, Field, Hero, PassCard, QciShell, Summary, useToast } from "./QciOpenEventUi";
import { stringsOf } from "./QciOpenEventLead";

export default function QciOpenEventJoin({ code }: { code: string }) {
    const [toast, setToast] = useToast();
    const [view, setView] = useState<QciJoinView | null>(null);
    const [notReady, setNotReady] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [consent, setConsent] = useState(false);
    const [remind, setRemind] = useState(false);
    const [busy, setBusy] = useState(false);

    const load = useCallback(async () => {
        try {
            setView(await qciApi.join(code));
            setNotReady("");
        } catch (e) {
            setNotReady(e instanceof QciApiError ? e.message : "Could not open this event.");
        }
    }, [code]);

    useEffect(() => {
        void load();
    }, [load]);

    if (notReady || !view) {
        return (
            <QciShell stage="draft" title="Open event" sub={notReady ? "Join link" : "Loading…"}>
                <Hero stage="draft" role="student" title={notReady ? "Nothing to join yet" : "Opening the event…"} intro={notReady ? "The join link starts working once faculty endorses the event." : undefined} />
                <div className="sheet">
                    <p className="hint">{notReady || "Loading…"}</p>
                </div>
            </QciShell>
        );
    }

    const e = view.event;
    const me = view.me;
    const reg = view.registration;
    const summary = (
        <Summary
            s={{
                stage: e.stage,
                title: e.title,
                activity: activityLabel(e),
                eventDate: e.eventDate,
                startTime: e.startTime,
                endTime: e.endTime,
                location: e.online ? "Online event" : e.location,
                checkIn: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "in"),
                checkOut: winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "out"),
                sdgs: e.sdgs,
                facultyName: e.facultyName,
                joinCode: e.joinCode,
                capacity: e.capacity,
                registered: view.registered,
            }}
        />
    );

    const register = async () => {
        if (!consent) {
            setErrors(["Agree to the attendance recording and photo proof to register."]);
            return;
        }
        setBusy(true);
        try {
            setView(await qciApi.register(code, { consent: true, whatsappReminders: remind }));
            setErrors([]);
            setToast("You’re registered. First stamp collected.");
            window.scrollTo({ top: 0 });
        } catch (err) {
            setErrors(err instanceof QciApiError ? err.messages : ["Could not register. Try again."]);
            void load();
        } finally {
            setBusy(false);
        }
    };

    const cancel = async () => {
        setBusy(true);
        try {
            setView(await qciApi.cancel(e.id));
            // Registering again asks for consent again.
            setConsent(false);
            setRemind(false);
            setToast("Your registration is cancelled.");
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : "Could not cancel. Try again.");
        } finally {
            setBusy(false);
        }
    };

    if (reg) {
        return (
            <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · Student`} summary={summary} toast={toast}>
                <Hero stage={e.stage} role="student" title="You’re registered" intro="First stamp collected. Nothing else to do until the day." />
                <div className="sheet">
                    <PassCard e={e} name={me?.name || ""} studentId={me?.studentId || ""} registered walkIn={reg.walkIn} />
                    <h3>On the day</h3>
                    <ol className="checks">
                        <li>
                            <span className="ic num">1</span>
                            <span>Scan the live {e.online ? "session code" : "QR at the venue"} when you arrive.</span>
                        </li>
                        <li>
                            <span className="ic num">2</span>
                            <span>Scan it again when you leave.</span>
                        </li>
                        <li>
                            <span className="ic num">3</span>
                            <span>Add one photo and a one-line caption.</span>
                        </li>
                    </ol>
                    {e.stage === "open" && !reg.isLead ? (
                        <p style={{ margin: "18px 0 0" }}>
                            <button type="button" className="linkbtn" disabled={busy} onClick={() => void cancel()}>
                                Cancel my registration
                            </button>
                        </p>
                    ) : null}
                </div>
            </QciShell>
        );
    }

    return (
        <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · Student`} summary={summary} toast={toast}>
            <Hero stage={e.stage} role="student" title="You’re invited" intro="Opened from the join link. One tap to register, then collect five stamps." />
            <div className="sheet">
                <PassCard e={e} name={me?.name || ""} studentId={me?.studentId || ""} registered={false} />
                <div className="fc" style={{ marginBottom: 20 }}>
                    <EventFacts e={e} leadName={e.leadName} />
                </div>
                <Errors errors={errors} />
                {view.blockReason ? (
                    <p className="note warn" data-testid="qci-join-blocked">
                        {view.blockReason}
                    </p>
                ) : (
                    <>
                        <h3>Your details</h3>
                        <div className="fields">
                            <Field id="meName" label="Full name">
                                <input className="in" id="meName" value={me?.name || ""} disabled />
                            </Field>
                            <Field id="meSid" label="Student ID">
                                <input className="in" id="meSid" value={me?.studentId || ""} disabled />
                            </Field>
                            <Field id="meEmail" label="University email">
                                <input className="in" id="meEmail" value={me?.email || ""} disabled />
                            </Field>
                            <Field id="meDept" label="Department / programme">
                                <input className="in" id="meDept" value={me?.department || ""} disabled />
                            </Field>
                            <Field id="mePhone" label="Mobile number">
                                <input className="in" id="mePhone" value={me?.phone || ""} disabled />
                            </Field>
                        </div>
                        <p className="hint">Filled from your CIEL profile. Nothing to type. Only you see your mobile number here.</p>
                        <label className="check">
                            <input type="checkbox" checked={consent} onChange={(ev) => setConsent(ev.target.checked)} data-testid="qci-consent" />
                            <span>
                                I agree that my attendance is recorded by {e.online ? "a live session code" : "QR scan and location at the venue"}, and I will add my
                                own photo as proof.
                            </span>
                        </label>
                        <label className="check">
                            <input type="checkbox" checked={remind} onChange={(ev) => setRemind(ev.target.checked)} />
                            <span>
                                Send me reminders from CIEL PK about this event on WhatsApp, so I do not miss check-in or check-out. Reminders in the app and by
                                email are always on. WhatsApp reminders start once CIEL PK switches them on.
                            </span>
                        </label>
                        <div className="actbar">
                            <button type="button" className="btn primary" disabled={busy} onClick={() => void register()} data-testid="qci-register">
                                {busy ? "Registering…" : "Register for this event"}
                            </button>
                        </div>
                    </>
                )}
            </div>
        </QciShell>
    );
}
