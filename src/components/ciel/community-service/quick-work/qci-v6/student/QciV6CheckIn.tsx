"use client";

/**
 * QCI v6 check-in on the student's phone (prototype v6 `ciModalHtml`, `scanResult`, `outResult`, `typeOut`):
 * step 1 "Scan the QR on the screen" (rear camera; campus 1 read, online 2 reads from different QRs,
 * or "I joined the session on this same phone"), step 2 "Take a quick selfie" (live front camera),
 * then "Check me in". Come and go: "Check out · one scan". After it: the leaving-time form.
 * The server checks the QR the moment it is read (`scan`) and gives a ticket good for 3 minutes, which
 * goes with the check-in / check-out; a refused or stale scan sends the student back to scan (selfie kept).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { Modal, Notice, errorsOf } from "../../open-event/QciOpenEventUi";
import { dur, pktTime } from "../shared/QciV6Shared";
import { QciV6Error, qciV6StudentApi } from "@/utils/qciV6Api";
import type { QciV6CheckInResult, QciV6CheckOutResult, QciV6JoinView } from "@/utils/qciV6Types";
import { QrCamera, SelfieCamera, cameraFailureText, fileToJpeg, getGps, hasCameraApi, sha256Hex, uploadPhoto, type CameraFailure } from "./QciV6Cameras";
import { deviceId } from "./qciV6Session";
import { addRead, carriedIsFresh, pktHhmm, readQrText, secondsToNextQr, ticketGoodUntil, ticketIsLive, type QrRead } from "./qciV6StudentUtil";

/** Refusal codes the server sends for a scan (anything else is a plain error). */
const SCAN_CODES = new Set(["expired", "fake", "other", "join", "unknown", "single"]);

type Selfie = { blob: Blob; url: string; hash: string };

function Title({ eyebrow, children }: { eyebrow: string; children: ReactNode }) {
    return (
        <span>
            <span className="qv6s-eyebrow">{eyebrow}</span>
            {children}
        </span>
    );
}

