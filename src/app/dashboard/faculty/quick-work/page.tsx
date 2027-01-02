"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QciOpenEventFaculty, QciOpenEventFacultyList } from "@/components/ciel/community-service/quick-work/open-event/QciOpenEventFaculty";
import { QciV6FacultyDesk, QciV6FacultyList } from "@/components/ciel/community-service/quick-work/qci-v6/faculty/QciV6Faculty";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { QUICK_WORK_FACULTY_PENDING_EVENT, apiMessages, quickWorkApi, type FacultyQuickWorkLog, type FacultyQuickWorkQueue } from "@/utils/quickWorkApi";
import { activityLabel, formatHours, shortDate } from "@/utils/quickWorkRules";
import {
    ConfirmDecisionDialog,
    EvidenceGallery,
    QuickWorkRecordDetails,
    QuickWorkReminder,
    QuickWorkStatusPill,
} from "@/components/ciel/community-service/quick-work/QuickWorkShared";
import { draftReminder, facultyQuestion, revisionReminder } from "@/utils/quickWorkReminders";
import ListFilterPanel from "@/components/ciel/ListFilterPanel";
import { PathFilterBar } from "@/components/ciel/coursework/CourseworkHubChrome";
import { applyListFilters, emptyListFilterValues, type ListFilterValues } from "@/utils/listFilters";
import { QCI_SORTS, QCI_TABS, qciCsv, qciFields, qciStage, qciTabCounts, qciTabOf, sortQci, type QciTab } from "@/utils/facultyListFields";

type Action = "approve" | "changes" | "reject";

/** `?event=<id>` opens a QCI open event to endorse, `?qci=<id>` a QCI Open Event v6; otherwise the Quick Community Work review queue. */
export default function FacultyQuickWorkPage() {
    return (
        <Suspense fallback={null}>
            <FacultyQuickWorkRoute />
        </Suspense>
    );
}

function FacultyQuickWorkRoute() {
    const params = useSearchParams();
    const event = params.get("event");
    const qci = params.get("qci");
    if (qci) return <QciV6FacultyDesk key={qci} eventId={qci} />;
    return event ? <QciOpenEventFaculty eventId={event} /> : <FacultyQuickWorkQueuePage />;
}

