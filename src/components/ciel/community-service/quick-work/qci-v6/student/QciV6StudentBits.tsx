"use client";

/**
 * QCI v6 student phone screens: the small shared pieces (mini event card, step list, inbox, headings,
 * the "Is this you?" card with consent, the email-code sign-in).
 */
import { useState, type ReactNode } from "react";
import { Notice, SdgDot, errorsOf } from "../../open-event/QciOpenEventUi";
import { activityLabel, longDate, pktTime } from "../shared/QciV6Shared";
import { qciV6PublicApi } from "@/utils/qciV6Api";
import type { QciTimeMode, QciV6JoinView, QciV6MyRegistration, QciV6Stage, QciV6WindowView } from "@/utils/qciV6Types";
import { sixDigitCode, universityEmailError } from "./qciV6StudentUtil";
import { storeQciSession, type QciV6Who } from "./qciV6Session";

/** What the event page needs, whether it came from the public view or the signed-in join view. */
export type QciV6EventLite = {
    joinCode: string;
    joinUrl: string;
    title: string;
    activityType: string;
    activityTypeOther: string;
    description: string;
    sdgs: number[];
    eventDate: string;
    startTime: string;
    endTime: string;
    online: boolean;
    location: string;
    timeMode: QciTimeMode;
    capacity: number;
    stage: QciV6Stage;
    spotsLeft: number;
    window: QciV6WindowView;
};

