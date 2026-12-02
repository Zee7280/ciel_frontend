"use client";

/**
 * QCI open event, team lead (CIEL_PK_QCI_Open_Event_v4): I Create → II Endorse (waiting) → III Register
 * → IV Check-in desk (live QR, marshals, manual check-in, end event). `?event=new` creates a draft
 * (profile fields filled by the server) and continues at `?event=<id>`.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import QRCode from "react-qr-code";
import {
    QCI_ACTIVITY_TYPES,
    QCI_AUDIENCES,
    QCI_BLANK_FORM,
    QCI_DEPARTMENTS,
    QCI_IN_BEFORE,
    QCI_IN_CLOSE,
    QCI_MAX,
    QCI_OTHER,
    QCI_OUT_AFTER,
    QCI_OUT_OPEN,
    QCI_RADII,
    QCI_SDG_NAMES,
    QCI_STAGE_LABEL,
    QCI_TEMPLATES,
    activityLabel,
    pktToday,
    qciCreateErrors,
    qciFormFromDraft,
    qciFormToBody,
    qciCrowd,
    qciJoinUrl,
    sdgStyle,
    t12,
    winLine,
    winShort,
    windowsOf,
    type QciEventForm,
    qciWhere,
} from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, type QciLeadView } from "@/utils/qciOpenEventApi";
import { QUICK_WORK_HREF } from "@/utils/quickWorkApi";
import { ConfirmModal, CrowdBlock, Errors, EventCard, ExitSignModal, Field, Hero, Icon, LiveQr, PersonRow, QciShell, Roster, Summary, kvars, useToast } from "./QciOpenEventUi";
import { LeadRecordClose, RecordAfter } from "./QciOpenEventClose";

// The same Google map (search, click or drag the pin, current location) as the Quick Impact Log form.
const LocationPicker = dynamic(() => import("@/components/ui/LocationPicker"), {
    ssr: false,
    loading: () => <div className="map">Loading map…</div>,
});

/** "lat,lng" → the map's starting point, or nothing when the pin is not a valid pair. */
function pinPoint(pin: string) {
    const [lat, lng] = pin.split(",").map((s) => parseFloat(s.trim()));
    return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : undefined;
}

const AUTOSAVE_MS = 1500;
const stamp = () => new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

function SdgPicker({ goals, onChange }: { goals: number[]; onChange: (next: number[]) => void }) {
    const full = goals.length >= QCI_MAX.sdgs;
    return (
        <>
            {goals.length ? (
                <ul className="sdg-chips" aria-label="Selected SDGs">
                    {goals.map((n, i) => (
                        <li key={n} style={sdgStyle(n)} title={`SDG ${n} ${QCI_SDG_NAMES[n - 1]}`}>
                            <span>
                                {i === 0 ? "Main: " : ""}SDG {n}
                            </span>
                            {i > 0 ? (
                                <button type="button" aria-label={`Make SDG ${n} the main goal`} onClick={() => onChange([n, ...goals.filter((g) => g !== n)])}>
                                    ★
                                </button>
                            ) : null}
                            <button type="button" aria-label={`Remove SDG ${n}`} onClick={() => onChange(goals.filter((g) => g !== n))}>
                                ×
                            </button>
                        </li>
                    ))}
                </ul>
            ) : null}
            <select
                className="in"
                id="evSdg"
                disabled={full}
                value=""
                onChange={(e) => {
                    const n = Number(e.target.value);
                    if (n && !goals.includes(n) && goals.length < QCI_MAX.sdgs) onChange([...goals, n]);
                }}
            >
                <option value="">{full ? `You have chosen ${QCI_MAX.sdgs} SDGs` : goals.length ? "Add another SDG" : "Select if relevant"}</option>
                {QCI_SDG_NAMES.map((t, i) =>
                    goals.includes(i + 1) ? null : (
                        <option key={t} value={i + 1}>
                            SDG {i + 1}: {t}
                        </option>
                    ),
                )}
            </select>
            <p className="hint">The first goal is the main one. Up to {QCI_MAX.sdgs}.</p>
        </>
    );
}