export function CheckInModal({
    view,
    kind,
    carried,
    onCheckedIn,
    onCheckedOut,
    onClose,
}: {
    view: QciV6JoinView;
    kind: "in" | "out";
    /** A scan the phone's own camera opened (/qci/in), used as the first read. */
    carried: QrRead | null;
    onCheckedIn: (r: QciV6CheckInResult) => void;
    onCheckedOut: (r: QciV6CheckOutResult, inAt: string | null) => void;
    onClose: () => void;
}) {
    const ev = view.event;
    const id = ev.id;
    const joinCode = ev.joinCode || "";
    const inAt = view.registration?.checkInAt ?? null;
    const need = ev.online && kind === "in" ? 2 : 1;

    // A scan from the phone's own camera (/qci/in) counts as the first read while its QR can still be live.
    const [reads, setReads] = useState<QrRead[]>(() =>
        carried && kind === "in" && carriedIsFresh(carried.at, Date.now()) && readQrText(carried.text, joinCode).ok ? [carried] : [],
    );
    const [step, setStep] = useState<"scan" | "selfie">("scan");
    const [scanAt, setScanAt] = useState(0);
    const [cam, setCam] = useState(false);
    const [bad, setBad] = useState("");
    const [same, setSame] = useState(false);
    const [selfie, setSelfie] = useState<Selfie | null>(null);
    const [selfieCam, setSelfieCam] = useState(false);
    const [noCam, setNoCam] = useState(false);
    const [busy, setBusy] = useState<"" | "scan" | "submit">("");
    const [err, setErr] = useState("");
    const [nowMs, setNowMs] = useState(0);

    const readsRef = useRef(reads);
    const lastText = useRef("");
    const selfieRef = useRef<Selfie | null>(null);
    /** The server's ticket for the accepted scan, and until when (this phone's clock) it is still good. */
    const ticketRef = useRef<{ ticket: string; goodUntil: number } | null>(null);
    const uploadRef = useRef<Promise<string> | null>(null);
    const gpsRef = useRef<Promise<{ lat: number; lng: number; accuracy?: number } | null> | null>(null);
    const busyRef = useRef(false);
    const carriedSent = useRef(false);

    useEffect(() => {
        readsRef.current = reads;
    }, [reads]);
    useEffect(() => {
        selfieRef.current = selfie;
    }, [selfie]);
    // Campus: ask for the location as soon as the modal opens, so it is ready at "Check me in".
    useEffect(() => {
        if (!ev.online) gpsRef.current = getGps();
    }, [ev.online]);
    // "The next QR appears in N s."
    useEffect(() => {
        if (!(need === 2 && reads.length === 1 && step === "scan")) return;
        const t = window.setInterval(() => setNowMs(Date.now()), 250);
        return () => window.clearInterval(t);
    }, [need, reads.length, step]);
    useEffect(
        () => () => {
            if (selfieRef.current) URL.revokeObjectURL(selfieRef.current.url);
        },
        [],
    );

    const startUpload = useCallback(
        (blob: Blob) => {
            const p = uploadPhoto((b) => qciV6StudentApi.presignPhoto(id, { kind: "selfie", ...b }), blob);
            p.catch(() => undefined);
            uploadRef.current = p;
        },
        [id],
    );

    /** Back to "Scan the QR" with the server's reason; the selfie is kept. */
    const backToScan = useCallback((why: string) => {
        ticketRef.current = null;
        readsRef.current = [];
        setReads([]);
        lastText.current = "";
        setBad(why);
        setStep("scan");
        setCam(false);
    }, []);

    const submitIn = useCallback(
        async (isSame: boolean) => {
            const s = selfieRef.current;
            if (!s) {
                setErr("Take your selfie.");
                return;
            }
            const t = ticketRef.current;
            if (!isSame && (!t || !ticketIsLive(t.goodUntil, Date.now()))) {
                backToScan(t ? "Your scan is more than 3 minutes old. Scan the QR on the screen again." : "");
                return;
            }
            if (busyRef.current) return;
            busyRef.current = true;
            setBusy("submit");
            setErr("");
            try {
                if (!uploadRef.current) startUpload(s.blob);
                let key: string;
                try {
                    key = await (uploadRef.current as Promise<string>);
                } catch (e) {
                    uploadRef.current = null;
                    throw e;
                }
                const gps = gpsRef.current ? await gpsRef.current : null;
                const res = await qciV6StudentApi.checkIn(id, {
                    ...(isSame ? { sameDevice: true } : { ticket: t?.ticket }),
                    selfie: { key, hash: s.hash },
                    gps: gps ?? undefined,
                    deviceId: deviceId(),
                });
                onCheckedIn(res);
            } catch (e) {
                if (e instanceof QciV6Error && SCAN_CODES.has(e.code)) backToScan(e.messages[0] || "Scan the QR on the screen again.");
                else setErr(errorsOf(e)[0]);
            } finally {
                busyRef.current = false;
                setBusy("");
            }
        },
        [id, onCheckedIn, startUpload, backToScan],
    );

    const submitOut = useCallback(
        async (ticket: string) => {
            if (busyRef.current) return;
            busyRef.current = true;
            setBusy("submit");
            setErr("");
            try {
                const gps = gpsRef.current ? await gpsRef.current : null;
                const res = await qciV6StudentApi.checkOut(id, { ticket, gps: gps ?? undefined });
                onCheckedOut(res, inAt);
            } catch (e) {
                const msg = errorsOf(e)[0];
                if (e instanceof QciV6Error && SCAN_CODES.has(e.code)) backToScan(msg);
                else {
                    backToScan("");
                    setErr(msg);
                }
            } finally {
                busyRef.current = false;
                setBusy("");
            }
        },
        [id, onCheckedOut, inAt, backToScan],
    );

    /** The server checks the QR the moment it is read and answers with a ticket (good for 3 minutes). */
    const requestTicket = useCallback(
        async (useReads: QrRead[]) => {
            if (busyRef.current) return;
            busyRef.current = true;
            setBusy("scan");
            setErr("");
            let got: { ticket: string; goodUntil: number } | null = null;
            try {
                const t = await qciV6StudentApi.scan(id, { scans: useReads.slice(-need).map((r) => r.text), purpose: kind });
                got = { ticket: t.ticket, goodUntil: ticketGoodUntil(Date.now()) };
            } catch (e) {
                readsRef.current = [];
                setReads([]);
                const msg = errorsOf(e)[0];
                // A refused QR: say why and keep the camera on for the next one.
                if (e instanceof QciV6Error && SCAN_CODES.has(e.code)) setBad(msg);
                else {
                    setErr(msg);
                    setCam(false);
                }
            } finally {
                busyRef.current = false;
                setBusy("");
            }
            if (!got) return;
            ticketRef.current = got;
            setCam(false);
            setBad("");
            if (kind === "out") {
                void submitOut(got.ticket);
                return;
            }
            setScanAt(Date.now());
            setStep("selfie");
            if (selfieRef.current) void submitIn(false);
        },
        [id, need, kind, submitIn, submitOut],
    );

    // A fresh scan carried from /qci/in goes to the server straight away (campus: it is the one read needed).
    useEffect(() => {
        if (carriedSent.current) return;
        carriedSent.current = true;
        if (readsRef.current.length >= need) void requestTicket(readsRef.current);
    }, [need, requestTicket]);

    const onText = useCallback(
        (text: string) => {
            if (busyRef.current || text === lastText.current) return;
            lastText.current = text;
            const r = readQrText(text, joinCode);
            if (!r.ok) {
                setBad(r.why);
                return;
            }
            setBad("");
            const next = addRead(readsRef.current, { text, slot: r.slot, at: Date.now() });
            readsRef.current = next;
            setReads(next);
            if (next.length >= need) void requestTicket(next);
        },
        [joinCode, need, requestTicket],
    );

    const onCamFail = useCallback((k: CameraFailure) => {
        setCam(false);
        setErr(cameraFailureText(k));
    }, []);

    const onSelfieFail = useCallback((k: CameraFailure) => {
        setSelfieCam(false);
        if (k === "none") setNoCam(true);
        else setErr(cameraFailureText(k));
    }, []);

    const takeSelfie = async (blob: Blob) => {
        setSelfieCam(false);
        setErr("");
        const hash = await sha256Hex(blob);
        const s = { blob, url: URL.createObjectURL(blob), hash };
        selfieRef.current = s;
        setSelfie(s);
        startUpload(blob);
    };

    const retake = () => {
        if (selfie) URL.revokeObjectURL(selfie.url);
        selfieRef.current = null;
        setSelfie(null);
        uploadRef.current = null;
        setSelfieCam(!noCam);
    };

    const eyebrow = kind === "out" ? "Check out · one scan" : `Check in · step ${step === "scan" ? 1 : 2} of 2`;
    const title = step === "scan" ? "Scan the QR on the screen" : "Take a quick selfie";

    return (
        <Modal
            title={<Title eyebrow={eyebrow}>{title}</Title>}
            onClose={() => {
                if (!busyRef.current) onClose();
            }}
        >
            <div className="qv6s" data-testid={`qv6-ci-${kind}-${step}`}>
                {step === "scan" ? (
                    <>
                        {cam ? (
                            <>
                                <QrCamera onText={onText} onFail={onCamFail} />
                                <div className="qv6s-center">
                                    <button type="button" className="qv6s-link" onClick={() => setCam(false)}>
                                        Stop camera
                                    </button>
                                </div>
                            </>
                        ) : (
                            <button
                                type="button"
                                className="qv6s-drop"
                                disabled={Boolean(busy)}
                                onClick={() => {
                                    setErr("");
                                    lastText.current = "";
                                    setCam(true);
                                }}
                            >
                                <span className="ic" aria-hidden="true">
                                    ⌗
                                </span>
                                <b>{busy === "scan" ? "Checking the QR…" : busy ? (kind === "out" ? "Checking you out…" : "Checking you in…") : "Open camera"}</b>
                                <span>
                                    {ev.online && kind === "in"
                                        ? "Point at the shared screen until two QRs are read, about 10 seconds."
                                        : kind === "out"
                                          ? "Point at the same QR on your way out."
                                          : "Point at the QR on the screen at the entrance."}
                                </span>
                            </button>
                        )}
                        <div role="status" aria-live="polite">
                            {busy === "scan" && cam ? (
                                <Notice>Checking the QR…</Notice>
                            ) : bad ? (
                                <Notice tone="warn">
                                    <b>Not accepted.</b> {bad}
                                </Notice>
                            ) : need === 2 && reads.length === 1 ? (
                                <Notice>
                                    <b>1 of 2 read.</b> Keep the camera on the screen. The next QR appears in {secondsToNextQr(Math.max(nowMs, reads[0]?.at ?? 0))} s.
                                </Notice>
                            ) : null}
                        </div>
                        {ev.online && kind === "in" ? (
                            <p style={{ margin: "14px 0 0" }}>
                                <button
                                    type="button"
                                    className="qv6s-link"
                                    onClick={() => {
                                        setCam(false);
                                        setSame(true);
                                        setBad("");
                                        setScanAt(Date.now());
                                        setStep("selfie");
                                    }}
                                >
                                    I joined the session on this same phone
                                </button>
                            </p>
                        ) : null}
                    </>
                ) : (
                    <>
                        <Notice>
                            {same
                                ? "No QR on this phone, so please answer every presence check during the session."
                                : `✓ QR accepted at ${scanAt ? pktTime(new Date(scanAt).toISOString()) : ""}.`}
                        </Notice>
                        {selfie ? (
                            <>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img className="qv6s-selfie" src={selfie.url} alt="Your selfie" />
                                <div className="qv6s-center">
                                    <button type="button" className="qv6s-link" onClick={retake} disabled={Boolean(busy)}>
                                        Retake
                                    </button>
                                </div>
                                <button type="button" className="btn qv6s-wide" disabled={Boolean(busy)} onClick={() => void submitIn(same)}>
                                    {busy ? "Checking you in…" : "Check me in"}
                                </button>
                            </>
                        ) : selfieCam ? (
                            <SelfieCamera onSnap={(b) => void takeSelfie(b)} onFail={onSelfieFail} />
                        ) : noCam ? (
                            <label className="qv6s-drop">
                                <span className="ic" aria-hidden="true">
                                    📷
                                </span>
                                <b>Choose a photo</b>
                                <span>Only because this device has no camera.</span>
                                <input
                                    type="file"
                                    accept="image/*"
                                    capture="user"
                                    onChange={async (e) => {
                                        const f = e.target.files?.[0];
                                        e.target.value = "";
                                        if (!f) return;
                                        try {
                                            await takeSelfie(await fileToJpeg(f, 480, true));
                                        } catch (x) {
                                            setErr(errorsOf(x)[0]);
                                        }
                                    }}
                                />
                            </label>
                        ) : (
                            <button
                                type="button"
                                className="qv6s-drop"
                                onClick={() => {
                                    setErr("");
                                    if (hasCameraApi()) setSelfieCam(true);
                                    else setNoCam(true);
                                }}
                            >
                                <span className="ic" aria-hidden="true">
                                    📷
                                </span>
                                <b>Open front camera</b>
                                <span>It opens here on the page. Gallery photos are not accepted.</span>
                            </button>
                        )}
                    </>
                )}
                {err ? <Notice tone="bad">{err}</Notice> : null}
            </div>
        </Modal>
    );
}

