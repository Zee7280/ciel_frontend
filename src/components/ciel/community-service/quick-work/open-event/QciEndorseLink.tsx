"use client";

/**
 * QCI open event, coordinating faculty without signing in: opened from the endorsement email. The
 * faculty member reads the event and endorses it, asks the lead for changes, or rejects it. The link
 * is new on every send and only acts while the event waits for endorsement; afterwards it shows only
 * what was decided (no event details), like the host link.
 */
import { useEffect, useState } from "react";
import { fraunces } from "@/app/fonts/fraunces";
import { longDate } from "@/utils/qciOpenEvent";
import { QciApiError, qciEndorseLinkApi, type QciEndorseAction, type QciEndorseLinkView } from "@/utils/qciOpenEventApi";
import { EndorseDecision, EventCard, Icon, Seal, kvars, type QciEndorseMode } from "./QciOpenEventUi";
import "./qci-open-event.css";

const DONE: Record<NonNullable<QciEndorseLinkView["outcome"]>, { title: string; intro: string }> = {
    endorsed: { title: "Endorsed, registration is open", intro: "The team lead has been told. You review the attendance record after the event." },
    returned: { title: "Sent back for changes", intro: "The team lead has your note. When they send the event again, you get a new email." },
    rejected: { title: "Event not endorsed", intro: "The team lead has been told why. Registration will not open for this event." },
    withdrawn: { title: "Withdrawn by the team lead", intro: "The lead took the event back to edit it. When they send it again, you get a new email." },
};

export default function QciEndorseLink({ token, initialMode = "" }: { token: string; initialMode?: QciEndorseMode }) {
    const [view, setView] = useState<QciEndorseLinkView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [justDecided, setJustDecided] = useState(false);

    useEffect(() => {
        let alive = true;
        qciEndorseLinkApi.view(token).then(
            (v) => alive && setView(v),
            (e: unknown) => alive && setLoadError(e instanceof QciApiError ? e.message : "This link is not valid."),
        );
        return () => {
            alive = false;
        };
    }, [token]);

    const decide = async (action: QciEndorseAction, note: string) => {
        setBusy(true);
        try {
            setView(await qciEndorseLinkApi.decide(token, { action, note: note || undefined }));
            setErrors([]);
            setJustDecided(true);
            window.scrollTo({ top: 0 });
        } catch (e) {
            setErrors(e instanceof QciApiError ? e.messages : ["Could not save your decision. Try again."]);
            // Someone (the lead, or the dashboard) may have acted meanwhile: show the current state.
            qciEndorseLinkApi.view(token).then((v) => v.stage !== "endorse" && setView(v), () => undefined);
        } finally {
            setBusy(false);
        }
    };

    const done = view && view.outcome ? DONE[view.outcome] : null;
    const e = view?.event ?? null;
    return (
        <div className={`qcio ${fraunces.variable}`} data-track={1} data-testid="qci-endorse-page">
            <div className="ribbon" aria-hidden="true" />
            <div className="wrap">
                <section className="head">
                    <h1>{view?.title || "Endorse an open event"}</h1>
                    <p>CIEL PK Quick Community Impact · Faculty endorsement</p>
                </section>
                <div className="grid one">
                    <section className="card">
                        <header className="hero">
                            <div className="where">
                                <span>Faculty endorsement</span>
                                <span className="rolechip">
                                    <Icon name="shield" />
                                    Faculty
                                </span>
                            </div>
                            <h2>{loadError ? "Link not valid" : done ? done.title : view ? "Endorse this event?" : "Opening the event…"}</h2>
                            <p className="intro">
                                {loadError
                                    ? loadError
                                    : done
                                      ? done.intro
                                      : view
                                        ? "One decision before registration opens, so students never sign up for an event you would not approve. No sign-in needed."
                                        : ""}
                            </p>
                        </header>
                        {view ? (
                            <div className="sheet">
                                {done ? (
                                    <>
                                        {justDecided && view.outcome === "endorsed" ? (
                                            <div className="bigstamp" style={kvars(7)}>
                                                <Seal>
                                                    <Icon name="tick" />
                                                </Seal>
                                            </div>
                                        ) : null}
                                        <div className="fc" style={{ marginBottom: 12 }}>
                                            <div className="fc-head">
                                                <small>{view.facultyName || "Coordinating faculty"}</small>
                                                <h3>{view.title}</h3>
                                                <p>{longDate(view.eventDate)}</p>
                                            </div>
                                        </div>
                                        {view.note ? (
                                            <p className="note warn" data-testid="qci-endorse-note">
                                                {view.outcome === "rejected" ? "Reason" : "Your note"}: {view.note}
                                            </p>
                                        ) : null}
                                        <p className="hint">You can close this page.</p>
                                    </>
                                ) : e ? (
                                    <>
                                        <EventCard e={e} leadName={e.leadName} />
                                        <div style={{ marginTop: 18 }}>
                                            <EndorseDecision busy={busy} errors={errors} initialMode={initialMode} onDecide={(action, note) => void decide(action, note)} />
                                        </div>
                                        <p className="hint">This link was emailed to {view.facultyName || "the coordinating faculty"} only. Please do not forward it.</p>
                                    </>
                                ) : null}
                            </div>
                        ) : !loadError ? (
                            <div className="sheet">
                                <p className="hint">Loading…</p>
                            </div>
                        ) : null}
                    </section>
                </div>
                <p className="foot">CIEL PK Quick Community Impact (QCI), open event. Hours count only after faculty approval and CIEL PK final approval.</p>
            </div>
        </div>
    );
}
