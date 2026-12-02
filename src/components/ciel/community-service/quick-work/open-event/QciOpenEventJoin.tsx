"use client";

/**
 * QCI open event, student (CIEL_PK_QCI_Open_Event_v4): opened from the join link. One tap to register
 * with the CIEL profile, then the volunteer pass. On the day the student scans the live QR (the phone's
 * camera opens `/qci/check/<join code>?c=<live code>`), or types the code, to check in and out. A
 * student who scans without registering can join at the venue as a walk-in. Marshals also get a small
 * desk: the live QR and "mark present" for students without a phone. After check-in the student adds one
 * photo and a caption as proof; once the record is approved the hours show on their Quick Impact Log.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { QCI_BLANK_FORM, QCI_CLOSE_MAX, QCI_STAGE_LABEL, QCI_STATUS_META, activityLabel, qciDeviceId, qciEnded, qciFormatHours, qciLocation, qciStatusLabel, qciStatusOf, winShort, qciWhere, t12, windowsOf } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, qciProofPresignPath, type QciCheckResult, type QciJoinView } from "@/utils/qciOpenEventApi";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import { Errors, EventFacts, Field, Hero, Icon, LiveQr, PassCard, QciShell, Row, ScanResultModal, Summary, qciFileHash, useToast } from "./QciOpenEventUi";
import { stringsOf } from "./QciOpenEventLead";

export default function QciOpenEventJoin({ code, liveCode = "" }: { code: string; liveCode?: string }) {
    const router = useRouter();
    const [toast, setToast] = useToast();
    const [view, setView] = useState<QciJoinView | null>(null);
    const [notReady, setNotReady] = useState("");
    const [errors, setErrors] = useState<string[]>([]);
    const [consent, setConsent] = useState(false);
    const [remind, setRemind] = useState(false);
    const [busy, setBusy] = useState(false);
    const [typed, setTyped] = useState(liveCode);
    const [result, setResult] = useState<QciCheckResult | null>(null);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const t = window.setInterval(() => setNow(Date.now()), 30_000);
        return () => window.clearInterval(t);
    }, []);
    const [deskQ, setDeskQ] = useState("");
    const [proof, setProof] = useState<{ file: File | null; preview: string; caption: string; honest: boolean; replacing: boolean }>({
        file: null,
        preview: "",
        caption: "",
        honest: false,
        replacing: false,
    });
    const autoTried = useRef(false);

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

    // Drop the live code from the address bar once used, so a refresh does not scan again.
    const clearLiveParam = useCallback(() => {
        if (liveCode) router.replace(`${QUICK_WORK_HREF}?join=${encodeURIComponent(code)}`);
    }, [code, liveCode, router]);

    const scan = useCallback(
        async (kind: "in" | "out", withConsent = false) => {
            if (!view) return;
            const clean = typed.replace(/\s+/g, "");
            if (!/^\d{6}$/.test(clean)) {
                setErrors(["Type the 6-digit code shown under the live QR."]);
                return;
            }
            setBusy(true);
            setErrors([]);
            try {
                const where = view.event.online ? null : await qciLocation();
                const r = await qciApi.check(view.event.id, {
                    kind,
                    code: clean,
                    ...(where ? { lat: where.lat, lng: where.lng } : {}),
                    deviceId: qciDeviceId() || undefined,
                    ...(withConsent ? { consent: true, whatsappReminders: remind } : {}),
                });
                setView(r.view);
                setResult(r);
                setTyped("");
                clearLiveParam();
            } catch (err) {
                if (err instanceof QciApiError && err.code === "NOT_REGISTERED") {
                    // Not registered: the walk-in form is already on screen; it needs the consent box.
                    setErrors(["Agree to the attendance recording and photo proof to register."]);
                } else {
                    setErrors(err instanceof QciApiError ? err.messages : ["Could not record the scan. Try again."]);
                }
            } finally {
                setBusy(false);
            }
        },
        [view, typed, remind, clearLiveParam],
    );

    // Opened from the live QR: check in straight away (check-out always asks first).
    useEffect(() => {
        if (!view || !liveCode || autoTried.current) return;
        if (view.event.stage !== "live") return;
        const reg = view.registration;
        if (reg && !reg.checkInAt) {
            autoTried.current = true;
            void scan("in");
        }
    }, [view, liveCode, scan]);

    if (notReady || !view) {
        return (
            <QciShell stage="draft" title="Open event" sub={notReady ? "Join link" : "Loading…"}>
                <Hero stage="draft" role="student" title={notReady ? "Nothing to join yet" : "Opening the event…"} intro={notReady ? "The join link starts working once faculty endorses the event." : undefined} />
                <div className="sheet">
                    {notReady ? (
                        <>
                            <p className="hint">Check back when the lead shares the link.</p>
                            {/endorse/i.test(notReady) ? null : <p className="note warn">{notReady}</p>}
                        </>
                    ) : (
                        <p className="hint">Loading…</p>
                    )}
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
    const shell = (title: string, intro: string, body: ReactNode) => (
        <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · viewing as Student`} summary={summary} toast={toast}>
            <Hero stage={e.stage} role="student" title={title} intro={intro} />
            <div className="sheet">{body}</div>
            {result ? <ScanResultModal kind={result.kind} at={result.at} checks={result.checks} onClose={() => setResult(null)} /> : null}
        </QciShell>
    );
    /** The live window note (design): what is open now, until when, and what to do once it closes. */
    const winHint = (kind: "in" | "out") => {
        const w = windowsOf({ ...QCI_BLANK_FORM, ...stringsOf(e) });
        if (!w) return null;
        const pk = new Date(now + 5 * 3600e3);
        const T = pk.getUTCHours() * 60 + pk.getUTCMinutes();
        const left = (m: number) => (m <= 60 ? `, ${m} ${m === 1 ? "minute" : "minutes"} left` : "");
        const note = (cls: string, txt: string) => (
            <p className={`note ${cls}`} style={{ margin: "14px 0 0" }} data-testid="qci-win-hint">
                {txt}
            </p>
        );
        if (kind === "in") {
            if (T < w.inOpen) return note("info", `Check-in opens at ${t12(w.inOpen)}.`);
            if (T > w.inClose) return note("warn", `Check-in closed at ${t12(w.inClose)}. Ask a marshal to mark you present.`);
            return note("info", `Check-in is open until ${t12(w.inClose)}${left(w.inClose - T)}.`);
        }
        if (w.outOpen !== null && T < w.outOpen) return note("info", `Check-out opens at ${t12(w.outOpen)}. Leaving earlier? Tell a marshal.`);
        if (T > w.outClose) return note("warn", `Check-out closed at ${t12(w.outClose)}. Your team lead will confirm when you left.`);
        return note("info", `Check-out is open until ${t12(w.outClose)}${left(w.outClose - T)}.`);
    };
    const pass = <PassCard e={e} name={me?.name || ""} studentId={me?.studentId || ""} registered={Boolean(reg)} walkIn={reg?.walkIn} att={reg} />;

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

    const markPresent = async (regId: string, name: string) => {
        setBusy(true);
        try {
            const v = await qciApi.present(e.id, regId);
            if (v.role === "student") setView(v);
            setDeskQ("");
            setToast(`${name} marked present. Flagged for review.`);
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : "Could not mark present.");
        } finally {
            setBusy(false);
        }
    };

    const submitProof = async () => {
        if (!proof.file) return setToast("Add one photo first.");
        if (!proof.caption.trim()) return setToast("Add a one-line caption.");
        if (!proof.honest) return setToast("Tick the declaration to submit.");
        setBusy(true);
        try {
            const sha256 = await qciFileHash(proof.file);
            const url = await uploadFileViaPresign(qciProofPresignPath(e.id), proof.file);
            setView(
                await qciApi.saveProof(e.id, {
                    url,
                    name: proof.file.name,
                    type: proof.file.type || "image/jpeg",
                    size: proof.file.size,
                    caption: proof.caption.trim(),
                    honest: true,
                    ...(sha256 ? { sha256 } : {}),
                }),
            );
            if (proof.preview) URL.revokeObjectURL(proof.preview);
            setProof({ file: null, preview: "", caption: "", honest: false, replacing: false });
            setToast("Proof submitted");
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : err instanceof Error ? err.message : "Could not submit your proof.");
        } finally {
            setBusy(false);
        }
    };

    const canProof = e.stage === "live" || e.stage === "proof";
    const proofBlock =
        reg && reg.checkInAt && !reg.isLead ? (
            reg.hasProof && !proof.replacing ? (
                <>
                    <h3>Your proof</h3>
                    <div className="ev" style={{ maxWidth: 340 }} data-testid="qci-my-proof">
                        <div className="thumb">
                            {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 link of the student's own photo */}
                            {reg.proofUrl ? <img src={reg.proofUrl} alt="" /> : <Icon name="photo" />}
                        </div>
                        <div className="meta">
                            <small>{reg.proofName || "photo"}</small>
                            <b style={{ fontSize: 14 }}>{reg.proofCaption}</b>
                        </div>
                    </div>
                    {canProof ? (
                        <p style={{ margin: "10px 0 0" }}>
                            <button type="button" className="linkbtn" onClick={() => setProof((p) => ({ ...p, caption: reg.proofCaption || "", replacing: true }))}>
                                Replace proof
                            </button>
                        </p>
                    ) : null}
                </>
            ) : !canProof ? (
                <p className="note warn">No proof was added before the lead submitted the record, so no hours are credited for this event.</p>
            ) : (
                <>
                    <h3>Your proof</h3>
                    <label className="drop" htmlFor="proofFile">
                        <Icon name="photo" />
                        <b>{proof.file ? proof.file.name : "Take or choose one photo"}</b>
                        <span>Show yourself taking part. One photo is enough.</span>
                        <input
                            type="file"
                            id="proofFile"
                            accept="image/*"
                            onChange={(ev) => {
                                const f = ev.target.files?.[0] ?? null;
                                if (proof.preview) URL.revokeObjectURL(proof.preview);
                                setProof((p) => ({ ...p, file: f, preview: f ? URL.createObjectURL(f) : "" }));
                            }}
                            data-testid="qci-proof-file"
                        />
                    </label>
                    {proof.preview ? (
                        <div className="ev" style={{ maxWidth: 340, marginBottom: 10 }}>
                            <div className="thumb">
                                {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the chosen photo */}
                                <img src={proof.preview} alt="" />
                            </div>
                        </div>
                    ) : null}
                    <label className="l" htmlFor="proofCaption" style={{ marginTop: 16 }}>
                        Caption <span className="req">*</span>
                    </label>
                    <input
                        className="in"
                        id="proofCaption"
                        maxLength={QCI_CLOSE_MAX.caption}
                        placeholder="One line: what are you doing in this photo?"
                        value={proof.caption}
                        onChange={(ev) => setProof((p) => ({ ...p, caption: ev.target.value }))}
                        data-testid="qci-proof-caption"
                    />
                    <label className="check">
                        <input type="checkbox" checked={proof.honest} onChange={(ev) => setProof((p) => ({ ...p, honest: ev.target.checked }))} data-testid="qci-proof-honest" />
                        <span>I took part in this event myself, and I have not claimed these hours in another service log or academic report.</span>
                    </label>
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => void submitProof()} data-testid="qci-proof-submit">
                            {busy ? "Uploading…" : "Submit proof"}
                        </button>
                    </div>
                </>
            )
        ) : null;

    const consentBoxes = (
        <>
            <label className="check">
                <input type="checkbox" checked={consent} onChange={(ev) => setConsent(ev.target.checked)} data-testid="qci-consent" />
                <span>
                    I agree that my attendance is recorded by {e.online ? "a live session code" : "QR scan and location at the venue"}, and I will add my own photo as
                    proof.
                </span>
            </label>
            <label className="check">
                <input type="checkbox" checked={remind} onChange={(ev) => setRemind(ev.target.checked)} />
                <span>
                    Send me reminders from CIEL PK about this event on WhatsApp, so I do not miss check-in or check-out. Reminders in the app and by email are
                    always on. WhatsApp reminders start once CIEL PK switches them on.
                </span>
            </label>
        </>
    );

    const detailsBlock = (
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
        </>
    );

    const codeBox = (kind: "in" | "out", label: string, walkIn = false) => (
        <>
            <Field id="liveCodeIn" label="Live code" hint="Scan the QR on the lead’s or a marshal’s screen with your phone camera, or type the 6-digit code shown under it.">
                <input
                    className="in"
                    id="liveCodeIn"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={7}
                    placeholder="123 456"
                    value={typed}
                    onChange={(ev) => setTyped(ev.target.value.replace(/[^\d ]/g, ""))}
                    data-testid="qci-live-input"
                />
            </Field>
            <Errors errors={errors} id="errBoxScan" />
            <div className="actbar flat">
                <button
                    type="button"
                    className="btn primary"
                    disabled={busy}
                    onClick={() => {
                        if (walkIn && !consent) {
                            setErrors(["Agree to the attendance recording and photo proof to register."]);
                            return;
                        }
                        void scan(kind, walkIn);
                    }}
                    data-testid={`qci-scan-${kind}`}
                >
                    {busy ? (e.online ? "Checking…" : "Checking your location…") : label}
                </button>
            </div>
        </>
    );

    const marshalDesk =
        view.desk && e.stage === "live" ? (
            <>
                <hr />
                <div className="row-between">
                    <h3>Marshal desk</h3>
                    <span className="badge">You are a marshal</span>
                </div>
                <LiveQr eventId={e.id} joinCode={e.joinCode || ""} online={e.online} radiusMeters={e.radiusMeters} />
                <h3>No phone or no signal?</h3>
                <p className="hint" style={{ margin: "-6px 0 10px" }}>
                    Find the student and mark them present. Manual entries are flagged for the lead’s review.
                </p>
                <input className="in" aria-label="Find a registered student" placeholder="Search registered students by name or ID" value={deskQ} onChange={(ev) => setDeskQ(ev.target.value)} />
                <div style={{ marginTop: 8 }}>
                    {(deskQ.trim()
                        ? view.desk
                              .filter((p) => !p.checkedIn && (p.name.toLowerCase().includes(deskQ.trim().toLowerCase()) || p.studentId.toLowerCase().includes(deskQ.trim().toLowerCase())))
                              .slice(0, 5)
                        : []
                    ).map((p) => (
                        <div key={p.id} className="person">
                            <div className="who">
                                <b>{p.name}</b>
                                <small>{p.studentId || "Student ID"}</small>
                            </div>
                            <div className="side">
                                <button type="button" className="btn sm" disabled={busy} onClick={() => void markPresent(p.id, p.name)}>
                                    Mark present
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            </>
        ) : null;

    /* ---------- live: check in / out, or join at the venue ---------- */
    if (e.stage === "live") {
        if (!reg) {
            return shell(
                "Join at the venue",
                "You scanned the live code without registering first.",
                <>
                    {pass}
                    {view.blockReason && /removed you/.test(view.blockReason) ? (
                        <p className="note warn">{view.blockReason}</p>
                    ) : (
                        <>
                            {detailsBlock}
                            <p className="note warn" style={{ marginTop: 14 }}>
                                Registering at the venue is recorded as a walk-in and reviewed by the lead.
                            </p>
                            {consentBoxes}
                            {codeBox("in", "Register and check in", true)}
                        </>
                    )}
                </>,
            );
        }
        if (!reg.checkInAt) {
            return shell(
                `Check in ${e.online ? "to the session" : "at the venue"}`,
                "Scan the live code on the lead’s or a marshal’s screen when you arrive.",
                <>
                    {pass}
                    {codeBox("in", "Check in")}
                    {winHint("in")}
                    {marshalDesk}
                </>,
            );
        }
        if (!reg.checkOutAt) {
            return shell(
                "You’re checked in",
                "Scan again when you leave. Your hours run from check-in to check-out.",
                <>
                    {pass}
                    {!e.online && reg.gpsOk === false ? <p className="note warn">Your location was outside the venue radius, or not shared. It is recorded and flagged for the lead.</p> : null}
                    {codeBox("out", "Check out")}
                    {winHint("out")}
                    <hr />
                    {proofBlock}
                    {marshalDesk}
                </>,
            );
        }
        return shell(
            "You’re checked out",
            "Add your proof now, or within 48 hours after the event.",
            <>
                {pass}
                <p className="note info">
                    <b>{qciFormatHours(reg.minutes ?? 0)} hours recorded</b>
                    {e.breakMinutes > 0 ? `, after the ${e.breakMinutes}-minute break` : ""}. They count once faculty and CIEL PK approve.
                </p>
                {proofBlock}
                {marshalDesk}
            </>,
        );
    }

    /* ---------- after the event ---------- */
    if (qciEnded(e.stage)) {
        if (!reg) return shell("You did not register", "There is no record for you on this event.", <p className="hint">Only students who registered and checked in receive hours.</p>);
        if (!reg.checkInAt) return shell("No check-in recorded", "You registered but did not check in, so there are no hours for this event.", pass);
        const times = (
            <p className={`note ${reg.checkOutAt || reg.adjustedOutAt ? "info" : "warn"}`}>
                {reg.checkOutAt || reg.adjustedOutAt ? (
                    <>
                        <b>{qciFormatHours(reg.minutes ?? 0)} hours recorded</b>
                        {e.breakMinutes > 0 ? `, after the ${e.breakMinutes}-minute break` : ""}. They count once faculty and CIEL PK approve.
                    </>
                ) : (
                    <>
                        <b>No check-out scan.</b> The lead confirms when you left before your hours are calculated.
                    </>
                )}
            </p>
        );
        if (e.stage === "proof") {
            return shell(
                reg.hasProof ? "Proof received" : "Add your proof",
                "One photo and one line. The event description comes from your team lead.",
                <>
                    {pass}
                    {times}
                    {proofBlock}
                </>,
            );
        }
        const status = qciStatusOf(reg, e.stage);
        const ok = status === "verified" || status === "cleared";
        const approved = e.stage === "approved";
        const credited = approved && (reg.creditedMinutes ?? 0) > 0;
        const waitMsg: Record<string, string> = {
            faculty: `${e.facultyName} is reviewing the event record.`,
            host: `${e.host} is confirming the event took place.`,
            ciel: "CIEL PK is giving final approval.",
        };
        const line = credited
            ? "Verified by the system, your faculty and CIEL PK."
            : approved && ok
              ? reg.creditNote || "This time is already claimed in another log, so it was not credited again."
              : ok
                ? `${waitMsg[e.stage] || ""} Your hours count once approval is complete.`
                : status === "noproof"
                  ? "No proof was added in time, so no hours are credited."
                  : status === "rejected"
                    ? "Your attendance was not credited after review."
                    : "Your attendance is still being reviewed.";
        return shell(
            credited ? `${qciFormatHours(reg.creditedMinutes ?? 0)} hours added to your Quick Impact Log` : "Your record for this event",
            line,
            <>
                {pass}
                <div className="fc">
                    <dl className="fc-body" style={{ margin: 0 }}>
                        <Row k="What we did">{view.summary || ""}</Row>
                        <Row k="Your caption">{reg.proofCaption || ""}</Row>
                        <Row k="Your hours">{credited ? `${qciFormatHours(reg.creditedMinutes ?? 0)} h` : ok && !approved ? `${qciFormatHours(reg.minutes ?? 0)} h` : "0 h"}</Row>
                        <Row k="Status">
                            <span className={`pill ${QCI_STATUS_META[status][1]}`}>
                                {approved && !credited && (status === "verified" || status === "cleared") ? "Not credited" : qciStatusLabel(status, e.stage)}
                            </span>
                        </Row>
                    </dl>
                </div>
            </>,
        );
    }

    /* ---------- registration open ---------- */
    if (reg) {
        return shell(
            "You’re registered",
            "First stamp collected. Nothing else to do until the day.",
            <>
                {pass}
                {reg.marshal ? (
                    <p className="note info">
                        <b>You are a marshal.</b> On the day you can show the live code and mark students who have no phone, from this page.
                    </p>
                ) : null}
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
            </>,
        );
    }

    return shell(
        "You’re invited",
        "Opened from the join link. One tap to register, then collect five stamps.",
        <>
            {pass}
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
                    {detailsBlock}
                    {consentBoxes}
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => void register()} data-testid="qci-register">
                            {busy ? "Registering…" : "Register for this event"}
                        </button>
                    </div>
                </>
            )}
        </>,
    );
}
