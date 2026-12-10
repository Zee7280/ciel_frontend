"use client";

/**
 * QCI open event, host organisation (links sent before QCI Express V11): opened from the email. The
 * host sees the event in brief and enters the one-time code from the same email to confirm it took
 * place. No account; the code locks after five wrong tries and expires after seven days.
 */
import { useEffect, useState } from "react";
import { qciHostApi, type QciHostView } from "@/utils/qciOpenEventApi";
import { Card, Hero, Metric, Notice, QciPage, errorsOf } from "./QciOpenEventUi";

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
            (e: unknown) => alive && setLoadError(errorsOf(e)[0] || "This confirmation link is not valid."),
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
            setErrors(errorsOf(e));
        } finally {
            setBusy(false);
        }
    };

    const done = Boolean(view?.confirmed);
    // Past the host step the link shows only the title: no event details any more.
    const closed = Boolean(view && view.stage !== "host");
    const title = loadError ? "Link not valid" : done ? "Thank you, event confirmed" : closed ? "This link is no longer active" : "Did this event take place?";
    const intro = loadError
        ? loadError
        : done
          ? "Your confirmation is recorded. CIEL PK gives the final approval before any hours count."
          : closed
            ? "This event is no longer waiting for the host’s confirmation."
            : "Students named your organisation as the host. Enter the one-time code from the email to confirm.";
    return (
        <div data-testid="qci-host-page">
            <QciPage stage={null} timeline={false} narrow backHref="/" backLabel="CIEL PK">
                <Hero kicker="Host confirmation" title={view?.title || "Confirm a community event"} desc={intro} />
                <Card title={title}>
                    {view ? (
                        <>
                            <Metric k="Host">{view.host}</Metric>
                            <Metric k="Date">{closed ? view.eventDate : `${view.eventDate}, ${view.startTime}–${view.endTime} PKT`}</Metric>
                            {closed ? null : (
                                <>
                                    <Metric k="Where">{view.location}</Metric>
                                    <Metric k="Led by">{view.leadName}</Metric>
                                    <Metric k="Faculty">{view.facultyName}</Metric>
                                    <Metric k="University">{view.university}</Metric>
                                    <Metric k="Attended">{`${view.attended} students`}</Metric>
                                    {view.summary ? <p>{view.summary}</p> : null}
                                </>
                            )}
                            {done ? <Notice tone="good">Confirmed. You can close this page.</Notice> : null}
                            {!done && view.stage === "host" ? (
                                view.expired || view.locked ? (
                                    <Notice tone="warn">{view.locked ? "Too many wrong codes were tried." : "This code has expired."} Ask CIEL PK to verify the event.</Notice>
                                ) : (
                                    <>
                                        <div className={`field${errors.length ? " invalid" : ""}`}>
                                            <label className="lbl" htmlFor="hostCode">
                                                One-time code
                                            </label>
                                            <input
                                                id="hostCode"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                maxLength={7}
                                                placeholder="123456"
                                                value={code}
                                                onChange={(ev) => setCode(ev.target.value.replace(/[^\d ]/g, ""))}
                                                data-testid="qci-host-code"
                                            />
                                        </div>
                                        {errors.length ? <Notice tone="bad">{errors.join(" ")}</Notice> : null}
                                        <div className="row">
                                            <button type="button" className="btn" disabled={busy} onClick={() => void confirm()} data-testid="qci-host-confirm">
                                                {busy ? "Confirming…" : "Confirm the event took place"}
                                            </button>
                                        </div>
                                        <p className="muted mini">If your organisation did not host this event, close this page. Nothing is confirmed without the code.</p>
                                    </>
                                )
                            ) : !done ? (
                                <p className="muted">This event is not waiting for your confirmation.</p>
                            ) : null}
                        </>
                    ) : !loadError ? (
                        <p className="muted">Loading…</p>
                    ) : null}
                </Card>
            </QciPage>
        </div>
    );
}
