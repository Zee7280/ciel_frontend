"use client";

/**
 * QCI v6 marshal desk, on a marshal's (or the lead's) own phone: show the changing check-in QR, find a
 * student, "Mark present" with a photo for someone with no phone (up to 15 each), and "Left early" /
 * "Check out" with Undo. Names and check-in state only: no photos or contact details.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import QRCode from "react-qr-code";
import { Modal, Notice, QciPage, Stats, errorsOf, useToast } from "../../open-event/QciOpenEventUi";
import { StagePill } from "../shared/QciV6Shared";
import { qciV6LeadApi, qciV6StudentApi } from "@/utils/qciV6Api";
import type { QciV6MarshalDesk as Desk, QciV6QrView } from "@/utils/qciV6Types";
import { fileToJpeg, getGps, uploadPhoto } from "./QciV6Cameras";
import { currentWho, type QciV6Who } from "./qciV6Session";
import { deskMatches } from "./qciV6StudentUtil";
import "./qci-v6-student.css";

type Row = Desk["roster"][number];
const PAGE = 25;

function MarkModal({ desk, row, onDone, onClose }: { desk: Desk; row: Row; onDone: () => void; onClose: () => void }) {
    const [file, setFile] = useState<File | null>(null);
    const [url, setUrl] = useState("");
    const [err, setErr] = useState("");
    const [busy, setBusy] = useState(false);
    const gps = useRef<ReturnType<typeof getGps> | null>(null);
    useEffect(() => {
        gps.current = getGps(8000);
    }, []);
    useEffect(() => () => (url ? URL.revokeObjectURL(url) : undefined), [url]);
    const full = desk.myMarks >= desk.cap;

    const save = async () => {
        if (!file) return setErr("Take a photo of the student first.");
        setBusy(true);
        setErr("");
        try {
            const blob = await fileToJpeg(file, 1280, false);
            const key = await uploadPhoto((b) => qciV6StudentApi.presignPhoto(desk.eventId, { kind: "mark", ...b }), blob);
            const where = gps.current ? await gps.current : null;
            await qciV6LeadApi.markPresent<unknown>(desk.eventId, row.id, { photoKey: key, gps: where ?? undefined });
            onDone();
        } catch (e) {
            setErr(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal
            title={
                <span>
                    <span className="qv6s-eyebrow">Mark present by hand</span>
                    {row.name}
                </span>
            }
            onClose={() => !busy && onClose()}
        >
            <div className="qv6s" data-testid="qv6-mark">
                <p className="muted" style={{ marginTop: -6 }}>
                    {[row.studentId, row.department].filter(Boolean).join(", ")}
                </p>
                <p className="lbl" style={{ fontWeight: 700, margin: "12px 0 6px" }}>
                    1. Take a photo of the student
                </p>
                {url ? (
                    <>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img className="qv6s-photo" src={url} alt={`Photo of ${row.name}`} />
                        <div className="qv6s-center">
                            <button
                                type="button"
                                className="qv6s-link"
                                disabled={busy}
                                onClick={() => {
                                    setFile(null);
                                    setUrl("");
                                }}
                            >
                                Retake
                            </button>
                        </div>
                    </>
                ) : (
                    <label className="qv6s-drop">
                        <span className="ic" aria-hidden="true">
                            📷
                        </span>
                        <b>Open camera</b>
                        <span>With your own phone, at the venue. Your location is recorded too.</span>
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (!f) return;
                                setFile(f);
                                setUrl(URL.createObjectURL(f));
                                setErr("");
                            }}
                        />
                    </label>
                )}
                <p className="hint" style={{ marginTop: 10 }}>
                    You: {desk.myMarks} of {desk.cap} manual marks. Every manual mark has a photo of the student and is flagged for review.
                </p>
                {full ? <Notice tone="warn">You have reached the limit of {desk.cap} manual marks.</Notice> : null}
                {err ? <Notice tone="bad">{err}</Notice> : null}
                <button type="button" className="btn qv6s-wide" disabled={busy || full} onClick={() => void save()}>
                    {busy ? "Marking…" : "Mark present"}
                </button>
            </div>
        </Modal>
    );
}

export default function QciV6MarshalDesk({ id }: { id: string }) {
    const [who, setWho] = useState<QciV6Who | null>(null);
    const [desk, setDesk] = useState<Desk | null>(null);
    const [err, setErr] = useState("");
    const [qr, setQr] = useState<(QciV6QrView & { got: number }) | null>(null);
    const [qrErr, setQrErr] = useState("");
    const [q, setQ] = useState("");
    const [shown, setShown] = useState(PAGE);
    const [mark, setMark] = useState<Row | null>(null);
    const [full, setFull] = useState(false);
    const [busyId, setBusyId] = useState("");
    const [toast, setToast] = useToast();
    const [now, setNow] = useState(() => Date.now());

    const load = useCallback(
        async (quiet = false) => {
            try {
                setDesk(await qciV6LeadApi.desk(id));
                setErr("");
            } catch (e) {
                if (!quiet) setErr(errorsOf(e)[0]);
            }
        },
        [id],
    );

    useEffect(() => {
        const w = currentWho();
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setWho(w);
        if (w.kind === "student" && id) void load();
    }, [id, load]);

    const live = desk?.stage === "live";
    const running = desk?.stage === "open" || live;

    // Roster every 10 s while the event runs.
    useEffect(() => {
        if (!running) return;
        const t = window.setInterval(() => {
            if (document.visibilityState === "visible") void load(true);
        }, 10_000);
        return () => window.clearInterval(t);
    }, [running, load]);

    // The changing QR: fetch a new one as each 10-second QR runs out.
    useEffect(() => {
        if (!live) return;
        let alive = true;
        let timer = 0;
        const next = async () => {
            try {
                const v = await qciV6LeadApi.qr(id);
                if (!alive) return;
                setQr({ ...v, got: Date.now() });
                setQrErr("");
                timer = window.setTimeout(next, Math.max(1, v.secondsLeft) * 1000 + 250);
            } catch (e) {
                if (!alive) return;
                setQrErr(errorsOf(e)[0]);
                timer = window.setTimeout(next, 10_000);
            }
        };
        void next();
        return () => {
            alive = false;
            window.clearTimeout(timer);
        };
    }, [live, id]);

    useEffect(() => {
        if (!live) return;
        const t = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(t);
    }, [live]);

    // Full screen QR: keep the screen awake where the browser allows it.
    useEffect(() => {
        if (!full) return;
        let lock: { release: () => Promise<void> } | null = null;
        const nav = navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } };
        nav.wakeLock?.request("screen").then(
            (l) => (lock = l),
            () => undefined,
        );
        const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFull(false);
        window.addEventListener("keydown", onKey);
        return () => {
            window.removeEventListener("keydown", onKey);
            lock?.release().catch(() => undefined);
        };
    }, [full]);

    const left = async (r: Row, undo: boolean) => {
        setBusyId(r.id);
        try {
            await qciV6LeadApi.left<unknown>(id, r.id, undo);
            await load(true);
            if (!undo)
                setToast(`${r.name} left at ${new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Karachi" })}. Their hours stop then.`);
        } catch (e) {
            setToast(errorsOf(e)[0]);
        } finally {
            setBusyId("");
        }
    };

    const page = (inner: ReactNode) => (
        <div data-testid="qci-v6-desk">
            <QciPage stage={null} timeline={false} narrow backHref="/dashboard/student/paths/community-service/quick-work" backLabel="← Quick Impact" toast={toast}>
                <div className="qv6s qv6s-desk">{inner}</div>
            </QciPage>
        </div>
    );

    if (!who) return page(<p className="muted">Loading…</p>);
    if (who.kind === "anon")
        return page(
            <>
                <h2 className="qv6s-sh">Marshal desk</h2>
                <p className="qv6s-sub">Sign in with your student account to open the desk for your event.</p>
                <Link className="btn" href={`/login?next=${encodeURIComponent(`/qci/desk/${id}`)}`}>
                    Sign in
                </Link>
            </>,
        );
    if (who.kind === "other") return page(<Notice tone="warn">The marshal desk is for the event’s team lead and marshals. Sign in with your student account.</Notice>);
    if (err && !desk)
        return page(
            <>
                <Notice tone="bad">{err}</Notice>
                <button type="button" className="btn" onClick={() => void load()}>
                    Try again
                </button>
            </>,
        );
    if (!desk) return page(<p className="muted">Loading the desk…</p>);

    const own = desk.timeMode === "own";
    const list = desk.roster.filter((r) => deskMatches(r, q));
    const secs = qr ? Math.max(0, qr.secondsLeft - Math.floor((now - qr.got) / 1000)) : 0;

    return page(
        <>
            <div className="row between" style={{ marginBottom: 6 }}>
                <span className="eyebrow">Marshal desk</span>
                <StagePill info={desk} />
            </div>
            <h2 className="qv6s-sh">{desk.title}</h2>
            <p className="qv6s-sub">{desk.window.line}</p>
            <Stats
                items={[
                    [desk.stats.registered, "registered"],
                    [desk.stats.checkedIn, "checked in"],
                    [desk.stats.onsite, "here now"],
                ]}
            />
            {live ? (
                <section className="card" aria-label="Check-in QR">
                    <h2>{own ? "Scan in. Scan out." : "Scan to check in"}</h2>
                    {qr ? (
                        <>
                            <div className="qv6s-qrbox" data-testid="qv6-desk-qr">
                                <QRCode value={qr.token} size={280} level="M" />
                            </div>
                            <p className="qv6s-hint">Changes in {secs} s. Photos of this QR stop working within 20 seconds.</p>
                            <div className="qv6s-center">
                                <button
                                    type="button"
                                    className="btn outline"
                                    onClick={() => {
                                        setFull(true);
                                        document.documentElement.requestFullscreen?.().catch(() => undefined);
                                    }}
                                >
                                    Show full screen
                                </button>
                            </div>
                        </>
                    ) : qrErr ? (
                        <Notice tone="warn">{qrErr}</Notice>
                    ) : (
                        <p className="muted">Loading the QR…</p>
                    )}
                </section>
            ) : desk.stage === "open" ? (
                <Notice>Check-in opens at {desk.window.inOpenText}. The QR appears here then.</Notice>
            ) : (
                <Notice>The event has ended. Nothing more to mark.</Notice>
            )}

            <section className="card">
                <div className="row between">
                    <h2 style={{ margin: 0 }}>Students</h2>
                    <span className="muted mini">
                        {desk.myMarks} of {desk.cap} manual marks
                    </span>
                </div>
                <p className="muted mini">Mark a student with no phone present with a photo. Tap “{own ? "Check out" : "Left early"}” for anyone who leaves without scanning.</p>
                <div className="field">
                    <label className="lbl sr" htmlFor="qv6DeskQ">
                        Find a student
                    </label>
                    <input
                        id="qv6DeskQ"
                        type="search"
                        placeholder="Find by name, student ID or department"
                        value={q}
                        onChange={(e) => {
                            setQ(e.target.value);
                            setShown(PAGE);
                        }}
                    />
                </div>
                {list.length ? (
                    <ul className="qv6s-roster">
                        {list.slice(0, shown).map((r) => {
                            const status = !r.checkInAt
                                ? "Registered"
                                : r.checkOutAt
                                  ? `${own ? "Checked out" : "Left early"} ${r.outText}`
                                  : `Checked in ${r.inText}${r.markedBy ? ` · marked by ${r.markedBy}` : ""}`;
                            return (
                                <li key={r.id}>
                                    <div>
                                        <b>
                                            {r.name}
                                            {r.isLead ? (
                                                <span className="tag" style={{ marginLeft: 6 }}>
                                                    Lead
                                                </span>
                                            ) : null}
                                        </b>
                                        <span className="muted mini">{[r.studentId, r.department].filter(Boolean).join(" · ")}</span>
                                        <div className="mini">{status}</div>
                                    </div>
                                    {live ? (
                                        <div className="acts">
                                            {!r.checkInAt ? (
                                                <button type="button" className="btn small" disabled={desk.myMarks >= desk.cap} onClick={() => setMark(r)}>
                                                    📷 Mark present
                                                </button>
                                            ) : r.checkOutAt ? (
                                                r.checkOutMode === "marshal" ? (
                                                    <button type="button" className="btn outline small" disabled={busyId === r.id} onClick={() => void left(r, true)}>
                                                        Undo
                                                    </button>
                                                ) : null
                                            ) : (
                                                <button type="button" className="btn outline small" disabled={busyId === r.id} onClick={() => void left(r, false)}>
                                                    🚪 {own ? "Check out" : "Left early"}
                                                </button>
                                            )}
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                ) : (
                    <p className="empty">{q ? "No student matches." : "No students registered yet."}</p>
                )}
                {list.length > shown ? (
                    <div className="qv6s-center">
                        <button type="button" className="btn outline small" onClick={() => setShown(shown + PAGE)}>
                            Show more ({list.length - shown})
                        </button>
                    </div>
                ) : null}
            </section>

            {mark ? (
                <MarkModal
                    desk={desk}
                    row={mark}
                    onClose={() => setMark(null)}
                    onDone={() => {
                        setToast(`${mark.name} marked present. Flagged for review.`);
                        setMark(null);
                        void load(true);
                    }}
                />
            ) : null}
            {full && qr ? (
                <div className="qv6s-fullqr" role="dialog" aria-modal="true" aria-label="Check-in QR, full screen">
                    <button
                        type="button"
                        className="btn outline small"
                        onClick={() => {
                            setFull(false);
                            if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
                        }}
                    >
                        Close
                    </button>
                    <h2 className="qv6s-sh">{desk.title}</h2>
                    <p className="muted">{own ? "Arriving? Scan, then take a selfie. Leaving? Scan again." : "Open your phone camera and scan, then take a quick selfie."}</p>
                    <QRCode value={qr.token} size={512} level="M" />
                    <p className="muted">
                        {own ? `${desk.stats.onsite} here now` : `${desk.stats.checkedIn} of ${desk.stats.registered} checked in`} · changes in {secs} s
                    </p>
                    <p className="muted mini">Photos of this QR stop working within 20 seconds.</p>
                </div>
            ) : null}
        </>,
    );
}
