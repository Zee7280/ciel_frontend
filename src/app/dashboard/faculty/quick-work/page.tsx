"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { QciOpenEventFaculty, QciOpenEventFacultyList } from "@/components/ciel/community-service/quick-work/open-event/QciOpenEventFaculty";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { QUICK_WORK_FACULTY_PENDING_EVENT, apiMessages, quickWorkApi, type FacultyQuickWorkQueue } from "@/utils/quickWorkApi";
import { activityLabel, formatHours, shortDate, type QuickWorkLog } from "@/utils/quickWorkRules";
import {
    ConfirmDecisionDialog,
    EvidenceGallery,
    QuickWorkRecordDetails,
    QuickWorkReminder,
    QuickWorkStatusPill,
} from "@/components/ciel/community-service/quick-work/QuickWorkShared";
import { facultyQuestion, revisionReminder } from "@/utils/quickWorkReminders";
import ListFilterPanel from "@/components/ciel/ListFilterPanel";
import { applyListFilters, emptyListFilterValues, type ListFilterValues } from "@/utils/listFilters";
import { qciFields } from "@/utils/facultyListFields";

type Action = "approve" | "changes" | "reject";

/** `?event=<id>` opens a QCI open event to endorse; otherwise the Quick Community Work review queue. */
export default function FacultyQuickWorkPage() {
    return (
        <Suspense fallback={null}>
            <FacultyQuickWorkRoute />
        </Suspense>
    );
}

function FacultyQuickWorkRoute() {
    const event = useSearchParams().get("event");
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
    // One filter panel for both lists (status tells them apart).
    const fields = useMemo(() => qciFields<QuickWorkLog>(), []);
    const [filters, setFilters] = useState<ListFilterValues>(() => emptyListFilterValues(qciFields<QuickWorkLog>()));
    const allRows = useMemo<QuickWorkLog[]>(() => [...allPending, ...allReviewed], [allPending, allReviewed]);
    const pending = useMemo(() => applyListFilters(allPending, fields, filters), [allPending, fields, filters]);
    const reviewed = useMemo(() => applyListFilters(allReviewed, fields, filters), [allReviewed, fields, filters]);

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
                    shown={pending.length + reviewed.length}
                    title="Filter Quick Community Impact"
                    testId="faculty-qci-filters"
                />
            ) : null}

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

            {allReviewed.length ? (
                <section className="mt-8">
                    <h2 className="mb-3 text-[15px] font-semibold">
                        Recently reviewed
                        {reviewed.length !== allReviewed.length ? (
                            <span className="font-normal text-[#6b7c86]">
                                {" "}
                                ({reviewed.length} of {allReviewed.length})
                            </span>
                        ) : null}
                    </h2>
                    <div className="overflow-x-auto rounded-2xl border border-[#dcebee] bg-white">
                        <table className="w-full min-w-[600px] border-collapse text-[13px]">
                            <thead>
                                <tr className="bg-[#f4f8f9] text-left text-xs text-[#6b7c86]">
                                    <th className="px-5 py-3.5 font-semibold">Activity</th>
                                    <th className="px-5 py-3.5 font-semibold">Lead</th>
                                    <th className="px-5 py-3.5 font-semibold">Team hours</th>
                                    <th className="px-5 py-3.5 font-semibold">Decision</th>
                                </tr>
                            </thead>
                            <tbody>
                                {reviewed.length === 0 ? (
                                    <tr>
                                        <td colSpan={4} className="px-5 py-6 text-center text-[#6b7c86]">
                                            No reviewed record matches these filters.
                                        </td>
                                    </tr>
                                ) : null}
                                {reviewed.map((r) => (
                                    <tr key={r.id} className="border-b border-[#dcebee] align-top">
                                        <td className="px-5 py-3.5">
                                            <span className="font-semibold">{r.title}</span>
                                            <small className="block text-xs text-[#6b7c86]">
                                                {shortDate(r.activityDate)} · {activityLabel(r)}
                                            </small>
                                        </td>
                                        <td className="px-5 py-3.5">{r.participants.find((p) => p.isLead)?.name ?? "—"}</td>
                                        <td className="px-5 py-3.5">{formatHours(r.participants.reduce((a, p) => a + p.minutes, 0))} h</td>
                                        <td className="px-5 py-3.5">
                                            <QuickWorkStatusPill status={r.status} />
                                            {r.reviewNote ? <small className="mt-1 block max-w-[260px] break-words text-xs text-[#6b7c86]">{r.reviewNote}</small> : null}
                                            {r.status === "changes"
                                                ? (() => {
                                                      const lead = r.participants.find((p) => p.isLead);
                                                      return lead?.email ? (
                                                          <QuickWorkReminder
                                                              label="Remind student:"
                                                              email={lead.email}
                                                              phone={lead.contact}
                                                              message={revisionReminder({ leadName: lead.name, title: r.title, note: r.reviewNote, from: "faculty", senderName: r.facultyName })}
                                                          />
                                                      ) : null;
                                                  })()
                                                : null}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </section>
            ) : null}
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