export function Sh({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
    return (
        <>
            <h2 className="qv6s-sh">{title}</h2>
            {sub ? <p className="qv6s-sub">{sub}</p> : null}
        </>
    );
}

export function MiniEvent({ e }: { e: QciV6EventLite }) {
    const own = e.timeMode === "own";
    return (
        <div className="qv6s-mini" data-testid="qv6-mini">
            <small>{activityLabel(e)}</small>
            <b>{e.title}</b>
            <ul>
                <li>
                    <i aria-hidden="true">📅</i>
                    {longDate(e.eventDate)}
                </li>
                <li>
                    <i aria-hidden="true">🕘</i>
                    {e.window.startText} to {e.window.endText}
                    {own ? ", come any time" : ""}
                </li>
                <li>
                    <i aria-hidden="true">📍</i>
                    {e.location}
                </li>
            </ul>
            <p className="qv6s-earn">{e.window.hoursText || (own ? "You get the time you spend" : "")}</p>
        </div>
    );
}

export function SdgDots({ sdgs }: { sdgs: number[] }) {
    if (!sdgs.length) return null;
    return (
        <div className="qv6s-sdgs" aria-label="SDGs">
            {sdgs.map((n) => (
                <SdgDot key={n} n={n} />
            ))}
        </div>
    );
}

/** "What happens later" under the Register button. */
export function LaterList({ e }: { e: Pick<QciV6EventLite, "online" | "timeMode"> }) {
    return (
        <ol className="qv6s-later">
            <li>{e.online ? "Scan the QR shown in the session" : "Scan the QR at the entrance"}</li>
            <li>Take a selfie</li>
            {e.timeMode === "own" ? <li>Scan again when you leave</li> : null}
            <li>Hours are added for you</li>
        </ol>
    );
}

export function StepList({ reg, own, credited }: { reg: QciV6MyRegistration; own: boolean; credited: boolean }) {
    const S: Array<[string, boolean, string]> = [
        ["Registered", true, ""],
        ["Checked in", Boolean(reg.checkInAt), reg.checkInAt ? pktTime(reg.checkInAt) : ""],
        ...(own ? ([["Checked out", Boolean(reg.checkOutAt), reg.checkOutAt ? pktTime(reg.checkOutAt) : ""]] as Array<[string, boolean, string]>) : []),
        ["Hours added", credited, credited ? reg.minutesText : ""],
    ];
    return (
        <ol className="qv6s-steps" aria-label="Your steps">
            {S.map(([l, on, sub]) => (
                <li key={l} className={on ? "on" : ""}>
                    <span aria-hidden="true">{on ? "✓" : ""}</span>
                    <b>{l}</b>
                    {sub ? <small>{sub}</small> : <small />}
                </li>
            ))}
        </ol>
    );
}

export function Inbox({ items }: { items: QciV6JoinView["inbox"] }) {
    if (!items.length) return null;
    const one = (m: QciV6JoinView["inbox"][number], k: number) => (
        <div className="qv6s-notif" key={k}>
            <span className="ic" aria-hidden="true">
                🔔
            </span>
            <div>
                <small>
                    CIEL PK, {longDate(new Date(Date.parse(m.at) + 5 * 3600000).toISOString().slice(0, 10))}, {pktTime(m.at)}
                </small>
                <b>{m.title}</b>
                <p>{m.message}</p>
            </div>
        </div>
    );
    return (
        <section className="qv6s-inbox" aria-label="Messages sent to you">
            {one(items[0], 0)}
            {items.length > 1 ? (
                <details>
                    <summary>Earlier messages ({items.length - 1})</summary>
                    {items.slice(1).map((m, i) => one(m, i + 1))}
                </details>
            ) : null}
        </section>
    );
}

export type Consent = { consent: boolean; whatsapp: boolean; publicPhoto: boolean };

/** "Is this you?" with the three consent boxes and "Register for this event". */
export function ConfirmScreen({ view, busy, error, onRegister }: { view: QciV6JoinView; busy: boolean; error: string; onRegister: (c: Consent) => void }) {
    const [c, setC] = useState<Consent>({ consent: false, whatsapp: true, publicPhoto: false });
    const me = view.me;
    const initials =
        me.name
            .split(/\s+/)
            .filter(Boolean)
            .slice(0, 2)
            .map((w) => w[0]?.toUpperCase())
            .join("") || "?";
    return (
        <div data-testid="qv6-confirm">
            <Sh title="Is this you?" sub="Found in your university’s record." />
            <div className="qv6s-idcard">
                <span className="qv6s-avatar" aria-hidden="true">
                    {initials}
                </span>
                <div>
                    <b>{me.name}</b>
                    {me.studentId ? <small>{me.studentId}</small> : null}
                    {me.department ? <small>{me.department}</small> : null}
                    {me.phone ? <small>{me.phone}</small> : null}
                </div>
                {me.verified ? <span className="qv6s-verif">🛡 verified</span> : null}
            </div>
            {view.walkIn ? <Notice tone="warn">You are registering at the venue, so the lead will check your entry.</Notice> : null}
            <label className="check">
                <input type="checkbox" checked={c.consent} onChange={(ev) => setC({ ...c, consent: ev.target.checked })} />
                <span>I agree to check in with a QR scan{view.event.online ? "" : ", my location"} and a selfie.</span>
            </label>
            <label className="check">
                <input type="checkbox" checked={c.whatsapp} onChange={(ev) => setC({ ...c, whatsapp: ev.target.checked })} />
                <span>Remind me on WhatsApp.</span>
            </label>
            <label className="check">
                <input type="checkbox" checked={c.publicPhoto} onChange={(ev) => setC({ ...c, publicPhoto: ev.target.checked })} />
                <span>
                    My selfie may be used in public posts. <span className="muted">(optional)</span>
                </span>
            </label>
            {error ? <Notice tone="bad">{error}</Notice> : null}
            <button type="button" className="btn qv6s-wide" disabled={busy} onClick={() => onRegister(c)}>
                {busy ? "Registering…" : "Register for this event"}
            </button>
        </div>
    );
}

/** "Sign in" with the university email, then "Check your email" with the 6-digit code. */
export function SignInFlow({ onSignedIn, onBack }: { onSignedIn: (who: QciV6Who) => void; onBack: () => void }) {
    const [step, setStep] = useState<"mail" | "code">("mail");
    const [mail, setMail] = useState("");
    const [code, setCode] = useState("");
    const [err, setErr] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);

    const send = async () => {
        const m = mail.trim().toLowerCase();
        const bad = universityEmailError(m);
        if (bad) return setErr(bad);
        setBusy(true);
        setErr("");
        try {
            await qciV6PublicApi.sendEmailCode(m);
            setMail(m);
            setStep("code");
            setCode("");
            setNote("");
        } catch (e) {
            setErr(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };
    const verify = async () => {
        const c = sixDigitCode(code);
        if (!c) return setErr("Enter the 6-digit code from the email.");
        setBusy(true);
        setErr("");
        try {
            const payload = await qciV6PublicApi.verifyEmailCode(mail, c);
            onSignedIn(storeQciSession(payload));
        } catch (e) {
            setErr(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    if (step === "mail") {
        return (
            <form
                data-testid="qv6-signin"
                onSubmit={(ev) => {
                    ev.preventDefault();
                    void send();
                }}
            >
                <Sh title="Sign in" sub="Use your university email. You do this once." />
                <div className={`field${err ? " invalid" : ""}`}>
                    <label className="lbl" htmlFor="qv6Mail">
                        University email
                    </label>
                    <input id="qv6Mail" type="email" autoComplete="email" inputMode="email" value={mail} onChange={(ev) => setMail(ev.target.value)} />
                    <div className="fieldfoot">
                        <small className="err">{err}</small>
                    </div>
                </div>
                <button type="submit" className="btn qv6s-wide" disabled={busy}>
                    {busy ? "Sending…" : "Continue"}
                </button>
                <p className="hint" style={{ marginTop: 10 }}>
                    We email you a sign-in code. No password to remember.
                </p>
                <button type="button" className="qv6s-link" onClick={onBack}>
                    Back to the event
                </button>
            </form>
        );
    }
    return (
        <form
            data-testid="qv6-code"
            onSubmit={(ev) => {
                ev.preventDefault();
                void verify();
            }}
        >
            <Sh title="Check your email" sub={`We sent a 6-digit sign-in code to ${mail}.`} />
            <div className={`field${err ? " invalid" : ""}`}>
                <label className="lbl sr" htmlFor="qv6Code">
                    Sign-in code
                </label>
                <input
                    id="qv6Code"
                    className="qv6s-otp"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    aria-label="Sign-in code"
                    value={code}
                    onChange={(ev) => setCode(ev.target.value.replace(/[^\d ]/g, ""))}
                />
                <div className="fieldfoot">
                    <small className="err">{err}</small>
                </div>
            </div>
            <button type="submit" className="btn qv6s-wide" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
            </button>
            {note ? <p className="hint">{note}</p> : null}
            <div className="row" style={{ marginTop: 8 }}>
                <button
                    type="button"
                    className="qv6s-link"
                    disabled={busy}
                    onClick={async () => {
                        setBusy(true);
                        setErr("");
                        try {
                            await qciV6PublicApi.sendEmailCode(mail);
                            setNote("A new code is on its way.");
                        } catch (e) {
                            setErr(errorsOf(e)[0]);
                        } finally {
                            setBusy(false);
                        }
                    }}
                >
                    Send a new code
                </button>
                <button
                    type="button"
                    className="qv6s-link"
                    onClick={() => {
                        setStep("mail");
                        setErr("");
                    }}
                >
                    Use a different email
                </button>
            </div>
        </form>
    );
}
