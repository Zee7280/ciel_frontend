"use client";

/**
 * QCI Open Event v6, team lead before and on the day: waiting for approval, registration open
 * (registration QR, sharing, partners, marshals, reminders) and the check-in desk (the changing
 * check-in QR, full screen, marking students with no phone, early leavers, presence checks, ending).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import QRCode from "react-qr-code";
import { Card, Hero, Modal, Notice, errorsOf } from "../../open-event/QciOpenEventUi";
import { ApprovalChain, longDate, pktTime } from "../shared/QciV6Shared";
import { qciV6LeadApi, qciV6Links, qciV6StudentApi } from "@/utils/qciV6Api";
import type { QciV6LeadView, QciV6QrView, QciV6RosterRow } from "@/utils/qciV6Types";
import {
    CrowdStats,
    EventCard,
    LeadOrgBlock,
    LeadRoster,
    MessagesBlock,
    PersonRow,
    getGps,
    photoForUpload,
    putToS3,
    type Act,
    type Notify,
} from "./QciV6LeadParts";
import { QCI_V6_LEAD_MAX, endEventText, marshalsWanted, plural, rosterMatch, whatsappShareUrl } from "./qciV6LeadRules";

const QR_SECONDS = 10;

/* ---------------- waiting for approval ---------------- */

export function LeadWaiting({ view, act }: { view: QciV6LeadView; act: Act }) {
    const e = view.event;
    const fac = e.facultyName || "Faculty";
    const t = view.timers.faculty;
    return (
        <>
            <Hero kicker="Team lead" title="Sent to faculty" desc={`${fac} has been asked to approve this event. Registration opens as soon as they do.`} />
            <Card>
                <ApprovalChain
                    steps={[
                        { who: "You", what: "Event created", state: "done" },
                        { who: fac, what: "Faculty, deciding now", state: "now" },
                        { who: "Registration", what: "Opens by itself", state: "wait" },
                        ...view.orgs.map((o) => ({ who: o.name, what: o.status === "confirmed" ? "Confirmed" : "Asked next. Needed to publish", state: (o.status === "confirmed" ? "done" : "wait") as "done" | "wait" })),
                    ]}
                />
                {t.escalated ? (
                    <Notice tone="warn">
                        <b>96 hours without an answer.</b> Escalated to CIEL PK, who can approve on the faculty’s behalf.
                    </Notice>
                ) : t.reminded ? (
                    <Notice tone="warn">
                        <b>48 hours without an answer.</b> A reminder went to {fac}.
                    </Notice>
                ) : (
                    <Notice>
                        If there is no answer in 48 hours, {fac} gets a reminder. After 96 hours, CIEL PK can approve instead.
                    </Notice>
                )}
            </Card>
            <EventCard view={view} />
            <div className="row">
                <button type="button" className="btn outline" disabled={!view.can.withdraw} onClick={() => void act(() => qciV6LeadApi.withdraw(e.id), "Back to draft")}>
                    Withdraw and edit
                </button>
            </div>
        </>
    );
}

/* ---------------- registration open ---------------- */

function SelfCheckIn({ view, live }: { view: QciV6LeadView; live: boolean }) {
    if (view.me.checkedIn || !view.event.joinCode) return null;
    return (
        <Notice tone="warn">
            <div className="qv6l-head" style={{ marginBottom: 0 }}>
                <span>
                    <b>Check yourself in too.</b> Your own attendance is verified like everyone else’s.
                    {live ? "" : " On the day, scan the check-in QR from your own phone."}
                </span>
                {live ? (
                    <Link className="btn small" href={qciV6Links.join(view.event.joinCode)} target="_blank" rel="noopener">
                        Check in as the lead
                    </Link>
                ) : null}
            </div>
        </Notice>
    );
}

