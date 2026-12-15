"use client";

import React from "react";
import {
    Calendar,
    CheckCircle2,
    Trash2,
    MessageSquareText,
    ExternalLink,
    FileImage,
    FileVideo,
    FileText,
    ImagePlus,
    Loader2,
    AlertTriangle,
} from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import { REPORT_ATTACHMENT_ACCEPT } from "@/utils/reportAttachmentAccept";
import {
    ATTENDANCE_EVIDENCE_MULTIPART_PATH,
    ATTENDANCE_EVIDENCE_PRESIGN_PATH,
    addEvidenceFiles,
    attendanceEvidenceList,
    uploadProgressLabel,
} from "@/utils/attendanceEvidenceFiles";

/** "09:00" (24h, from a native <input type="time">) → "9:00 AM" — this table previously rendered
 * the raw 24h value verbatim (e.g. "14:30 – 17:00"). */
function formatClock12h(value: string): string {
    const match = /^(\d{1,2}):(\d{2})/.exec(String(value ?? ""));
    if (!match) return String(value ?? "");
    const hour24 = parseInt(match[1], 10);
    const minute = match[2];
    const period = hour24 >= 12 ? "PM" : "AM";
    const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
    return `${hour12}:${minute} ${period}`;
}

interface AttendanceEntry {
    id: string;
    date: string;
    start_time: string;
    end_time: string;
    hours: number;
    activity_type: string;
    description?: string | null;
    session_description?: string | null;
    entryStatus?: "pending" | "verified" | "flagged";
    approval_status?: string | null;
    approval_remark?: string | null;
    approvalActionReason?: string | null;
    approval_action_reason?: string | null;
    evidence_file?: unknown;
    participantId?: string;
    location?: string | null;
    organizationName?: string | null;
    locationPin?: string | null;
    location_pin?: string | null;
}

function displayApprovalLabel(entry: AttendanceEntry): string {
    const raw = entry.approval_status ?? entry.entryStatus;
    if (raw == null || String(raw).trim() === "") return "Verified";
    const s = String(raw).trim().toLowerCase();
    if (s === "pending") return "Pending review";
    if (s === "approved") return "Approved";
    if (s === "rejected") return "Rejected";
    if (s === "flagged") return "Flagged";
    return s.replace(/_/g, " ");
}

function approvalPillClass(entry: AttendanceEntry): string {
    const raw = (entry.approval_status ?? entry.entryStatus ?? "").toString().toLowerCase();
    if (!raw || raw === "verified") return "bg-slate-100 text-slate-600";
    if (raw === "approved") return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-100";
    if (raw === "rejected") return "bg-rose-50 text-rose-700 ring-1 ring-rose-100";
    if (raw === "flagged") return "bg-amber-50 text-amber-800 ring-1 ring-amber-100";
    if (raw === "pending") return "bg-amber-50 text-amber-700 ring-1 ring-amber-100";
    return "bg-slate-100 text-slate-600";
}

function isRejectedEntry(entry: AttendanceEntry): boolean {
    const raw = (entry.approval_status ?? entry.entryStatus ?? "").toString().toLowerCase();
    return raw === "rejected";
}

function pickEntryLocation(entry: AttendanceEntry): string {
    const e = entry as AttendanceEntry & {
        organizationName?: string | null;
        locationPin?: string | null;
        location_pin?: string | null;
    };
    const loc =
        [e.location, e.organizationName].find((x) => typeof x === "string" && x.trim())?.trim() ??
        "";
    return loc || "";
}

