"use client";

/**
 * QCI Open Event v6: the student's one link, /qci/join/<code> (prototype v6 `renderStudent`).
 * The same page is the public event page, registration (with the university-email sign-in the first
 * time), the pass, check-in, come-and-go scan out, the leaving-time form, presence checks and, after
 * the event, where the hours stand. Old (V11) events are sent on to the dashboard as before.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Notice, QciPage, downloadFile, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { dur, pktTime } from "../shared/QciV6Shared";
import { qciV6Links, qciV6PublicApi, qciV6StudentApi } from "@/utils/qciV6Api";
import type { QciV6CheckInResult, QciV6CheckOutResult, QciV6JoinView, QciV6PublicEvent } from "@/utils/qciV6Types";
import { CheckInModal, InResult, LeaveTimeModal, OutResult } from "./QciV6CheckIn";
import { ConfirmScreen, Inbox, LaterList, MiniEvent, SdgDots, Sh, SignInFlow, StepList, type Consent, type QciV6EventLite } from "./QciV6StudentBits";
import { currentWho, type QciV6Who } from "./qciV6Session";
import { QCI_V6_CARRIED_SCAN_KEY, buildEventIcs, minutesSoFar, readQrText, type QrRead } from "./qciV6StudentUtil";
import "./qci-v6-student.css";

type ModalState =
    | null
    | { t: "ci"; kind: "in" | "out"; carried: QrRead | null }
    | { t: "inres"; res: QciV6CheckInResult }
    | { t: "outres"; res: QciV6CheckOutResult; inAt: string | null; outAt: string }
    | { t: "leave" };

const NETWORK = /Could not reach the server/i;
const NOT_ACTIVE = /not active yet/i;
const ENDED = new Set(["close", "faculty", "host", "ciel", "approved"]);

function liteOfPublic(p: QciV6PublicEvent): QciV6EventLite {
    return { ...p };
}
function liteOfJoin(v: QciV6JoinView, code: string): QciV6EventLite {
    const e = v.event;
    return {
        joinCode: e.joinCode || code,
        joinUrl: e.joinUrl || "",
        title: e.title,
        activityType: e.activityType,
        activityTypeOther: e.activityTypeOther,
        description: e.description,
        sdgs: e.sdgs,
        eventDate: e.eventDate,
        startTime: e.startTime,
        endTime: e.endTime,
        online: e.online,
        location: e.location,
        timeMode: e.timeMode,
        capacity: e.capacity,
        stage: v.stage,
        spotsLeft: v.spotsLeft,
        window: v.window,
    };
}

export default function QciV6JoinPage({ code, v11Href }: { code: string; v11Href: string }) {
    const [pub, setPub] = useState<QciV6PublicEvent | null>(null);
    const [gate, setGate] = useState<"loading" | "ok" | "notActive" | "error">("loading");
    const [gateErr, setGateErr] = useState("");
    const [who, setWho] = useState<QciV6Who>({ kind: "anon" });
    const [jv, setJv] = useState<QciV6JoinView | null>(null);
    const [jvErr, setJvErr] = useState("");
    const [ui, setUi] = useState<"event" | "signin" | "confirm">("event");
    const [modal, setModal] = useState<ModalState>(null);
    const [busy, setBusy] = useState(false);
    const [regErr, setRegErr] = useState("");
    const [toast, setToast] = useToast();
    const [now, setNow] = useState(() => Date.now());
    const carried = useRef<QrRead | null>(null);

    const loadPublic = useCallback(async () => {
        try {
            const p = await qciV6PublicApi.event(code);
            setPub(p);
            setGate("ok");
        } catch (e) {
            const msg = errorsOf(e)[0] || "";
            if (NOT_ACTIVE.test(msg)) setGate("notActive");
            else if (NETWORK.test(msg)) {
                setGateErr(msg);
                setGate("error");
            } else window.location.replace(v11Href); // not a v6 event: the V11 screens handle it
        }
    }, [code, v11Href]);

    const loadJoin = useCallback(
        async (quiet = false) => {
            try {
                const v = await qciV6StudentApi.join(code);
                setJv(v);
                setJvErr("");
                return v;
            } catch (e) {
                if (!quiet) setJvErr(errorsOf(e)[0]);
                return null;
            }
        },
        [code],
    );

    // First load: who is here, the carried scan from /qci/in, the event.
    useEffect(() => {
        try {
            const raw = sessionStorage.getItem(QCI_V6_CARRIED_SCAN_KEY);
            if (raw) {
                sessionStorage.removeItem(QCI_V6_CARRIED_SCAN_KEY);
                const c = JSON.parse(raw) as { code?: string; text?: string; at?: number };
                const r = readQrText(String(c.text || ""), code);
                if (c.code === code && r.ok && typeof c.at === "number") carried.current = { text: String(c.text), slot: r.slot, at: c.at };
            }
        } catch {
            /* no carried scan */
        }
        const w = currentWho();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setWho(w);
        void loadPublic();
        if (w.kind === "student") void loadJoin();
    }, [code, loadPublic, loadJoin]);

    const stage = jv?.stage ?? pub?.stage;
    const running = stage === "open" || stage === "live";

    // Poll every 10 s while the event is open or live (presence checks, stage moves, check-in opening).
    useEffect(() => {
        if (!running) return;
        const t = window.setInterval(() => {
            if (document.visibilityState !== "visible") return;
            if (who.kind === "student") void loadJoin(true);
            else void qciV6PublicApi.event(code).then(setPub, () => undefined);
        }, 10_000);
        return () => window.clearInterval(t);
    }, [running, who.kind, code, loadJoin]);

    // The "so far" clock (come and go).
    const reg = jv?.registration ?? null;
    const ticking = jv?.stage === "live" && Boolean(reg?.checkInAt) && !reg?.checkOutAt;
    useEffect(() => {
        if (!ticking) return;
        const t = window.setInterval(() => setNow(Date.now()), 15_000);
        return () => window.clearInterval(t);
    }, [ticking]);

    // A scan from the phone's own camera: open check-in straight away once it is possible.
    useEffect(() => {
        if (!jv?.canCheckIn || !carried.current || modal) return;
        const c = carried.current;
        carried.current = null;
        setModal({ t: "ci", kind: "in", carried: c }); // the modal sends it to the server if still fresh
    }, [jv?.canCheckIn, modal]);

    const onSignedIn = async (w: QciV6Who) => {
        setWho(w);
        if (w.kind !== "student") {
            setUi("event");
            return;
        }
        const v = await loadJoin();
        setUi(v && !v.registration ? "confirm" : "event");
    };

    const register = async (c: Consent) => {
        if (!c.consent) return setRegErr("Tick the box to agree before registering.");
        setBusy(true);
        setRegErr("");
        try {
            const v = await qciV6StudentApi.register(code, { consent: true, whatsapp: c.whatsapp, publicPhoto: c.publicPhoto });
            setJv(v);
            setUi("event");
            setToast("You’re registered");
            window.scrollTo({ top: 0 });
        } catch (e) {
            setRegErr(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    const cancel = async () => {
        if (!jv) return;
        setBusy(true);
        try {
            setJv(await qciV6StudentApi.cancel(jv.event.id));
            setUi("event");
            setToast("Registration cancelled");
        } catch (e) {
            setToast(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    const imHere = async () => {
        if (!jv?.presence) return;
        try {
            setJv(await qciV6StudentApi.presence(jv.event.id, jv.presence.id));
            setToast("Thanks, you’re counted.");
        } catch (e) {
            setToast(errorsOf(e)[0]);
            void loadJoin(true);
        }
    };

    const saveIcs = (e: QciV6EventLite) => {
        downloadFile(
            `${e.joinCode}.ics`,
            buildEventIcs({
                joinCode: e.joinCode,
                title: e.title,
                location: e.location,
                eventDate: e.eventDate,
                startTime: e.startTime,
                endTime: e.endTime,
                joinUrl: e.joinUrl || `${window.location.origin}${qciV6Links.join(e.joinCode)}`,
                nowMs: Date.now(),
            }),
            "text/calendar;charset=utf-8",
        );
        setToast("Calendar file saved");
    };

    const ev: QciV6EventLite | null = jv ? liteOfJoin(jv, code) : pub ? liteOfPublic(pub) : null;
    const firstName = who.kind !== "anon" ? who.name.split(/\s+/)[0] : "";

    const eventPage = (e: QciV6EventLite, onRegister: () => void, block?: string | null) => {
        const live = e.stage === "live";
        if (block === "This event is full." || (!block && e.spotsLeft <= 0 && running))
            return (
                <>
                    <MiniEvent e={e} />
                    <Notice tone="warn">This event is full.</Notice>
                </>
            );
        return (
            <div data-testid="qv6-event-page">
                <MiniEvent e={e} />
                {e.description ? (
                    <p className="qv6s-desc">
                        <b>About.</b> {e.description}
                    </p>
                ) : null}
                <SdgDots sdgs={e.sdgs} />
                {running ? (
                    <p className="qv6s-spots">
                        {e.spotsLeft} of {e.capacity} {e.capacity === 1 ? "place" : "places"} left
                    </p>
                ) : null}
                {block ? <Notice tone="warn">{block}</Notice> : null}
                {live && !block ? <Notice>The event is on now. Register first, then check in.</Notice> : null}
                {running && !block ? (
                    <button type="button" className="btn qv6s-wide" onClick={onRegister}>
                        Register
                    </button>
                ) : null}
                {running ? <LaterList e={e} /> : null}
            </div>
        );
    };

    const studentScreens = (v: QciV6JoinView, e: QciV6EventLite) => {
        const r = v.registration;
        const own = e.timeMode === "own";
        const st = v.stage;
        if (!r) {
            if (v.isLead)
                return (
                    <>
                        <MiniEvent e={e} />
                        <Notice>
                            You lead this event. <Link href={qciV6Links.lead(v.event.id)}>Open your event</Link>
                        </Notice>
                    </>
                );
            if (st === "open" || st === "live") {
                if (ui === "confirm" && !v.blockReason) return <ConfirmScreen view={v} busy={busy} error={regErr} onRegister={(c) => void register(c)} />;
                return eventPage(e, () => setUi("confirm"), v.blockReason);
            }
            return (
                <>
                    <Sh title="You did not register" sub="There is no record for you on this event." />
                    <MiniEvent e={e} />
                </>
            );
        }

        const roleLinks =
            (v.isMarshal || v.isLead) && (st === "open" || st === "live") ? (
                <Notice>
                    {v.isLead ? "You lead this event." : "You are a marshal for this event."}{" "}
                    <Link href={`/qci/desk/${encodeURIComponent(v.event.id)}`}>Open the marshal desk</Link>
                    {v.isLead ? (
                        <>
                            {" · "}
                            <Link href={qciV6Links.lead(v.event.id)}>Open your event</Link>
                        </>
                    ) : null}
                </Notice>
            ) : null;
        const steps = <StepList reg={r} own={own} credited={st === "approved" && (r.status === "verified" || r.status === "cleared")} />;
        const gpsWarn =
            !e.online && r.checkInMode === "qr" && r.flags.includes("GPS outside venue radius") ? (
                <Notice tone="warn">You were outside the venue when you scanned. The lead will check this.</Notice>
            ) : null;

        if (st === "open")
            return (
                <>
                    <Inbox items={v.inbox} />
                    {roleLinks}
                    <Sh title="You’re registered" sub="See you there." />
                    <MiniEvent e={e} />
                    {steps}
                    <button type="button" className="btn outline qv6s-wide" onClick={() => saveIcs(e)}>
                        📅 Add to my calendar
                    </button>
                    {!r.isLead ? (
                        <div className="qv6s-center">
                            <button type="button" className="qv6s-link" disabled={busy} onClick={() => void cancel()}>
                                Cancel my registration
                            </button>
                        </div>
                    ) : null}
                    <p className="qv6s-hint">The same link shows your pass on the day.</p>
                </>
            );

        if (st === "live") {
            const presence = v.presence ? (
                <div className="qv6s-presence" role="alert">
                    <b>Are you still in the session?</b>
                    Tap within 2 minutes.
                    <div style={{ marginTop: 8 }}>
                        <button type="button" className="btn small" onClick={() => void imHere()}>
                            I’m here
                        </button>
                    </div>
                </div>
            ) : null;
            if (!r.checkInAt) {
                const late = /closed/i.test(v.checkInMessage);
                return (
                    <>
                        <Inbox items={v.inbox} />
                        {roleLinks}
                        <Sh
                            title={late ? "Check-in has closed" : "Ready to check in?"}
                            sub={late ? v.checkInMessage : e.online ? "Look for the QR in the shared screen." : "Look for the QR on the screen at the entrance."}
                        />
                        {v.canCheckIn ? (
                            <>
                                <button type="button" className="btn qv6s-wide" onClick={() => setModal({ t: "ci", kind: "in", carried: null })} data-testid="qv6-scan">
                                    ⌗ Scan the QR
                                </button>
                                <p className="qv6s-hint">Your phone’s own camera works too: it opens this same page.</p>
                            </>
                        ) : !late && v.checkInMessage ? (
                            <Notice>{v.checkInMessage}</Notice>
                        ) : null}
                        <MiniEvent e={e} />
                        {steps}
                    </>
                );
            }
            if (own && !r.checkOutAt)
                return (
                    <>
                        <Inbox items={v.inbox} />
                        {presence}
                        {roleLinks}
                        <Sh title="You’re checked in" sub={`Since ${pktTime(r.checkInAt)}`} />
                        <p className="qv6s-big">{dur(minutesSoFar(r.checkInAt, now, v.window.startsAt, v.window.endsAt))}</p>
                        <p className="qv6s-bigsub">so far</p>
                        <button
                            type="button"
                            className="btn qv6s-wide"
                            disabled={!v.canCheckOut}
                            onClick={() => setModal({ t: "ci", kind: "out", carried: null })}
                            data-testid="qv6-scan-out"
                        >
                            🚪 Scan out when you leave
                        </button>
                        <p className="qv6s-hint">No scan out, no hours. Event closes at {v.window.endText}.</p>
                        {gpsWarn}
                        {steps}
                    </>
                );
            if (own)
                return (
                    <>
                        <Inbox items={v.inbox} />
                        <Sh title="You’re checked out" sub={`${pktTime(r.checkInAt)} to ${pktTime(r.checkOutAt)}`} />
                        <p className="qv6s-big">{r.minutesText}</p>
                        <p className="qv6s-bigsub">added, pending approval</p>
                        {r.checkOutMode === "typed" ? (
                            <Notice tone="warn">You typed your leaving time, so the lead will check it.</Notice>
                        ) : r.canLeaveTime ? (
                            <div className="qv6s-center">
                                <button type="button" className="qv6s-link" onClick={() => setModal({ t: "leave" })}>
                                    The time is not right
                                </button>
                            </div>
                        ) : null}
                        {gpsWarn}
                        {steps}
                    </>
                );
            return (
                <>
                    <Inbox items={v.inbox} />
                    {presence}
                    {roleLinks}
                    <Sh
                        title={r.checkOutAt ? "You left early" : "You’re checked in"}
                        sub={r.checkOutAt ? `A marshal marked you leaving at ${pktTime(r.checkOutAt)}.` : "Nothing else to do. Enjoy the event."}
                    />
                    <p className="qv6s-big">{r.minutesText}</p>
                    <p className="qv6s-bigsub">added, pending approval</p>
                    {gpsWarn}
                    {steps}
                </>
            );
        }

        // After the event.
        if (!r.checkInAt)
            return (
                <>
                    <Sh title="No check-in recorded" sub="You registered but did not check in, so there are no hours." />
                    {steps}
                </>
            );
        if (r.status === "noout")
            return r.canLeaveTime ? (
                <>
                    <Inbox items={v.inbox} />
                    <Sh title="What time did you leave?" sub="You did not scan out. Tell us, and the lead will check it." />
                    <button type="button" className="btn qv6s-wide" onClick={() => setModal({ t: "leave" })} data-testid="qv6-leave-open">
                        🕘 Enter my leaving time
                    </button>
                    {steps}
                </>
            ) : (
                <>
                    <Sh title="No hours for this event" sub="You did not scan out or send a leaving time." />
                    {steps}
                </>
            );
        const ok = r.status === "verified" || r.status === "cleared";
        const approved = st === "approved";
        const wait: Record<string, string> = {
            close: "The team lead is writing the report.",
            faculty: `${v.event.facultyName || "Your faculty"} is reviewing the event.`,
            host: "The host is confirming the headcount.",
            ciel: "CIEL PK is giving final approval.",
        };
        const title = approved && ok ? "Hours added" : r.status === "rejected" ? "Not credited" : "Thank you for taking part";
        const sub =
            approved && ok
                ? `Verified by your faculty and CIEL PK.${v.publishNote && !v.published ? ` ${v.publishNote}` : ""}`
                : r.status === "rejected"
                  ? "Your attendance was not accepted after review."
                  : r.status === "flagged"
                    ? "The lead is checking your attendance."
                    : wait[st] || "";
        return (
            <>
                <Sh title={title} sub={sub} />
                {r.status === "rejected" ? null : (
                    <>
                        <p className="qv6s-big">{r.minutesText}</p>
                        <p className="qv6s-bigsub">{approved && ok ? "on your Quick Impact Log" : "pending approval"}</p>
                    </>
                )}
                {own && r.canLeaveTime && r.checkOutAt ? (
                    <div className="qv6s-center">
                        <button type="button" className="qv6s-link" onClick={() => setModal({ t: "leave" })}>
                            The time is not right
                        </button>
                    </div>
                ) : null}
                {steps}
                {v.summary ? (
                    <p className="qv6s-desc">
                        <b>What we did:</b> {v.summary}
                    </p>
                ) : null}
                {approved && v.published && v.publishNote ? <Notice tone="good">{v.publishNote}</Notice> : null}
            </>
        );
    };

    const body = () => {
        if (gate === "loading") return <p className="muted">Loading the event…</p>;
        if (gate === "notActive") return <Sh title="Nothing to join yet" sub="The link starts working once faculty approves the event." />;
        if (gate === "error")
            return (
                <>
                    <Notice tone="bad">{gateErr}</Notice>
                    <button type="button" className="btn" onClick={() => void loadPublic()}>
                        Try again
                    </button>
                </>
            );
        if (!ev) return null;
        if (who.kind === "student") {
            if (jv) return studentScreens(jv, ev);
            if (!jvErr) return <p className="muted">Loading your pass…</p>;
            return <>{eventPage(ev, () => undefined, jvErr)}</>;
        }
        if (ui === "signin") return <SignInFlow onSignedIn={(w) => void onSignedIn(w)} onBack={() => setUi("event")} />;
        return (
            <>
                {who.kind === "other" ? (
                    <Notice tone="warn">
                        You are signed in as {who.role.replace(/_/g, " ")}. Only students register for QCI events.{" "}
                        <button type="button" className="qv6s-link" onClick={() => setUi("signin")}>
                            Sign in with your university email
                        </button>
                    </Notice>
                ) : null}
                {ENDED.has(ev.stage) ? (
                    <>
                        <MiniEvent e={ev} />
                        <Notice>Registration has closed.</Notice>
                    </>
                ) : (
                    eventPage(ev, () => setUi("signin"))
                )}
                {who.kind === "anon" ? (
                    <p className="qv6s-hint">
                        Already registered?{" "}
                        <button type="button" className="qv6s-link" onClick={() => setUi("signin")}>
                            Sign in to see your pass
                        </button>
                    </p>
                ) : null}
            </>
        );
    };

    return (
        <div data-testid="qci-v6-join">
            <QciPage stage={null} timeline={false} narrow backHref="/" backLabel="CIEL PK" toast={toast}>
                <div className="qv6s">
                    <div className="qv6s-brand">
                        <b>CIEL PK</b>
                        {firstName ? <span>{firstName}</span> : null}
                    </div>
                    {body()}
                </div>
                {jv && modal?.t === "ci" ? (
                    <CheckInModal
                        view={jv}
                        kind={modal.kind}
                        carried={modal.carried}
                        onClose={() => setModal(null)}
                        onCheckedIn={(res) => {
                            setModal({ t: "inres", res });
                            void loadJoin(true);
                        }}
                        onCheckedOut={(res, inAt) => {
                            setModal({ t: "outres", res, inAt, outAt: new Date().toISOString() });
                            void loadJoin(true);
                        }}
                    />
                ) : null}
                {modal?.t === "inres" ? <InResult res={modal.res} own={ev?.timeMode === "own"} onClose={() => setModal(null)} /> : null}
                {modal?.t === "outres" ? (
                    <OutResult
                        res={modal.res}
                        inAt={modal.inAt}
                        outAt={modal.outAt}
                        online={Boolean(ev?.online)}
                        onClose={() => setModal(null)}
                        onWrongTime={() => setModal({ t: "leave" })}
                    />
                ) : null}
                {jv && modal?.t === "leave" ? (
                    <LeaveTimeModal
                        view={jv}
                        onClose={() => setModal(null)}
                        onSaved={(v) => {
                            setJv(v);
                            setModal(null);
                            setToast(`Saved: ${v.registration?.minutesText ?? ""}. The lead will check it.`);
                        }}
                    />
                ) : null}
            </QciPage>
        </div>
    );
}
