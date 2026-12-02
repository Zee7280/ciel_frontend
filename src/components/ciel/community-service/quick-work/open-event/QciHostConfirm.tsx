"use client";

/**
 * QCI open event, host organisation: opened from the email link. The host sees the event in brief and
 * enters the one-time code from the same email to confirm it took place. No account; the code locks
 * after five wrong tries and expires after seven days (CIEL PK can send a new one).
 */
import { useEffect, useState } from "react";
import { fraunces } from "@/app/fonts/fraunces";
import { longDate, t12 } from "@/utils/qciOpenEvent";
import { QciApiError, qciHostApi, type QciHostView } from "@/utils/qciOpenEventApi";
import { Errors, Icon, Row, Seal, kvars } from "./QciOpenEventUi";
import "./qci-open-event.css";

export default function QciHostConfirm({ token }: { token: string }) {
    const [view, setView] = useState<QciHostView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [code, setCode] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let alive = true;
        qciHostApi.view(token).then(
            (v) => alive && setView(v),
            (e: unknown) => alive && setLoadError(e instanceof QciApiError ? e.message : "This confirmation link is not valid."),
        );
        return () => {
            alive = false;
        };
    }, [token]);

    const confirm = async () => {
        const clean = code.replace(/\s+/g, "");
        if (!/^\d{6}$/.test(clean)) {
            setErrors(["Enter the 6-digit code from the email."]);
            return;
        }
        setBusy(true);
        try {
            setView(await qciHostApi.confirm(token, clean));
            setErrors([]);
        } catch (e) {
            setErrors(e instanceof QciApiError ? e.messages : ["Could not confirm. Try again."]);
        } finally {
            setBusy(false);
        }
    };

    const done = Boolean(view?.confirmed);
    // Past the host step the link shows only the title: no event details any more.
    const closed = Boolean(view && view.stage !== "host");
    return (
        <div className={`qcio ${fraunces.variable}`} data-track={6} data-testid="qci-host-page">
            <div className="ribbon" aria-hidden="true" />
            <div className="wrap">
                <section className="head">
                    <h1>{view?.title || "Confirm a community event"}</h1>
                    <p>CIEL PK Quick Community Impact · Host confirmation</p>
                </section>
                <div className="grid one">
                    <section className="card">
                        <header className="hero">
                            <div className="where">
                                <span>Host confirmation</span>
                                <span className="rolechip">
                                    <Icon name="shield" />
                                    Host
                                </span>
                            </div>
                            <h2>{loadError ? "Link not valid" : done ? "Thank you, event confirmed" : closed ? "This link is no longer active" : "Did this event take place?"}</h2>
                            <p className="intro">
                                {loadError
                                    ? loadError
                                    : done
                                      ? "Your confirmation is recorded. CIEL PK gives the final approval before any hours count."
                                      : closed
                                        ? "This event is no longer waiting for the host's confirmation."
                                        : "Students named your organisation as the host. Enter the one-time code from the email to confirm."}
                            </p>
                        </header>
                        {view ? (
                            <div className="sheet">
                                {done ? (
                                    <div className="bigstamp" style={kvars(7)}>
                                        <Seal>
                                            <Icon name="tick" />
                                        </Seal>
                                    </div>
                                ) : null}
                                <div className="fc" style={{ marginBottom: 18 }}>
                                    <div className="fc-head">
                                        <small>{view.host}</small>
                                        <h3>{view.title}</h3>
                                        <p>{closed ? longDate(view.eventDate) : `${longDate(view.eventDate)}, ${t12(view.startTime)} to ${t12(view.endTime)}`}</p>
                                        {closed ? null : <p>{view.location}</p>}
                                    </div>
                                    {closed ? null : (
                                        <dl className="fc-body" style={{ margin: 0 }}>
                                            <Row k="Led by">{view.leadName}</Row>
                                            <Row k="Faculty">{view.facultyName}</Row>
                                            <Row k="University">{view.university}</Row>
                                            <Row k="Attended">{`${view.attended} students`}</Row>
                                            <Row k="What they did">{view.summary}</Row>
                                        </dl>
                                    )}
                                </div>
                                {!done && view.stage === "host" ? (
                                    view.expired || view.locked ? (
                                        <p className="note warn">
                                            {view.locked ? "Too many wrong codes were tried." : "This code has expired."} Ask CIEL PK to send a new link and code.
                                        </p>
                                    ) : (
                                        <>
                                            <label className="l" htmlFor="hostCode">
                                                One-time code <span className="req">*</span>
                                            </label>
                                            <input
                                                className="in"
                                                id="hostCode"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                maxLength={7}
                                                placeholder="123456"
                                                value={code}
                                                onChange={(e) => setCode(e.target.value.replace(/[^\d ]/g, ""))}
                                                data-testid="qci-host-code"
                                            />
                                            <div style={{ marginTop: 14 }}>
                                                <Errors errors={errors} />
                                            </div>
                                            <div className="actbar">
                                                <button type="button" className="btn primary" disabled={busy} onClick={() => void confirm()} data-testid="qci-host-confirm">
                                                    {busy ? "Confirming…" : "Confirm the event took place"}
                                                </button>
                                            </div>
                                            <p className="hint">If your organisation did not host this event, close this page. Nothing is confirmed without the code.</p>
                                        </>
                                    )
                                ) : !done ? (
                                    <p className="hint">This event is not waiting for your confirmation.</p>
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
