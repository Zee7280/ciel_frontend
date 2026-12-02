"use client";

/**
 * QCI open event, team lead, V · "Close the event record" (CIEL_PK_QCI_Open_Event_v4): one description
 * for everyone, reach, visibility and event evidence; clear or reject each flagged student (with the
 * leaving time where there was no check-out scan); the declarations; then the flashcard check and
 * submit to faculty. The record autosaves; the server repeats every check.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { QCI_CLOSE_MAX, QCI_VISIBILITY, qciCloseErrors, qciStatusOf, qciTimeOf } from "@/utils/qciOpenEvent";
import { QciApiError, qciApi, qciRecordPresignPath, type QciEvidenceFile, type QciLeadView, type QciRosterRow } from "@/utils/qciOpenEventApi";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import { QUICK_WORK_EVIDENCE_ACCEPT } from "@/utils/quickWorkRules";
import { CrowdBlock, Errors, Field, Flashcard, Hero, Icon, Roster, kvars } from "./QciOpenEventUi";

const AUTOSAVE_MS = 1200;
const EVIDENCE_HINT = "Photos (JPG, JPEG, PNG, WEBP, GIF, HEIC), PDF, Word, Excel, PowerPoint, TXT/CSV, video (MP4, MOV, WEBM) or audio (MP3, M4A, WAV)";

type RecForm = { summary: string; peopleTarget: string; peopleReached: string; visibility: string; evidence: QciEvidenceFile[]; consent: boolean; honest: boolean };

const toNum = (v: string): number | null => (v.trim() === "" ? null : Number(v));

const EVIDENCE_MAX_MB = 100;
/** "180 KB" under 1 MB, otherwise "2.4 MB" (design). */
const fileSize = (n: number) => (n >= 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export function LeadRecordClose({
    view,
    setView,
    setToast,
    leadName,
    leadStudentId,
}: {
    view: QciLeadView;
    setView: (v: QciLeadView) => void;
    setToast: (msg: string) => void;
    leadName: string;
    leadStudentId: string;
}) {
    const e = view.event;
    const rec = view.record;
    const [form, setForm] = useState<RecForm>(() => ({
        summary: rec?.summary ?? "",
        peopleTarget: rec?.peopleTarget == null ? "" : String(rec.peopleTarget),
        peopleReached: rec?.peopleReached == null ? "" : String(rec.peopleReached),
        visibility: rec?.visibility || QCI_VISIBILITY[0],
        evidence: rec?.evidence ?? [],
        consent: Boolean(rec?.consent),
        honest: Boolean(rec?.honest),
    }));
    const [dirty, setDirty] = useState(false);
    const [savedAt, setSavedAt] = useState("");
    const [busy, setBusy] = useState(false);
    const [uploading, setUploading] = useState(0);
    const [errors, setErrors] = useState<string[]>([]);
    const [flagFilter, setFlagFilter] = useState("all");
    const [flagShown, setFlagShown] = useState(15);
    const [leftAt, setLeftAt] = useState<Record<string, string>>({});
    const [preview, setPreview] = useState(false);
    const timer = useRef<number | null>(null);

    const set = <K extends keyof RecForm>(k: K, v: RecForm[K]) => {
        setForm((f) => ({ ...f, [k]: v }));
        setDirty(true);
    };

    const body = (f: RecForm) => ({
        summary: f.summary,
        peopleTarget: toNum(f.peopleTarget),
        peopleReached: toNum(f.peopleReached),
        visibility: f.visibility,
        evidence: f.evidence,
        consent: f.consent,
        honest: f.honest,
    });

    const save = async (f: RecForm, quiet = true) => {
        try {
            const target = toNum(f.peopleTarget);
            const reached = toNum(f.peopleReached);
            // Numbers the server cannot store wait for the submit check (which explains them).
            const ok = (n: number | null) => n === null || (Number.isInteger(n) && n >= 0 && n <= 10_000_000);
            const b = body(f);
            if (!ok(target)) delete (b as Partial<typeof b>).peopleTarget;
            if (!ok(reached)) delete (b as Partial<typeof b>).peopleReached;
            setView(await qciApi.saveRecord(e.id, b));
            setDirty(false);
            setSavedAt(new Date().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
            if (!quiet) setToast("Record saved.");
            return true;
        } catch (err) {
            if (!quiet) setErrors(err instanceof QciApiError ? err.messages : ["Could not save the record."]);
            return false;
        }
    };

    useEffect(() => {
        if (!dirty) return;
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => void save(form), AUTOSAVE_MS);
        return () => {
            if (timer.current) window.clearTimeout(timer.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dirty, form]);

    const addFiles = async (files: FileList | null) => {
        if (!files?.length) return;
        const room = Math.max(0, QCI_CLOSE_MAX.evidence - form.evidence.length);
        const all = Array.from(files);
        if (all.length > room) setToast(`Only ${QCI_CLOSE_MAX.evidence} files per event; ${all.length - room} skipped.`);
        const list = all.slice(0, room).filter((file) => {
            if (file.size > EVIDENCE_MAX_MB * 1024 * 1024) {
                setToast(`${file.name} is larger than ${EVIDENCE_MAX_MB} MB.`);
                return false;
            }
            return true;
        });
        if (!list.length) return;
        setUploading(list.length);
        const added: QciEvidenceFile[] = [];
        for (const file of list) {
            try {
                const url = await uploadFileViaPresign(qciRecordPresignPath(e.id), file);
                added.push({ url, name: file.name, type: file.type || "application/octet-stream", size: file.size, caption: "" });
            } catch (err) {
                setToast(err instanceof Error ? err.message : `Could not upload ${file.name}.`);
            }
            setUploading((n) => n - 1);
        }
        if (added.length) {
            const next = { ...form, evidence: [...form.evidence, ...added] };
            setForm(next);
            await save(next);
            setToast(`${added.length} ${added.length === 1 ? "file" : "files"} added. Add a caption to each.`);
        }
    };

    const rows = view.roster;
    const ended = (p: QciRosterRow) => qciStatusOf(p, "proof");
    const pool = rows.filter((p) => p.checkInAt && !p.isLead && p.hasProof && (p.flags ?? []).length && !p.facultyRejected);
    const reasons = useMemo(() => [...new Set(pool.flatMap((p) => p.flags ?? []))], [pool]);
    const flagRows = pool
        .filter((p) => flagFilter === "all" || (p.flags ?? []).includes(flagFilter))
        .sort((a, b) => (a.leadDecision ? 1 : 0) - (b.leadDecision ? 1 : 0));
    const waiting = rows.filter((p) => ended(p) === "flagged").length;
    const pendingProof = rows.filter((p) => !p.isLead && p.checkInAt && !p.hasProof && p.leadDecision !== "rejected" && !p.facultyRejected).length;

    const decide = async (items: Array<{ regId: string; decision: "approved" | "rejected" | ""; leftAt?: string }>, ok: string) => {
        if (!items.length) return;
        setBusy(true);
        try {
            setView(await qciApi.decide(e.id, items));
            if (ok) setToast(ok);
        } catch (err) {
            setToast(err instanceof QciApiError ? err.message : "Could not save the decision.");
        } finally {
            setBusy(false);
        }
    };
    const outOf = (p: QciRosterRow) => p.checkOutAt || p.adjustedOutAt;
    const clearOne = (p: QciRosterRow) => {
        const typed = leftAt[p.id];
        if (!outOf(p) && !typed) {
            setToast("Set the time this student left first.");
            return;
        }
        void decide([{ regId: p.id, decision: "approved", ...(typed && !p.checkOutAt ? { leftAt: typed } : {}) }], "");
    };
    const setEndAll = () => {
        const todo = flagRows.filter((p) => !p.leadDecision && !outOf(p));
        if (!todo.length) {
            setToast("No one shown is missing a leaving time.");
            return;
        }
        void decide(
            todo.map((p) => ({ regId: p.id, decision: "", leftAt: e.endTime })),
            `Event end time set for ${todo.length} ${todo.length === 1 ? "student" : "students"}`,
        );
    };
    const clearShown = () => {
        const open = flagRows.filter((p) => !p.leadDecision);
        const ready = open.filter((p) => outOf(p) || leftAt[p.id]);
        const skip = open.length - ready.length;
        void decide(
            ready.map((p) => ({ regId: p.id, decision: "approved" as const, ...(leftAt[p.id] && !p.checkOutAt ? { leftAt: leftAt[p.id] } : {}) })),
            `${ready.length} cleared${skip ? `. ${skip} still need a leaving time.` : ""}`,
        );
    };

    const review = async () => {
        const errs = qciCloseErrors({ ...form, flaggedWaiting: waiting });
        setErrors(errs);
        if (errs.length) {
            requestAnimationFrame(() => document.getElementById("errBoxClose")?.scrollIntoView({ block: "center" }));
            return;
        }
        if (dirty && !(await save(form, false))) return;
        setPreview(true);
    };
    const submit = async () => {
        setBusy(true);
        try {
            setView(await qciApi.submitRecord(e.id));
            setPreview(false);
            setToast("Event record submitted");
            window.scrollTo({ top: 0 });
        } catch (err) {
            setPreview(false);
            setErrors(err instanceof QciApiError ? err.messages : ["Could not submit the record."]);
        } finally {
            setBusy(false);
        }
    };

    const noProof = rows.filter((p) => qciStatusOf(p, "proof") === "noproof").length;
    return (
        <>
            <Hero stage="proof" role="lead" title="Close the event record" intro="One description for everyone. Students add only their own photo and caption." step="Step 5 of 7" />
            <div className="sheet">
                {rec?.returnNote ? (
                    <p className="note warn">
                        <b>Sent back by {e.facultyName}:</b> {rec.returnNote}
                    </p>
                ) : null}
                <CrowdBlock stage="proof" capacity={e.capacity} rows={rows} />
                <label className="l" htmlFor="clSummary">
                    What did the group do? <span className="req">*</span>
                </label>
                <textarea
                    className="in"
                    id="clSummary"
                    maxLength={QCI_CLOSE_MAX.summary}
                    placeholder="e.g. We planted 600 saplings along the campus boundary with the host’s gardeners, in teams of ten, and labelled each row."
                    value={form.summary}
                    onChange={(ev) => set("summary", ev.target.value)}
                />
                <div className="counter">
                    {form.summary.length} / {QCI_CLOSE_MAX.summary} characters. 2–3 sentences are enough.
                </div>
                <div className="fields" style={{ margin: "16px 0" }}>
                    <Field id="clTarget" label="Target people to reach" opt>
                        <input className="in" type="number" id="clTarget" min={1} step={1} placeholder="e.g. 400" value={form.peopleTarget} onChange={(ev) => set("peopleTarget", ev.target.value)} />
                    </Field>
                    <Field id="clReach" label="People reached" opt>
                        <input className="in" type="number" id="clReach" min={0} step={1} placeholder="e.g. 350" value={form.peopleReached} onChange={(ev) => set("peopleReached", ev.target.value)} />
                    </Field>
                    <Field id="clVisibility" label="Evidence visibility" hint="One choice for the whole event, including students’ photos.">
                        <select className="in" id="clVisibility" value={form.visibility} onChange={(ev) => set("visibility", ev.target.value)}>
                            {QCI_VISIBILITY.map((v) => (
                                <option key={v}>{v}</option>
                            ))}
                        </select>
                    </Field>
                </div>
                <label className="drop" htmlFor="evFiles">
                    <Icon name="photo" />
                    <b>{uploading ? `Uploading ${uploading}…` : "Add event photos or supporting documents"}</b>
                    <span>
                        {EVIDENCE_HINT}. Up to {QCI_CLOSE_MAX.evidence} files, 100 MB each.
                    </span>
                    <input
                        type="file"
                        id="evFiles"
                        multiple
                        accept={QUICK_WORK_EVIDENCE_ACCEPT}
                        disabled={form.evidence.length >= QCI_CLOSE_MAX.evidence || uploading > 0}
                        onChange={(ev) => {
                            void addFiles(ev.target.files);
                            ev.target.value = "";
                        }}
                        data-testid="qci-record-files"
                    />
                </label>
                <p className="hint">Group photos and the wider scene. These also count as your own proof.</p>
                {form.evidence.length ? (
                    <div className="evgrid">
                        {form.evidence.map((ev, i) => (
                            <div className="ev" key={`${ev.url}-${i}`}>
                                {/* eslint-disable-next-line @next/next/no-img-element -- signed S3 links of uploaded evidence */}
                                <div className="thumb">{ev.type.startsWith("image/") && ev.url.includes("X-Amz") ? <img src={ev.url} alt="" /> : ev.name.split(".").pop()?.toUpperCase()}</div>
                                <div className="meta">
                                    <small>
                                        {ev.name}, {fileSize(ev.size)}
                                    </small>
                                    <input
                                        className="in"
                                        aria-label="Evidence caption"
                                        maxLength={QCI_CLOSE_MAX.caption}
                                        placeholder="What does this evidence show?"
                                        value={ev.caption}
                                        onChange={(x) => set("evidence", form.evidence.map((f, j) => (j === i ? { ...f, caption: x.target.value } : f)))}
                                        data-testid="qci-evidence-caption"
                                    />
                                    <button type="button" className="rm" onClick={() => set("evidence", form.evidence.filter((_, j) => j !== i))}>
                                        Remove
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : null}
                <hr />
                <div className="row-between">
                    <h3>Students needing your review</h3>
                    <span className="badge">{waiting} waiting</span>
                </div>
                <p className="hint" style={{ margin: "-6px 0 12px" }}>
                    Everyone else was verified by the system. Clear or reject each flagged student, and set the leaving time where there was no check-out scan.
                </p>
                {!pool.length ? (
                    <p className="hint">No flagged students{pendingProof ? " yet. A flagged student appears here once they have added proof." : "."}</p>
                ) : (
                    <div data-testid="qci-flag-list">
                        <div className="chips">
                            <button type="button" className="tpl" aria-pressed={flagFilter === "all"} onClick={() => setFlagFilter("all")}>
                                All {pool.length}
                            </button>
                            {reasons.map((r) => (
                                <button key={r} type="button" className="tpl" aria-pressed={flagFilter === r} onClick={() => setFlagFilter(r)}>
                                    {r} {pool.filter((p) => (p.flags ?? []).includes(r)).length}
                                </button>
                            ))}
                        </div>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginBottom: 8 }}>
                            <button type="button" className="btn sm" disabled={busy} onClick={setEndAll}>
                                Use event end time where check-out is missing
                            </button>
                            <button type="button" className="btn sm" disabled={busy} onClick={clearShown}>
                                Clear all shown
                            </button>
                        </div>
                        {flagRows.slice(0, flagShown).map((p) => (
                            <div className="person top" key={p.id} data-flag-row={p.id}>
                                <span className="av lg" style={kvars(1 + (p.name.charCodeAt(0) % 7))}>
                                    {p.proofUrl ? (
                                        // eslint-disable-next-line @next/next/no-img-element -- signed S3 link to the student's proof photo
                                        <img src={p.proofUrl} alt={`Proof photo of ${p.name}`} />
                                    ) : (
                                        p.name.slice(0, 1).toUpperCase()
                                    )}
                                </span>
                                <div className="who">
                                    <b>{p.name}</b>
                                    <small>{p.studentId || "Student ID"}</small>
                                    <small>
                                        In {qciTimeOf(p.checkInAt)}
                                        {p.checkOutAt ? `, out ${qciTimeOf(p.checkOutAt)}` : ""}
                                    </small>
                                    {(p.flags ?? []).map((f) => (
                                        <span key={f} className="flag">
                                            {f}
                                        </span>
                                    ))}
                                    <small>“{p.proofCaption || ""}”</small>
                                    {!p.checkOutAt ? (
                                        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 8 }}>
                                            <label className="hint" style={{ margin: 0 }} htmlFor={`adj_${p.id}`}>
                                                Left at
                                            </label>
                                            <input
                                                className="in"
                                                type="time"
                                                id={`adj_${p.id}`}
                                                style={{ maxWidth: 140, minHeight: 40, padding: "6px 10px" }}
                                                value={leftAt[p.id] ?? (p.adjustedOutAt ? qciClock24(p.adjustedOutAt) : "")}
                                                disabled={Boolean(p.leadDecision)}
                                                onChange={(ev) => setLeftAt((m) => ({ ...m, [p.id]: ev.target.value }))}
                                            />
                                        </div>
                                    ) : null}
                                </div>
                                <div className="side">
                                    {p.leadDecision ? (
                                        <>
                                            <span className={`pill ${p.leadDecision === "approved" ? "ok" : "bad"}`}>{p.leadDecision === "approved" ? "Cleared" : "Not credited"}</span>
                                            <button type="button" className="rm" disabled={busy} onClick={() => void decide([{ regId: p.id, decision: "" }], "")}>
                                                Undo
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button type="button" className="btn sm" disabled={busy} onClick={() => clearOne(p)}>
                                                Clear
                                            </button>
                                            <button type="button" className="btn sm danger" disabled={busy} onClick={() => void decide([{ regId: p.id, decision: "rejected" }], "")}>
                                                Reject
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        ))}
                        {flagRows.length > flagShown ? (
                            <button type="button" className="btn sm" style={{ marginTop: 8 }} onClick={() => setFlagShown((n) => n + 15)}>
                                Show more ({flagRows.length - flagShown} left)
                            </button>
                        ) : null}
                    </div>
                )}
                <hr />
                <div className="row-between">
                    <h3>Proof still pending</h3>
                    <span className="badge">
                        {pendingProof} {pendingProof === 1 ? "student" : "students"}
                    </span>
                </div>
                <p className="hint" style={{ margin: "-6px 0 12px" }}>
                    Students who attended but have not added a photo and caption. They receive no hours once you submit.
                </p>
                <hr />
                <label className="check">
                    <input type="checkbox" checked={form.consent} onChange={(ev) => set("consent", ev.target.checked)} data-testid="qci-close-consent" />
                    <span>I have permission to share this evidence and have protected participants’ privacy.</span>
                </label>
                <label className="check">
                    <input type="checkbox" checked={form.honest} onChange={(ev) => set("honest", ev.target.checked)} data-testid="qci-close-honest" />
                    <span>I confirm this event took place as described, and the attendance I cleared is accurate.</span>
                </label>
                <div style={{ marginTop: 16 }}>
                    <Errors errors={errors} id="errBoxClose" />
                </div>
                <div className="actbar">
                    <span className="status" role="status" aria-live="polite" id="saveStatus" style={{ fontSize: 12, color: "var(--muted)", marginRight: "auto" }}>
                        {dirty ? "Unsaved changes" : savedAt ? `Saved ${savedAt}` : ""}
                    </span>
                    <button type="button" className="btn sm" disabled={busy || !dirty} onClick={() => void save(form, false)}>
                        Save draft
                    </button>
                    <button type="button" className="btn primary" disabled={busy || uploading > 0} onClick={() => void review()} data-testid="qci-review-submit">
                        Review and submit to faculty
                    </button>
                </div>
                <hr />
                <Roster rows={rows} stage="proof" />
            </div>
            {preview && view.record ? (
                <SubmitPreview
                    view={view}
                    leadName={leadName}
                    leadStudentId={leadStudentId}
                    noProof={noProof}
                    busy={busy}
                    onClose={() => setPreview(false)}
                    onSubmit={() => void submit()}
                />
            ) : null}
        </>
    );
}

/** "Check the event flashcard": nothing is submitted until the lead selects Submit. */
function SubmitPreview({
    view,
    leadName,
    leadStudentId,
    noProof,
    busy,
    onClose,
    onSubmit,
}: {
    view: QciLeadView;
    leadName: string;
    leadStudentId: string;
    noProof: number;
    busy: boolean;
    onClose: () => void;
    onSubmit: () => void;
}) {
    const e = view.event;
    const rec = view.record!;
    useEffect(() => {
        const onKey = (ev: KeyboardEvent) => ev.key === "Escape" && onClose();
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [onClose]);
    return (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="mTitle" onClick={(x) => x.target === x.currentTarget && onClose()} data-testid="qci-submit-preview">
            <div className="box">
                <header>
                    <div>
                        <span className="eyebrow">Lead pre-submission review</span>
                        <h2 id="mTitle">Check the event flashcard</h2>
                        <p className="hint" style={{ margin: 0 }}>
                            Nothing is submitted until you select Submit.
                        </p>
                    </div>
                    <button type="button" className="x" onClick={onClose} aria-label="Close">
                        ×
                    </button>
                </header>
                <Flashcard e={e} record={rec} leadName={leadName} leadStudentId={leadStudentId} />
                {noProof ? (
                    <p className="note warn" style={{ margin: "12px 0 0" }}>
                        <b>
                            {noProof} {noProof === 1 ? "student has" : "students have"} not added proof.
                        </b>{" "}
                        They receive no hours once you submit.
                    </p>
                ) : null}
                <p className="hint" style={{ marginTop: 12 }}>
                    {rec.evidence.length} event evidence {rec.evidence.length === 1 ? "file" : "files"} · {rec.visibility}. {e.facultyName} reviews the record, your
                    exceptions and a random sample before any hours count.
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
                    <button type="button" className="btn" onClick={onClose}>
                        Back to edit
                    </button>
                    <button type="button" className="btn primary" disabled={busy} onClick={onSubmit} data-testid="qci-submit-record">
                        Submit event record
                    </button>
                </div>
            </div>
        </div>
    );
}

/** "HH:MM" (24-hour, Pakistan time) for a time input. */
export function qciClock24(iso: string): string {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return "";
    const d = new Date(ms + 5 * 3600 * 1000);
    return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`;
}

/** After submission: "Event record submitted / approved", the flashcard, the crowd and the participants. */
export function RecordAfter({
    view,
    role,
    leadName,
    leadStudentId,
    extra,
}: {
    view: { event: QciLeadView["event"]; roster: QciRosterRow[]; record?: QciLeadView["record"] };
    role: "lead" | "faculty" | "ciel";
    leadName?: string;
    leadStudentId?: string;
    extra?: ReactNode;
}) {
    const e = view.event;
    const msg: Record<string, string> = {
        faculty: `With ${e.facultyName} for review. Hours count only after faculty approval and CIEL PK final approval.`,
        host: `Faculty approved. Waiting for ${e.host} to confirm the event through a secure link and one-time code.`,
        ciel: "Waiting for CIEL PK’s final approval.",
        approved: "Hours are now on each verified student’s own Quick Impact Log.",
    };
    return (
        <>
            <Hero stage={e.stage} role={role} title={e.stage === "approved" ? "Event record approved" : "Event record submitted"} intro={msg[e.stage] || ""} />
            <div className="sheet">
                {view.record ? <Flashcard e={e} record={view.record} leadName={leadName} leadStudentId={leadStudentId} /> : null}
                {extra}
                <hr />
                <CrowdBlock stage={e.stage} capacity={e.capacity} rows={view.roster} />
                <Roster rows={view.roster} stage={e.stage} title="Participants" />
            </div>
        </>
    );
}

