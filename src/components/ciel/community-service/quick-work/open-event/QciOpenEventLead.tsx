"use client";

/**
 * QCI Express V11, team lead workspace (`?event=new|<id>`): one form before the event (three steps
 * with a live preview of the opportunity card), the event code on the day, and one short summary
 * after it (attendance exceptions, what happened, support and proof). Participants submit nothing.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import {
    QCI_FUND_KINDS,
    QCI_GROUPS,
    QCI_HOST_PART,
    QCI_HOST_ROLES,
    QCI_HOST_TYPES,
    QCI_MAX,
    QCI_MODES,
    QCI_AUDIENCES,
    QCI_PLAN_OPTIONS,
    QCI_STAGE_LABEL,
    QCI_TYPES,
    eventStepErrors,
    fmtMinutes,
    parseSdgs,
    pktTime,
    pktToday,
    reportStepErrors,
    scheduledMinutes,
    type QciEventForm,
    type QciFieldError,
    type QciMode,
    type QciReportForm,
} from "@/utils/qciOpenEvent";
import { qciApi, qciRecordPresignPath, type QciDraft, type QciEventSave, type QciLeadView, type QciParticipant, type QciPhoto, type QciRecordSave } from "@/utils/qciOpenEventApi";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import { compressImageForUpload } from "@/utils/compressImageForUpload";
import {
    BigCodeModal,
    BulkModal,
    CalendarCard,
    Card,
    Chips,
    CodeDigits,
    EventPills,
    Field,
    Fld,
    Group,
    Hero,
    Modal,
    Notice,
    OppCard,
    QUICK_WORK_HREF,
    QciPage,
    ReviewModal,
    Roster,
    SdgLine,
    SdgPicker,
    Snapshot,
    StandardHoursModal,
    Stats,
    Stepper,
    SummaryCard,
    TrailList,
    errorsOf,
    focusFirstError,
    oppOf,
    planFundsText,
    useToast,
    type QciOppInput,
    type RosterFilter,
} from "./QciOpenEventUi";

/* ---------------- create form state ---------------- */

const BLANK: QciEventForm = {
    title: "",
    activityType: "",
    description: "",
    need: "",
    beneficiaryGroups: [],
    peopleTarget: "",
    eventDate: "",
    startTime: "09:00",
    endTime: "12:00",
    breakMinutes: "",
    mode: "Physical",
    location: "",
    city: "",
    capacity: "100",
    audience: "university",
    facultyName: "",
    facultyEmail: "",
    hasHost: false,
    host: "",
    hostType: QCI_HOST_TYPES[0],
    hostContact: "",
    hostEmail: "",
    hostRoles: [],
    partnerRequired: false,
    sdgs: [],
    fundsAny: false,
    fundKinds: [],
    fundAmount: "",
    fundSources: "",
};

function formFromDraft(d: QciDraft): QciEventForm {
    const f = d.plannedFunds ?? { any: false, kinds: [], amount: "", sources: "" };
    return {
        title: d.title ?? "",
        activityType: (QCI_TYPES as readonly string[]).includes(d.activityType) ? d.activityType : "",
        description: d.description ?? "",
        need: d.need ?? "",
        beneficiaryGroups: d.beneficiaryGroups ?? [],
        peopleTarget: d.peopleTarget == null ? "" : String(d.peopleTarget),
        eventDate: d.eventDate ?? "",
        startTime: d.startTime || BLANK.startTime,
        endTime: d.endTime || BLANK.endTime,
        breakMinutes: d.breakMinutes ? String(d.breakMinutes) : "",
        mode: (QCI_MODES as readonly string[]).includes(d.mode) ? d.mode : "Physical",
        location: d.location ?? "",
        city: d.city ?? "",
        capacity: d.capacity ? String(d.capacity) : "",
        audience: d.audience === "any" ? "any" : "university",
        facultyName: d.facultyName ?? "",
        facultyEmail: d.facultyEmail ?? "",
        hasHost: Boolean(d.host),
        host: d.host ?? "",
        hostType: d.hostType || QCI_HOST_TYPES[0],
        hostContact: d.hostContact ?? "",
        hostEmail: d.hostEmail ?? "",
        hostRoles: d.hostRoles ?? [],
        partnerRequired: Boolean(d.partnerRequired),
        sdgs: parseSdgs(d.sdgs).slice(0, 3),
        fundsAny: Boolean(f.any),
        fundKinds: f.kinds ?? [],
        fundAmount: f.amount ?? "",
        fundSources: f.sources ?? "",
    };
}

const wholeOrNull = (v: string) => (v !== "" && Number.isInteger(Number(v)) && Number(v) >= 0 ? Number(v) : null);

function saveOf(f: QciEventForm): QciEventSave {
    const host = f.hasHost;
    return {
        title: f.title.trim(),
        activityType: f.activityType,
        description: f.description.trim(),
        need: f.need.trim(),
        beneficiaryGroups: f.beneficiaryGroups,
        peopleTarget: wholeOrNull(f.peopleTarget),
        eventDate: f.eventDate,
        startTime: f.startTime,
        endTime: f.endTime,
        breakMinutes: wholeOrNull(f.breakMinutes) ?? 0,
        mode: f.mode,
        location: f.location.trim(),
        city: f.city.trim(),
        capacity: wholeOrNull(f.capacity) ?? 0,
        audience: f.audience,
        facultyName: f.facultyName.trim(),
        facultyEmail: f.facultyEmail.trim(),
        host: host ? f.host.trim() : "",
        hostType: host ? f.hostType : "",
        hostContact: host ? f.hostContact.trim() : "",
        hostEmail: host ? f.hostEmail.trim() : "",
        hostRoles: host ? f.hostRoles : [],
        partnerRequired: host && f.partnerRequired,
        sdgs: f.sdgs,
        plannedFunds: {
            any: f.fundsAny,
            kinds: f.fundsAny ? f.fundKinds : [],
            amount: f.fundsAny && f.fundAmount !== "" && Number(f.fundAmount) >= 0 ? f.fundAmount : "",
            sources: f.fundsAny ? f.fundSources.trim() : "",
        },
    };
}

function oppOfForm(f: QciEventForm): QciOppInput {
    return { ...f, host: f.hasHost ? f.host : "", peopleTarget: f.peopleTarget };
}

/** Errors are shown only after the team lead tries to move on, and clear as soon as they are fixed. */
function useShownErrors() {
    const [shown, setShown] = useState<Record<string, string>>({});
    const show = (list: QciFieldError[]) => {
        const next: Record<string, string> = {};
        for (const [id, msg] of list) if (!next[id]) next[id] = msg;
        setShown(next);
        window.setTimeout(() => focusFirstError(list.map((x) => x[0])), 0);
    };
    const prune = (all: QciFieldError[]) =>
        setShown((s) => {
            const still = new Set(all.map((x) => x[0]));
            const keep = Object.entries(s).filter(([k]) => still.has(k));
            return keep.length === Object.keys(s).length ? s : Object.fromEntries(keep);
        });
    return { shown, show, prune };
}