const WARN_RE = /outside|flagged|also used|walk-in|Joined on one phone/i;

/** "You’re checked in" with the checks and what happens next. */
export function InResult({ res, own, onClose }: { res: QciV6CheckInResult; own: boolean; onClose: () => void }) {
    return (
        <Modal title="You’re checked in" onClose={onClose}>
            <div className="qv6s" data-testid="qv6-in-result">
                <div className="qv6s-stamp">
                    <div>
                        <span aria-hidden="true">✓</span>
                        <b>{pktTime(new Date().toISOString())}</b>
                    </div>
                </div>
                <ul className="qv6s-checks">
                    {res.checks.map((c) => {
                        const warn = WARN_RE.test(c);
                        return (
                            <li key={c} className={warn ? "warn" : ""}>
                                <span aria-hidden="true">{warn ? "!" : "✓"}</span>
                                {c}
                            </li>
                        );
                    })}
                </ul>
                <Notice>
                    {own ? (
                        "Your time is running. Scan the same QR when you leave."
                    ) : (
                        <>
                            <b>{dur(res.minutes)}</b> added to your hours, pending approval. Nothing else to do.
                        </>
                    )}
                </Notice>
                <button type="button" className="btn" onClick={onClose}>
                    Done
                </button>
            </div>
        </Modal>
    );
}