export default function QciOpenEventLead({ eventId }: { eventId: string }) {
    const router = useRouter();
    const [toast, setToast] = useToast();
    const [id, setId] = useState<string | null>(eventId === "new" ? null : eventId);
    const [form, setForm] = useState<QciEventForm | null>(null);
    const [lead, setLead] = useState({ name: "", email: "" });
    const [facultyNote, setFacultyNote] = useState("");
    const [view, setView] = useState<QciLeadView | null>(null);
    const [errors, setErrors] = useState<string[]>([]);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [savedAt, setSavedAt] = useState("");
    const [dirty, setDirty] = useState(false);
    const creating = useRef(false);
    const timer = useRef<number | null>(null);

    const loadDraft = useCallback(async (eid: string) => {
        const d = await qciApi.draft(eid);
        setForm(qciFormFromDraft(d));
        setLead({ name: String(d.leadName || ""), email: String(d.leadEmail || "") });
        setFacultyNote(d.facultyNote || "");
        setSavedAt(stamp());
        setDirty(false);
    }, []);

    const load = useCallback(async () => {
        setLoadError("");
        try {
            if (!id) {
                if (creating.current) return;
                creating.current = true;
                const created = await qciApi.create({});
                setId(created.event.id);
                // The same component stays mounted after router.replace: set the view so autosave runs.
                setView(created);
                router.replace(`${QUICK_WORK_HREF}?event=${encodeURIComponent(created.event.id)}`);
                await loadDraft(created.event.id);
                return;
            }
            const v = await qciApi.get(id);
            if (v.role !== "lead") {
                router.replace(`${QUICK_WORK_HREF}?join=${encodeURIComponent(v.event.joinCode || "")}`);
                return;
            }
            setView(v);
            if (v.event.stage === "draft") await loadDraft(id);
        } catch (e) {
            setLoadError(e instanceof QciApiError ? e.message : "Could not load this event.");
        }
    }, [id, loadDraft, router]);

    useEffect(() => {
        void load();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const save = useCallback(
        async (next: QciEventForm | null = form, quiet = false) => {
            if (!id || !next) return false;
            try {
                await qciApi.save(id, qciFormToBody(next));
                setSavedAt(stamp());
                setDirty(false);
                if (!quiet) setToast("Draft saved.");
                return true;
            } catch (e) {
                if (!quiet) setErrors(e instanceof QciApiError ? e.messages : ["Could not save the draft."]);
                return false;
            }
        },
        [form, id, setToast],
    );

    const set = <K extends keyof QciEventForm>(key: K, value: QciEventForm[K]) => {
        setForm((f) => (f ? { ...f, [key]: value } : f));
        setDirty(true);
    };

    // Autosave the draft a moment after the last change.
    useEffect(() => {
        if (!dirty || !form || view?.event.stage !== "draft") return;
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void save(form, true), AUTOSAVE_MS);
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [dirty, form, save, view?.event.stage]);

    const send = async () => {
        if (!form || !id) return;
        const errs = qciCreateErrors(form, pktToday(), lead.email);
        setErrors(errs);
        if (errs.length) {
            requestAnimationFrame(() => document.getElementById("errBoxSend")?.scrollIntoView({ block: "center" }));
            return;
        }
        setBusy(true);
        try {
            if (!(await save(form, true))) throw new QciApiError(["Could not save the draft."]);
            const v = await qciApi.send(id);
            setView(v);
            setErrors([]);
            setToast(`Sent to ${form.facultyName}.`);
            window.scrollTo({ top: 0 });
        } catch (e) {
            setErrors(e instanceof QciApiError ? e.messages : ["Could not send the event."]);
            requestAnimationFrame(() => document.getElementById("errBoxSend")?.scrollIntoView({ block: "center" }));
        } finally {
            setBusy(false);
        }
    };

    const withdraw = async () => {
        if (!id) return;
        setBusy(true);
        try {
            const v = await qciApi.withdraw(id);
            setView(v);
            await loadDraft(id);
            setToast("Withdrawn. You can edit the event again.");
        } catch (e) {
            setToast(e instanceof QciApiError ? e.message : "Could not withdraw the event.");
        } finally {
            setBusy(false);
        }
    };

    /** A spot picked on the map: the pin, plus the venue name when the lead has not typed one. */
    const pinFromMap = (loc: { lat: number; lng: number; address?: string }) => {
        setForm((f) =>
            f
                ? {
                      ...f,
                      locationPin: `${loc.lat.toFixed(6)},${loc.lng.toFixed(6)}`,
                      location: f.location.trim() ? f.location : (loc.address ?? "").slice(0, 180),
                  }
                : f,
        );
        setDirty(true);
    };

    const joinUrl = useMemo(
        () => (view?.event.joinCode && typeof window !== "undefined" ? qciJoinUrl(window.location.origin, view.event.joinCode) : ""),
        [view?.event.joinCode],
    );

    const [confirmEnd, setConfirmEnd] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    /** A rejected event never opened, so the lead may clear it from their list. */
    const removeRejected = async () => {
        if (!id) return;
        setBusy(true);
        try {
            await qciApi.remove(id);
            router.replace(QUICK_WORK_HREF);
        } catch (e) {
            setToast(e instanceof QciApiError ? e.message : "Could not delete the event.");
            setBusy(false);
        }
        setConfirmDelete(false);
    };
    const [exitSign, setExitSign] = useState(false);
    const [desk, setDesk] = useState("");
    const stageNow = view?.event.stage;

    // While check-in is live, keep the roster and counts current for the desk.
    useEffect(() => {
        if (!id || stageNow !== "live") return;
        const t = window.setInterval(() => {
            void qciApi
                .get(id)
                .then((v) => v.role === "lead" && setView(v))
                .catch(() => undefined);
        }, 10000);
        return () => window.clearInterval(t);
    }, [id, stageNow]);

    // Before the event day, re-check every minute so "Start check-in" unlocks on time.
    const [nowMs, setNowMs] = useState(() => Date.now());
    useEffect(() => {
        if (stageNow !== "open") return;
        const t = window.setInterval(() => setNowMs(Date.now()), 30000);
        return () => window.clearInterval(t);
    }, [stageNow]);

    const act = async (run: () => Promise<QciLeadView>, ok: string) => {
        setBusy(true);
        try {
            setView(await run());
            setErrors([]);
            if (ok) setToast(ok);
            return true;
        } catch (e) {
            setToast(e instanceof QciApiError ? e.message : "Could not save. Try again.");
            return false;
        } finally {
            setBusy(false);
        }
    };

    const stage = view?.event.stage ?? "draft";
    const titleText = (stage === "draft" ? form?.title : view?.event.title) || "Open event";

    if (loadError) {
        return (
            <QciShell stage="draft" title="Open event" sub={loadError}>
                <div className="sheet">
                    <p className="note warn">{loadError}</p>
                    <div className="actbar">
                        <button type="button" className="btn" onClick={() => void load()}>
                            Try again
                        </button>
                    </div>
                </div>
            </QciShell>
        );
    }
    if (!view && !form) {
        return (
            <QciShell stage="draft" title="Open event" sub="Loading…">
                <div className="sheet">
                    <p className="hint">Loading…</p>
                </div>
            </QciShell>
        );
    }

    /* ---------- I · Create (draft) ---------- */
    if (stage === "draft" && form) {
        const v = form;
        const summary = (
            <Summary
                s={{
                    stage,
                    title: v.title,
                    activity: activityLabel(v),
                    eventDate: v.eventDate,
                    startTime: v.startTime,
                    endTime: v.endTime,
                    location: v.location,
                    checkIn: winShort(v, "in"),
                    checkOut: winShort(v, "out"),
                    sdgs: v.sdgs,
                    facultyName: v.facultyName,
                    capacity: v.capacity,
                }}
            />
        );
        return (
            <QciShell
                stage="draft"
                title={titleText}
                sub={`${QCI_STAGE_LABEL.draft} · viewing as Team lead`}
                summary={summary}
                toast={toast}
                footer={
                    <>
                        <span className="status" role="status" aria-live="polite" id="saveStatus">
                            {dirty ? "Unsaved changes" : savedAt ? `Saved ${savedAt}` : "Not saved yet"}
                        </span>
                        <button type="button" className="btn sm" id="saveBtn" onClick={() => void save()}>
                            Save draft
                        </button>
                    </>
                }
            >
                <Hero stage="draft" role="lead" title="Set up an open event" intro="Describe it once. Students register, check in and add proof themselves." step="Step 1 of 7" />
                <div className="sheet">
                    <Errors errors={errors} />
                    {facultyNote ? (
                        <p className="note warn">
                            <b>Sent back by {v.facultyName || "faculty"}:</b> {facultyNote}
                        </p>
                    ) : null}
                    <h3>What kind of activity?</h3>
                    <div className="tiles" role="group" aria-label="Activity type">
                        {QCI_TEMPLATES.map((t) => (
                            <button
                                key={t.type}
                                type="button"
                                className="tile"
                                aria-pressed={v.activityType === t.type}
                                style={kvars(t.k)}
                                onClick={() => {
                                    const other = t.type === QCI_OTHER;
                                    const rest = v.sdgs.slice(1).filter((n) => n !== t.sdg);
                                    setForm((f) =>
                                        f
                                            ? other
                                                ? { ...f, activityType: t.type }
                                                : { ...f, activityType: t.type, title: f.title || t.type, sdgs: t.sdg ? [t.sdg, ...rest] : rest }
                                            : f,
                                    );
                                    setDirty(true);
                                }}
                            >
                                <span className="ic">
                                    <Icon name={t.icon} />
                                </span>
                                {t.label}
                            </button>
                        ))}
                    </div>
                    <h3>Event details</h3>
                    <div className="fields">
                        <Field id="evTitle" label="Event title" req full>
                            <input className="in" id="evTitle" maxLength={120} placeholder="e.g. Campus tree plantation drive" value={v.title} onChange={(e) => set("title", e.target.value)} />
                        </Field>
                        <Field id="evType" label="Activity type" req>
                            <select className="in" id="evType" value={v.activityType} onChange={(e) => set("activityType", e.target.value)}>
                                <option value="">Choose activity type</option>
                                {QCI_ACTIVITY_TYPES.map((t) => (
                                    <option key={t}>{t}</option>
                                ))}
                            </select>
                        </Field>
                        {v.activityType === QCI_OTHER ? (
                            <Field id="evTypeOther" label="Describe the activity type" req>
                                <input className="in" id="evTypeOther" maxLength={60} placeholder="e.g. Blood donation camp" value={v.activityTypeOther} onChange={(e) => set("activityTypeOther", e.target.value)} />
                            </Field>
                        ) : null}
                        <Field id="evDate" label="Event date" req>
                            <input className="in" type="date" id="evDate" min={pktToday()} value={v.eventDate} onChange={(e) => set("eventDate", e.target.value)} />
                        </Field>
                        <Field id="evStart" label="Starts at" req>
                            <input className="in" type="time" id="evStart" value={v.startTime} onChange={(e) => set("startTime", e.target.value)} />
                        </Field>
                        <Field id="evEnd" label="Ends at" req>
                            <input className="in" type="time" id="evEnd" value={v.endTime} onChange={(e) => set("endTime", e.target.value)} />
                        </Field>
                        <label className="check full" style={{ margin: 0 }}>
                            <input type="checkbox" id="evOnline" checked={v.online} onChange={(e) => set("online", e.target.checked)} />
                            <span>This is an online event. Check-in uses a live session code instead of QR and GPS.</span>
                        </label>
                        <Field id="evLocation" label={v.online ? "Online platform" : "Location / venue"} req full>
                            <input className="in" id="evLocation" maxLength={180} placeholder={v.online ? "e.g. Zoom, Google Meet" : "Venue and city"} value={v.location} onChange={(e) => set("location", e.target.value)} />
                        </Field>
                        {v.online ? null : (
                            <Field id="evPin" label="Pin on map" req full hint="Required for an open event. A check-in counts only inside this radius; outside it, the scan is recorded and flagged.">
                                <div className="mapbox">
                                    <div className="mappick" data-testid="qci-map">
                                        <LocationPicker initialLocation={pinPoint(v.locationPin)} onLocationSelect={pinFromMap} />
                                    </div>
                                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                                        <input className="in" id="evPin" style={{ flex: 1, minWidth: 160 }} placeholder="Latitude, longitude" value={v.locationPin} onChange={(e) => set("locationPin", e.target.value)} />
                                        <select className="in" id="evRadius" style={{ width: "auto" }} aria-label="Check-in radius" value={v.radiusMeters} onChange={(e) => set("radiusMeters", e.target.value)}>
                                            {QCI_RADII.map((r) => (
                                                <option key={r} value={String(r)}>
                                                    within {r} m
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <p className="hint" style={{ margin: 0 }}>
                                        {v.locationPin ? `Pinned at ${v.locationPin}. Drag the pin or click the map to move it.` : "Search the venue by name, click the map, or use your current location."}
                                    </p>
                                </div>
                            </Field>
                        )}
                        <Field id="evHost" label="Host / organisation" opt>
                            <input className="in" id="evHost" maxLength={120} placeholder="If hosted by an organisation" value={v.host} onChange={(e) => set("host", e.target.value)} />
                        </Field>
                        <Field id="evSdg" label="SDGs" opt>
                            <SdgPicker
                                goals={v.sdgs}
                                onChange={(next) => {
                                    set("sdgs", next);
                                }}
                            />
                        </Field>
                        {v.host.trim() ? (
                            <Field id="evHostEmail" label="Host organisation’s email" opt full hint="With an email, the host is asked to confirm the event took place before CIEL PK’s final approval.">
                                <input className="in" type="email" id="evHostEmail" maxLength={120} placeholder="Email (optional)" value={v.hostEmail} onChange={(e) => set("hostEmail", e.target.value)} />
                            </Field>
                        ) : null}
                    </div>
                    <hr />
                    <h3>Registration and attendance</h3>
                    <div className="fields">
                        <Field id="evCap" label="Capacity" req hint={`Up to ${QCI_MAX.participants} students per event. Registration closes when it is full.`}>
                            <input className="in" type="number" id="evCap" min={2} max={QCI_MAX.participants} step={1} value={v.capacity} onChange={(e) => set("capacity", e.target.value)} />
                        </Field>
                        <Field id="evAudience" label="Who can register">
                            <select className="in" id="evAudience" value={v.audience} onChange={(e) => set("audience", e.target.value === "any" ? "any" : "university")}>
                                {QCI_AUDIENCES.map(([k, l]) => (
                                    <option key={k} value={k}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field id="evBreak" label="Break during the event (minutes)" hint="Set once here and deducted from every student. No one enters breaks individually.">
                            <input className="in" type="number" id="evBreak" min={0} step={1} value={v.breakMinutes} onChange={(e) => set("breakMinutes", e.target.value)} />
                        </Field>
                        <Field id="evInBefore" label="Check-in opens">
                            <select className="in" id="evInBefore" value={v.checkInOpensBefore} onChange={(e) => set("checkInOpensBefore", e.target.value)}>
                                {QCI_IN_BEFORE.map((x) => (
                                    <option key={x} value={String(x)}>
                                        {x} minutes before the start
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field id="evInClose" label="Check-in closes" hint="After this, only a marshal can mark a student present, and it is flagged.">
                            <select className="in" id="evInClose" value={v.checkInCloses} onChange={(e) => set("checkInCloses", e.target.value)}>
                                {QCI_IN_CLOSE.map(([k, l]) => (
                                    <option key={k} value={k}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field id="evOutOpen" label="Check-out opens">
                            <select className="in" id="evOutOpen" value={v.checkOutOpens} onChange={(e) => set("checkOutOpens", e.target.value)}>
                                {QCI_OUT_OPEN.map(([k, l]) => (
                                    <option key={k} value={k}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <Field id="evOutAfter" label="Check-out closes" hint="Hours stop at the end time. This is only extra time to scan out.">
                            <select className="in" id="evOutAfter" value={v.checkOutClosesAfter} onChange={(e) => set("checkOutClosesAfter", e.target.value)}>
                                {QCI_OUT_AFTER.map((x) => (
                                    <option key={x} value={String(x)}>
                                        {x} minutes after the end
                                    </option>
                                ))}
                            </select>
                        </Field>
                        <p className="note info full" id="winLine" style={{ margin: 0 }}>
                            {winLine(v)}
                        </p>
                    </div>
                    <hr />
                    <h3>You, the activity lead</h3>
                    <div className="fields">
                        <Field id="evLeadName" label="Full name">
                            <input className="in" id="evLeadName" value={lead.name} disabled />
                        </Field>
                        <Field id="evLeadEmail" label="University email">
                            <input className="in" id="evLeadEmail" value={lead.email} disabled />
                        </Field>
                        <Field id="evLeadSid" label="Student ID" req>
                            <input className="in" id="evLeadSid" maxLength={60} placeholder="Your registration number" value={v.leadStudentId} onChange={(e) => set("leadStudentId", e.target.value)} />
                        </Field>
                        <Field id="evUni" label="University" req>
                            <input className="in" id="evUni" maxLength={120} placeholder="Your university" value={v.university} onChange={(e) => set("university", e.target.value)} />
                        </Field>
                        <Field id="evDept" label="Department / programme" req>
                            <input className="in" id="evDept" list="evDeptList" maxLength={120} placeholder="Select your department" value={v.department} onChange={(e) => set("department", e.target.value)} />
                            <datalist id="evDeptList">
                                {QCI_DEPARTMENTS.map((d) => (
                                    <option key={d} value={d} />
                                ))}
                            </datalist>
                        </Field>
                    </div>
                    <p className="hint">Your name and email come from your CIEL profile.</p>
                    <hr />
                    <div className="row-between">
                        <h3>Coordinating faculty</h3>
                        <span className="badge">Endorses first, approves last</span>
                    </div>
                    <div className="fields">
                        <Field id="evFaculty" label="Faculty member’s name" req>
                            <input className="in" id="evFaculty" maxLength={100} placeholder="Full name" value={v.facultyName} onChange={(e) => set("facultyName", e.target.value)} />
                        </Field>
                        <Field id="evFacultyEmail" label="Faculty email (their CIEL PK account)" req>
                            <input className="in" type="email" id="evFacultyEmail" maxLength={120} placeholder="faculty@university.edu.pk" value={v.facultyEmail} onChange={(e) => set("facultyEmail", e.target.value)} />
                        </Field>
                    </div>
                    <p className="hint" style={{ marginTop: 10 }}>
                        Faculty endorses the event before registration opens, then reviews the attendance record after the event.
                    </p>
                    <p className="note info" style={{ margin: "16px 0 0" }}>
                        <b>Reminders are on by default.</b> Students are reminded the evening before, when check-in opens, before it closes, and before check-out
                        closes. You can edit the wording once registration opens.
                    </p>
                    {/* Shown again beside the button: a blocked send must be visible where it was pressed. */}
                    <div style={{ marginTop: 16 }}>
                        <Errors errors={errors} id="errBoxSend" />
                    </div>
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => void send()} data-testid="qci-send">
                            {busy ? "Sending…" : "Send to faculty for endorsement"}
                        </button>
                    </div>
                </div>
            </QciShell>
        );
    }

    if (!view) return null;
    const e = view.event;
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

    /* ---------- II · Sent to faculty ---------- */
    if (e.stage === "endorse") {
        return (
            <QciShell stage="endorse" title={e.title} sub={`${QCI_STAGE_LABEL.endorse} · viewing as Team lead`} summary={summary} toast={toast}>
                <Hero stage="endorse" role="lead" title="Sent to faculty" intro={`${e.facultyName} has been asked to endorse this event. Registration opens as soon as they do.`} step="Step 2 of 7" />
                <div className="sheet">
                    <EventCard e={e} leadName={lead.name || e.leadName} />
                    <div className="actbar">
                        <button type="button" className="btn" disabled={busy} onClick={() => void withdraw()}>
                            Withdraw and edit
                        </button>
                    </div>
                </div>
            </QciShell>
        );
    }

    /* ---------- Not endorsed: final, registration never opened ---------- */
    if (e.stage === "rejected") {
        return (
            <QciShell stage="rejected" title={e.title} sub={`${QCI_STAGE_LABEL.rejected} · viewing as Team lead`} summary={summary} toast={toast}>
                <Hero
                    stage="rejected"
                    role="lead"
                    title="Faculty did not endorse this event"
                    intro="Registration will not open for this event, and it cannot be sent again. You can set up a new event instead."
                />
                <div className="sheet">
                    {view.facultyNote ? (
                        <p className="note warn" data-testid="qci-reject-reason">
                            <b>Reason from {e.facultyName || "faculty"}:</b> {view.facultyNote}
                        </p>
                    ) : null}
                    <EventCard e={e} leadName={lead.name || e.leadName} />
                    <div className="actbar">
                        <a className="btn primary" href={`${QUICK_WORK_HREF}?event=new`}>
                            Set up a new event
                        </a>
                        <button type="button" className="btn danger" disabled={busy} onClick={() => setConfirmDelete(true)} data-testid="qci-delete-rejected">
                            Delete this event
                        </button>
                    </div>
                </div>
                {confirmDelete ? (
                    <ConfirmModal title="Delete this event?" confirm="Delete" cancel="Keep it" busy={busy} onConfirm={() => void removeRejected()} onClose={() => setConfirmDelete(false)}>
                        It disappears from your open events. Nobody registered, so no one else is affected.
                    </ConfirmModal>
                ) : null}
            </QciShell>
        );
    }

    /* ---------- III · Registration open ---------- */
    if (e.stage === "open") {
        const inOpen = winShort({ ...QCI_BLANK_FORM, ...stringsOf(e) }, "in").split(" to ")[0];
        const unlockMs = e.checkInUnlockAt ? Date.parse(e.checkInUnlockAt) : Number.NaN;
        const unlocked = Number.isFinite(unlockMs) && nowMs >= unlockMs;
        const marshals = view.roster.filter((p) => p.marshal).length;
        const want = Math.max(1, Math.ceil(view.roster.length / 50));
        return (
            <QciShell stage="open" title={e.title} sub={`${QCI_STAGE_LABEL.open} · viewing as Team lead`} summary={summary} toast={toast}>
                <Hero stage="open" role="lead" title="Registration is open" intro="Share the link. Students register from their own CIEL account; you do not type anyone in." step="Step 3 of 7" />
                <div className="sheet">
                    <div className="qrwrap">
                        <div className="qr" aria-hidden="true">
                            {joinUrl ? <QRCode value={joinUrl} size={156} style={{ width: "100%", height: "auto" }} /> : null}
                        </div>
                        <div className="qrside">
                            <span className="lbl">Join code</span>
                            <div className="code" data-testid="qci-join-code">
                                {e.joinCode}
                            </div>
                            <p className="hint" style={{ overflowWrap: "anywhere" }}>
                                {joinUrl}
                            </p>
                            <div style={{ marginTop: 10 }}>
                                <button
                                    type="button"
                                    className="btn sm"
                                    onClick={() => {
                                        void navigator.clipboard?.writeText(joinUrl).then(
                                            () => setToast("Join link copied."),
                                            () => setToast(joinUrl),
                                        );
                                    }}
                                >
                                    Copy link
                                </button>
                            </div>
                            <p className="hint">{e.audience === "university" ? `Students of ${e.university} only` : "Any CIEL student with the link"}.</p>
                        </div>
                    </div>
                    <CrowdBlock stage="open" capacity={e.capacity} rows={view.roster} />
                    <p className="note info">
                        <b>
                            {marshals} {marshals === 1 ? "marshal" : "marshals"} appointed, about {want} suggested.
                        </b>{" "}
                        Pick them from the roster below, roughly one per 50 students. Marshals can show the live QR and mark students who have no phone.
                    </p>
                    <div className="actbar flat">
                        <button
                            type="button"
                            className="btn primary"
                            disabled={busy || !unlocked}
                            title={unlocked ? undefined : "Opens on the event day"}
                            onClick={() => void act(() => qciApi.startCheckin(e.id), "Check-in is live. Keep this screen visible.")}
                            data-testid="qci-start-checkin"
                        >
                            Start check-in
                        </button>
                        <span className="hint" style={{ margin: 0 }}>
                            {unlocked ? "Check-in is open now. Start the desk when you are at the venue." : `Check-in unlocks when it opens, ${inOpen} on the event day.`}
                        </span>
                    </div>
                    <hr />
                    <Roster
                        rows={view.roster}
                        stage="open"
                        actions={(p) =>
                            p.isLead ? null : (
                                <>
                                    <button type="button" className="rm" disabled={busy} onClick={() => void act(() => qciApi.marshal(e.id, p.id, !p.marshal), p.marshal ? `${p.name} is no longer a marshal.` : `${p.name} is now a marshal.`)}>
                                        {p.marshal ? "Remove marshal" : "Make marshal"}
                                    </button>
                                    <button type="button" className="rm" disabled={busy} onClick={() => void act(() => qciApi.removeFromRoster(e.id, p.id), `${p.name} removed from the roster.`)}>
                                        Remove
                                    </button>
                                </>
                            )
                        }
                    />
                </div>
            </QciShell>
        );
    }

    /* ---------- IV · Check-in desk ---------- */
    if (e.stage === "live") {
        const crowd = qciCrowd(view.roster, "live");
        const marshals = view.roster.filter((p) => p.marshal).length;
        const needle = desk.trim().toLowerCase();
        const hits = needle ? view.roster.filter((p) => !p.checkInAt && (p.name.toLowerCase().includes(needle) || p.studentId.toLowerCase().includes(needle))).slice(0, 5) : [];
        const stillOn = Math.max(0, crowd.by.onsite - 1);
        return (
            <QciShell stage="live" title={e.title} sub={`${QCI_STAGE_LABEL.live} · viewing as Team lead`} summary={summary} toast={toast}>
                <Hero
                    stage="live"
                    role="lead"
                    title="Check-in desk"
                    intro={`Keep this screen visible ${e.online ? "in the session" : "at the venue"}. Students scan it when they arrive and again when they leave.`}
                    step="Step 4 of 7"
                />
                <div className="sheet">
                    <LiveQr
                        eventId={e.id}
                        joinCode={e.joinCode || ""}
                        online={e.online}
                        radiusMeters={e.radiusMeters}
                        extra={marshals ? ` Also showing on ${marshals} marshal ${marshals === 1 ? "phone" : "phones"}.` : ""}
                    />
                    <CrowdBlock stage="live" capacity={e.capacity} rows={view.roster} />
                    <p className="hint" style={{ margin: "0 0 12px" }} data-testid="qci-win-line">
                        {winLine({ ...QCI_BLANK_FORM, ...stringsOf(e) })}
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 14 }}>
                        <button type="button" className="btn sm" onClick={() => setExitSign(true)} data-testid="qci-exit-sign-open">
                            Show exit sign
                        </button>
                        <button
                            type="button"
                            className="btn sm"
                            disabled={busy}
                            data-testid="qci-extend-out"
                            onClick={() =>
                                void act(
                                    () => qciApi.extendCheckout(e.id),
                                    `Check-out now closes at ${t12((windowsOf({ ...QCI_BLANK_FORM, ...stringsOf(e) })?.outClose ?? 0) + 15)}`,
                                )
                            }
                        >
                            Give 15 more minutes to check out
                        </button>
                    </div>
                    <p className="note info">
                        <b>Say it on the mic:</b> “Before you leave, open CIEL and {e.online ? "enter the live code" : "scan the QR at the exit"}. It takes five seconds, and your hours depend on it.”
                    </p>
                    <h3>No phone or no signal?</h3>
                    <p className="hint" style={{ margin: "-6px 0 10px" }}>
                        Find the student and mark them present. Manual entries are flagged for your review.
                    </p>
                    <input className="in" id="deskSearch" aria-label="Find a registered student" placeholder="Search registered students by name or ID" value={desk} onChange={(ev) => setDesk(ev.target.value)} />
                    <div id="deskResults" style={{ marginTop: 8 }}>
                        {needle && !hits.length ? <p className="hint">No registered student who is still to arrive matches. Walk-ins register by scanning the QR.</p> : null}
                        {hits.map((p) => (
                            <PersonRow
                                key={p.id}
                                p={p}
                                stage="live"
                                actions={
                                    <button
                                        type="button"
                                        className="btn sm"
                                        disabled={busy}
                                        onClick={() =>
                                            void act(async () => {
                                                const v = await qciApi.present(e.id, p.id);
                                                setDesk("");
                                                return v as QciLeadView;
                                            }, `${p.name} marked present. Flagged for review.`)
                                        }
                                    >
                                        Mark present
                                    </button>
                                }
                            />
                        ))}
                    </div>
                    <div className="actbar">
                        <button type="button" className="btn primary" disabled={busy} onClick={() => setConfirmEnd(true)} data-testid="qci-end-event">
                            End event and open proof window
                        </button>
                    </div>
                    <hr />
                    <Roster rows={view.roster} stage="live" />
                </div>
                {exitSign ? (
                    <ExitSignModal
                        eventId={e.id}
                        joinCode={e.joinCode || ""}
                        online={e.online}
                        hoursStop={t12(e.endTime)}
                        outCloses={t12(windowsOf({ ...QCI_BLANK_FORM, ...stringsOf(e) })?.outClose ?? 0)}
                        onClose={() => setExitSign(false)}
                    />
                ) : null}
                {confirmEnd ? (
                    <ConfirmModal
                        title="End the event?"
                        confirm="End event"
                        cancel="Keep it open"
                        busy={busy}
                        onClose={() => setConfirmEnd(false)}
                        onConfirm={() =>
                            void act(() => qciApi.end(e.id), "Event ended. The proof window is open.").then((ok) => {
                                if (ok) setConfirmEnd(false);
                            })
                        }
                    >
                        {stillOn > 0 ? `${stillOn} ${stillOn === 1 ? "student" : "students"} still on site without a check-out scan will be flagged for your review. ` : ""}
                        Check-in closes and the 48-hour proof window opens for everyone who attended.
                    </ConfirmModal>
                ) : null}
            </QciShell>
        );
    }

    /* ---------- V · Close the event record; then the record after submission ---------- */
    return (
        <QciShell stage={e.stage} title={e.title} sub={`${QCI_STAGE_LABEL[e.stage]} · viewing as Team lead`} summary={summary} toast={toast}>
            {e.stage === "proof" ? (
                <LeadRecordClose view={view} setView={setView} setToast={setToast} leadName={lead.name || e.leadName} leadStudentId={e.leadStudentId || ""} />
            ) : (
                <RecordAfter view={view} role="lead" leadName={lead.name || e.leadName} leadStudentId={e.leadStudentId || ""} />
            )}
        </QciShell>
    );
}

/** Event (numbers) → the string fields the window helpers read. */
export function stringsOf(e: { startTime: string; endTime: string; checkInOpensBefore: number; checkInCloses: string; checkOutOpens: string; checkOutClosesAfter: number }) {
    return {
        startTime: e.startTime,
        endTime: e.endTime,
        checkInOpensBefore: String(e.checkInOpensBefore),
        checkInCloses: e.checkInCloses,
        checkOutOpens: e.checkOutOpens,
        checkOutClosesAfter: String(e.checkOutClosesAfter),
    };
}