export function LeadOpen({ view, act, notify }: { view: QciV6LeadView; act: Act; notify: Notify }) {
    const e = view.event;
    const link = e.joinUrl || (e.joinCode ? `${typeof window === "undefined" ? "" : window.location.origin}${qciV6Links.join(e.joinCode)}` : "");
    const own = e.timeMode === "own";
    const want = marshalsWanted(view.stats.registered);
    const copy = () => {
        try {
            navigator.clipboard.writeText(link).then(
                () => notify("Registration link copied"),
                () => notify(link),
            );
        } catch {
            notify(link);
        }
    };
    return (
        <>
            <Hero kicker="Team lead" title="Registration is open" desc="Share the link. Students register from their own verified CIEL account in one tap." />
            <Card testId="qv6-registration-qr">
                <div className="qv6l-qrwrap">
                    <div className="qv6-qr">{link ? <QRCode value={link} size={240} level="M" aria-label="Registration QR code" /> : null}</div>
                    <div>
                        <span className="eyebrow">Registration QR</span>
                        <div className="qv6l-code">Scan to register</div>
                        <p className="muted" style={{ overflowWrap: "anywhere" }}>
                            {link}
                        </p>
                        <div className="row" style={{ marginTop: 10 }}>
                            <button type="button" className="btn small" onClick={copy}>
                                Copy link
                            </button>
                            <a className="btn secondary small" target="_blank" rel="noopener noreferrer" href={whatsappShareUrl(e.title, longDate(e.eventDate), link)}>
                                Share on WhatsApp
                            </a>
                        </div>
                        <p className="muted">Safe to print and share. It only opens registration and never checks anyone in.</p>
                    </div>
                </div>
            </Card>
            <LeadOrgBlock view={view} act={act} />
            <CrowdStats view={view} />
            <Notice>
                <b>
                    {plural(view.stats.marshals, "marshal")} appointed, about {want} suggested.
                </b>{" "}
                One per 50 students. Marshals show the changing QR on their own phones, mark students with no phone (with a photo, up to {QCI_V6_LEAD_MAX.marshalMarks} each), and{" "}
                {own ? "check out anyone who forgets" : "tap “Left early”"}.
            </Notice>
            <SelfCheckIn view={view} live={false} />
            <p className="muted" style={{ margin: "0 0 14px" }}>
                Check-in starts by itself at {view.window.inOpenText} on {longDate(e.eventDate)}. {view.window.line}
            </p>
            <MessagesBlock view={view} act={act} notify={notify} />
            <LeadRoster view={view} act={act} />
        </>
    );
}

/* ---------------- the check-in desk ---------------- */

type LiveQr = QciV6QrView & { at: number };

/** The changing check-in QR: fetched again as `secondsLeft` runs out. */
function useLiveQr(id: string, on: boolean) {
    const [qr, setQr] = useState<LiveQr | null>(null);
    const [err, setErr] = useState("");
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        if (!on) return;
        let stop = false;
        let t = 0;
        const pull = async () => {
            try {
                const v = await qciV6LeadApi.qr(id);
                if (stop) return;
                setQr({ ...v, at: Date.now() });
                setErr("");
                t = window.setTimeout(pull, Math.max(0.5, v.secondsLeft) * 1000 + 150);
            } catch (e) {
                if (stop) return;
                setErr(errorsOf(e)[0]);
                t = window.setTimeout(pull, 3000);
            }
        };
        void pull();
        const tick = window.setInterval(() => setNow(Date.now()), 250);
        return () => {
            stop = true;
            window.clearTimeout(t);
            window.clearInterval(tick);
        };
    }, [id, on]);
    const left = qr ? Math.max(0, qr.secondsLeft - (now - qr.at) / 1000) : 0;
    return { qr, left, err };
}

function Ring({ left }: { left: number }) {
    const c = 62.83;
    return (
        <p className="qv6l-count">
            <svg className="qv6l-ring" viewBox="0 0 26 26" aria-hidden="true">
                <circle className="bg" cx="13" cy="13" r="10" />
                <circle className="fg" cx="13" cy="13" r="10" strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(1, left / QR_SECONDS))} />
            </svg>
            <span>New QR in {Math.ceil(left)} s</span>
        </p>
    );
}

