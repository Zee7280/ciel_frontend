"use client";

/**
 * QCI Express V11, participant: opened from the event link (`?join=<link code>`, `&c=<event code>`
 * from the venue QR). Register with one tap; on the day enter the 4-digit event code once; hours are
 * added automatically when the event ends. A participant may lower their own hours until the team lead
 * submits, or ask to be added if they could not check in. No check-out, no report.
 */
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { QCI_SOURCE_LABEL, fmtMinutes, readHours, type QciStage } from "@/utils/qciOpenEvent";
import { qciApi, type QciJoinView, type QciMyRegistration } from "@/utils/qciOpenEventApi";
import { CalendarCard, Card, EventPills, Hero, Notice, ParticipantBadge, QUICK_WORK_HREF, QciPage, errorsOf, useToast } from "./QciOpenEventUi";

const onList = (r: QciMyRegistration | null) => Boolean(r && (r.state === "present" || r.state === "confirmed"));

/** Register / Check in / Hours, each done, now, or still to come. */
function MiniSteps({ reg, stage }: { reg: QciMyRegistration | null; stage: QciStage }) {
    const registered = Boolean(reg && (onList(reg) || reg.state === "registered"));
    const inn = onList(reg);
    const hours = inn && stage !== "open" && stage !== "live";
    const cls = (done: boolean, now: boolean) => (done ? "done" : now ? "now" : "");
    return (
        <div className="ministeps">
            <div className={cls(registered, !registered)}>
                <b>1 · Register</b>
                {registered ? "Done" : "One tap"}
            </div>
            <div className={cls(inn, registered && !inn)}>
                <b>2 · Check in</b>
                {inn ? "Done" : "Event code, on the day"}
            </div>
            <div className={cls(hours, inn && !hours)}>
                <b>3 · Hours</b>
                {hours ? "Added" : "Added automatically"}
            </div>
        </div>
    );
}

/** A participant badge for the participant's own record. */
function Badge({ reg, stage }: { reg: QciMyRegistration; stage: QciStage }) {
    return (
        <ParticipantBadge
            stage={stage}
            p={{
                id: reg.id,
                name: "",
                studentId: "",
                department: "",
                isLead: reg.isLead,
                walkIn: reg.walkIn,
                late: reg.late,
                asked: reg.asked,
                registeredAt: reg.registeredAt,
                checkInAt: reg.checkInAt,
                state: reg.state,
                via: reg.via,
                source: reg.source,
                minutes: reg.minutes,
                verifiedMinutes: null,
                note: reg.note,
                flags: [],
                changes: [],
                creditedMinutes: reg.creditedMinutes,
                creditNote: reg.creditNote,
            }}
        />
    );
}

