"use client";

/**
 * QCI Open Event v6, team lead after the event: "Write the report" (summary, SDG contribution,
 * numbers, visibility, group photos, flagged students cleared one at a time with a reason,
 * declarations, "Before you submit") and the screens after submitting (faculty, headcount,
 * CIEL PK, approved: published or on hold).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Card, Field, Fld, Hero, Modal, Notice, SdgDot, Tag, errorsOf } from "../../open-event/QciOpenEventUi";
import { ApprovalChain } from "../shared/QciV6Shared";
import { qciV6LeadApi, type QciV6FieldError } from "@/utils/qciV6Api";
import { SDG_NAMES } from "@/utils/qciV6Sdg";
import type { QciV6LeadView, QciV6RosterRow } from "@/utils/qciV6Types";
import {
    CrowdStats,
    ErrorList,
    Flashcard,
    LeadOrgBlock,
    LeadRoster,
    errOf,
    fieldErrorsOf,
    flashOfView,
    photoForUpload,
    putToS3,
    type Act,
    type FlashReport,
    type Notify,
} from "./QciV6LeadParts";
import {
    QCI_V6_CLEAR_REASONS,
    QCI_V6_EVIDENCE_ACCEPT,
    QCI_V6_EVIDENCE_HINT,
    QCI_V6_EVIDENCE_MB,
    QCI_V6_LEAD_MAX,
    QCI_V6_VISIBILITY,
    fileSizeText,
    flagPool,
    plural,
    reportDto,
    reportErrors,
    returnedBy,
    type QciV6ReportForm,
} from "./qciV6LeadRules";

const AUTOSAVE_MS = 1200;
const EVIDENCE_TYPES = /^(image\/(jpeg|png|webp)|application\/pdf)$/;

function reportOf(view: QciV6LeadView): QciV6ReportForm {
    const r = view.report;
    const why = r?.sdgWhy && Object.keys(r.sdgWhy).length ? r.sdgWhy : view.event.sdgWhy;
    return {
        summary: r?.summary ?? "",
        sdgWhy: { ...why },
        peopleTarget: r?.peopleTarget != null ? String(r.peopleTarget) : "",
        peopleReached: r?.peopleReached != null ? String(r.peopleReached) : "",
        visibility: r?.visibility || QCI_V6_VISIBILITY[0],
        evidence: (r?.evidence ?? []).map((x) => ({ url: x.url, view: x.view, name: x.name, type: x.type, size: x.size, caption: x.caption })),
        consent: Boolean(r?.consent),
        honest: Boolean(r?.honest),
    };
}

const numOrNull = (s: string) => (/^\d+$/.test(s.trim()) ? Number(s.trim()) : null);

/* ---------------- write the report ---------------- */