/* ---------------- step 1 of the lifecycle: the event form ---------------- */

function EventEditor({
    id,
    initial,
    returnNote,
    onSaved,
    onSent,
    notify,
}: {
    id: string | null;
    initial: QciEventForm;
    returnNote: string;
    onSaved: (view: QciLeadView) => void;
    onSent: (view: QciLeadView) => void;
    notify: (msg: string) => void;
}) {
    const [f, setF] = useState<QciEventForm>(initial);
    const [step, setStep] = useState(1);
    const [busy, setBusy] = useState(false);
    const [dirty, setDirty] = useState(false);
    const { shown, show, prune } = useShownErrors();
    const today = pktToday();
    const errs = useMemo(() => eventStepErrors(f, today), [f, today]);
    const minutes = scheduledMinutes(f);

    useEffect(() => prune(errs.flat()), [errs]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (!dirty) return;
        const warn = (ev: BeforeUnloadEvent) => ev.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    const set = <K extends keyof QciEventForm>(k: K, v: QciEventForm[K]) => {
        setF((x) => ({ ...x, [k]: v }));
        setDirty(true);
    };
    const go = (n: number) => {
        if (n > step) {
            for (let s = step; s < n; s += 1) {
                if (errs[s - 1].length) {
                    setStep(s);
                    show(errs[s - 1]);
                    return notify(errs[s - 1].length === 1 ? "One thing to complete here." : `${errs[s - 1].length} things to complete here.`);
                }
            }
        }
        setStep(n);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    const persist = async (): Promise<QciLeadView> => (id ? qciApi.save(id, saveOf(f)) : qciApi.create(saveOf(f)));
    const saveDraft = async () => {
        setBusy(true);
        try {
            const view = await persist();
            setDirty(false);
            onSaved(view);
            notify("Draft saved.");
        } catch (e) {
            notify(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };
    const send = async () => {
        const s = errs.findIndex((x) => x.length);
        if (s >= 0) {
            setStep(s + 1);
            show(errs[s]);
            return notify("A few things to complete before sending.");
        }
        setBusy(true);
        try {
            const saved = await persist();
            setDirty(false);
            onSaved(saved);
            const sent = await qciApi.send(saved.event.id);
            onSent(sent);
            notify(`Sent to ${f.facultyName.trim() || "faculty"} for endorsement.`);
        } catch (e) {
            notify(errorsOf(e)[0]);
        } finally {
            setBusy(false);
        }
    };

    const saveBtn = (
        <button type="button" className="btn outline" disabled={busy} onClick={() => void saveDraft()}>
            Save draft
        </button>
    );
    return (
        <section className="card formcard" data-testid="qci-event-form">
            <div className="row between">
                <div>
                    <div className="eyebrow">New opportunity · about 3 minutes</div>
                    <h2>Create your event</h2>
                    <p className="muted" style={{ marginTop: 2 }}>
                        The only form before the event. Students never fill one in.
                    </p>
                </div>
            </div>
            {returnNote ? <Notice tone="warn">Returned by faculty: {returnNote}</Notice> : null}
            <Stepper labels={["The event", "When, where, who", "Goals & support"]} current={step} done={errs.map((x) => !x.length)} onGo={go} />
            <div className="split formsplit">
                <form
                    noValidate
                    onSubmit={(ev) => {
                        ev.preventDefault();
                        void send();
                    }}
                >
                    <div className="steppanel" hidden={step !== 1}>
                        <h3>What is the event?</h3>
                        <p className="muted">Students read this on the opportunity card.</p>
                        <Fld id="title" label="Event title" value={f.title} onChange={(v) => set("title", v)} max={QCI_MAX.title} placeholder="e.g. Campus Plantation Drive" error={shown.title} />
                        <Group id="activityType" label="Type of community work" error={shown.activityType}>
                            <Chips name="activityType" options={QCI_TYPES} value={f.activityType ? [f.activityType] : []} onChange={(v) => set("activityType", v[0] ?? "")} single />
                        </Group>
                        <Fld
                            id="description"
                            label="What will volunteers do?"
                            area
                            value={f.description}
                            onChange={(v) => set("description", v)}
                            max={QCI_MAX.description}
                            placeholder="One or two sentences. e.g. Plant native trees along the main walkway and water the new saplings."
                            error={shown.description}
                        />
                        <Fld id="need" label="What need does it address?" area value={f.need} onChange={(v) => set("need", v)} max={QCI_MAX.need} placeholder="e.g. The campus has very little shade and green space." error={shown.need} />
                        <Group id="beneficiaryGroups" label="Who benefits?" hint="Choose all that apply." error={shown.beneficiaryGroups}>
                            <Chips name="beneficiaryGroups" options={QCI_GROUPS} value={f.beneficiaryGroups} onChange={(v) => set("beneficiaryGroups", v)} />
                        </Group>
                        <Fld
                            id="peopleTarget"
                            label="About how many people will it reach?"
                            type="number"
                            optional
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={f.peopleTarget}
                            onChange={(v) => set("peopleTarget", v)}
                            placeholder="e.g. 100"
                            error={shown.peopleTarget}
                        />
                        <div className="formnav">
                            {saveBtn}
                            <button type="button" className="btn" onClick={() => go(2)}>
                                Next: when and where →
                            </button>
                        </div>
                    </div>

                    <div className="steppanel" hidden={step !== 2}>
                        <h3>When, where and who?</h3>
                        <p className="muted">Hours are worked out from the start and end time: 1 to 3 hours per volunteer.</p>
                        <div className="grid three">
                            <Fld id="eventDate" label="Date" type="date" value={f.eventDate} onChange={(v) => set("eventDate", v)} error={shown.eventDate} />
                            <Fld id="startTime" label="Starts (PKT)" type="time" value={f.startTime} onChange={(v) => set("startTime", v)} error={shown.startTime} />
                            <Fld id="endTime" label="Ends (PKT)" type="time" value={f.endTime} onChange={(v) => set("endTime", v)} error={shown.endTime} />
                        </div>
                        <div className="grid">
                            <Fld
                                id="breakMinutes"
                                label="Break, not counted (minutes)"
                                type="number"
                                optional
                                inputMode="numeric"
                                min={0}
                                step={5}
                                value={f.breakMinutes}
                                onChange={(v) => set("breakMinutes", v)}
                                placeholder="0"
                                error={shown.breakMinutes}
                            />
                            <div className="field">
                                <span className="lbl">Hours each volunteer earns</span>
                                <div className="readout">{minutes == null ? "Set the start and end time" : fmtMinutes(minutes)}</div>
                            </div>
                        </div>
                        <Group id="mode" label="Format">
                            <Chips name="mode" options={QCI_MODES} value={[f.mode]} onChange={(v) => set("mode", (v[0] as QciMode) ?? "Physical")} single seg />
                        </Group>
                        <div className="grid">
                            <Fld id="location" label="Venue or platform" value={f.location} onChange={(v) => set("location", v)} max={QCI_MAX.venue} placeholder="e.g. Main lawn, University campus" error={shown.location} />
                            <Fld id="city" label="City or area" optional value={f.city} onChange={(v) => set("city", v)} max={QCI_MAX.city} placeholder="e.g. Lahore" />
                        </div>
                        <div className="grid">
                            <Fld
                                id="capacity"
                                label="How many volunteers can join?"
                                type="number"
                                inputMode="numeric"
                                min={1}
                                step={1}
                                value={f.capacity}
                                onChange={(v) => set("capacity", v)}
                                placeholder="e.g. 100"
                                error={shown.capacity}
                            />
                            <Group id="audience" label="Who can register?">
                                <Chips
                                    name="audience"
                                    options={QCI_AUDIENCES.map((a) => a[1])}
                                    value={[QCI_AUDIENCES.find((a) => a[0] === f.audience)?.[1] ?? QCI_AUDIENCES[0][1]]}
                                    onChange={(v) => set("audience", QCI_AUDIENCES.find((a) => a[1] === v[0])?.[0] ?? "university")}
                                    single
                                />
                            </Group>
                        </div>
                        <div className="grid">
                            <Fld id="facultyName" label="Faculty supervisor" value={f.facultyName} onChange={(v) => set("facultyName", v)} max={QCI_MAX.faculty} placeholder="Name" error={shown.facultyName} />
                            <Fld
                                id="facultyEmail"
                                label="Faculty email"
                                type="email"
                                inputMode="email"
                                value={f.facultyEmail}
                                onChange={(v) => set("facultyEmail", v)}
                                max={QCI_MAX.facultyEmail}
                                placeholder="name@university.edu.pk"
                                error={shown.facultyEmail}
                            />
                        </div>
                        <label className="switch">
                            <input type="checkbox" checked={f.hasHost} onChange={(ev) => set("hasHost", ev.target.checked)} />
                            <span>A host or partner organization is involved</span>
                        </label>
                        <div className="subpanel" hidden={!f.hasHost}>
                            <div className="grid">
                                <Fld id="host" label="Organization name" value={f.host} onChange={(v) => set("host", v)} max={QCI_MAX.partner} error={shown.host} />
                                <Field id="hostType" label="Organization type">
                                    <select id="hostType" value={f.hostType} onChange={(ev) => set("hostType", ev.target.value)}>
                                        {QCI_HOST_TYPES.map((t) => (
                                            <option key={t} value={t}>
                                                {t}
                                            </option>
                                        ))}
                                    </select>
                                </Field>
                                <Fld id="hostContact" label="Contact person" optional value={f.hostContact} onChange={(v) => set("hostContact", v)} max={QCI_MAX.hostContact} />
                                <Fld id="hostEmail" label="Email or phone" optional value={f.hostEmail} onChange={(v) => set("hostEmail", v)} max={QCI_MAX.hostReach} error={shown.hostEmail} />
                            </div>
                            <Group id="hostRoles" label="What will they provide?" optional>
                                <Chips name="hostRoles" options={QCI_HOST_ROLES} value={f.hostRoles} onChange={(v) => set("hostRoles", v)} />
                            </Group>
                            <label className="check">
                                <input type="checkbox" checked={f.partnerRequired} onChange={(ev) => set("partnerRequired", ev.target.checked)} />
                                <span>Their confirmation is required after the event</span>
                            </label>
                        </div>
                        <div className="formnav">
                            <button type="button" className="btn outline" onClick={() => go(1)}>
                                ← Back
                            </button>
                            <div className="row">
                                {saveBtn}
                                <button type="button" className="btn" onClick={() => go(3)}>
                                    Next: goals and support →
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="steppanel" hidden={step !== 3}>
                        <h3>Goals and support</h3>
                        <p className="muted">Last step. A rough idea of funds is enough.</p>
                        <Group id="sdgs" label="Which SDGs does it support?" hint="Tap up to 3. The first one you tap is the main goal." error={shown.sdgs}>
                            <SdgPicker value={f.sdgs} onChange={(v) => set("sdgs", v)} onLimit={() => notify("Up to 3 goals. Tap a selected one to remove it.")} />
                        </Group>
                        <Group id="fundsAny" label="Will the event raise or use money or donated items?">
                            <Chips name="fundsAny" options={["No", "Yes"]} value={[f.fundsAny ? "Yes" : "No"]} onChange={(v) => set("fundsAny", v[0] === "Yes")} single seg />
                        </Group>
                        <div className="subpanel" hidden={!f.fundsAny}>
                            <Group id="fundKinds" label="What kind?" error={shown.fundKinds}>
                                <Chips name="fundKinds" options={QCI_FUND_KINDS} value={f.fundKinds} onChange={(v) => set("fundKinds", v)} />
                            </Group>
                            <div className="grid">
                                <Fld
                                    id="fundAmount"
                                    label="Rough total value (PKR)"
                                    type="number"
                                    optional
                                    inputMode="decimal"
                                    min={0}
                                    step="any"
                                    value={f.fundAmount}
                                    onChange={(v) => set("fundAmount", v)}
                                    placeholder="e.g. 4000"
                                    error={shown.fundAmount}
                                />
                                <Fld id="fundSources" label="Main source" optional value={f.fundSources} onChange={(v) => set("fundSources", v)} max={QCI_MAX.fundSources} placeholder="e.g. Department budget, a sponsor" />
                            </div>
                            <small className="muted">Actual amounts are confirmed after the event.</small>
                        </div>
                        <div className="formnav">
                            <button type="button" className="btn outline" onClick={() => go(2)}>
                                ← Back
                            </button>
                            <div className="row">
                                {saveBtn}
                                <button type="submit" className="btn" disabled={busy} data-testid="qci-send">
                                    {busy ? "Sending…" : "Send for endorsement"}
                                </button>
                            </div>
                        </div>
                    </div>
                </form>
                <aside className="previewcol">
                    <div className="eyebrow" style={{ marginBottom: 8 }}>
                        Live preview · what students see
                    </div>
                    <OppCard e={oppOfForm(f)} />
                </aside>
            </div>
        </section>
    );
}

/* ---------------- event day: the code and the attendance list ---------------- */

function CodeCard({ view, onBig }: { view: QciLeadView; onBig: () => void }) {
    const live = view.event.stage === "live";
    const code = view.eventCode ?? "";
    const c = view.stats.checkedIn;
    const h = view.stats.registered;
    return (
        <section className="card codecard" data-testid="qci-code-card">
            <div className="row between">
                <div>
                    <div className="eyebrow">Event code · the one attendance check</div>
                    <h2 style={{ marginTop: 4 }}>{live ? "Check-in is open" : "Show this code on the day"}</h2>
                </div>
                <button type="button" className="btn secondary small" onClick={onBig} disabled={!code}>
                    Show on a big screen
                </button>
            </div>
            {code ? <CodeDigits code={code} /> : null}
            <p className="muted">
                {live ? "Put it on a screen or poster now." : "Keep it for the event day, then put it on a screen or poster."} Each participant enters it once in their dashboard. No check-out, no scanning, no location.
            </p>
            {!live && view.event.checkInOpensAt ? <p className="muted mini">The code works from {pktTime(view.event.checkInOpensAt)} PKT (30 minutes before the start) until 30 minutes after the end.</p> : null}
            {live ? (
                <>
                    <div className="meter">
                        <span style={{ width: `${h ? Math.round((c / h) * 100) : 0}%` }} />
                    </div>
                    <p>
                        <b>{c}</b> of {h} registered are checked in
                    </p>
                </>
            ) : null}
        </section>
    );
}

/* ---------------- after the event: wrap-up ---------------- */

type PhotoItem = QciPhoto;

function reportFormOf(view: QciLeadView): QciReportForm & { results: Array<{ n: string; what: string }> } {
    const r = view.report;
    const f = r?.funds;
    return {
        status: r?.status || QCI_PLAN_OPTIONS[0],
        changeNote: r?.changeNote ?? "",
        summary: r?.summary ?? "",
        results: r?.results?.length ? r.results.map((x) => ({ n: String(x.n ?? ""), what: x.what ?? "" })) : [{ n: "", what: "" }],
        peopleReached: r?.peopleReached == null ? "" : String(r.peopleReached),
        difference: r?.difference ?? "",
        sdgs: parseSdgs(r?.sdgs?.length ? r.sdgs : view.event.sdgs).slice(0, 3),
        hostPart: r?.hostPart ?? "",
        hostNote: r?.hostNote ?? "",
        next: r?.next ?? "",
        fundsAny: Boolean(f?.any),
        fundKinds: f?.kinds ?? [],
        cash: f?.cash ?? "",
        inkind: f?.inkind ?? "",
        sources: f?.sources ?? "",
        records: Boolean(f?.records),
        photos: r?.photos?.length ?? 0,
        listChecked: Boolean(r?.listChecked),
    };
}

function recordSaveOf(r: QciReportForm, photos: PhotoItem[]): QciRecordSave {
    return {
        status: r.status,
        changeNote: r.status === QCI_PLAN_OPTIONS[0] ? "" : r.changeNote.trim(),
        summary: r.summary.trim(),
        results: r.results.filter((x) => x.n !== "" || x.what.trim()).map((x) => ({ n: x.n.trim(), what: x.what.trim() })),
        peopleReached: wholeOrNull(r.peopleReached),
        difference: r.difference.trim(),
        sdgs: r.sdgs,
        hostPart: r.hostPart,
        hostNote: r.hostNote.trim(),
        next: r.next.trim(),
        funds: {
            any: r.fundsAny,
            kinds: r.fundsAny ? r.fundKinds : [],
            cash: r.fundsAny ? r.cash : "",
            inkind: r.fundsAny ? r.inkind : "",
            sources: r.fundsAny ? r.sources.trim() : "",
            records: r.fundsAny && r.records,
        },
        photos: photos.map((p) => ({ url: p.url, name: p.name, type: p.type, size: p.size })),
        listChecked: r.listChecked,
    };
}

function photoType(file: File): string {
    if (/^image\/(jpeg|png|webp)$/.test(file.type)) return file.type;
    return /\.png$/i.test(file.name) ? "image/png" : /\.webp$/i.test(file.name) ? "image/webp" : "image/jpeg";
}

function WrapUp({ view, setView, notify }: { view: QciLeadView; setView: (v: QciLeadView) => void; notify: (m: string) => void }) {
    const e = view.event;
    const [step, setStep] = useState(1);
    const [r, setR] = useState<QciReportForm>(() => reportFormOf(view));
    const [photos, setPhotos] = useState<PhotoItem[]>(() => view.report?.photos ?? []);
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [review, setReview] = useState<QciParticipant | null>(null);
    const [bulk, setBulk] = useState<{ kind: "present" | "hours" | "remove"; ids: string[] } | null>(null);
    const [stdOpen, setStdOpen] = useState(false);
    const [filter, setFilter] = useState<RosterFilter>("");
    const fileRef = useRef<HTMLInputElement>(null);
    const { shown, show, prune } = useShownErrors();
    const cap = e.scheduledMinutes ?? 0;
    const onList = view.stats.checkedIn;
    const waiting = view.stats.waiting;
    const asked = view.stats.asked;
    const form = { ...r, photos: photos.length };
    const errs = reportStepErrors(form, { hasPartner: Boolean(e.host), onList });
    useEffect(() => prune(errs.flat()), [JSON.stringify(errs)]); // eslint-disable-line react-hooks/exhaustive-deps
    const set = <K extends keyof QciReportForm>(k: K, v: QciReportForm[K]) => setR((x) => ({ ...x, [k]: v }));

    const call = async (fn: () => Promise<QciLeadView>, ok?: string) => {
        setBusy(true);
        try {
            const next = await fn();
            setView(next);
            if (ok) notify(ok);
            return next;
        } catch (err) {
            notify(errorsOf(err)[0]);
            return null;
        } finally {
            setBusy(false);
        }
    };
    const save = (ok = "Saved.", nextPhotos = photos) => call(() => qciApi.saveRecord(e.id, recordSaveOf(r, nextPhotos)), ok);
    const go = (n: number) => {
        if (n > step) {
            for (let s = step; s < n; s += 1) {
                if (errs[s - 1].length) {
                    setStep(s);
                    show(errs[s - 1]);
                    return notify(errs[s - 1].length === 1 ? "One thing to complete here." : `${errs[s - 1].length} things to complete here.`);
                }
            }
        }
        if (step > 1 && n !== step) void save("");
        setStep(n);
        window.scrollTo({ top: 0, behavior: "smooth" });
    };
    const submit = async () => {
        const s = errs.findIndex((x) => x.length);
        if (s >= 0) {
            setStep(s + 1);
            show(errs[s]);
            return notify("A few things to complete before submitting.");
        }
        const saved = await save("");
        if (!saved) return;
        await call(() => qciApi.submitRecord(e.id), "Event summary and attendance submitted to faculty.");
    };
    const addPhotos = async (files: FileList | null) => {
        const list = Array.from(files ?? []);
        if (fileRef.current) fileRef.current.value = "";
        if (!list.length) return;
        setUploading(true);
        let next = [...photos];
        try {
            for (const file of list) {
                if (next.length >= QCI_MAX.photos) {
                    notify("Up to 3 photos.");
                    break;
                }
                if (!/^image\/(jpeg|png|webp)$/.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
                    notify("Choose a JPEG, PNG or WebP photo.");
                    continue;
                }
                try {
                    const small = await compressImageForUpload(file);
                    if (small.size > 10 * 1024 * 1024) {
                        notify(`${file.name} is larger than 10 MB.`);
                        continue;
                    }
                    const url = await uploadFileViaPresign(qciRecordPresignPath(e.id), small);
                    next = [...next, { url, view: URL.createObjectURL(small), name: small.name || file.name, type: photoType(small), size: small.size }];
                } catch (err) {
                    notify(errorsOf(err)[0]);
                }
            }
            setPhotos(next);
            await save("Photo added.", next);
        } finally {
            setUploading(false);
        }
    };
    const removePhoto = (i: number) => {
        const next = photos.filter((_, j) => j !== i);
        setPhotos(next);
        void save("Photo removed.", next);
    };
    const setResult = (i: number, k: "n" | "what", v: string) => set("results", r.results.map((x, j) => (j === i ? { ...x, [k]: v } : x)));

    return (
        <section className="card formcard" data-testid="qci-wrapup">
            <div>
                <div className="eyebrow">After the event · about 3 minutes</div>
                <h2>Wrap up your event</h2>
                <p className="muted" style={{ marginTop: 2 }}>
                    Check attendance, say what happened, submit. Participants submit nothing.
                </p>
            </div>
            {view.report?.returnNote ? <Notice tone="warn">Returned for correction: {view.report.returnNote}</Notice> : null}
            <Stepper labels={["Attendance", "What happened", "Support & proof"]} current={step} done={errs.map((x) => !x.length)} onGo={go} />

            <div className="steppanel" hidden={step !== 1}>
                <p className="muted">
                    Everyone who checked in with the event code gets the standard hours automatically. Only fix the exceptions: add someone who was there but could not check in, lower the hours of people who left early, or remove a mistake.
                </p>
                {asked ? (
                    <Notice tone="warn">
                        <b>{asked}</b> {asked === 1 ? "person says they were" : "people say they were"} there but could not check in.{" "}
                        <button type="button" className="btn outline small" onClick={() => setFilter("asked")}>
                            Show
                        </button>
                    </Notice>
                ) : null}
                <div className="row between" style={{ marginTop: 10 }}>
                    <div>
                        <span className="muted">Standard hours per participant</span>
                        <div>
                            <b style={{ fontSize: 20 }}>{fmtMinutes(e.standardMinutes)}</b> <span className="muted">· scheduled maximum {fmtMinutes(cap)}</span>
                        </div>
                    </div>
                    <button type="button" className="btn outline small" onClick={() => setStdOpen(true)}>
                        Change standard hours
                    </button>
                </div>
                <Roster rows={view.roster} stage={e.stage} canEdit bulk onReview={setReview} onBulk={(kind, ids) => setBulk({ kind, ids })} filter={filter} onFilterChange={setFilter} />
                <div className="formnav">
                    <span className="muted">
                        {onList} checked in · {fmtMinutes(view.stats.minutes)} person-hours
                    </span>
                    <button type="button" className="btn" onClick={() => go(2)}>
                        Next: what happened →
                    </button>
                </div>
            </div>

            <div className="split formsplit" hidden={step === 1}>
                <div>
                    <div className="steppanel" hidden={step !== 2}>
                        <h3>What happened?</h3>
                        <p className="muted">Short answers are fine. Write what you saw, not what you hoped.</p>
                        <Group id="rstatus" label="Did the event go as planned?">
                            <Chips name="rstatus" options={QCI_PLAN_OPTIONS} value={[r.status]} onChange={(v) => set("status", v[0] ?? QCI_PLAN_OPTIONS[0])} single seg />
                        </Group>
                        <div hidden={r.status === QCI_PLAN_OPTIONS[0]}>
                            <Fld id="changeNote" label="What changed?" value={r.changeNote} onChange={(v) => set("changeNote", v)} max={QCI_MAX.changeNote} placeholder="e.g. Rain delayed the start by an hour" error={shown.changeNote} />
                        </div>
                        <Fld
                            id="summary"
                            label="What did the team do and achieve?"
                            area
                            rows={3}
                            value={r.summary}
                            onChange={(v) => set("summary", v)}
                            max={QCI_MAX.summary}
                            placeholder="2–4 sentences. e.g. Volunteers prepared 6 planting beds and planted 20 native saplings along the main walkway."
                            error={shown.summary}
                        />
                        <Group id="results" label="Results in numbers" hint="One clear number is enough; up to 3. e.g. 20 · saplings planted" error={shown.results}>
                            <div className="results">
                                {r.results.map((x, i) => (
                                    <div className="resultrow" key={i}>
                                        <input type="number" min={0} step="any" inputMode="decimal" placeholder="20" aria-label="Number" value={x.n} onChange={(ev) => setResult(i, "n", ev.target.value)} />
                                        <input maxLength={QCI_MAX.resultWhat} placeholder="saplings planted" aria-label="What was counted" value={x.what} onChange={(ev) => setResult(i, "what", ev.target.value)} />
                                        <button
                                            type="button"
                                            className="btn outline small"
                                            aria-label="Remove this result"
                                            onClick={() => set("results", r.results.length <= 1 ? [{ n: "", what: "" }] : r.results.filter((_, j) => j !== i))}
                                        >
                                            ✕
                                        </button>
                                    </div>
                                ))}
                            </div>
                            <div>
                                <button
                                    type="button"
                                    className="btn outline small"
                                    onClick={() => (r.results.length >= QCI_MAX.results ? notify("Up to 3 results.") : set("results", [...r.results, { n: "", what: "" }]))}
                                >
                                    + Add another result
                                </button>
                            </div>
                        </Group>
                        <Fld
                            id="peopleReached"
                            label="People reached"
                            type="number"
                            optional
                            inputMode="numeric"
                            min={0}
                            step={1}
                            value={r.peopleReached}
                            onChange={(v) => set("peopleReached", v)}
                            placeholder={e.peopleTarget != null ? `Planned: ${e.peopleTarget}` : "e.g. 100"}
                            error={shown.peopleReached}
                        />
                        <Fld
                            id="difference"
                            label="What difference did it make?"
                            area
                            value={r.difference}
                            onChange={(v) => set("difference", v)}
                            max={QCI_MAX.difference}
                            placeholder="For the people or place you served. Say so if it is too early to tell."
                            error={shown.difference}
                        />
                        <Group id="rsdgs" label="Goals this event contributed to" hint="Filled from your plan." error={shown.rsdgs}>
                            <SdgLine list={r.sdgs} />
                            <details style={{ margin: 0 }}>
                                <summary>Change goals</summary>
                                <div style={{ marginTop: 10 }}>
                                    <SdgPicker value={r.sdgs} onChange={(v) => set("sdgs", v)} onLimit={() => notify("Up to 3 goals. Tap a selected one to remove it.")} />
                                </div>
                            </details>
                        </Group>
                        {e.host ? (
                            <>
                                <Group id="hostPart" label={`Did ${e.host} take part as planned?`} error={shown.hostPart}>
                                    <Chips name="hostPart" options={QCI_HOST_PART} value={r.hostPart ? [r.hostPart] : []} onChange={(v) => set("hostPart", v[0] ?? "")} single seg />
                                </Group>
                                <Fld id="hostNote" label="Anything to add about them?" optional value={r.hostNote} onChange={(v) => set("hostNote", v)} max={QCI_MAX.hostNote} />
                            </>
                        ) : null}
                        <Fld id="next" label="What happens next?" optional value={r.next} onChange={(v) => set("next", v)} max={QCI_MAX.next} placeholder="Follow-up, upkeep, or a lesson for next time" />
                        <div className="formnav">
                            <button type="button" className="btn outline" onClick={() => go(1)}>
                                ← Back
                            </button>
                            <div className="row">
                                <button type="button" className="btn outline" disabled={busy} onClick={() => void save()}>
                                    Save
                                </button>
                                <button type="button" className="btn" onClick={() => go(3)}>
                                    Next: support and proof →
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="steppanel" hidden={step !== 3}>
                        <h3>Support and proof</h3>
                        <p className="muted">Rough figures are fine. Keep your receipts.</p>
                        <Group id="rfAny" label="Were money or donated items received or used?" hint={e.plannedFunds?.any ? `Planned: ${planFundsText(e.plannedFunds)}` : undefined}>
                            <Chips name="rfAny" options={["No", "Yes"]} value={[r.fundsAny ? "Yes" : "No"]} onChange={(v) => set("fundsAny", v[0] === "Yes")} single seg />
                        </Group>
                        <div className="subpanel" hidden={!r.fundsAny}>
                            <Group id="rfKinds" label="What kind?" error={shown.rfKinds}>
                                <Chips name="rfKinds" options={QCI_FUND_KINDS} value={r.fundKinds} onChange={(v) => set("fundKinds", v)} />
                            </Group>
                            <div className="grid">
                                <Fld id="rfCash" label="Cash received (PKR)" type="number" inputMode="decimal" min={0} step="any" value={r.cash} onChange={(v) => set("cash", v)} placeholder="0" error={shown.rfCash} />
                                <Fld id="rfInkind" label="Donated items, value (PKR)" type="number" inputMode="decimal" min={0} step="any" value={r.inkind} onChange={(v) => set("inkind", v)} placeholder="Estimate" error={shown.rfInkind} />
                            </div>
                            <Fld id="rfSources" label="Who gave it?" value={r.sources} onChange={(v) => set("sources", v)} max={QCI_MAX.rfSources} placeholder="e.g. A local society; team members" error={shown.rfSources} />
                            <div className={`field${shown.rfRecords ? " invalid" : ""}`} id="f-rfRecords">
                                <label className="check" style={{ margin: "2px 0" }}>
                                    <input type="checkbox" checked={r.records} onChange={(ev) => set("records", ev.target.checked)} />
                                    <span>I have receipts or records for this and can share them if asked.</span>
                                </label>
                                <div className="fieldfoot">
                                    <small className="err">{shown.rfRecords || ""}</small>
                                </div>
                            </div>
                        </div>
                        <Group id="photos" label="Event photos" hint="1 to 3 photos that show the activity. Group photos are fine." error={shown.photos}>
                            <div className="photos">
                                {photos.length ? (
                                    photos.map((p, i) => (
                                        <figure key={p.url}>
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            {p.view ? <img src={p.view} alt={`Event photo ${i + 1}`} /> : <span className="muted mini">{p.name}</span>}
                                            <button type="button" aria-label={`Remove photo ${i + 1}`} disabled={busy || uploading} onClick={() => removePhoto(i)}>
                                                ✕
                                            </button>
                                        </figure>
                                    ))
                                ) : (
                                    <span className="muted mini">No photos yet.</span>
                                )}
                            </div>
                            <div className="row">
                                <label className={`btn outline small${uploading || photos.length >= QCI_MAX.photos ? " disabled" : ""}`} htmlFor="reportFile">
                                    {uploading ? "Uploading…" : "Add photos"}
                                </label>
                                <input
                                    ref={fileRef}
                                    className="sr"
                                    id="reportFile"
                                    type="file"
                                    accept="image/jpeg,image/png,image/webp"
                                    multiple
                                    disabled={uploading || photos.length >= QCI_MAX.photos}
                                    onChange={(ev) => void addPhotos(ev.target.files)}
                                />
                            </div>
                        </Group>
                        <div className={`field${shown.listChecked ? " invalid" : ""}`} id="f-listChecked">
                            <div className="notice" style={{ margin: "4px 0" }}>
                                <b>
                                    {onList} checked in · {fmtMinutes(view.stats.minutes)} person-hours
                                </b>{" "}
                                will go for approval.
                                {waiting ? ` ${waiting} registered without a check-in get no hours${asked ? ` (${asked} asked to be added)` : ""}.` : ""}
                            </div>
                            <label className="check" style={{ margin: "4px 0" }}>
                                <input type="checkbox" checked={r.listChecked} onChange={(ev) => set("listChecked", ev.target.checked)} />
                                <span>I checked the attendance list and it reflects who actually took part.</span>
                            </label>
                            <div className="fieldfoot">
                                <small className="err">{shown.listChecked || ""}</small>
                            </div>
                        </div>
                        <div className="formnav">
                            <button type="button" className="btn outline" onClick={() => go(2)}>
                                ← Back
                            </button>
                            <div className="row">
                                <button type="button" className="btn outline" disabled={busy} onClick={() => void save()}>
                                    Save
                                </button>
                                <button type="button" className="btn" disabled={busy || uploading} onClick={() => void submit()} data-testid="qci-submit-summary">
                                    {busy ? "Submitting…" : "Submit for approval"}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
                <aside className="previewcol">
                    <div className="eyebrow" style={{ marginBottom: 8 }}>
                        Live preview · impact snapshot
                    </div>
                    <Snapshot e={e} volunteers={onList} minutes={view.stats.minutes} results={r.results} reached={r.peopleReached} summary={r.summary} sdgs={r.sdgs} />
                </aside>
            </div>

            {review ? (
                <ReviewModal
                    p={review}
                    stage={e.stage}
                    actor="lead"
                    standard={e.standardMinutes}
                    cap={cap}
                    busy={busy}
                    onClose={() => setReview(null)}
                    onAction={(action, minutes, reason) =>
                        void call(() => qciApi.participant(e.id, review.id, { action, minutes, reason }), "Saved.").then((v) => {
                            if (v) setReview(null);
                        })
                    }
                    onMyHours={(minutes) =>
                        void call(async () => {
                            await qciApi.myHours(e.id, minutes);
                            return (await qciApi.get(e.id)) as QciLeadView;
                        }, "Your hours were updated.").then((v) => {
                            if (v) setReview(null);
                        })
                    }
                />
            ) : null}
            {bulk ? (
                <BulkModal
                    kind={bulk.kind}
                    rows={view.roster}
                    ids={bulk.ids}
                    standard={e.standardMinutes}
                    cap={cap}
                    busy={busy}
                    onClose={() => setBulk(null)}
                    onApply={(regIds, minutes, reason) =>
                        void call(() => qciApi.bulk(e.id, { action: bulk.kind, regIds, minutes, reason }), `${regIds.length} participant${regIds.length === 1 ? "" : "s"} updated.`).then((v) => {
                            if (v) setBulk(null);
                        })
                    }
                />
            ) : null}
            {stdOpen ? (
                <StandardHoursModal
                    standard={e.standardMinutes}
                    cap={cap}
                    busy={busy}
                    onClose={() => setStdOpen(false)}
                    onSave={(minutes) =>
                        void call(() => qciApi.standardHours(e.id, minutes), `Standard hours set to ${fmtMinutes(minutes)}.`).then((v) => {
                            if (v) setStdOpen(false);
                        })
                    }
                />
            ) : null}
        </section>
    );
}

/* ---------------- the workspace ---------------- */

export default function QciOpenEventLead({ eventId }: { eventId: string }) {
    const router = useRouter();
    const [toast, setToast] = useToast();
    const [id, setId] = useState<string | null>(eventId === "new" ? null : eventId);
    const [view, setView] = useState<QciLeadView | null>(null);
    const [draft, setDraft] = useState<QciEventForm | null>(eventId === "new" ? BLANK : null);
    const [loadError, setLoadError] = useState("");
    const [busy, setBusy] = useState(false);
    const [bigCode, setBigCode] = useState(false);
    const [confirm, setConfirm] = useState<"" | "end" | "cancel" | "delete">("");
    const [review, setReview] = useState<QciParticipant | null>(null);
    /** A new event was just created by the form: the view is current, so the id change must not reload (and reset) it. */
    const justCreated = useRef(false);

    const load = useCallback(async () => {
        if (!id) return;
        if (justCreated.current) {
            justCreated.current = false;
            return;
        }
        setLoadError("");
        try {
            const v = await qciApi.get(id);
            if (v.role !== "lead") {
                router.replace(`${QUICK_WORK_HREF}?join=${v.event.joinCode ?? ""}`);
                return;
            }
            setView(v);
            setDraft(v.event.stage === "draft" ? formFromDraft(await qciApi.draft(id)) : null);
        } catch (e) {
            setLoadError(errorsOf(e)[0]);
        }
    }, [id, router]);

    useEffect(() => {
        void load();
    }, [load]);

    const act = async (fn: () => Promise<QciLeadView>, ok: string) => {
        setBusy(true);
        try {
            setView(await fn());
            setToast(ok);
        } catch (e) {
            setToast(errorsOf(e)[0]);
        } finally {
            setBusy(false);
            setConfirm("");
        }
    };

    if (loadError) {
        return (
            <QciPage stage={null} narrow>
                <Card title="This event could not be opened">
                    <p>{loadError}</p>
                    <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => void load()}>
                        Try again
                    </button>
                </Card>
            </QciPage>
        );
    }
    if (id && (!view || (view.event.stage === "draft" && !draft))) {
        return (
            <div className="flex justify-center py-20">
                <Loader2 className="h-6 w-6 animate-spin text-[#4057ca]" />
            </div>
        );
    }

    const stage = view?.event.stage ?? "draft";
    const e = view?.event;
    const head = (desc: string) => (
        <Hero kicker="Team lead workspace" title={e?.title || draft?.title || "New event"} desc={desc}>
            {e ? <EventPills e={e} /> : null}
        </Hero>
    );

    if (stage === "draft" && draft) {
        return (
            <QciPage stage="draft" toast={toast}>
                {head("Tell us about your event in three short steps.")}
                <EventEditor
                    id={id}
                    initial={draft}
                    returnNote={view?.facultyNote ?? ""}
                    notify={setToast}
                    onSaved={(v) => {
                        setView(v);
                        if (!id) {
                            justCreated.current = true;
                            setId(v.event.id);
                            router.replace(`${QUICK_WORK_HREF}?event=${v.event.id}`);
                        }
                    }}
                    onSent={(v) => {
                        setView(v);
                        setDraft(null);
                    }}
                />
                {view?.trail?.length ? <TrailList trail={view.trail} /> : null}
            </QciPage>
        );
    }
    if (!view || !e) return null;

    const s = view.stats;
    const ended = !["open", "live"].includes(stage);
    const shareLink = typeof window !== "undefined" && e.joinCode ? `${window.location.origin}${QUICK_WORK_HREF}?join=${e.joinCode}` : "";
    const copyLink = async () => {
        try {
            await navigator.clipboard.writeText(shareLink);
            setToast("Event link copied. Share it with students.");
        } catch {
            setToast(shareLink);
        }
    };
    const participants = (
        <Card title="Attendance">
            <p className="muted">Everyone who checked in with the event code gets the standard hours automatically. Changes are listed with their source and reason.</p>
            <Roster rows={view.roster} stage={stage} canEdit={false} bulk={false} onReview={setReview} />
        </Card>
    );

    let body: React.ReactNode;
    if (stage === "endorse") {
        body = (
            <div className="split">
                <div>
                    <Card title="Awaiting endorsement">
                        <p>
                            Sent to {e.facultyName} · {e.facultyEmail}. Registration opens as soon as it is endorsed.
                        </p>
                        <div className="row" style={{ marginTop: 12 }}>
                            <button type="button" className="btn outline" disabled={busy} onClick={() => void act(() => qciApi.withdraw(e.id), "Endorsement request withdrawn. You can edit the event.").then(() => load())}>
                                Withdraw and edit
                            </button>
                        </div>
                    </Card>
                </div>
                <div>
                    <OppCard e={oppOf(e)} />
                </div>
            </div>
        );
    } else if (stage === "rejected") {
        body = (
            <Card title="Not endorsed">
                <p>{e.facultyName || "Faculty"} did not endorse this event, so registration will not open.</p>
                {view.facultyNote ? <Notice tone="warn">Reason: {view.facultyNote}</Notice> : null}
                <button type="button" className="btn danger small" onClick={() => setConfirm("delete")}>
                    Delete this event
                </button>
            </Card>
        );
    } else if (stage === "cancelled") {
        body = (
            <Card title="Cancelled">
                <p>The event is cancelled. No hours will be credited.</p>
            </Card>
        );
    } else {
        const dashboard =
            stage === "open" ? (
                <Stats
                    items={[
                        [s.registered, "Registered"],
                        [Math.max(0, e.capacity - s.registered), "Places left"],
                        [fmtMinutes(e.standardMinutes), "Hours on check-in"],
                        [view.eventCode ?? "—", "Event code"],
                    ]}
                />
            ) : stage === "live" ? (
                <Stats
                    items={[
                        [s.registered, "Registered"],
                        [s.checkedIn, "Checked in"],
                        [s.waiting, "Not yet checked in"],
                        [fmtMinutes(e.standardMinutes), "Hours each"],
                    ]}
                />
            ) : (
                <Stats
                    items={[
                        [s.registered, "Registered"],
                        [s.checkedIn, stage === "approved" ? "Credited" : "Checked in"],
                        [fmtMinutes(s.minutes), stage === "approved" ? "Verified person-hours" : "Person-hours"],
                        [s.waiting, "No check-in"],
                    ]}
                />
            );
        const controls =
            stage === "open" ? (
                <>
                    <div className="row">
                        <button type="button" className="btn" onClick={() => void copyLink()} disabled={!shareLink}>
                            Copy event link
                        </button>
                    </div>
                    <p className="muted">
                        Share the link. Participants register with one tap and check in on the day with the event code. Check-in opens {pktTime(e.checkInOpensAt)} PKT.
                    </p>
                </>
            ) : stage === "live" ? (
                <>
                    <p>The event is running. Show the event code; each participant enters it once. Walk-ins can register and check in together.</p>
                    <div className="row">
                        <button type="button" className="btn" disabled={busy} onClick={() => setConfirm("end")}>
                            End event · add hours
                        </button>
                        <button type="button" className="btn outline" onClick={() => void copyLink()} disabled={!shareLink}>
                            Copy event link
                        </button>
                    </div>
                    <p className="muted mini">If you do not end it, check-in closes by itself 30 minutes after the scheduled end.</p>
                </>
            ) : stage === "proof" ? (
                <p>
                    Hours are already on everyone who checked in. Wrap up below. Target: {pktTime(e.summaryDueAt)} PKT.
                </p>
            ) : (
                <p>
                    Current stage: <b>{QCI_STAGE_LABEL[stage]}</b>. The attendance list and summary are locked.
                </p>
            );
        body = (
            <>
                {dashboard}
                {!ended ? (
                    <CodeCard view={view} onBig={() => setBigCode(true)} />
                ) : null}
                <Card title="Event actions">
                    {controls}
                    {!ended ? (
                        <>
                            <div className="line" />
                            <button type="button" className="btn danger small" onClick={() => setConfirm("cancel")}>
                                Cancel event
                            </button>
                        </>
                    ) : null}
                </Card>
                {stage === "proof" ? <WrapUp key={`${e.id}-${view.report?.returnNote ?? ""}`} view={view} setView={setView} notify={setToast} /> : null}
                {ended && stage !== "proof" && view.report ? <SummaryCard e={e} report={view.report} roster={view.roster} stats={s} verified={stage === "approved"} /> : null}
                {!ended || stage !== "proof" ? participants : null}
                <CalendarCard e={e} forLead />
            </>
        );
    }

    return (
        <QciPage stage={stage} toast={toast}>
            {head(stage === "endorse" || stage === "rejected" ? "Faculty endorses the event before registration opens." : "One form before, one summary after. Participants check in once with the event code.")}
            {body}
            <TrailList trail={view.trail} />
            {bigCode && view.eventCode ? <BigCodeModal title={e.title} code={view.eventCode} joinCode={e.joinCode} onClose={() => setBigCode(false)} /> : null}
            {review ? (
                <ReviewModal p={review} stage={stage} actor={null} standard={e.standardMinutes} cap={e.scheduledMinutes ?? 0} busy={false} onAction={() => undefined} onClose={() => setReview(null)} />
            ) : null}
            {confirm === "end" ? (
                <Modal title="End the event now?" onClose={() => setConfirm("")}>
                    <p>Check-in closes. {fmtMinutes(e.standardMinutes)} is added to everyone who checked in; registered people without a check-in get no hours. Then you wrap up.</p>
                    <button type="button" className="btn" disabled={busy} onClick={() => void act(() => qciApi.end(e.id), "Event ended. Hours added for everyone who checked in.")}>
                        End event · add hours
                    </button>
                </Modal>
            ) : null}
            {confirm === "cancel" ? (
                <Modal title="Cancel this event?" onClose={() => setConfirm("")}>
                    <p>Everyone who registered is told it is cancelled. No hours can be credited.</p>
                    <button type="button" className="btn danger" disabled={busy} onClick={() => void act(() => qciApi.cancelEvent(e.id), "Event cancelled.")}>
                        Confirm cancellation
                    </button>
                </Modal>
            ) : null}
            {confirm === "delete" ? (
                <Modal title="Delete this event?" onClose={() => setConfirm("")}>
                    <p>It was not endorsed, so nobody registered. This cannot be undone.</p>
                    <button
                        type="button"
                        className="btn danger"
                        disabled={busy}
                        onClick={async () => {
                            setBusy(true);
                            try {
                                await qciApi.remove(e.id);
                                router.replace(QUICK_WORK_HREF);
                            } catch (err) {
                                setToast(errorsOf(err)[0]);
                                setBusy(false);
                            }
                        }}
                    >
                        Delete
                    </button>
                </Modal>
            ) : null}
        </QciPage>
    );
}