export default function QciOpenEventJoin({ code, liveCode = "" }: { code: string; liveCode?: string }) {
    const router = useRouter();
    const [toast, setToast] = useToast();
    const [view, setView] = useState<QciJoinView | null>(null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [typed, setTyped] = useState(liveCode.replace(/\D/g, "").slice(0, 4));
    const [hh, setHh] = useState("");
    const [mm, setMm] = useState("");
    const [hoursErr, setHoursErr] = useState("");

    const load = useCallback(async () => {
        try {
            const v = await qciApi.join(code);
            if (v.role === "lead") {
                router.replace(`${QUICK_WORK_HREF}?event=${encodeURIComponent(v.event.id)}`);
                return;
            }
            setView(v);
            setLoadError("");
        } catch (e) {
            setLoadError(errorsOf(e)[0]);
        }
    }, [code, router]);

    useEffect(() => {
        void load();
    }, [load]);

    // Reset "my hours" inputs to the current figure whenever it changes.
    const mine = view?.registration?.minutes ?? null;
    useEffect(() => {
        if (mine == null) return;
        setHh(String(Math.floor(mine / 60)));
        setMm(String(mine % 60));
    }, [mine]);

    const run = async (fn: () => Promise<QciJoinView>, done: string) => {
        setBusy(true);
        try {
            setView(await fn());
            setToast(done);
        } catch (e) {
            setToast(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    if (!view) {
        return (
            <QciPage stage={null} narrow timeline={false} toast={toast}>
                {loadError ? (
                    <Card title="This event link is not available">
                        <p>{loadError}</p>
                    </Card>
                ) : (
                    <Card>
                        <p className="muted">Loading the event…</p>
                    </Card>
                )}
            </QciPage>
        );
    }

    const e = view.event;
    const st = e.stage;
    const reg = view.registration;
    const std = view.standardMinutes;
    const cap = e.scheduledMinutes ?? std;

    const register = () => void run(() => qciApi.register(code), "You are registered.");
    const leave = () => void run(() => qciApi.leave(e.id), "You have left this event.");
    const ask = () => void run(() => qciApi.askToBeAdded(e.id), "Request sent to the team lead.");
    const checkIn = (ev: FormEvent) => {
        ev.preventDefault();
        const clean = typed.replace(/\D/g, "");
        if (clean.length !== 4) return setToast("Enter the 4-digit event code.");
        void run(() => qciApi.checkIn(e.id, clean), "Checked in. Nothing else to do.");
    };
    const saveHours = (ev: FormEvent) => {
        ev.preventDefault();
        const r = readHours(hh, mm, cap);
        if ("error" in r) return setHoursErr(r.error);
        if (r.minutes === reg?.minutes) return setHoursErr("Your hours are unchanged.");
        setHoursErr("");
        void run(() => qciApi.myHours(e.id, r.minutes), "Hours updated. Thank you!");
    };

    let content: ReactNode;
    if (st === "cancelled") {
        content = (
            <Card title="Event cancelled">
                <p>This event has been cancelled. No service hours will be credited.</p>
            </Card>
        );
    } else if (st === "draft" || st === "endorse" || st === "rejected") {
        content = (
            <Card title="Not open yet">
                <p className="muted">Registration opens once faculty endorses the event.</p>
            </Card>
        );
    } else if (reg && reg.state === "removed") {
        content = (
            <Card title="Your participation record">
                <Badge reg={reg} stage={st} />
                <p>{reg.note || "No hours credited for this record."}</p>
                <p className="muted">If this is a mistake, contact the team lead or faculty.</p>
            </Card>
        );
    } else if (reg && onList(reg)) {
        if (st === "approved") {
            content = (
                <section className="card" data-testid="qci-recognition">
                    <div className="cert">
                        <div className="eyebrow">CIEL PK · QCI Express</div>
                        <h1>Certificate of Community Impact</h1>
                        <p>Recognizing</p>
                        <strong>{view.me?.name || "Participant"}</strong>
                        <p>for their contribution to</p>
                        <h2>{e.title}</h2>
                        {reg.creditedMinutes > 0 ? (
                            <p>
                                Verified service time: <b>{fmtMinutes(reg.creditedMinutes)}</b>
                            </p>
                        ) : (
                            <p>No hours were credited{reg.creditNote ? `: ${reg.creditNote}` : "."}</p>
                        )}
                        <p className="muted">{e.eventDate}</p>
                    </div>
                    <div className="row" style={{ marginTop: 12 }}>
                        {view.quickWorkLogId && reg.creditedMinutes > 0 ? (
                            <a className="btn" href={QUICK_WORK_HREF}>
                                View on your Quick Impact Log
                            </a>
                        ) : null}
                        <button type="button" className="btn outline" onClick={() => window.print()}>
                            Print
                        </button>
                    </div>
                </section>
            );
        } else if (st === "proof") {
            const fixed = reg.source === "lead" || reg.source === "faculty";
            content = (
                <Card title="Your hours are added" testId="qci-my-hours">
                    <MiniSteps reg={reg} stage={st} />
                    <div className="hoursbig">
                        <b>{fmtMinutes(reg.minutes)}</b>
                        <small>{QCI_SOURCE_LABEL[reg.source]}</small>
                    </div>
                    <p className="muted">Nothing to do. These hours go for approval with the team lead’s event summary.</p>
                    {fixed ? (
                        <Notice>
                            {reg.source === "lead" ? "The team lead" : "Faculty"} set these hours{reg.note ? `: ${reg.note}` : ""}. Contact them if this is wrong.
                        </Notice>
                    ) : (
                        <details>
                            <summary>My hours were different</summary>
                            <form onSubmit={saveHours}>
                                <div className="grid">
                                    <div className="field">
                                        <label className="lbl" htmlFor="myH">
                                            Hours
                                        </label>
                                        <input id="myH" type="number" min={0} max={24} step={1} inputMode="numeric" value={hh} onChange={(ev) => setHh(ev.target.value)} required />
                                    </div>
                                    <div className={`field${hoursErr ? " invalid" : ""}`}>
                                        <label className="lbl" htmlFor="myM">
                                            Minutes
                                        </label>
                                        <input id="myM" type="number" min={0} max={59} step={1} inputMode="numeric" value={mm} onChange={(ev) => setMm(ev.target.value)} required />
                                    </div>
                                </div>
                                {hoursErr ? <p className="mini" style={{ color: "var(--bad)", fontWeight: 650 }}>{hoursErr}</p> : null}
                                <small>Maximum for this event: {fmtMinutes(cap)}.</small>
                                <div className="row" style={{ marginTop: 12 }}>
                                    <button className="btn" type="submit" disabled={busy} data-testid="qci-my-hours-save">
                                        Update my hours
                                    </button>
                                </div>
                            </form>
                        </details>
                    )}
                </Card>
            );
        } else if (st === "open" || st === "live") {
            content = (
                <Card title="You’re checked in">
                    <Badge reg={reg} stage={st} />
                    <MiniSteps reg={reg} stage={st} />
                    <p>
                        {reg.isLead ? "You run this event, so you are on the attendance list automatically." : "That is all."} <b>{fmtMinutes(std)}</b> is added to your record when the event ends.
                    </p>
                    <p className="muted">No check-out and no report.</p>
                </Card>
            );
        } else {
            content = (
                <Card title="Your hours are being approved">
                    <Badge reg={reg} stage={st} />
                    <div className="hoursbig">
                        <b>{fmtMinutes(reg.minutes)}</b>
                        <small>{QCI_SOURCE_LABEL[reg.source]}</small>
                    </div>
                    <p className="muted">Nothing to do. You will be told when the event is approved.</p>
                </Card>
            );
        }
    } else if (st === "open") {
        content =
            reg && reg.state === "registered" ? (
                <Card title="You’re registered">
                    <Badge reg={reg} stage={st} />
                    <MiniSteps reg={reg} stage={st} />
                    <p>
                        One step left, on the day: enter the <b>event code</b> shown at the venue. It takes a few seconds and there is no check-out.
                    </p>
                    <button type="button" className="btn outline small" disabled={busy} onClick={leave} data-testid="qci-leave">
                        Leave this event
                    </button>
                </Card>
            ) : (
                <Card title="Register for this event">
                    <MiniSteps reg={null} stage={st} />
                    {view.blockReason ? (
                        <Notice tone="warn">
                            <span data-testid="qci-join-blocked">{view.blockReason}</span>
                        </Notice>
                    ) : (
                        <>
                            <p className="muted">
                                Your profile is already filled, so registering is one tap. On the day you enter the event code shown at the venue. That is the only check.
                            </p>
                            <p className="muted mini">
                                {view.spotsLeft} of {e.capacity} places left.
                            </p>
                            <div className="row" style={{ marginTop: 12 }}>
                                <button type="button" className="btn full" disabled={busy} onClick={register} data-testid="qci-register">
                                    {busy ? "Registering…" : "Register for this event"}
                                </button>
                            </div>
                        </>
                    )}
                </Card>
            );
    } else if (st === "live") {
        const registered = Boolean(reg && reg.state === "registered");
        content = (
            <Card title="Check in to the event" testId="qci-checkin">
                {reg && registered ? <Badge reg={reg} stage={st} /> : null}
                <MiniSteps reg={registered ? reg : null} stage={st} />
                <p>
                    {registered ? (
                        <>
                            Are you at the event? Enter the 4-digit <b>event code</b> shown at the venue.
                        </>
                    ) : (
                        <>
                            Not registered yet? Enter the 4-digit <b>event code</b> shown at the venue and you are registered and checked in at once.
                        </>
                    )}
                </p>
                <form className="codeform" onSubmit={checkIn}>
                    <label className="sr" htmlFor="eventCode">
                        Event code
                    </label>
                    <input
                        id="eventCode"
                        className="codeinput"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        maxLength={4}
                        placeholder="••••"
                        value={typed}
                        onChange={(ev) => setTyped(ev.target.value.replace(/\D/g, "").slice(0, 4))}
                        data-testid="qci-live-input"
                    />
                    <button className="btn" type="submit" disabled={busy} data-testid="qci-checkin-submit">
                        {busy ? "Checking…" : "I’m here"}
                    </button>
                </form>
                <p className="muted mini">One check on the day. No check-out, no location tracking.</p>
                {registered ? (
                    <div style={{ marginTop: 10 }}>
                        <button type="button" className="btn outline small" disabled={busy} onClick={leave} data-testid="qci-leave">
                            I cannot attend
                        </button>
                    </div>
                ) : null}
            </Card>
        );
    } else if (st === "proof") {
        const asked = Boolean(reg?.asked);
        content = (
            <Card title="No check-in was recorded">
                <span className="tag warn">{asked ? "Asked to be added" : "No check-in"}</span>
                <p>The event has ended and no event code was entered from your account, so no hours were added.</p>
                {asked ? (
                    <Notice>Your request is with the team lead. You will be told if you are added.</Notice>
                ) : (
                    <>
                        <p className="muted">Were you there but could not check in? The team lead can add you.</p>
                        <div className="row" style={{ marginTop: 10 }}>
                            <button type="button" className="btn outline" disabled={busy} onClick={ask} data-testid="qci-ask">
                                I was there — ask the team lead
                            </button>
                        </div>
                    </>
                )}
            </Card>
        );
    } else {
        content = reg ? (
            <Card title="Your participation record">
                <span className="tag warn">No check-in</span>
                <p>No check-in was recorded for you at this event, so no hours were credited.</p>
                <p className="muted">If this is a mistake, contact the team lead or faculty.</p>
            </Card>
        ) : (
            <Card title="Event closed">
                <p className="muted">This event has ended and its attendance list is closed.</p>
            </Card>
        );
    }

    const showCalendar = Boolean(reg && (reg.state === "registered" || reg.state === "present") && (st === "open" || st === "live"));
    const me = view.me;
    return (
        <QciPage stage={st} narrow timeline={false} toast={toast}>
            <Hero kicker="QCI Express · My event" title={e.title} desc={e.description}>
                <EventPills e={e} />
            </Hero>
            {me ? (
                <Card className="no-print">
                    <div className="eyebrow">Your CIEL PK account</div>
                    <strong>{me.name || "Participant"}</strong>
                    <div className="muted">{[me.studentId, me.department, me.university].filter(Boolean).join(" · ") || "Profile details not set"}</div>
                </Card>
            ) : null}
            {content}
            {showCalendar ? <CalendarCard e={e} forLead={false} /> : null}
            {view.summary && st !== "proof" ? (
                <Card title="What the group did">
                    <p>{view.summary}</p>
                </Card>
            ) : null}
            <div className="muted" style={{ textAlign: "center", padding: 8 }}>
                Register · Check in once · Hours added automatically · Recognition
            </div>
        </QciPage>
    );
}