export function LeadReport({ view, act, notify }: { view: QciV6LeadView; act: Act; notify: Notify }) {
    const e = view.event;
    const id = e.id;
    const own = e.timeMode === "own";
    const [r, setR] = useState<QciV6ReportForm>(() => reportOf(view));
    const [errors, setErrors] = useState<QciV6FieldError[]>([]);
    const [uploading, setUploading] = useState(0);
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [saveState, setSaveState] = useState<"" | "saving" | "saved" | "error">("");
    const rRef = useRef(r);
    const dirty = useRef(false);
    const timer = useRef<number | null>(null);
    const chain = useRef<Promise<unknown>>(Promise.resolve());
    const localUrls = useRef<string[]>([]);
    const sdgs = e.sdgs;
    const sdgsRef = useRef(sdgs);
    useEffect(() => {
        sdgsRef.current = sdgs;
    }, [sdgs]);

    const save = useCallback((): Promise<void> => {
        const run = async () => {
            if (!dirty.current) return;
            dirty.current = false;
            setSaveState("saving");
            try {
                await qciV6LeadApi.saveReport(id, reportDto(rRef.current, sdgsRef.current));
                setSaveState("saved");
            } catch (err) {
                dirty.current = true;
                setSaveState("error");
                throw err;
            }
        };
        const p = chain.current.then(run, run);
        chain.current = p.catch(() => undefined);
        return p;
    }, [id]);

    useEffect(() => {
        const flush = () => {
            if (dirty.current) void save().catch(() => undefined);
        };
        window.addEventListener("pagehide", flush);
        return () => {
            window.removeEventListener("pagehide", flush);
            if (timer.current) window.clearTimeout(timer.current);
            flush();
        };
    }, [save]);
    useEffect(() => {
        const urls = localUrls.current;
        return () => urls.forEach((u) => URL.revokeObjectURL(u));
    }, []);

    const update = (next: QciV6ReportForm, now = false) => {
        rRef.current = next;
        setR(next);
        dirty.current = true;
        if (timer.current) window.clearTimeout(timer.current);
        if (now) {
            void save().catch((err) => notify(errorsOf(err)[0]));
            return;
        }
        timer.current = window.setTimeout(() => {
            timer.current = null;
            void save().catch((err) => notify(errorsOf(err)[0]));
        }, AUTOSAVE_MS);
    };
    const set = <K extends keyof QciV6ReportForm>(k: K, v: QciV6ReportForm[K], now = false) => {
        setErrors((list) => list.filter((x) => x.field !== k && !(k === "sdgWhy" && x.field.startsWith("sdgWhy.")) && !((k === "consent" || k === "honest") && x.field === "declaration")));
        update({ ...rRef.current, [k]: v }, now);
    };

    const addFiles = async (files: File[]) => {
        const room = QCI_V6_LEAD_MAX.evidence - rRef.current.evidence.length;
        if (room <= 0) return notify(`Only ${QCI_V6_LEAD_MAX.evidence} files per event.`);
        if (files.length > room) notify(`Only ${QCI_V6_LEAD_MAX.evidence} files per event. The first ${room} were added.`);
        for (const file of files.slice(0, room)) {
            const isImage = /^image\//.test(file.type) || /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name);
            setUploading((n) => n + 1);
            try {
                const body: Blob = isImage ? await photoForUpload(file, 2400) : file;
                const type = body.type || file.type;
                if (!EVIDENCE_TYPES.test(type)) throw new Error(`${file.name}: choose a photo (JPEG, PNG, WebP) or a PDF.`);
                if (body.size > QCI_V6_EVIDENCE_MB * 1024 * 1024) throw new Error(`${file.name} is larger than ${QCI_V6_EVIDENCE_MB} MB.`);
                const p = await qciV6LeadApi.presignEvidence(id, { fileName: file.name, contentType: type, size: body.size });
                await putToS3(p.uploadUrl, body, type);
                if (!p.publicUrl) throw new Error("The upload link is missing. Try again.");
                const local = URL.createObjectURL(body);
                localUrls.current.push(local);
                const cur = rRef.current;
                update({ ...cur, evidence: [...cur.evidence, { url: p.publicUrl, view: local, name: file.name, type, size: body.size, caption: "" }] }, true);
                setErrors((list) => list.filter((x) => x.field !== "evidence"));
            } catch (err) {
                notify(errorsOf(err)[0]);
            } finally {
                setUploading((n) => n - 1);
            }
        }
    };

    /* flagged students */
    const pool = flagPool(view.roster);
    const waiting = pool.filter((p) => !p.leadDecision).length;
    const [flagFilter, setFlagFilter] = useState("all");
    const [flagShown, setFlagShown] = useState(15);
    const [reasons, setReasons] = useState<Record<string, string>>({});
    const flagNames = [...new Set(pool.flatMap((p) => p.flags))];
    const activeFilter = flagFilter === "all" || flagNames.includes(flagFilter) ? flagFilter : "all";
    const flagRows = pool.filter((p) => activeFilter === "all" || p.flags.includes(activeFilter)).sort((a, b) => (a.leadDecision ? 1 : 0) - (b.leadDecision ? 1 : 0));
    const asked = view.roster.filter((p) => p.leaveAsked);
    const noScanOut = view.report?.noScanOut ?? view.stats.noout;

    const review = async () => {
        setErrors([]);
        if (timer.current) {
            window.clearTimeout(timer.current);
            timer.current = null;
        }
        try {
            await save();
        } catch (err) {
            return notify(errorsOf(err)[0]);
        }
        const list = reportErrors(rRef.current, sdgs, waiting);
        if (list.length) {
            setErrors(list);
            notify(list[0].message);
            window.setTimeout(() => document.getElementById("qv6-errors")?.scrollIntoView({ block: "center" }), 0);
            return;
        }
        setConfirm(true);
    };
    const submit = async () => {
        setBusy(true);
        try {
            await save();
            await act(
                async () => {
                    try {
                        return await qciV6LeadApi.submitReport(id);
                    } catch (err) {
                        setErrors(fieldErrorsOf(err));
                        throw err;
                    }
                },
                `Submitted. ${e.facultyName || "Faculty"} reviews it next.`,
            );
        } catch (err) {
            notify(errorsOf(err)[0]);
        } finally {
            setBusy(false);
            setConfirm(false);
        }
    };

    const flash: FlashReport = {
        summary: r.summary,
        sdgWhy: r.sdgWhy,
        peopleTarget: numOrNull(r.peopleTarget),
        peopleReached: numOrNull(r.peopleReached),
        visibility: r.visibility,
        evidence: r.evidence.map((x) => ({ view: x.view, name: x.name, type: x.type, caption: x.caption })),
        publicPhotos: view.report?.publicPhotos ?? 0,
    };

    return (
        <>
            <Hero kicker="Team lead" title="Write the report" desc="A short summary, group photos, and the few exceptions. Students have nothing more to do." />
            {view.returnNote ? (
                <Notice tone="warn">
                    <b>Sent back by {returnedBy(view.returnBy, e.facultyName)}:</b> {view.returnNote}
                </Notice>
            ) : null}
            <CrowdStats view={view} />
            {view.orgs.some((o) => o.status !== "confirmed") ? <LeadOrgBlock view={view} act={act} /> : null}
            <section className="card formcard" data-testid="qv6-report-form">
                <div className="qv6l-head">
                    <h2 style={{ margin: 0 }}>Event summary</h2>
                    <span className={`qv6l-save${saveState === "error" ? " bad" : ""}`} role="status" aria-live="polite">
                        {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved" : saveState === "error" ? "Not saved yet" : ""}
                    </span>
                </div>
                <ErrorList errors={errors} />
                <Field id="summary" label="What did the group do?" error={errOf(errors, "summary")} count={`${r.summary.length} / ${QCI_V6_LEAD_MAX.summary} · 2–3 sentences are enough`}>
                    <textarea
                        id="summary"
                        rows={3}
                        maxLength={QCI_V6_LEAD_MAX.summary}
                        value={r.summary}
                        placeholder="e.g. We planted 600 saplings along the campus boundary with the host’s gardeners, in teams of ten."
                        onChange={(ev) => set("summary", ev.target.value)}
                    />
                </Field>
                <p style={{ fontWeight: 650, fontSize: 13, marginTop: 14 }}>SDG contribution</p>
                <p className="muted" style={{ margin: "0 0 4px" }}>
                    Written before the event. Update the numbers if the day went differently.
                </p>
                {sdgs.map((n) => (
                    <div className="qv6l-pick" key={n}>
                        <SdgDot n={n} />
                        <div>
                            <Fld
                                id={`sdgWhy.${n}`}
                                label={`SDG ${n}: ${SDG_NAMES[n - 1]}`}
                                area
                                rows={2}
                                max={QCI_V6_LEAD_MAX.why}
                                value={r.sdgWhy[String(n)] || ""}
                                onChange={(v) => set("sdgWhy", { ...rRef.current.sdgWhy, [String(n)]: v })}
                                error={errOf(errors, `sdgWhy.${n}`)}
                            />
                        </div>
                    </div>
                ))}
                <div className="qv6l-grid" style={{ marginTop: 10 }}>
                    <Fld
                        id="peopleTarget"
                        label="Target people to reach"
                        optional
                        type="number"
                        inputMode="numeric"
                        min={1}
                        step={1}
                        placeholder="e.g. 400"
                        value={r.peopleTarget}
                        onChange={(v) => set("peopleTarget", v)}
                        error={errOf(errors, "peopleTarget")}
                    />
                    <Fld
                        id="peopleReached"
                        label="People reached"
                        optional
                        type="number"
                        inputMode="numeric"
                        min={0}
                        step={1}
                        placeholder="e.g. 350"
                        value={r.peopleReached}
                        onChange={(v) => set("peopleReached", v)}
                        error={errOf(errors, "peopleReached")}
                    />
                    <div className="full">
                        <Field id="visibility" label="Evidence visibility" hint="Public covers your group photos. A student’s check-in selfie is public only if that student agreed when registering.">
                            <select id="visibility" value={r.visibility} onChange={(ev) => set("visibility", ev.target.value, true)}>
                                {QCI_V6_VISIBILITY.map((x) => (
                                    <option key={x}>{x}</option>
                                ))}
                            </select>
                        </Field>
                    </div>
                </div>
                <Field id="evidence" label={<span className="sr">Group photos or documents</span>} error={errOf(errors, "evidence")}>
                    <label className="qv6l-drop" htmlFor="qv6-evidence">
                        <span aria-hidden="true">🖼️</span>
                        <b>Add group photos or documents</b>
                        <span className="muted">
                            {QCI_V6_EVIDENCE_HINT}. Up to {QCI_V6_LEAD_MAX.evidence} files.
                        </span>
                        <input
                            id="qv6-evidence"
                            type="file"
                            multiple
                            accept={QCI_V6_EVIDENCE_ACCEPT}
                            disabled={r.evidence.length >= QCI_V6_LEAD_MAX.evidence}
                            onChange={(ev) => {
                                const files = Array.from(ev.target.files ?? []);
                                ev.target.value = "";
                                if (files.length) void addFiles(files);
                            }}
                        />
                    </label>
                </Field>
                <p className="muted">
                    Wide shots that show the crowd help faculty and CIEL PK check the numbers.
                    {uploading ? ` Uploading ${plural(uploading, "file")}…` : ""}
                </p>
                {r.evidence.length ? (
                    <div className="qv6l-evgrid">
                        {r.evidence.map((x, i) => (
                            <div className="qv6l-ev" key={`${x.url}-${i}`}>
                                <div className="qv6l-thumb">
                                    {/^image\//.test(x.type) && x.view ? (
                                        // eslint-disable-next-line @next/next/no-img-element -- signed S3 link or a local preview
                                        <img src={x.view} alt="" />
                                    ) : (
                                        (x.name.split(".").pop() || "FILE").toUpperCase()
                                    )}
                                </div>
                                <div className="meta">
                                    <small>
                                        {x.name}
                                        {x.size ? `, ${fileSizeText(x.size)}` : ""}
                                    </small>
                                    <input
                                        aria-label="Evidence caption"
                                        maxLength={QCI_V6_LEAD_MAX.caption}
                                        placeholder="What does this show?"
                                        value={x.caption}
                                        onChange={(ev) =>
                                            set(
                                                "evidence",
                                                rRef.current.evidence.map((y, j) => (j === i ? { ...y, caption: ev.target.value } : y)),
                                            )
                                        }
                                    />
                                    <button
                                        type="button"
                                        className="qv6l-link bad"
                                        style={{ justifySelf: "start" }}
                                        onClick={() =>
                                            set(
                                                "evidence",
                                                rRef.current.evidence.filter((_, j) => j !== i),
                                                true,
                                            )
                                        }
                                    >
                                        Remove
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : null}
            </section>

            {noScanOut > 0 && own ? (
                <Notice tone="warn">
                    <b>{plural(noScanOut, "student")} did not scan out.</b> They were asked for their leaving time. Until they answer they get no hours. You can wait, or submit without them.
                </Notice>
            ) : null}
            {asked.length ? (
                <Card title="Asked for their leaving time" testId="qv6-leave-asked">
                    <p className="muted" style={{ marginTop: 0 }}>
                        They did not scan out. When they send a time, it appears under the students needing your review.
                    </p>
                    <p>{asked.map((p) => p.name).join(", ")}</p>
                </Card>
            ) : null}

            <Card testId="qv6-flags">
                <div className="qv6l-head" id="f-flags">
                    <h2 style={{ margin: 0 }}>Students needing your review</h2>
                    <Tag tone={waiting ? "warn" : "good"}>{waiting} waiting</Tag>
                </div>
                {errOf(errors, "flags") ? <p className="muted qv6l-blocked">{errOf(errors, "flags")}</p> : null}
                {!pool.length ? (
                    <p className="muted">No flagged students. Everyone who checked in was verified by the system.</p>
                ) : (
                    <>
                        <div className="qv6l-chips" role="group" aria-label="Filter flagged students">
                            <button type="button" aria-pressed={activeFilter === "all"} onClick={() => setFlagFilter("all")}>
                                All {pool.length}
                            </button>
                            {flagNames.map((fl) => (
                                <button type="button" key={fl} aria-pressed={activeFilter === fl} onClick={() => setFlagFilter(fl)}>
                                    {fl} {pool.filter((p) => p.flags.includes(fl)).length}
                                </button>
                            ))}
                        </div>
                        <p className="muted" style={{ margin: "0 0 6px" }}>
                            Each flag is cleared one at a time, with a reason. Faculty sees every reason.
                        </p>
                        {flagRows.slice(0, flagShown).map((p) => (
                            <FlagRow
                                key={p.id}
                                p={p}
                                own={own}
                                reason={reasons[p.id] ?? ""}
                                onReason={(v) => setReasons((x) => ({ ...x, [p.id]: v }))}
                                onClear={() => {
                                    const reason = reasons[p.id] ?? "";
                                    if (!reason) return notify("Choose why you are clearing this student first.");
                                    void act(() => qciV6LeadApi.flag(id, p.id, { decision: "approved", reason }), `${p.name} cleared`);
                                }}
                                onReject={() => void act(() => qciV6LeadApi.flag(id, p.id, { decision: "rejected" }), `${p.name} not credited`)}
                                onUndo={() => void act(() => qciV6LeadApi.flag(id, p.id, { decision: "" }))}
                            />
                        ))}
                        {flagRows.length > flagShown ? (
                            <button type="button" className="btn outline small" style={{ marginTop: 8 }} onClick={() => setFlagShown((n) => n + 15)}>
                                Show more ({flagRows.length - flagShown} left)
                            </button>
                        ) : null}
                    </>
                )}
            </Card>

            <Card testId="qv6-declarations">
                <div id="f-declaration">
                    <label className="check">
                        <input type="checkbox" checked={r.consent} onChange={(ev) => set("consent", ev.target.checked, true)} />
                        <span>I have permission to share this evidence and have protected participants’ privacy.</span>
                    </label>
                    <label className="check">
                        <input type="checkbox" checked={r.honest} onChange={(ev) => set("honest", ev.target.checked, true)} />
                        <span>I confirm this event took place as described, and every student I cleared took part.</span>
                    </label>
                    {errOf(errors, "declaration") ? <p className="muted qv6l-blocked">{errOf(errors, "declaration")}</p> : null}
                </div>
                <div className="row" style={{ marginTop: 12 }}>
                    <button type="button" className="btn" disabled={busy || uploading > 0 || !view.can.submit} onClick={() => void review()} data-testid="qv6-review-submit">
                        Review and submit to faculty
                    </button>
                </div>
            </Card>
            {confirm ? (
                <Modal title="Check the event flashcard" onClose={() => setConfirm(false)} wide>
                    <div className="eyebrow">Before you submit</div>
                    <p className="muted" style={{ margin: "2px 0 12px" }}>
                        Nothing is submitted until you select Submit.
                    </p>
                    <Flashcard view={view} report={flash} />
                    <p className="muted" style={{ marginTop: 12 }}>
                        {e.facultyName || "Faculty"} reviews this, your own attendance, every student you cleared with your reason, and a random sample, before any hours count.
                    </p>
                    <div className="row" style={{ marginTop: 16, borderTop: "1px solid var(--line)", paddingTop: 16 }}>
                        <button type="button" className="btn outline" onClick={() => setConfirm(false)}>
                            Back to edit
                        </button>
                        <button type="button" className="btn" disabled={busy} onClick={() => void submit()}>
                            {busy ? "Submitting…" : "Submit event record"}
                        </button>
                    </div>
                </Modal>
            ) : null}
            <LeadRoster view={view} />
        </>
    );
}

function FlagRow({
    p,
    own,
    reason,
    onReason,
    onClear,
    onReject,
    onUndo,
}: {
    p: QciV6RosterRow;
    own: boolean;
    reason: string;
    onReason: (v: string) => void;
    onClear: () => void;
    onReject: () => void;
    onUndo: () => void;
}) {
    return (
        <div className="qv6l-person">
            {p.selfieUrl || p.markPhotoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element -- signed S3 link to the check-in photo
                <img src={p.selfieUrl || p.markPhotoUrl} alt="" className="qv6l-av" style={{ objectFit: "cover" }} />
            ) : (
                <span className="qv6l-av in" aria-hidden="true">
                    {(p.name || "?").slice(0, 1).toUpperCase()}
                </span>
            )}
            <div className="qv6l-who">
                <b>{p.name}</b>
                <small>
                    {p.studentId} · in {p.inText}
                    {own && p.checkOutAt ? `, out ${p.outText}${p.checkOutMode === "typed" ? " (typed by the student)" : ""}, ${p.minutesText}` : ""}
                    {p.checkInMode === "manual" && p.markedBy ? ` · marked by ${p.markedBy}` : ""}
                </small>
                {p.flags.map((f) => (
                    <span className="qv6l-flag" key={f}>
                        {f}
                    </span>
                ))}
                {p.leadDecision ? (
                    <small style={{ marginTop: 6 }}>{p.leadDecision === "approved" ? `Cleared: ${p.clearReason}` : "Not credited"}</small>
                ) : (
                    <select className="qv6l-reason" aria-label={`Reason for clearing ${p.name}`} value={reason} onChange={(ev) => onReason(ev.target.value)}>
                        <option value="">Why are you clearing this student?</option>
                        {QCI_V6_CLEAR_REASONS.map((x) => (
                            <option key={x}>{x}</option>
                        ))}
                    </select>
                )}
            </div>
            <div className="qv6l-side">
                {p.leadDecision ? (
                    <>
                        <Tag tone={p.leadDecision === "approved" ? "good" : "bad"}>{p.leadDecision === "approved" ? "Cleared" : "Not credited"}</Tag>
                        <button type="button" className="qv6l-link" onClick={onUndo}>
                            Undo
                        </button>
                    </>
                ) : (
                    <>
                        <button type="button" className="btn small" onClick={onClear}>
                            Clear
                        </button>
                        <button type="button" className="btn danger small" onClick={onReject}>
                            Reject
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}

/* ---------------- after submitting ---------------- */

export function LeadAfter({ view, act }: { view: QciV6LeadView; act: Act }) {
    const e = view.event;
    const st = view.stage;
    const fac = e.facultyName || "Faculty";
    const waiting = view.orgs.filter((o) => o.status !== "confirmed");
    const names = waiting.map((o) => o.name).join(" and ");
    const hcOrg = view.orgs.find((o) => o.isHeadcountOrg);
    const hcName = hcOrg?.name || view.timers.headcount.orgName;
    const i = ({ faculty: 0, host: 1, ciel: 2, approved: 3 } as Record<string, number>)[st] ?? 0;
    const s = (k: number): "done" | "now" | "wait" => (i > k ? "done" : i === k ? "now" : "wait");
    const title = st === "approved" ? (view.published ? "Event published" : "Approved, not published yet") : "Report submitted";
    const msg =
        st === "faculty"
            ? `With ${fac} for review. Nothing for you to do now.`
            : st === "host"
              ? `Faculty approved. ${hcName} has 7 days to confirm the headcount. If they do not reply, the record moves on with that noted.`
              : st === "ciel"
                ? "Waiting for CIEL PK’s final approval."
                : view.published
                  ? "It is on the Impact Wall, and hours are on each verified student’s Quick Impact Log."
                  : `Students have their hours. The event is published as soon as ${names || "every organisation"} confirms.`;
    const hcDone = view.headcountStatus === "confirmed";
    return (
        <>
            <Hero kicker="Team lead" title={title} desc={msg} />
            <Card>
                <ApprovalChain
                    steps={[
                        { who: fac, what: i > 0 ? "Approved the record" : "Faculty, reviewing", state: s(0) },
                        ...(hcName
                            ? [
                                  {
                                      who: hcName,
                                      what: i > 1 ? (hcDone ? "Confirmed the headcount" : "Did not reply in 7 days") : "Confirms the headcount",
                                      state: (i > 1 && !hcDone ? "skip" : s(1)) as "done" | "now" | "wait" | "skip",
                                  },
                              ]
                            : []),
                        { who: "CIEL PK", what: i > 2 ? "Gave final approval" : "Final approval", state: s(2) },
                        { who: "Hours", what: i > 2 ? "Credited" : "Added automatically", state: i > 2 ? "done" : "wait" },
                        { who: "Published", what: view.published ? "On the Impact Wall" : waiting.length ? `Needs ${names}` : "By itself", state: view.published ? "done" : i > 2 ? "now" : "wait" },
                    ]}
                />
            </Card>
            {waiting.length ? <LeadOrgBlock view={view} act={act} /> : null}
            <Card>
                <Flashcard view={view} report={flashOfView(view)} />
            </Card>
            <CrowdStats view={view} />
            <LeadRoster view={view} title="Participants" />
        </>
    );
}