function Gate({ view, qr, left, onClose }: { view: QciV6LeadView; qr: LiveQr | null; left: number; onClose: () => void }) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const el = ref.current;
        let lock: WakeLockSentinel | null = null;
        let wentFull = false;
        el?.querySelector<HTMLButtonElement>(".gx")?.focus();
        el?.requestFullscreen?.()
            .then(() => {
                wentFull = true;
            })
            .catch(() => undefined);
        const getLock = async () => {
            try {
                lock = (await navigator.wakeLock?.request("screen")) ?? null;
            } catch {
                /* the screen may sleep; nothing else breaks */
            }
        };
        void getLock();
        const onVis = () => {
            if (document.visibilityState === "visible") void getLock();
        };
        const onKey = (ev: KeyboardEvent) => {
            if (ev.key === "Escape") onClose();
        };
        const onFs = () => {
            if (wentFull && !document.fullscreenElement) onClose();
        };
        document.addEventListener("visibilitychange", onVis);
        document.addEventListener("fullscreenchange", onFs);
        window.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("visibilitychange", onVis);
            document.removeEventListener("fullscreenchange", onFs);
            window.removeEventListener("keydown", onKey);
            lock?.release().catch(() => undefined);
            if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
        };
    }, [onClose]);
    const own = view.event.timeMode === "own";
    const s = view.stats;
    return createPortal(
        <div className="qv6l-gate" ref={ref} role="dialog" aria-modal="true" aria-labelledby="qv6-gate-title" data-testid="qv6-gate">
            <button type="button" className="gx" aria-label="Close full screen" onClick={onClose}>
                ×
            </button>
            <div>
                <div className="glogo">CIEL PK</div>
                <h2 id="qv6-gate-title">{view.event.title}</h2>
                <ol>
                    {own ? (
                        <>
                            <li>
                                <b>Arriving?</b> Scan, then take a selfie
                            </li>
                            <li>
                                <b>Leaving?</b> Scan again
                            </li>
                        </>
                    ) : (
                        <>
                            <li>Open your phone camera and scan</li>
                            <li>Take a quick selfie</li>
                        </>
                    )}
                </ol>
                <p className="gcount">
                    <b>{own ? s.onsite : s.checkedIn}</b>
                    {own ? "here now" : `of ${s.registered} checked in`}
                </p>
            </div>
            <div className="gqr">
                {qr ? <QRCode value={qr.token} size={512} level="M" className="code" aria-label="Check-in QR code" /> : <p>Loading the QR…</p>}
                <Ring left={left} />
                <p className="gnote">Photos of this QR stop working within {QR_SECONDS * 2} seconds.</p>
            </div>
        </div>,
        document.body,
    );
}

function MarkModal({ view, reg, onClose, act, notify }: { view: QciV6LeadView; reg: QciV6RosterRow; onClose: () => void; act: Act; notify: Notify }) {
    const [shot, setShot] = useState<{ file: File; url: string } | null>(null);
    const [busy, setBusy] = useState(false);
    const urlRef = useRef("");
    const pick = (file: File | null) => {
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        urlRef.current = file ? URL.createObjectURL(file) : "";
        setShot(file ? { file, url: urlRef.current } : null);
    };
    useEffect(
        () => () => {
            if (urlRef.current) URL.revokeObjectURL(urlRef.current);
        },
        [],
    );
    const file = shot?.file ?? null;
    const url = shot?.url ?? "";
    const marks = view.manualMarks;
    const id = view.event.id;
    const submit = async () => {
        if (!file) return notify("Take a photo of the student first.");
        setBusy(true);
        try {
            const blob = await photoForUpload(file);
            const type = blob.type || "image/jpeg";
            const p = await qciV6StudentApi.presignPhoto(id, { kind: "mark", contentType: type, size: blob.size });
            await putToS3(p.uploadUrl, blob, type);
            const gps = await getGps();
            const v = await act(() => qciV6LeadApi.markPresent(id, reg.id, { photoKey: p.key, ...(gps ? { gps } : {}) }), `${reg.name} marked present. Flagged for review.`);
            if (v) onClose();
        } catch (e) {
            notify(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal title={reg.name} onClose={onClose}>
            <div className="eyebrow">Mark present by hand</div>
            <p className="muted" style={{ margin: "2px 0 12px" }}>
                {[reg.studentId, reg.department].filter(Boolean).join(", ")}
            </p>
            <p style={{ fontWeight: 650 }}>1. Take a photo of the student</p>
            {url ? (
                <>
                    {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the photo just taken */}
                    <img className="qv6l-photo" src={url} alt={`Photo of ${reg.name}`} />
                    <button type="button" className="qv6l-link" onClick={() => pick(null)}>
                        Retake
                    </button>
                </>
            ) : (
                <label className="qv6l-drop" htmlFor="qv6-mark-file">
                    <span aria-hidden="true">📷</span>
                    <b>Open camera</b>
                    <span className="muted">With your own phone, at the venue. Your location is recorded too.</span>
                    <input
                        id="qv6-mark-file"
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            if (f) pick(f);
                            ev.target.value = "";
                        }}
                    />
                </label>
            )}
            <p style={{ fontWeight: 650, marginTop: 14 }}>2. Who is marking?</p>
            <p className="muted">
                You, with your own phone.{" "}
                {marks.markers.length ? marks.markers.map((m) => `${m.name}: ${m.count} of ${marks.cap}`).join(" · ") : `Each marker can mark up to ${marks.cap || QCI_V6_LEAD_MAX.marshalMarks} students.`}
            </p>
            <div className="row" style={{ marginTop: 14 }}>
                <button type="button" className="btn" disabled={busy} onClick={() => void submit()}>
                    {busy ? "Marking…" : "Mark present"}
                </button>
            </div>
        </Modal>
    );
}