/** "You’re checked out" with the time and "The time is not right". */
export function OutResult({
    res,
    inAt,
    outAt,
    online,
    onClose,
    onWrongTime,
}: {
    res: QciV6CheckOutResult;
    inAt: string | null;
    outAt: string;
    online: boolean;
    onClose: () => void;
    onWrongTime: () => void;
}) {
    return (
        <Modal title="You’re checked out" onClose={onClose}>
            <div className="qv6s" data-testid="qv6-out-result">
                <p className="qv6s-big">{res.minutesText || dur(res.minutes)}</p>
                <p className="qv6s-bigsub">{inAt ? `${pktTime(inAt)} to ${pktTime(outAt)}. ` : ""}Added to your hours, pending approval.</p>
                {!online && res.outGpsOk === false ? <Notice tone="warn">You scanned out away from the venue, so the lead will check this.</Notice> : null}
                <div className="row">
                    <button type="button" className="btn" onClick={onClose}>
                        Done
                    </button>
                    <button type="button" className="qv6s-link" onClick={onWrongTime}>
                        The time is not right
                    </button>
                </div>
            </div>
        </Modal>
    );
}

/** "What time did you leave?" (come and go): typed leaving time, checked by the lead. */
export function LeaveTimeModal({ view, onSaved, onClose }: { view: QciV6JoinView; onSaved: (v: QciV6JoinView) => void; onClose: () => void }) {
    const reg = view.registration;
    const [time, setTime] = useState(pktHhmm(reg?.checkOutAt) || "");
    const [err, setErr] = useState("");
    const [busy, setBusy] = useState(false);
    const [openedAt] = useState(() => Date.now());
    if (!reg?.checkInAt) return null;
    const live = view.stage === "live";
    const endMs = view.window.endsAt ? Date.parse(view.window.endsAt) : Number.NaN;
    const topText = live && Number.isFinite(endMs) && openedAt < endMs ? pktTime(new Date(openedAt).toISOString()) : view.window.endText;
    const save = async () => {
        if (!/^\d{2}:\d{2}$/.test(time)) return setErr(`Enter a time between ${pktTime(reg.checkInAt)} and ${topText}.`);
        setBusy(true);
        setErr("");
        try {
            onSaved(await qciV6StudentApi.leaveTime(view.event.id, time));
        } catch (e) {
            setErr(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal title={<Title eyebrow={`You checked in at ${pktTime(reg.checkInAt)}`}>What time did you leave?</Title>} onClose={onClose}>
            <div className="qv6s" data-testid="qv6-leave-time">
                <div className={`field${err ? " invalid" : ""}`}>
                    <label className="lbl sr" htmlFor="qv6Out">
                        Leaving time
                    </label>
                    <input id="qv6Out" type="time" aria-label="Leaving time" value={time} onChange={(e) => setTime(e.target.value)} autoFocus />
                    <small className="hint" style={{ marginTop: 4 }}>
                        Between {pktTime(reg.checkInAt)} and {topText}. The team lead checks every time that is typed.
                    </small>
                    <div className="fieldfoot">
                        <small className="err">{err}</small>
                    </div>
                </div>
                <button type="button" className="btn" disabled={busy} onClick={() => void save()}>
                    {busy ? "Saving…" : "Save my time"}
                </button>
            </div>
        </Modal>
    );
}
