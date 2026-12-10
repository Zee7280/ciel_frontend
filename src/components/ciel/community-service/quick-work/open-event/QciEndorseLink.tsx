"use client";

/**
 * QCI Express V11, faculty supervisor without signing in: opened from the endorsement email. The
 * faculty member reads the event and endorses it, returns it to the team lead, or rejects it. The
 * link is new on every send and only acts while the event waits for endorsement; afterwards it
 * shows only what was decided (no event details).
 */
import { useEffect, useState } from "react";
import { qciEndorseLinkApi, type QciEndorseAction, type QciEndorseLinkView } from "@/utils/qciOpenEventApi";
import { Card, EndorseDecision, EndorsementRequest, EventPills, Hero, Notice, QciPage, errorsOf, type QciEndorseMode } from "./QciOpenEventUi";

const DONE: Record<NonNullable<QciEndorseLinkView["outcome"]>, { title: string; intro: string; tone: "" | "good" | "warn" | "bad" }> = {
    endorsed: { title: "Endorsed: registration is open", intro: "The team lead has been told. You review the event summary and attendance exceptions after the event.", tone: "good" },
    returned: { title: "Returned to the team lead", intro: "The team lead has your feedback. When they send the event again, you get a new email.", tone: "warn" },
    rejected: { title: "Event not endorsed", intro: "The team lead has been told why. Registration will not open for this event.", tone: "bad" },
    withdrawn: { title: "Withdrawn by the team lead", intro: "The team lead took the event back to edit it. When they send it again, you get a new email.", tone: "" },
};

export default function QciEndorseLink({ token, initialMode = "" }: { token: string; initialMode?: QciEndorseMode }) {
    const [view, setView] = useState<QciEndorseLinkView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let alive = true;
        qciEndorseLinkApi.view(token).then(
            (v) => alive && setView(v),
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This link is not valid."),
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
            window.scrollTo({ top: 0 });
        } catch (e) {
            setErrors(errorsOf(e));
            // Someone (the team lead, or the dashboard) may have acted meanwhile: show the current state.
            qciEndorseLinkApi.view(token).then(
                (v) => v.stage !== "endorse" && setView(v),
                () => undefined,
            );
        } finally {
            setBusy(false);
        }
    };

    const done = view?.outcome ? DONE[view.outcome] : null;
    const e = view?.event ?? null;
    return (
        <div data-testid="qci-endorse-page">
            <QciPage stage={null} timeline={false} narrow={!e || Boolean(done)} backHref="/" backLabel="CIEL PK">
                {loadError ? (
                    <Card title="Link not valid">
                        <p>{loadError}</p>
                    </Card>
                ) : !view ? (
                    <Card>
                        <p className="muted">Opening the event…</p>
                    </Card>
                ) : done ? (
                    <>
                        <Hero kicker="Faculty endorsement" title={view.title} desc={view.eventDate} />
                        <Card title={done.title}>
                            <p>{done.intro}</p>
                            {view.note ? (
                                <Notice tone={done.tone === "bad" ? "bad" : "warn"}>
                                    <span data-testid="qci-endorse-note">
                                        {view.outcome === "rejected" ? "Reason" : "Your feedback"}: {view.note}
                                    </span>
                                </Notice>
                            ) : null}
                            <p className="muted">You can close this page.</p>
                        </Card>
                    </>
                ) : e ? (
                    <>
                        <Hero kicker="Faculty endorsement" title={e.title} desc="One decision before registration opens, so students never sign up for an event you would not approve. No sign-in needed.">
                            <EventPills e={e} />
                        </Hero>
                        <EndorsementRequest e={e}>
                            <div style={{ marginTop: 14 }}>
                                <EndorseDecision busy={busy} errors={errors} initialMode={initialMode} onDecide={(action, note) => void decide(action, note)} />
                            </div>
                            <p className="muted mini">This link was emailed to {view.facultyName || "the faculty supervisor"} only. Please do not forward it.</p>
                        </EndorsementRequest>
                    </>
                ) : null}
            </QciPage>
        </div>
    );
}