/** Faculty review of Quick Community Work logs that name this faculty member. */
function FacultyQuickWorkQueuePage() {
    const [queue, setQueue] = useState<FacultyQuickWorkQueue | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    // Shown in the empty state (rendered only after the client fetch): logs reach this list only
    // when the student typed exactly this email.
    const [myEmail] = useState(() => {
        try {
            const u = JSON.parse(localStorage.getItem("ciel_user") || "null") as { email?: unknown } | null;
            return typeof u?.email === "string" ? u.email : "";
        } catch {
            return "";
        }
    });

    const load = useCallback(async () => {
        // Called after a review (and on retry): the sidebar badge recounts too.
        window.dispatchEvent(new CustomEvent(QUICK_WORK_FACULTY_PENDING_EVENT));
        try {
            setQueue(await quickWorkApi.facultyQueue());
            setLoadError(null);
        } catch (e) {
            setLoadError(apiMessages(e).join(" "));
        }
    }, []);
    useEffect(() => {
        let cancelled = false;
        quickWorkApi
            .facultyQueue()
            .then((q) => {
                if (!cancelled) setQueue(q);
            })
            .catch((e: unknown) => {
                if (!cancelled) setLoadError(apiMessages(e).join(" "));
            });
        return () => {
            cancelled = true;
        };
    }, []);

    const allPending = useMemo(() => queue?.pending ?? [], [queue]);
    const allReviewed = useMemo(() => queue?.reviewed ?? [], [queue]);
    const allDrafts = useMemo(() => queue?.drafts ?? [], [queue]);
    const allRows = useMemo<FacultyQuickWorkLog[]>(() => [...allDrafts, ...allPending, ...allReviewed], [allDrafts, allPending, allReviewed]);
    // One filter panel for every list; the status tabs (with counts after the filters) pick the list.
    const fields = useMemo(() => qciFields<FacultyQuickWorkLog>(), []);
    const [filters, setFilters] = useState<ListFilterValues>(() => emptyListFilterValues(qciFields<FacultyQuickWorkLog>()));
    const [tab, setTab] = useState<QciTab>("all");
    const [sort, setSort] = useState("latest");
    const filtered = useMemo(() => applyListFilters(allRows, fields, filters), [allRows, fields, filters]);
    const counts = useMemo(() => qciTabCounts(filtered), [filtered]);
    const shown = useMemo(() => sortQci(tab === "all" ? filtered : filtered.filter((r) => qciTabOf(r) === tab), sort), [filtered, tab, sort]);
    // Logs awaiting this faculty member open as review cards; every other log is a row in the table.
    const pending = shown.filter((r): r is FacultyQuickWorkQueue["pending"][number] => r.status === "submitted");
    const others = shown.filter((r) => r.status !== "submitted");
    const tabLabel = (id: QciTab) => QCI_TABS.find((t) => t.id === id)?.label ?? id;

    const exportCsv = () => {
        const blob = new Blob([`\uFEFF${qciCsv(shown)}`], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `ciel-faculty-qci-${tab}-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="mx-auto min-w-0 max-w-[1100px] pb-16 text-[#16313d]">
            <section className="pb-6 pt-2">
                <div className="mb-3 text-xs font-bold uppercase tracking-[1.6px] text-[#0e7d74]">Quick Community Impact / Faculty review</div>
                <h1 className="text-[21px] font-semibold leading-tight">A quick check. A trusted record.</h1>
                <p className="mt-3 max-w-[680px] text-[13px] text-[#6b7c86] sm:text-sm">
                    Students submit short university activities after they finish, naming you as the coordinating faculty member. Review the activity,
                    each person’s attendance and the evidence together in one decision. Only approved hours count, and they stay separate from the
                    structured 16-hour requirement.
                </p>
            </section>

            <QciV6FacultyList />
            <QciOpenEventFacultyList />

            {loadError ? (
                <div role="alert" className="mb-4 rounded-[9px] border border-[#edccc5] bg-[#fff0ed] px-4 py-3 text-xs text-[#9b3832]">
                    {loadError}{" "}
                    <button type="button" onClick={() => void load()} className="font-semibold underline">
                        Try again
                    </button>
                </div>
            ) : null}

            {allRows.length ? (
                <ListFilterPanel
                    rows={allRows}
                    fields={fields}
                    value={filters}
                    onChange={setFilters}
                    shown={shown.length}
                    title="Review opportunities"
                    testId="faculty-qci-filters"
                    header={
                        <PathFilterBar
                            filters={QCI_TABS.map((t) => t.label)}
                            active={tabLabel(tab)}
                            onChange={(label) => setTab(QCI_TABS.find((t) => t.label === label)?.id ?? "all")}
                            counts={Object.fromEntries(QCI_TABS.map((t) => [t.label, counts[t.id]]))}
                        />
                    }
                    sort={{ value: sort, options: QCI_SORTS, onChange: setSort }}
                    extra={
                        <button
                            type="button"
                            onClick={exportCsv}
                            disabled={!shown.length}
                            className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-[#16313d] hover:border-[#0e7d74] disabled:opacity-50"
                        >
                            Export CSV
                        </button>
                    }
                />
            ) : null}

            {tab === "all" || tab === "pending" ? (
                <>
                    <div className="mb-4 flex items-center justify-between gap-4">
                        <h2 className="text-[15px] font-semibold">
                            {pending.length} item{pending.length === 1 ? "" : "s"} awaiting review
                            {pending.length !== allPending.length ? <span className="font-normal text-[#6b7c86]"> (of {allPending.length})</span> : null}
                        </h2>
                    </div>

                    {!queue && !loadError ? (
                        <div className="flex justify-center py-12">
                            <Loader2 className="h-5 w-5 animate-spin text-[#6b7c86]" />
                        </div>
                    ) : pending.length ? (
                        pending.map((log) => <ReviewCard key={log.id} log={log} onDone={load} />)
                    ) : queue && allPending.length ? (
                        <div className="rounded-2xl border border-[#dcebee] bg-white px-6 py-8 text-center text-[13px] text-[#6b7c86]">
                            No item awaiting review matches these filters.
                        </div>
                    ) : queue ? (
                        <div className="rounded-2xl border border-[#dcebee] bg-white px-6 py-11 text-center text-[#6b7c86]">
                            <h3 className="mb-2 text-[15px] font-semibold text-[#16313d]">You’re all caught up.</h3>
                            <p className="mx-auto max-w-[440px] text-[13px]">
                                Requests appear here only after a student submits a completed Quick Community Impact log that names your email
                                {myEmail ? <b className="text-[#16313d]"> {myEmail}</b> : null} as coordinating faculty. If a student used another address,
                                ask them or CIEL PK to correct it.
                            </p>
                        </div>
                    ) : null}
                </>
            ) : null}

            {tab !== "pending" && (allDrafts.length || allReviewed.length) ? (
                <section className="mt-8">
                    <h2 className="mb-3 text-[15px] font-semibold">
                        {tab === "all" ? "Drafts and decided records" : tabLabel(tab)}
                        <span className="font-normal text-[#6b7c86]"> ({others.length})</span>
                    </h2>
                    {tab === "drafts" || (tab === "all" && others.some((r) => r.status === "draft")) ? (
                        <p className="mb-3 text-xs text-[#6b7c86]">
                            Drafts name you as coordinating faculty but are not submitted yet: read-only, without the description, evidence or attendance.
                            No decision is needed until the student submits.
                        </p>
                    ) : null}
                    <div className="overflow-x-auto rounded-2xl border border-[#dcebee] bg-white">
                        <table className="w-full min-w-[760px] border-collapse text-[13px]">
                            <thead>
                                <tr className="bg-[#f4f8f9] text-left text-xs text-[#6b7c86]">
                                    <th className="px-5 py-3.5 font-semibold">Activity</th>
                                    <th className="px-5 py-3.5 font-semibold">Lead</th>
                                    <th className="px-5 py-3.5 font-semibold">Team hours</th>
                                    <th className="px-5 py-3.5 font-semibold">Approval stage</th>
                                    <th className="px-5 py-3.5 font-semibold">Decision</th>
                                </tr>
                            </thead>
                            <tbody>
                                {others.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-6 text-center text-[#6b7c86]">
                                            No record matches these filters.
                                        </td>
                                    </tr>
                                ) : null}
                                {others.map((r) => (
                                    <RecordRow key={r.id} log={r} />
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            ) : null}
        </div>
    );
}

/** One draft or decided log in the table: what, who, hours, where it stands, the decision and a reminder. */
function RecordRow({ log: r }: { log: FacultyQuickWorkLog }) {
    const lead = r.participants.find((p) => p.isLead);
    const draft = r.status === "draft";
    return (
        <tr className="border-b border-[#dcebee] align-top">
            <td className="px-5 py-3.5">
                <span className="font-semibold">{r.title || "Untitled draft"}</span>
                <small className="block text-xs text-[#6b7c86]">
                    {[r.publicId, r.activityDate ? shortDate(r.activityDate) : null, activityLabel(r) || null].filter(Boolean).join(" · ")}
                </small>
            </td>
            <td className="px-5 py-3.5">{lead?.name ?? "—"}</td>
            <td className="px-5 py-3.5">{draft ? "—" : `${formatHours(r.participants.reduce((a, p) => a + p.minutes, 0))} h`}</td>
            <td className="px-5 py-3.5">
                <StageChain log={r} />
            </td>
            <td className="px-5 py-3.5">
                <QuickWorkStatusPill status={r.status} />
                {draft ? <small className="mt-1 block text-xs text-[#6b7c86]">Read-only until submitted</small> : null}
                {r.reviewNote ? <small className="mt-1 block max-w-[260px] break-words text-xs text-[#6b7c86]">{r.reviewNote}</small> : null}
                {(r.status === "changes" || draft) && lead?.email ? (
                    <QuickWorkReminder
                        label="Remind student:"
                        email={lead.email}
                        phone={lead.contact}
                        message={
                            draft
                                ? draftReminder({ leadName: lead.name, title: r.title, facultyName: r.facultyName })
                                : revisionReminder({ leadName: lead.name, title: r.title, note: r.reviewNote, from: "faculty", senderName: r.facultyName })
                        }
                    />
                ) : null}
            </td>
        </tr>
    );
}

/** Student → Faculty → CIEL PK, with where the log is now (✕ where it was rejected). */
function StageChain({ log }: { log: FacultyQuickWorkLog }) {
    const steps = ["Student", "Faculty", "CIEL PK"] as const;
    const stage = qciStage(log);
    const at = stage === "Complete" ? steps.length : steps.indexOf(stage);
    const rejected = log.status === "rejected";
    return (
        <div className="flex flex-wrap gap-1" aria-label={`Approval stage: ${stage}`}>
            {steps.map((step, i) => (
                <span
                    key={step}
                    className={
                        "rounded-md px-1.5 py-1 text-[11px] font-semibold " +
                        (i < at
                            ? "bg-[#e7f4eb] text-[#21613d]"
                            : i === at
                              ? rejected
                                  ? "bg-[#fbecec] text-[#9a3333]"
                                  : "bg-[#fff1e5] text-[#9a440a]"
                              : "bg-[#f1f3f6] text-[#6b7c86]")
                    }
                >
                    {i < at ? "✓ " : i === at ? (rejected ? "✕ " : "● ") : ""}
                    {step}
                </span>
            ))}
        </div>
    );
}

function ReviewCard({ log, onDone }: { log: FacultyQuickWorkQueue["pending"][number]; onDone: () => Promise<void> }) {
    const blocked = log.approveBlockedReason || null;
    const lead = log.participants.find((p) => p.isLead);
    const [verified, setVerified] = useState(false);
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState<Action | null>(null);
    const [error, setError] = useState<string[]>([]);
    /** A return or decline is confirmed in a dialog before it is recorded. */
    const [confirm, setConfirm] = useState<"changes" | "reject" | null>(null);

    const act = async (action: Action) => {
        if (action !== "approve" && !note.trim()) return setError(["Add a brief reason or correction first."]);
        if (action === "approve" && blocked) return setError([blocked]);
        if (action === "approve" && !verified) return setError(["Confirm you reviewed the attendance and evidence."]);
        if (action !== "approve") {
            setError([]);
            return setConfirm(action);
        }
        await perform(action);
    };

    const perform = async (action: Action) => {
        setBusy(action);
        setError([]);
        try {
            const saved = await quickWorkApi.review(log.id, { action, note: note.trim() || undefined, verified });
            toast.success(
                action === "approve"
                    ? saved?.status === "admin_review"
                        ? "Approved. It now goes to CIEL PK for final approval; hours count after that."
                        : "Confirmed. Each participant’s own hours now appear on their dashboard."
                    : action === "changes"
                      ? "Returned for correction. No hours have been credited."
                      : "Record declined. No hours have been credited.",
            );
            await onDone();
        } catch (e) {
            setError(apiMessages(e));
        } finally {
            setBusy(null);
            setConfirm(null);
        }
    };

    return (
        <article className="mb-4 rounded-[13px] border border-[#dcebee] bg-white p-4 sm:p-6">
            {confirm ? (
                <ConfirmDecisionDialog
                    action={confirm}
                    title={log.title}
                    note={note.trim()}
                    busy={busy != null}
                    onCancel={() => setConfirm(null)}
                    onConfirm={() => void perform(confirm)}
                />
            ) : null}
            <header className="mb-1">
                <span className="text-xs font-bold uppercase tracking-[1.6px] text-[#0e7d74]">Complete Quick Community Impact Log record</span>
                <h2 className="mt-1 text-lg font-bold">Review Quick Community Impact Log</h2>
                <p className="mt-0.5 text-xs text-[#6b7c86]">Read the flashcard, attendance and evidence, then approve, request changes or decline.</p>
                {lead?.email ? (
                    <QuickWorkReminder
                        label="Contact student:"
                        email={lead.email}
                        phone={lead.contact}
                        message={facultyQuestion({ leadName: lead.name, title: log.title, facultyName: log.facultyName })}
                    />
                ) : null}
            </header>
            <QuickWorkRecordDetails log={log} evidence={<EvidenceGallery evidence={log.evidence} />} />
            {error.length ? (
                <div role="alert" className="mb-3 rounded-[9px] border border-[#edccc5] bg-[#fff0ed] px-4 py-3 text-xs text-[#9b3832]">
                    <ul className="list-disc pl-4">
                        {error.map((x) => (
                            <li key={x}>{x}</li>
                        ))}
                    </ul>
                </div>
            ) : null}
            {blocked ? (
                <div role="note" className="mb-3 rounded-[9px] border border-[#e8d9b7] bg-[#fff6e5] px-4 py-3 text-xs leading-relaxed text-[#79571c]">
                    <b>You cannot approve this log.</b> {blocked}
                </div>
            ) : null}
            <label className="my-3 flex items-start gap-2.5 text-xs">
                <input type="checkbox" className="mt-0.5 h-[17px] w-[17px] flex-none accent-[#0e7d74]" checked={verified} disabled={!!blocked} onChange={(e) => setVerified(e.target.checked)} />
                <span>I have reviewed the evidence and confirm the individual participation times shown above.</span>
            </label>
            <label htmlFor={`note-${log.id}`} className="mb-1.5 block text-xs font-semibold">
                Review note <span className="font-normal text-[#6b7c86]">(required when returning or declining)</span>
            </label>
            <input
                id={`note-${log.id}`}
                maxLength={300}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Feedback for the activity lead"
                className="w-full rounded-lg border border-[#d3e3e6] px-3 py-2.5 text-[13px] outline-none focus:border-[#0e7d74] focus:ring-2 focus:ring-[#0e7d74]/30"
            />
            <div className="mt-3.5 flex flex-wrap gap-2.5">
                <button
                    type="button"
                    disabled={busy != null || !!blocked}
                    onClick={() => void act("approve")}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#0e7d74] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0b6760] disabled:opacity-50"
                >
                    {busy === "approve" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                    Approve work & hours
                </button>
                <button
                    type="button"
                    disabled={busy != null}
                    onClick={() => void act("changes")}
                    className="rounded-lg border border-[#cbe3e0] bg-white px-4 py-2.5 text-xs font-semibold text-[#0e7d74] disabled:opacity-50"
                >
                    Request changes
                </button>
                <button
                    type="button"
                    disabled={busy != null}
                    onClick={() => void act("reject")}
                    className="rounded-lg border border-[#e6c7c5] bg-white px-4 py-2.5 text-xs font-semibold text-[#ac3c3c] disabled:opacity-50"
                >
                    Decline
                </button>
            </div>
        </article>
    );
}