export function LeadLive({ view, act, notify }: { view: QciV6LeadView; act: Act; notify: Notify }) {
    const e = view.event;
    const own = e.timeMode === "own";
    const s = view.stats;
    const { qr, left, err } = useLiveQr(e.id, view.can.showQr);
    const [full, setFull] = useState(false);
    const [desk, setDesk] = useState("");
    const [mark, setMark] = useState<QciV6RosterRow | null>(null);
    const [ending, setEnding] = useState(false);
    const closeGate = useCallback(() => setFull(false), []);
    const host = view.orgs.find((o) => o.role === "host");
    const lead = view.roster.find((r) => r.isLead);
    const hits = desk.trim() ? view.roster.filter((r) => !r.checkInAt && !r.isLead && rosterMatch(r, desk)).slice(0, 5) : [];
    const notArrived = view.roster.filter((r) => !r.checkInAt && !r.isLead).length;

    return (
        <>
            <Hero
                kicker="Team lead"
                title="Check-in desk"
                desc={
                    own
                        ? `Keep this on a screen ${e.online ? "in the session" : "at the entrance"}. The same QR works for arriving and for leaving.`
                        : `Keep this on a screen ${e.online ? "in the session" : "at the entrance"}. Students scan it once and take a selfie.`
                }
            />
            <SelfCheckIn view={view} live />
            {host && host.status !== "confirmed" ? (
                <Notice tone="warn">
                    <b>{host.name} has not confirmed hosting.</b> Check-in works as normal, but the event cannot be published until they do.
                </Notice>
            ) : null}
            <Card testId="qv6-checkin-qr">
                <div className="qv6l-qrwrap">
                    <div className="qv6-qr">{qr ? <QRCode value={qr.token} size={240} level="M" aria-label="Check-in QR code" /> : <p className="muted">{err || "Loading the QR…"}</p>}</div>
                    <div>
                        <span className="eyebrow">Check-in QR</span>
                        <div className="qv6l-code">{own ? "Scan in. Scan out." : "Scan to check in"}</div>
                        {qr ? <Ring left={left} /> : null}
                        {err && qr ? <p className="muted qv6l-blocked">{err}</p> : null}
                        <div className="row" style={{ marginTop: 12 }}>
                            <button type="button" className="btn small" onClick={() => setFull(true)} disabled={!qr}>
                                ⛶ Show full screen
                            </button>
                        </div>
                        <p className="muted">
                            {e.online
                                ? "Share this screen in the session. Each student’s phone reads two QRs in a row, so one forwarded picture is not enough."
                                : `A photo of it stops working within ${QR_SECONDS * 2} seconds. Each scan also checks location (${e.radiusMeters} m) and the phone.`}
                            {s.marshals ? ` Also on ${plural(s.marshals, "marshal phone")}.` : ""}
                        </p>
                        {view.blocked.total ? (
                            <p className="muted qv6l-blocked">
                                <b>{plural(view.blocked.total, "scan")} blocked:</b> {view.blocked.line}.
                            </p>
                        ) : null}
                    </div>
                </div>
            </Card>
            {full ? <Gate view={view} qr={qr} left={left} onClose={closeGate} /> : null}
            <CrowdStats view={view} />
            {own && s.onsite > 1 ? (
                <Notice>
                    <b>{s.onsite} here now.</b> They get a reminder to scan out 15 minutes before closing. Anyone who forgets is asked for their leaving time.
                </Notice>
            ) : null}
            {e.online ? (
                <Card title="Presence checks" testId="qv6-presence">
                    <p className="muted" style={{ marginTop: 0 }}>
                        There is no location to check online, so add up to {QCI_V6_LEAD_MAX.checks} short checks at moments you choose. Run at least one. Students tap “I’m here” within 2 minutes. Missing more than one is flagged.
                    </p>
                    {view.presenceChecks.length ? (
                        <ul>
                            {view.presenceChecks.map((c, i) => (
                                <li key={c.id}>
                                    ✓ Check {i + 1} at {pktTime(c.at)}:{" "}
                                    <b>
                                        {c.answered} of {c.of}
                                    </b>{" "}
                                    answered
                                </li>
                            ))}
                        </ul>
                    ) : null}
                    <button
                        type="button"
                        className="btn small"
                        disabled={!view.can.presenceCheck}
                        onClick={() => void act(() => qciV6LeadApi.presenceCheck(e.id), "Presence check sent. Students have 2 minutes to answer.")}
                    >
                        {view.presenceLeft <= 0 ? "All checks used" : `Run presence check ${view.presenceChecks.length + 1} now`}
                    </button>
                </Card>
            ) : null}
            <Card title="No phone or no signal?" testId="qv6-desk-search">
                <p className="muted" style={{ marginTop: 0 }}>
                    Find the student, take their photo, and mark them present. Manual marks are flagged and each marshal’s count is shown to faculty.
                </p>
                <input aria-label="Find a registered student" placeholder="Search registered students by name or ID" value={desk} onChange={(ev) => setDesk(ev.target.value)} />
                {desk.trim() ? (
                    hits.length ? (
                        hits.map((r) => (
                            <PersonRow
                                key={r.id}
                                r={r}
                                own={own}
                                ended={false}
                                actions={
                                    <button type="button" className="btn small" onClick={() => setMark(r)}>
                                        📷 Mark present
                                    </button>
                                }
                            />
                        ))
                    ) : (
                        <p className="muted">No registered student still to arrive matches. Walk-ins register by scanning the QR with their own verified account.</p>
                    )
                ) : null}
            </Card>
            {mark ? <MarkModal view={view} reg={mark} onClose={() => setMark(null)} act={act} notify={notify} /> : null}
            <div className="row" style={{ margin: "4px 0 16px" }}>
                <button type="button" className="btn" disabled={!view.can.end} onClick={() => setEnding(true)}>
                    End the event
                </button>
                <span className="muted">{view.window.line}</span>
            </div>
            {ending ? (
                <Modal title="End the event?" onClose={() => setEnding(false)}>
                    <p className="muted">
                        {endEventText({
                            timeMode: own ? "own" : "same",
                            stats: { onsite: s.onsite },
                            notArrived,
                            leadIn: view.me.checkedIn,
                            leadOnsite: Boolean(lead?.checkInAt && !lead.checkOutAt),
                        })}
                    </p>
                    <div className="row" style={{ marginTop: 16 }}>
                        <button type="button" className="btn outline" onClick={() => setEnding(false)}>
                            Keep it open
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={async () => {
                                setEnding(false);
                                await act(() => qciV6LeadApi.end(e.id), "Event ended. Write the summary and review the flags.");
                            }}
                        >
                            End event
                        </button>
                    </div>
                </Modal>
            ) : null}
            <MessagesBlock view={view} act={act} notify={notify} />
            <LeadRoster view={view} act={act} />
        </>
    );
}