function pickDescription(entry: AttendanceEntry): string {
    const e = entry as AttendanceEntry & { sessionDescription?: string | null };
    for (const v of [entry.description, entry.session_description, e.sessionDescription]) {
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
}

function resolvedRejectRemark(entry: AttendanceEntry): string {
    const candidates = [entry.approval_remark, entry.approvalActionReason, entry.approval_action_reason];
    for (const c of candidates) {
        if (typeof c === "string" && c.trim()) return c.trim();
    }
    return "";
}

function engagementParticipantBareId(id: string | undefined | null): string {
    if (!id) return "";
    if (id.startsWith("lead:")) return id.slice("lead:".length);
    const m = /^member:[^:]+:(.+)$/.exec(id);
    if (m?.[1]) return m[1];
    return id;
}

function resolveParticipantDisplayName(
    participantId: string | undefined,
    participantNames: Record<string, string>,
): string {
    if (!participantId) return "—";
    const trimmedMap = (k: string) => (participantNames[k] || "").trim();
    const direct = trimmedMap(participantId);
    if (direct) return direct;
    const bare = engagementParticipantBareId(participantId);
    if (bare && trimmedMap(bare)) return trimmedMap(bare);
    for (const [key, name] of Object.entries(participantNames)) {
        const n = (name || "").trim();
        if (!n) continue;
        if (engagementParticipantBareId(key) === bare) return n;
    }
    return "Team member";
}

function isNativeFile(value: unknown): value is globalThis.File {
    // Do not import lucide's `File` in this module — it shadows the browser File
    // constructor. Minified production then throws "q is not a function" on
    // `value instanceof File` when an attendance row with evidence renders.
    const NativeFile = globalThis.File;
    return typeof NativeFile === "function" && value instanceof NativeFile;
}

function resolveAttendanceEvidenceHref(evidence: unknown, entry: AttendanceEntry): string | null {
    const ext = entry as AttendanceEntry & { evidenceUrl?: string; evidence_url?: string };
    for (const v of [ext.evidenceUrl, ext.evidence_url]) {
        if (typeof v === "string" && v.trim()) return v.trim();
    }
    if (typeof evidence === "string" && evidence.trim()) return evidence.trim();
    if (evidence && typeof evidence === "object" && !Array.isArray(evidence) && !isNativeFile(evidence)) {
        const o = evidence as Record<string, unknown>;
        for (const k of ["url", "href", "path", "fileUrl", "file_url", "publicUrl", "public_url"]) {
            const v = o[k];
            if (typeof v === "string" && v.trim()) return v.trim();
        }
    }
    return null;
}

function evidenceLinkLabel(href: string): string {
    try {
        if (href.startsWith("http")) {
            const u = new URL(href);
            const last = u.pathname.split("/").filter(Boolean).pop();
            if (last) return decodeURIComponent(last);
        }
        const last = href.split(/[/?#]/).filter(Boolean).pop();
        return last ? decodeURIComponent(last) : "Evidence";
    } catch {
        return "Evidence";
    }
}

/** UUID-style upload keys are not useful as UI labels — keep a short human label. */
function isOpaqueUploadName(name: string): boolean {
    const base = name.replace(/\.[^.]+$/, "").trim();
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(base);
}

function evidenceFileKind(nameOrHref: string): "image" | "pdf" | "video" | "file" {
    const lower = nameOrHref.toLowerCase().split("?")[0];
    if (/\.(png|jpe?g|gif|webp|bmp|heic|svg)$/.test(lower)) return "image";
    if (/\.pdf$/.test(lower)) return "pdf";
    if (/\.(mp4|m4v|mov|qt|webm|avi|mkv|wmv|flv|mpe?g|3gp)$/.test(lower)) return "video";
    return "file";
}

function evidenceDisplayLabel(nameOrHref: string): string {
    const raw = evidenceLinkLabel(nameOrHref);
    if (!raw || isOpaqueUploadName(raw)) {
        const kind = evidenceFileKind(nameOrHref);
        if (kind === "image") return "Photo";
        if (kind === "pdf") return "PDF";
        if (kind === "video") return "Video";
        return "File";
    }
    return raw.length > 28 ? `${raw.slice(0, 24)}…` : raw;
}

function EvidenceFileIcon({ kind, className }: { kind: "image" | "pdf" | "video" | "file"; className?: string }) {
    if (kind === "image") return <FileImage className={className} />;
    if (kind === "video") return <FileVideo className={className} />;
    return <FileText className={className} />;
}

function SessionCard({
    entry,
    participantNames,
    onDelete,
    canDelete,
    onAttachEvidence,
    canAttach,
    isLocked,
    showVerificationStatus = true,
}: {
    entry: AttendanceEntry;
    participantNames: Record<string, string>;
    onDelete?: (id: string) => void;
    canDelete: boolean;
    /** V19 item 08: upload a photo / document for a session saved without evidence. */
    onAttachEvidence?: (id: string, urls: string | string[]) => Promise<void> | void;
    canAttach?: boolean;
    isLocked: boolean;
    showVerificationStatus?: boolean;
}) {
    const [remarkOpen, setRemarkOpen] = React.useState(false);
    const [attaching, setAttaching] = React.useState(false);
    const fileInputRef = React.useRef<HTMLInputElement | null>(null);
    const descText = pickDescription(entry);
    const locationText = pickEntryLocation(entry);
    const participantLabel = resolveParticipantDisplayName(entry.participantId, participantNames);
    const evidenceHref = resolveAttendanceEvidenceHref(entry.evidence_file, entry);
    // Several files per session: every link, first one first (older rows carry just one).
    const evidenceHrefs = (() => {
        const list = attendanceEvidenceList(entry as unknown as Record<string, unknown>);
        return evidenceHref && !list.includes(evidenceHref) ? [evidenceHref, ...list] : list;
    })();
    const [attachProgress, setAttachProgress] = React.useState<string>("");
    const localFile = isNativeFile(entry.evidence_file);
    const rejected = isRejectedEntry(entry);
    const showDelete = !isLocked && canDelete && !!onDelete;
    const approvalRaw = (entry.approval_status ?? entry.entryStatus ?? "")
        .toString()
        .toLowerCase();
    const hasEvidence = Boolean(evidenceHref) || localFile;
    const frozenByReviewer = approvalRaw === "approved" || approvalRaw === "verified";
    const missingEvidence = !hasEvidence && !rejected && !frozenByReviewer;
    const showAttach = missingEvidence && !isLocked && !!canAttach && !!onAttachEvidence;
    const handleEvidencePicked = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const { files, rejected: tooMany } = addEvidenceFiles([], Array.from(event.target.files ?? []));
        event.target.value = "";
        for (const message of tooMany) toast.error(message, { duration: 7000 });
        if (!files.length || !onAttachEvidence) return;
        setAttaching(true);
        try {
            const urls: string[] = [];
            for (const [index, file] of files.entries()) {
                setAttachProgress(uploadProgressLabel({ index, total: files.length, fraction: 0 }));
                urls.push(
                    await uploadFileViaPresign(ATTENDANCE_EVIDENCE_PRESIGN_PATH, file, {
                        multipartBasePath: ATTENDANCE_EVIDENCE_MULTIPART_PATH,
                        onProgress: (fraction) => setAttachProgress(uploadProgressLabel({ index, total: files.length, fraction })),
                    }),
                );
            }
            await onAttachEvidence(entry.id, urls);
        } catch (err) {
            const message = err instanceof Error ? err.message : "Could not upload the evidence file. Try again.";
            toast.error(message, { duration: 8000 });
        } finally {
            setAttaching(false);
            setAttachProgress("");
        }
    };
    const showApproval = showVerificationStatus
        ? approvalRaw === "pending" ||
          approvalRaw === "rejected" ||
          approvalRaw === "flagged" ||
          approvalRaw === "approved"
        : approvalRaw === "rejected";

    let dayNum = "";
    let monthShort = "";
    try {
        const d = new Date(entry.date);
        dayNum = String(d.getDate());
        monthShort = d.toLocaleDateString(undefined, { month: "short" }).toUpperCase();
    } catch {
        dayNum = "—";
        monthShort = "";
    }

    return (
        <article className="rounded-xl border border-slate-200 bg-white transition-shadow hover:shadow-sm">
            <div className="flex flex-wrap items-stretch gap-0">
                {/* Date badge */}
                <div className="flex w-11 shrink-0 flex-col items-center justify-center rounded-l-xl bg-indigo-50 px-1.5 py-3 text-indigo-700 sm:w-[52px] sm:px-2">
                    <span className="text-[9px] font-bold uppercase tracking-wider" suppressHydrationWarning>
                        {monthShort}
                    </span>
                    <span className="text-lg font-bold leading-none" suppressHydrationWarning>
                        {dayNum}
                    </span>
                </div>

                {/* Details */}
                <div className="min-w-0 flex-1 px-3 py-3 sm:px-3.5">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                                <span className="whitespace-nowrap">{formatClock12h(entry.start_time)}</span> –{" "}
                                <span className="whitespace-nowrap">{formatClock12h(entry.end_time)}</span>
                            </p>
                            {/* Phones: the activity type sits under the time so neither is squeezed. */}
                            {entry.activity_type ? (
                                <p className="mt-0.5 text-xs font-medium text-indigo-600 sm:hidden">{entry.activity_type}</p>
                            ) : null}
                            <p className="mt-0.5 line-clamp-2 break-words text-xs text-slate-500 sm:line-clamp-none sm:truncate">
                                {locationText || participantLabel}
                            </p>
                            {(entry as { loggedByRole?: string | null }).loggedByRole === "team_lead" ? (
                                <span className="mt-1 inline-block rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800">
                                    Added by team lead
                                </span>
                            ) : null}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1.5">
                            <span className="hidden text-xs font-medium text-indigo-600 sm:inline">
                                {entry.activity_type}
                            </span>
                            {showDelete ? (
                                <button
                                    type="button"
                                    onClick={() => onDelete!(entry.id)}
                                    className="flex h-6 w-6 items-center justify-center rounded text-slate-300 transition-colors hover:bg-red-50 hover:text-red-500"
                                    aria-label="Delete attendance entry"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            ) : null}
                        </div>
                    </div>

                    {showApproval ? (
                        <div className="mt-2">
                            {rejected ? (
                                <button
                                    type="button"
                                    onClick={() => setRemarkOpen((v) => !v)}
                                    className={clsx(
                                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                                        approvalPillClass(entry),
                                    )}
                                >
                                    {displayApprovalLabel(entry)}
                                    <MessageSquareText className="h-2.5 w-2.5" />
                                </button>
                            ) : (
                                <span
                                    className={clsx(
                                        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium",
                                        approvalPillClass(entry),
                                    )}
                                >
                                    {approvalRaw === "approved" ? (
                                        <CheckCircle2 className="h-2.5 w-2.5" />
                                    ) : null}
                                    {displayApprovalLabel(entry)}
                                </span>
                            )}
                        </div>
                    ) : null}

                    {descText ? (
                        <p className="mt-1.5 line-clamp-2 text-[11px] leading-relaxed text-slate-500">
                            {descText}
                        </p>
                    ) : null}

                    {evidenceHrefs.length ? (
                        <div className="mt-1.5 flex flex-wrap gap-1.5" data-testid="attendance-evidence-links">
                            {evidenceHrefs.map((href) => (
                                <a
                                    key={href}
                                    href={href}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open file"
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-100 bg-indigo-50/70 px-2 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 hover:text-indigo-900"
                                >
                                    <EvidenceFileIcon
                                        kind={evidenceFileKind(href)}
                                        className="h-3.5 w-3.5 shrink-0"
                                    />
                                    <span>{evidenceDisplayLabel(href)}</span>
                                    <ExternalLink className="h-2.5 w-2.5 shrink-0 opacity-70" />
                                </a>
                            ))}
                        </div>
                    ) : localFile ? (
                        <span className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-600">
                            <EvidenceFileIcon
                                kind={evidenceFileKind((entry.evidence_file as File).name || "")}
                                className="h-3.5 w-3.5 shrink-0"
                            />
                            <span>
                                {evidenceDisplayLabel((entry.evidence_file as File).name || "File attached")}
                            </span>
                        </span>
                    ) : missingEvidence ? (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                            <span
                                className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800"
                                data-testid="attendance-no-evidence"
                            >
                                <AlertTriangle className="h-2.5 w-2.5" />
                                No evidence
                            </span>
                            {showAttach ? (
                                <>
                                    <input
                                        ref={fileInputRef}
                                        type="file"
                                        multiple
                                        accept={REPORT_ATTACHMENT_ACCEPT}
                                        className="hidden"
                                        onChange={handleEvidencePicked}
                                    />
                                    <button
                                        type="button"
                                        disabled={attaching}
                                        onClick={() => fileInputRef.current?.click()}
                                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-60"
                                    >
                                        {attaching ? <Loader2 className="h-3 w-3 animate-spin" /> : <ImagePlus className="h-3 w-3" />}
                                        {attaching ? attachProgress || "Uploading…" : "Add evidence"}
                                    </button>
                                </>
                            ) : null}
                        </div>
                    ) : null}

                    {remarkOpen && rejected ? (
                        <div className="mt-2 rounded-lg border border-rose-100 bg-rose-50/50 px-2.5 py-2 text-xs text-slate-700">
                            <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-rose-700">
                                Rejection remarks
                            </p>
                            <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {resolvedRejectRemark(entry) ||
                                    "No written remarks were provided for this rejection."}
                            </p>
                        </div>
                    ) : null}
                </div>
            </div>
        </article>
    );
}

export default function AttendanceSummaryTable({
    entries,
    onDelete,
    canDeleteEntry,
    onAttachEvidence,
    canAttachEvidence,
    isLocked = false,
    participantNames = {},
    embedded = false,
    showVerificationStatus = true,
}: {
    entries: AttendanceEntry[];
    onDelete?: (id: string) => void;
    canDeleteEntry?: (entry: AttendanceEntry) => boolean;
    /** V19 item 08: called with the uploaded file URL; the caller persists it and refreshes the entry. */
    onAttachEvidence?: (id: string, urls: string | string[]) => Promise<void> | void;
    /** Defaults to the delete rule (seat owner / proxy author). */
    canAttachEvidence?: (entry: AttendanceEntry) => boolean;
    isLocked?: boolean;
    participantNames?: Record<string, string>;
    embedded?: boolean;
    showVerificationStatus?: boolean;
}) {
    const rowCanDelete = (entry: AttendanceEntry) =>
        !isLocked && !!onDelete && (canDeleteEntry ? canDeleteEntry(entry) : true);
    const rowCanAttach = (entry: AttendanceEntry) => {
        if (isLocked || !onAttachEvidence) return false;
        if (canAttachEvidence) return canAttachEvidence(entry);
        return canDeleteEntry ? canDeleteEntry(entry) : true;
    };

    if (entries.length === 0) {
        return (
            <div
                className={clsx(
                    "px-5 py-10 text-center",
                    embedded ? "" : "rounded-xl border border-slate-200 bg-white",
                )}
            >
                <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-slate-100">
                    <Calendar className="h-5 w-5 text-slate-300" />
                </div>
                <h3 className="text-sm font-semibold text-slate-900">No sessions logged yet</h3>
                <p className="mt-1 text-xs text-slate-500">
                    Your attendance entries will appear here after you save them.
                </p>
            </div>
        );
    }

    return (
        <div className={clsx("min-w-0", embedded ? "p-4" : "space-y-3 p-0")}>
            <div className="space-y-2.5">
                {entries.map((entry) => (
                    <SessionCard
                        key={entry.id}
                        entry={entry}
                        participantNames={participantNames}
                        onDelete={onDelete}
                        canDelete={rowCanDelete(entry)}
                        onAttachEvidence={onAttachEvidence}
                        canAttach={rowCanAttach(entry)}
                        isLocked={isLocked}
                        showVerificationStatus={showVerificationStatus}
                    />
                ))}
            </div>
        </div>
    );
}
