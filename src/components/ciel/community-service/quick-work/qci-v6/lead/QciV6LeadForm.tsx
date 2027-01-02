"use client";

/**
 * QCI Open Event v6, team lead: "Set up an open event" (prototype renderCreate). Four parts, the
 * SDG analyser, autosave to the draft (PATCH of the fields that changed) and "Send for approval"
 * with the backend's field errors as links.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Field, Fld, Group, Modal, Notice, SdgDot, Tag } from "../../open-event/QciOpenEventUi";
import { qciV6LeadApi } from "@/utils/qciV6Api";
import type { QciV6FieldError } from "@/utils/qciV6Api";
import {
    SDG_DESCRIPTION_MIN,
    SDG_MAX_GOALS,
    SDG_NAMES,
    SDG_STRENGTH_LABEL,
    SDG_WHY_MAX,
    descriptionKey,
    descriptionTips,
    readDescription,
    type SdgSuggestion,
} from "@/utils/qciV6Sdg";
import type { QciV6LeadView, QciV6SdgAnalysisDto } from "@/utils/qciV6Types";
import { ErrorList, errOf, fieldErrorsOf, type Notify } from "./QciV6LeadParts";
import {
    QCI_V6_AUDIENCE,
    QCI_V6_IN_BEFORE,
    QCI_V6_IN_CLOSE,
    QCI_V6_LEAD_MAX,
    QCI_V6_OTHER,
    QCI_V6_RADII,
    QCI_V6_TEMPLATES,
    advSummary,
    dtoOf,
    formWindowLine,
    newOrgKey,
    nextAsk,
    pinHintState,
    pinOf,
    pktToday,
    plural,
    readPin,
    returnedBy,
    type QciV6FormKey,
    type QciV6LeadForm,
    type QciV6OrgForm,
} from "./qciV6LeadRules";

const EMPTY_ERRORS: QciV6FieldError[] = [];
const AUTOSAVE_MS = 1200;

export type LeadProfile = { name: string; studentId: string; department: string; university: string };

const readKeyOf = (f: QciV6LeadForm) => `${descriptionKey(f)}|${f.orgs.map((o) => o.name.trim()).join(",")}`;

function analysisOf(list: SdgSuggestion[]): QciV6SdgAnalysisDto {
    return {
        engine: "builtin",
        readAt: new Date().toISOString(),
        items: list.map((g) => ({ n: g.sdg, strength: g.strength, target: g.target, quote: g.quote.slice(0, 400), why: g.line.slice(0, 400) })),
    };
}

export default function QciV6LeadForm({
    id,
    view,
    seed,
    seedAnalysis,
    profile,
    notify,
    onSaved,
    onSent,
    onDeleted,
}: {
    id: string | null;
    view: QciV6LeadView | null;
    seed: QciV6LeadForm;
    seedAnalysis: QciV6SdgAnalysisDto | null;
    profile: LeadProfile;
    notify: Notify;
    onSaved: (v: QciV6LeadView) => void;
    onSent: (v: QciV6LeadView) => void;
    onDeleted: () => void;
}) {
    const [f, setF] = useState<QciV6LeadForm>(seed);
    const [errors, setErrors] = useState<QciV6FieldError[]>(EMPTY_ERRORS);
    const [saveState, setSaveState] = useState<{ kind: "" | "saving" | "saved" | "error"; msg?: string }>({ kind: "" });
    const [busy, setBusy] = useState(false);
    const [advOpen, setAdvOpen] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [reading, setReading] = useState<SdgSuggestion[] | null>(() => (seedAnalysis ? readDescription(seed) : null));
    const [readKey, setReadKey] = useState<string>(() => (seedAnalysis ? readKeyOf(seed) : ""));

    const formRef = useRef(f);
    const idRef = useRef<string | null>(id);
    const dirty = useRef(new Set<QciV6FormKey>());
    const analysisRef = useRef<QciV6SdgAnalysisDto | null>(seedAnalysis);
    const timer = useRef<number | null>(null);
    const chain = useRef<Promise<unknown>>(Promise.resolve());
    const onSavedRef = useRef(onSaved);

    useEffect(() => {
        formRef.current = f;
    }, [f]);
    useEffect(() => {
        onSavedRef.current = onSaved;
    }, [onSaved]);
    useEffect(() => {
        if (id) idRef.current = id;
    }, [id]);

    /** Saves the changed fields (or everything), one save at a time. Creates the draft on the first save. */
    const save = useCallback((all: boolean): Promise<QciV6LeadView | null> => {
        const run = async (): Promise<QciV6LeadView | null> => {
            const keys = [...dirty.current];
            if (!all && !keys.length) return null;
            dirty.current = new Set();
            const body = dtoOf(formRef.current, all || !idRef.current ? undefined : keys);
            if (all || !idRef.current || keys.includes("sdgAnalysis")) body.sdgAnalysis = analysisRef.current;
            setSaveState({ kind: "saving" });
            try {
                const v = idRef.current ? await qciV6LeadApi.save(idRef.current, body) : await qciV6LeadApi.create(body);
                idRef.current = v.event.id;
                setSaveState({ kind: "saved" });
                onSavedRef.current(v);
                return v;
            } catch (e) {
                keys.forEach((k) => dirty.current.add(k));
                setSaveState({ kind: "error", msg: fieldErrorsOf(e)[0]?.message });
                throw e;
            }
        };
        const p = chain.current.then(run, run);
        chain.current = p.catch(() => undefined);
        return p;
    }, []);

    const flushSoon = useCallback(() => {
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => {
            timer.current = null;
            void save(false).catch(() => undefined);
        }, AUTOSAVE_MS);
    }, [save]);

    /* Save what is left when the page is hidden or the form goes away. */
    useEffect(() => {
        const flush = () => {
            if (dirty.current.size) void save(false).catch(() => undefined);
        };
        window.addEventListener("pagehide", flush);
        return () => {
            window.removeEventListener("pagehide", flush);
            if (timer.current) window.clearTimeout(timer.current);
            flush();
        };
    }, [save]);

    const touch = (keys: QciV6FormKey[], next: QciV6LeadForm) => {
        formRef.current = next;
        setF(next);
        keys.forEach((k) => dirty.current.add(k));
        setErrors((list) => (list.length ? list.filter((x) => !keys.some((k) => x.field === k || x.field.startsWith(`${k}.`))) : list));
        flushSoon();
    };
    const set = <K extends keyof QciV6LeadForm>(k: K, v: QciV6LeadForm[K]) => touch([k], { ...formRef.current, [k]: v });

    /* ---------------- SDG analyser ---------------- */

    const analyse = useCallback(
        (manual: boolean) => {
            const v = formRef.current;
            if (v.description.trim().length < SDG_DESCRIPTION_MIN) {
                if (manual) notify("Write a sentence or two about the event first.");
                return;
            }
            const list = readDescription({ title: v.title, description: v.description, activityType: v.activityType, orgs: v.orgs });
            analysisRef.current = analysisOf(list);
            setReading(list);
            setReadKey(readKeyOf(v));
            dirty.current.add("sdgAnalysis");
            flushSoon();
            if (manual) notify(list.length ? `${plural(list.length, "goal")} suggested` : "No clear goal found. Add more detail.");
        },
        [notify, flushSoon],
    );

    const currentKey = readKeyOf(f);
    const longEnough = f.description.trim().length >= SDG_DESCRIPTION_MIN;
    useEffect(() => {
        if (!longEnough || currentKey === readKey) return;
        const t = window.setTimeout(() => analyse(false), 900);
        return () => window.clearTimeout(t);
    }, [currentKey, readKey, longEnough, analyse]);

    const addSdg = (n: number) => {
        const v = formRef.current;
        if (!n || v.sdgs.includes(n) || v.sdgs.length >= SDG_MAX_GOALS) return;
        const g = reading?.find((x) => x.sdg === n);
        if (n === 17 && v.sdgs.length === 0 && g) notify("SDG 17 works best as a supporting goal. Add a main goal too.");
        const why = { ...v.sdgWhy };
        if (!why[String(n)]) why[String(n)] = g ? g.line.slice(0, SDG_WHY_MAX) : "";
        touch(["sdgs", "sdgWhy"], { ...v, sdgs: [...v.sdgs, n], sdgWhy: why });
    };
    const removeSdg = (n: number) => {
        const v = formRef.current;
        const why = { ...v.sdgWhy };
        delete why[String(n)];
        touch(["sdgs", "sdgWhy"], { ...v, sdgs: v.sdgs.filter((x) => x !== n), sdgWhy: why });
    };
    const makeMain = (n: number) => {
        if (n === 17) return notify("SDG 17 is a supporting goal. Keep another goal as the main one.");
        const v = formRef.current;
        touch(["sdgs"], { ...v, sdgs: [n, ...v.sdgs.filter((x) => x !== n)] });
    };

    /* ---------------- organisations ---------------- */

    const setOrg = (i: number, k: keyof QciV6OrgForm, val: string) => {
        const v = formRef.current;
        touch(["orgs"], { ...v, orgs: v.orgs.map((o, j) => (j === i ? { ...o, [k]: val } : o)) });
    };
    const addOrg = (role: "host" | "partner") => {
        const v = formRef.current;
        const o: QciV6OrgForm = { key: newOrgKey(), role, name: "", contact: "", email: "", phone: "" };
        const orgs = role === "host" ? [o, ...v.orgs] : [...v.orgs, o];
        touch(["orgs"], { ...v, orgs });
        const at = role === "host" ? 0 : orgs.length - 1;
        window.setTimeout(() => document.getElementById(`orgs.${at}.name`)?.focus(), 0);
    };
    const removeOrg = (i: number) => {
        const v = formRef.current;
        touch(["orgs"], { ...v, orgs: v.orgs.filter((_, j) => j !== i) });
    };

    /* ---------------- location ---------------- */

    const useMyLocation = () => {
        if (!navigator.geolocation) return notify("Location is not available in this browser.");
        navigator.geolocation.getCurrentPosition(
            (pos) => set("locationPin", `${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`),
            () => notify("Could not read your location. Paste a Google Maps link instead."),
            { timeout: 10000, enableHighAccuracy: true },
        );
    };

    /* ---------------- send ---------------- */

    const send = async () => {
        setBusy(true);
        setErrors(EMPTY_ERRORS);
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        try {
            if (!analysisRef.current || readKey !== readKeyOf(formRef.current)) analyse(false);
            const saved = await save(true);
            const sid = saved?.event.id ?? idRef.current;
            if (!sid) throw new Error("The draft could not be saved. Try again.");
            const sent = await qciV6LeadApi.send(sid);
            notify(`Sent to ${sent.event.facultyName || "faculty"} for approval`);
            onSent(sent);
        } catch (e) {
            const list = fieldErrorsOf(e);
            setErrors(list);
            notify(list[0]?.message ?? "Something went wrong. Try again.");
            window.setTimeout(() => document.getElementById("qv6-errors")?.scrollIntoView({ block: "center" }), 0);
        } finally {
            setBusy(false);
        }
    };

    const own = f.timeMode === "own";
    const pinState = pinHintState(f.locationPin);
    const pin = pinOf(readPin(f.locationPin));
    const hosts = f.orgs.filter((o) => o.role === "host").length;
    const partners = f.orgs.filter((o) => o.role === "partner").length;
    const e = (field: string) => errOf(errors, field);

    return (
        <section className="card formcard" data-testid="qv6-lead-form">
            <div className="qv6l-head">
                <div>
                    <div className="eyebrow">Team lead</div>
                    <h2 style={{ margin: "4px 0 0" }}>Set up an open event</h2>
                    <p className="muted">Four short parts. Your name, ID and university come from your CIEL profile.</p>
                </div>
                <span className={`qv6l-save${saveState.kind === "error" ? " bad" : ""}`} role="status" aria-live="polite">
                    {saveState.kind === "saving" ? "Saving…" : saveState.kind === "saved" ? "Draft saved" : saveState.kind === "error" ? `Not saved: ${saveState.msg ?? "try again"}` : ""}
                </span>
            </div>
            {view?.returnNote ? (
                <Notice tone="warn">
                    <b>Sent back by {returnedBy(view.returnBy, view.event.facultyName)}:</b> {view.returnNote}
                </Notice>
            ) : null}
            <ErrorList errors={errors} />

            {/* 1 ------------------------------------------------------------ */}
            <h3 className="qv6l-part">
                1. What is the event?<span className="qv6l-req">*</span>
            </h3>
            <Group id="activityType" label={<span className="sr">Activity type</span>} error={e("activityType")}>
                <div className="qv6l-tiles" role="group" aria-label="Activity type">
                    {QCI_V6_TEMPLATES.map((t) => (
                        <button
                            type="button"
                            key={t.type}
                            className="qv6l-tile"
                            aria-pressed={f.activityType === t.type}
                            onClick={() => {
                                set("activityType", t.type);
                                if (t.type === QCI_V6_OTHER) window.setTimeout(() => document.getElementById("activityTypeOther")?.focus(), 0);
                            }}
                        >
                            <span aria-hidden="true">{t.icon}</span>
                            {t.label}
                        </button>
                    ))}
                </div>
            </Group>
            {f.activityType === QCI_V6_OTHER ? (
                <Fld
                    id="activityTypeOther"
                    label="Describe the activity"
                    value={f.activityTypeOther}
                    onChange={(v) => set("activityTypeOther", v)}
                    max={QCI_V6_LEAD_MAX.other}
                    placeholder="e.g. Blood donation camp"
                    error={e("activityTypeOther")}
                />
            ) : null}
            <Fld id="title" label="Event title" value={f.title} onChange={(v) => set("title", v)} max={QCI_V6_LEAD_MAX.title} placeholder="e.g. Campus tree plantation drive" error={e("title")} />
            <Fld
                id="description"
                label="What will happen, and who will it help?"
                area
                rows={3}
                value={f.description}
                onChange={(v) => set("description", v)}
                max={QCI_V6_LEAD_MAX.desc}
                placeholder="e.g. We will plant 400 saplings along the canal bank with the gardeners, so residents get shade and cleaner air."
                error={e("description")}
            />
            <SdgBox
                f={f}
                reading={reading}
                stale={Boolean(reading) && readKey !== currentKey}
                error={e("sdgs")}
                whyError={(n) => e(`sdgWhy.${n}`)}
                onRead={() => analyse(true)}
                onAdd={addSdg}
                onRemove={removeSdg}
                onMain={makeMain}
                onWhy={(n, v) => set("sdgWhy", { ...formRef.current.sdgWhy, [String(n)]: v })}
            />

            <div className="line" />
            {/* 2 ------------------------------------------------------------ */}
            <h3 className="qv6l-part">2. When and where?</h3>
            <Group
                id="timeMode"
                label={
                    <>
                        How is time counted?<span className="qv6l-req">*</span>
                    </>
                }
            >
                <div className="qv6l-modes" role="radiogroup" aria-label="How is time counted?">
                    <label className="qv6l-mode">
                        <input type="radio" name="timeMode" value="same" checked={!own} onChange={() => set("timeMode", "same")} />
                        <span>
                            <b>Same time for everyone</b>
                            <small>A session, walk or drive. Students scan once when they arrive and all get the full time.</small>
                        </span>
                    </label>
                    <label className="qv6l-mode">
                        <input type="radio" name="timeMode" value="own" checked={own} onChange={() => set("timeMode", "own")} />
                        <span>
                            <b>Come and go</b>
                            <small>Each student stays as long as they like. They scan in and scan out, and get the time they spent.</small>
                        </span>
                    </label>
                </div>
            </Group>
            <div className="qv6l-grid">
                <Field id="eventDate" label="Date" error={e("eventDate")}>
                    <input id="eventDate" type="date" min={pktToday()} value={f.eventDate} onChange={(ev) => set("eventDate", ev.target.value)} />
                </Field>
                <div className="qv6l-grid" style={{ gap: "0 10px" }}>
                    <Fld id="startTime" label={own ? "Opens" : "Starts"} type="time" value={f.startTime} onChange={(v) => set("startTime", v)} error={e("startTime")} />
                    <Fld id="endTime" label={own ? "Closes" : "Ends"} type="time" value={f.endTime} onChange={(v) => set("endTime", v)} error={e("endTime")} />
                </div>
                <label className="check full" style={{ margin: "4px 0" }}>
                    <input type="checkbox" checked={f.online} onChange={(ev) => set("online", ev.target.checked)} />
                    <span>This is an online event</span>
                </label>
                <Fld
                    id="location"
                    label={f.online ? "Online platform" : "Venue"}
                    value={f.location}
                    onChange={(v) => set("location", v)}
                    max={180}
                    placeholder={f.online ? "e.g. Zoom, Google Meet" : "Venue and city"}
                    error={e("location")}
                />
                <Fld
                    id="capacity"
                    label="How many students can join?"
                    type="number"
                    inputMode="numeric"
                    min={2}
                    step={1}
                    value={f.capacity}
                    onChange={(v) => set("capacity", v)}
                    error={e("capacity")}
                />
                {f.online ? null : (
                    <div className="full">
                        <Field
                            id="locationPin"
                            label="Pin the venue"
                            error={e("locationPin")}
                            hint={
                                pinState === "pinned" && pin ? (
                                    <>
                                        Pinned.{" "}
                                        <a href={`https://www.google.com/maps?q=${pin.join(",")}`} target="_blank" rel="noopener noreferrer">
                                            Check it on the map
                                        </a>
                                        . Scans within {f.radiusMeters} m count.
                                    </>
                                ) : pinState === "bad" ? (
                                    "That is not a full map link or coordinates. Short links (maps.app.goo.gl) do not hold the location: open the link first, then copy the address."
                                ) : (
                                    "Stand at the venue and tap “Use my location”, or paste the link from Google Maps."
                                )
                            }
                        >
                            <div className="qv6l-pinrow">
                                <input
                                    id="locationPin"
                                    value={f.locationPin}
                                    placeholder="Paste a full Google Maps link"
                                    onChange={(ev) => set("locationPin", ev.target.value)}
                                    onBlur={(ev) => {
                                        const r = readPin(ev.target.value);
                                        if (r !== ev.target.value && pinOf(r)) set("locationPin", r);
                                    }}
                                />
                                <button type="button" className="btn secondary small" onClick={useMyLocation}>
                                    Use my location
                                </button>
                            </div>
                        </Field>
                    </div>
                )}
            </div>
            <details open={advOpen || Boolean(e("breakMinutes"))} onToggle={(ev) => setAdvOpen((ev.target as HTMLDetailsElement).open)}>
                <summary>
                    Attendance settings <span className="muted" style={{ fontWeight: 500 }}>{advSummary(f)}</span>
                </summary>
                <p className="muted">These are already set for most events. Change them only if you need to.</p>
                <div className="qv6l-grid">
                    <Field id="audience" label="Who can register">
                        <select id="audience" value={f.audience} onChange={(ev) => set("audience", ev.target.value === "any" ? "any" : "university")}>
                            {QCI_V6_AUDIENCE.map(([k, l]) => (
                                <option key={k} value={k}>
                                    {l}
                                </option>
                            ))}
                        </select>
                    </Field>
                    {own ? null : (
                        <Fld
                            id="breakMinutes"
                            label="Break (minutes)"
                            type="number"
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={f.breakMinutes}
                            onChange={(v) => set("breakMinutes", v)}
                            hint="Taken off everyone’s hours."
                            error={e("breakMinutes")}
                        />
                    )}
                    <Field id="checkInOpensBefore" label="Check-in opens">
                        <select id="checkInOpensBefore" value={f.checkInOpensBefore} onChange={(ev) => set("checkInOpensBefore", ev.target.value)}>
                            {QCI_V6_IN_BEFORE.map((x) => (
                                <option key={x} value={x}>
                                    {x} minutes before the start
                                </option>
                            ))}
                        </select>
                    </Field>
                    {own ? null : (
                        <Field id="checkInClosesAfter" label="Check-in closes">
                            <select id="checkInClosesAfter" value={f.checkInClosesAfter} onChange={(ev) => set("checkInClosesAfter", ev.target.value)}>
                                {QCI_V6_IN_CLOSE.map(([k, l]) => (
                                    <option key={k} value={k}>
                                        {l}
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                    {f.online ? null : (
                        <Field id="radiusMeters" label="Check-in area">
                            <select id="radiusMeters" value={f.radiusMeters} onChange={(ev) => set("radiusMeters", ev.target.value)}>
                                {QCI_V6_RADII.map((r) => (
                                    <option key={r} value={r}>
                                        Within {r} m of the pin
                                    </option>
                                ))}
                            </select>
                        </Field>
                    )}
                </div>
            </details>
            <p className="qv6l-line">{formWindowLine(f)}</p>

            <div className="line" />
            {/* 3 ------------------------------------------------------------ */}
            <h3 className="qv6l-part">
                3. Is another organisation involved? <span className="opt">(optional)</span>
            </h3>
            <Group id="orgs" label={<span className="sr">Organisations</span>} error={e("orgs")}>
                <p className="muted" style={{ margin: 0 }}>
                    Leave this empty if it is only your university. Anyone you name is asked to confirm. The event can go ahead while they reply, but it is published only after they confirm.
                </p>
            </Group>
            {f.orgs.map((o, i) => (
                <div className="qv6l-orgcard" key={o.key}>
                    <div className="qv6l-head">
                        <b>{o.role === "host" ? "Hosting organisation" : "Partner organisation"}</b>
                        <button type="button" className="qv6l-link bad" onClick={() => removeOrg(i)}>
                            Remove
                        </button>
                    </div>
                    <div className="qv6l-grid">
                        <Fld
                            id={`orgs.${i}.name`}
                            label={
                                <>
                                    Organisation name<span className="qv6l-req">*</span>
                                </>
                            }
                            value={o.name}
                            onChange={(v) => setOrg(i, "name", v)}
                            max={120}
                            placeholder={o.role === "host" ? "Who owns the venue or runs the day" : "Who is attending or supporting"}
                            error={e(`orgs.${i}.name`)}
                        />
                        <Fld
                            id={`orgs.${i}.contact`}
                            label={
                                <>
                                    Contact person<span className="qv6l-req">*</span>
                                </>
                            }
                            value={o.contact}
                            onChange={(v) => setOrg(i, "contact", v)}
                            max={100}
                            placeholder="Full name"
                            error={e(`orgs.${i}.contact`)}
                        />
                        <Fld
                            id={`orgs.${i}.email`}
                            label={
                                <>
                                    Email<span className="qv6l-req">*</span>
                                </>
                            }
                            type="email"
                            inputMode="email"
                            value={o.email}
                            onChange={(v) => setOrg(i, "email", v)}
                            max={120}
                            placeholder="name@organisation.org"
                            error={e(`orgs.${i}.email`)}
                        />
                        <Fld
                            id={`orgs.${i}.phone`}
                            label="WhatsApp"
                            optional
                            type="tel"
                            value={o.phone}
                            onChange={(v) => setOrg(i, "phone", v)}
                            max={20}
                            placeholder="+92 300 1234567"
                            error={e(`orgs.${i}.phone`)}
                        />
                    </div>
                </div>
            ))}
            <div className="qv6l-orgadd">
                {hosts ? null : (
                    <button type="button" className="btn secondary small" onClick={() => addOrg("host")}>
                        + Add the hosting organisation
                    </button>
                )}
                {partners < QCI_V6_LEAD_MAX.partners ? (
                    <button type="button" className="btn secondary small" onClick={() => addOrg("partner")}>
                        + Add {partners ? "another partner" : "a partner organisation"}
                    </button>
                ) : null}
            </div>

            <div className="line" />
            {/* 4 ------------------------------------------------------------ */}
            <h3 className="qv6l-part">4. Your faculty</h3>
            <div className="qv6l-person" style={{ borderBottom: 0 }}>
                <span className="qv6l-av" aria-hidden="true">
                    {(profile.name || "?").slice(0, 1).toUpperCase()}
                </span>
                <div className="qv6l-who">
                    <b>{profile.name || "You"} (you, team lead)</b>
                    <small>{[profile.studentId, profile.department, profile.university].filter(Boolean).join(", ") || "From your CIEL profile"}</small>
                </div>
                <div className="qv6l-side">
                    <span className="qv6l-enr">✓ from your profile</span>
                </div>
            </div>
            <div className="qv6l-grid">
                <Fld id="facultyName" label="Faculty member" value={f.facultyName} onChange={(v) => set("facultyName", v)} max={100} placeholder="Full name" error={e("facultyName")} />
                <Fld
                    id="facultyEmail"
                    label="Faculty email"
                    type="email"
                    inputMode="email"
                    value={f.facultyEmail}
                    onChange={(v) => set("facultyEmail", v)}
                    max={120}
                    placeholder="faculty@university.edu.pk"
                    error={e("facultyEmail")}
                />
            </div>

            <div className="formnav">
                <div className="row">
                    <button type="button" className="btn" disabled={busy} onClick={() => void send()} data-testid="qv6-send">
                        {busy ? "Sending…" : "Send for approval"}
                    </button>
                    <span className="muted">{nextAsk(f.orgs)}</span>
                </div>
                {id && view?.can.delete ? (
                    <button type="button" className="qv6l-link bad" onClick={() => setConfirmDelete(true)}>
                        Delete this draft
                    </button>
                ) : null}
            </div>
            {confirmDelete && id ? (
                <Modal title="Delete this draft?" onClose={() => setConfirmDelete(false)}>
                    <p className="muted">The draft and everything in it are removed. This cannot be undone.</p>
                    <div className="row" style={{ marginTop: 16 }}>
                        <button type="button" className="btn outline" onClick={() => setConfirmDelete(false)}>
                            Keep it
                        </button>
                        <button
                            type="button"
                            className="btn danger"
                            onClick={async () => {
                                if (timer.current) window.clearTimeout(timer.current);
                                dirty.current = new Set();
                                try {
                                    await qciV6LeadApi.remove(id);
                                    notify("Draft deleted");
                                    onDeleted();
                                } catch (err) {
                                    notify(fieldErrorsOf(err)[0]?.message ?? "Could not delete the draft.");
                                }
                            }}
                        >
                            Delete draft
                        </button>
                    </div>
                </Modal>
            ) : null}
        </section>
    );
}

/* ---------------- the SDG analyser box ---------------- */

function SdgBox({
    f,
    reading,
    stale,
    error,
    whyError,
    onRead,
    onAdd,
    onRemove,
    onMain,
    onWhy,
}: {
    f: QciV6LeadForm;
    reading: SdgSuggestion[] | null;
    stale: boolean;
    error?: string;
    whyError: (n: number) => string | undefined;
    onRead: () => void;
    onAdd: (n: number) => void;
    onRemove: (n: number) => void;
    onMain: (n: number) => void;
    onWhy: (n: number, v: string) => void;
}) {
    const goals = f.sdgs;
    const full = goals.length >= SDG_MAX_GOALS;
    const long = f.description.trim().length >= SDG_DESCRIPTION_MIN;
    const tips = long ? descriptionTips(f.description) : [];
    const open = (reading ?? []).filter((g) => !goals.includes(g.sdg));
    return (
        <Group id="sdgs" label={<span className="sr">SDGs</span>} error={error}>
            <div className="qv6l-sdgbox" data-testid="qv6-sdg-box">
                <div className="qv6l-head" style={{ marginBottom: 8 }}>
                    <h3>✨ SDG analyser</h3>
                    <button type="button" className="btn small" disabled={!long} onClick={onRead}>
                        {reading ? "Read again" : "Find my SDGs"}
                    </button>
                </div>
                {!reading ? (
                    <p className="muted" style={{ margin: 0 }}>
                        {long ? "Ready. It reads your description and suggests the goals that fit." : "Write a sentence or two above. Suggestions appear here on their own."}
                    </p>
                ) : !reading.length ? (
                    <Notice tone="warn">
                        No clear goal in this description yet. Add {tips.length ? tips.join(" and ") : "what the event changes, and for whom"}, or choose a goal yourself below.
                    </Notice>
                ) : (
                    <>
                        {open.length || stale ? (
                            <p className="muted" style={{ margin: "0 0 4px" }}>
                                {stale ? "The description changed since this was read. " : ""}
                                {open.length ? "Tap to add the ones you agree with." : ""}
                            </p>
                        ) : null}
                        {open.map((g) => (
                            <div className="qv6l-sug" key={g.sdg}>
                                <SdgDot n={g.sdg} />
                                <div>
                                    <b>
                                        SDG {g.sdg}: {SDG_NAMES[g.sdg - 1]}
                                    </b>
                                    <Tag tone={g.strength === "strong" ? "good" : g.strength === "likely" ? "warn" : ""}>{SDG_STRENGTH_LABEL[g.strength]}</Tag>
                                    <p>
                                        {g.target ? `Target ${g.target}, ${g.aim}.` : g.aim ? `${g.aim.charAt(0).toUpperCase()}${g.aim.slice(1)}.` : ""}
                                        {g.quote ? (
                                            <>
                                                {" "}
                                                You wrote: <mark>{g.quote}</mark>
                                            </>
                                        ) : null}
                                        {g.note ? ` ${g.note}` : ""}
                                    </p>
                                </div>
                                <button type="button" className="btn small" disabled={full} onClick={() => onAdd(g.sdg)} aria-label={`Add SDG ${g.sdg}`}>
                                    Add
                                </button>
                            </div>
                        ))}
                        {tips.length ? <p className="muted">For a stronger link, also say {tips.join(" and ")}.</p> : null}
                    </>
                )}
                {goals.length ? (
                    <>
                        <p className="lbl" style={{ marginTop: 14, fontWeight: 650, fontSize: 13 }}>
                            Your SDGs
                        </p>
                        {goals.map((n, i) => (
                            <div className="qv6l-pick" key={n}>
                                <SdgDot n={n} />
                                <div>
                                    <div className="qv6l-pickhead">
                                        <b>
                                            SDG {n}: {SDG_NAMES[n - 1]}
                                        </b>
                                        {i === 0 ? (
                                            <Tag tone="good">Main goal</Tag>
                                        ) : (
                                            <button type="button" className="qv6l-link" onClick={() => onMain(n)}>
                                                Make main
                                            </button>
                                        )}
                                        <button type="button" className="qv6l-link bad" onClick={() => onRemove(n)} aria-label={`Remove SDG ${n}`}>
                                            Remove
                                        </button>
                                    </div>
                                    <Fld
                                        id={`sdgWhy.${n}`}
                                        label="How does this event contribute?"
                                        area
                                        rows={2}
                                        max={SDG_WHY_MAX}
                                        placeholder="One sentence is enough"
                                        value={f.sdgWhy[String(n)] || ""}
                                        onChange={(v) => onWhy(n, v)}
                                        error={whyError(n)}
                                    />
                                </div>
                            </div>
                        ))}
                    </>
                ) : null}
                <div className="qv6l-sdgfoot">
                    <select
                        aria-label="Choose a goal yourself"
                        disabled={full}
                        value=""
                        onChange={(ev) => {
                            const n = Number(ev.target.value);
                            if (n) onAdd(n);
                        }}
                    >
                        <option value="">{full ? `You have chosen ${SDG_MAX_GOALS} goals` : "Or choose a goal yourself"}</option>
                        {SDG_NAMES.map((t, i) =>
                            goals.includes(i + 1) ? null : (
                                <option key={t} value={i + 1}>
                                    SDG {i + 1}: {t}
                                </option>
                            ),
                        )}
                    </select>
                </div>
            </div>
        </Group>
    );
}
