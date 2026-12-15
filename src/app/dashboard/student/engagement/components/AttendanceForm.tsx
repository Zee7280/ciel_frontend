"use client";

import { useState } from "react";
import {
    Loader2,
    CheckCircle2,
    Upload,
    X,
    Lock,
    Info,
    AlertCircle,
    ChevronDown,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "../../report/components/ui/button";
import { Input } from "../../report/components/ui/input";
import { Label } from "../../report/components/ui/label";
import { authenticatedFetch } from "@/utils/api";
import { normalizeEngagementAttendanceLog } from "@/utils/engagementAttendanceMap";
import { resolveAttendanceSubmitError } from "@/utils/attendanceSubmitError";
import { uploadFileViaPresign } from "@/utils/presignedFileUpload";
import {
    ATTENDANCE_EVIDENCE_MAX_FILES,
    ATTENDANCE_EVIDENCE_MULTIPART_PATH,
    ATTENDANCE_EVIDENCE_PRESIGN_PATH,
    addEvidenceFiles,
    evidenceSizeLabel,
    uploadProgressLabel,
} from "@/utils/attendanceEvidenceFiles";
import {
    ATTENDANCE_DESCRIPTION_MAX_CHARS,
    ATTENDANCE_DESCRIPTION_MAX_WORDS,
    MAX_DAILY_ATTENDANCE_HOURS,
    attendanceDescriptionLimitMessage,
    attendanceDescriptionOverLimit,
    dailyAttendanceCapMessage,
} from "@/utils/attendanceDescriptionLimits";
import clsx from "clsx";
import { REPORT_ATTACHMENT_ACCEPT } from "@/utils/reportAttachmentAccept";
import { useReportForm } from "../../report/context/ReportContext";
import React from "react";
import dynamic from "next/dynamic";

const LocationPicker = dynamic(() => import("@/components/ui/LocationPicker"), {
    ssr: false,
    loading: () => (
        <div className="flex h-[180px] w-full animate-pulse items-center justify-center rounded-xl bg-slate-100 text-xs text-slate-400">
            Loading map…
        </div>
    ),
});

type AttendanceLogLike = {
    date?: unknown;
    dateOfEngagement?: unknown;
    start_time?: unknown;
    startTime?: unknown;
    end_time?: unknown;
    endTime?: unknown;
    participantId?: unknown;
};

function attendanceParticipantKey(id: unknown): string {
    if (typeof id !== "string") return "";
    const memberMatch = /^member:[^:]+:(.+)$/.exec(id);
    if (memberMatch?.[1]) return memberMatch[1];
    if (id.startsWith("lead:")) return id.slice("lead:".length);
    return id;
}

function attendanceParticipantsMatch(a: unknown, b: unknown): boolean {
    if (typeof a !== "string" || typeof b !== "string") return false;
    return a === b || attendanceParticipantKey(a) === attendanceParticipantKey(b);
}

function normalizeAttendanceDate(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) return "";
    const trimmed = value.trim();
    if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) return trimmed.slice(0, 10);
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toISOString().slice(0, 10);
}

function timeToMinutes(value: unknown): number | null {
    if (typeof value !== "string") return null;
    const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
    if (!match) return null;
    const hours = Number(match[1]);
    const minutes = Number(match[2]);
    if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null;
    return hours * 60 + minutes;
}

function hasOverlappingAttendanceLog(
    logs: AttendanceLogLike[],
    candidate: { participantId: string; date: string; startTime: string; endTime: string },
): boolean {
    const candidateDate = normalizeAttendanceDate(candidate.date);
    const candidateStart = timeToMinutes(candidate.startTime);
    const candidateEnd = timeToMinutes(candidate.endTime);
    if (!candidateDate || candidateStart == null || candidateEnd == null) return false;

    return logs.some((log) => {
        if (!attendanceParticipantsMatch(log.participantId, candidate.participantId)) return false;
        const logDate = normalizeAttendanceDate(log.dateOfEngagement ?? log.date);
        if (logDate !== candidateDate) return false;

        const logStart = timeToMinutes(log.startTime ?? log.start_time);
        const logEnd = timeToMinutes(log.endTime ?? log.end_time);
        if (logStart == null || logEnd == null) return false;

        return candidateStart < logEnd && candidateEnd > logStart;
    });
}

function computeSessionHours(startTime: string, endTime: string): number | null {
    const start = timeToMinutes(startTime);
    const end = timeToMinutes(endTime);
    if (start == null || end == null || end <= start) return null;
    return Math.round(((end - start) / 60) * 100) / 100;
}

/** 0.75 → "45 min"; 1.5 → "1 h 30 min"; 2 → "2 h". Sessions can be any length in minutes. */
export function formatSessionDuration(hours: number): string {
    const total = Math.round(hours * 60);
    const h = Math.floor(total / 60);
    const m = total % 60;
    if (!h) return `${m} min`;
    return m ? `${h} h ${m} min` : `${h} h`;
}

const labelClass =
    "text-[10px] font-semibold uppercase tracking-[0.12em] text-[#7a919a]";

const fieldClass =
    "h-11 rounded-lg border border-[#dcebee] bg-[#f5fbfa] text-sm font-medium text-[#0d2b33] shadow-sm transition-colors placeholder:text-slate-400 focus:border-[#0e7d74] focus:bg-white focus:ring-2 focus:ring-[#0e7d74]/15";

const nativePickerClass =
    "w-full min-w-0 max-w-full [color-scheme:light] [&::-webkit-datetime-edit]:min-w-0 [&::-webkit-calendar-picker-indicator]:cursor-pointer";

const ACTIVITY_TYPES = [
    "Training / Workshop",
    "Awareness Session",
    "Research / Survey",
    "Mentoring / Coaching",
    "Field Visit",
    "Resource Distribution",
    "Technical Support",
    "Administrative",
    "Other",
];

export default function AttendanceForm({
    verifiedUsers,
    onSuccess,
    selectedParticipantId,
    onParticipantChange,
    isLocked = false,
    isParticipationUnlocked,
    setParticipationUnlocked,
    allowManualUnlock = true,
    lockParticipant = false,
}: {
    verifiedUsers: { id: string; name: string; status?: string; email?: string }[];
    onSuccess: () => void;
    selectedParticipantId?: string | null;
    onParticipantChange?: (id: string) => void;
    isLocked?: boolean;
    isParticipationUnlocked?: boolean;
    setParticipationUnlocked?: (unlocked: boolean) => void;
    allowManualUnlock?: boolean;
    /** Team members log only for themselves: show the participant read-only, no dropdown. */
    lockParticipant?: boolean;
}) {
    const { data: reportData, updateSection } = useReportForm();
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [evidenceFiles, setEvidenceFiles] = useState<File[]>([]);
    /** While saving: which file is uploading and how far it is. */
    const [uploadProgress, setUploadProgress] = useState<{ index: number; total: number; fraction: number } | null>(null);
    const pickEvidence = (picked: FileList | null) => {
        const { files, rejected } = addEvidenceFiles(evidenceFiles, Array.from(picked ?? []));
        setEvidenceFiles(files);
        for (const message of rejected) toast.error(message, { duration: 7000 });
    };
    const [pinnedAddress, setPinnedAddress] = useState("");
    const [mounted, setMounted] = React.useState(false);
    const [formData, setFormData] = useState({
        participantId: selectedParticipantId || (verifiedUsers.length > 0 ? verifiedUsers[0].id : ""),
        dateOfEngagement: "",
        startTime: "09:00",
        endTime: "12:00",
        organizationName: "",
        activityType: "Field Visit",
        otherActivity: "",
        description: "",
        locationPin: "",
    });

    React.useEffect(() => {
        setMounted(true);
        setFormData((prev) =>
            prev.dateOfEngagement
                ? prev
                : { ...prev, dateOfEngagement: new Date().toISOString().split("T")[0] },
        );
    }, []);

    React.useEffect(() => {
        if (!selectedParticipantId) return;
        setFormData((prev) =>
            selectedParticipantId === prev.participantId
                ? prev
                : { ...prev, participantId: selectedParticipantId },
        );
    }, [selectedParticipantId]);

    const { wordCount, charCount, overWords, overChars } = attendanceDescriptionOverLimit(
        formData.description,
    );
    const descriptionLimitMessage = attendanceDescriptionLimitMessage(wordCount, charCount);
    const descriptionOverLimit = overWords || overChars;
    const sessionHours = computeSessionHours(formData.startTime, formData.endTime);

    const selectedUser = verifiedUsers.find((u) => u.id === formData.participantId);
    const selectedInitial = (selectedUser?.name || "S").charAt(0).toUpperCase();

    const effectiveLocked = isParticipationUnlocked ? false : isLocked;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (isSubmitting) return;

        const [h1, m1] = formData.startTime.split(":").map(Number);
        const [h2, m2] = formData.endTime.split(":").map(Number);
        const diffMinutes = h2 * 60 + m2 - (h1 * 60 + m1);

        if (diffMinutes <= 0) {
            alert("End time must be after start time");
            return;
        }

        const numericHours = diffMinutes / 60;
        const dailyCapMessage = dailyAttendanceCapMessage();
        if (numericHours > MAX_DAILY_ATTENDANCE_HOURS) {
            alert(dailyCapMessage);
            return;
        }

        const activeParticipantId = formData.participantId;
        const currentLogs = reportData.section1.attendance_logs || [];
        const engagementDateKey = formData.dateOfEngagement.split("T")[0];
        const existingDailyHours = currentLogs
            .filter((log) => {
                if (!attendanceParticipantsMatch(log.participantId, activeParticipantId)) return false;
                const logDate = normalizeAttendanceDate(log.date);
                return logDate === engagementDateKey;
            })
            .reduce((sum, log) => sum + (Number(log.hours) || 0), 0);
        if (existingDailyHours + numericHours > MAX_DAILY_ATTENDANCE_HOURS) {
            alert(dailyCapMessage);
            return;
        }

        const submitDescLimits = attendanceDescriptionOverLimit(formData.description);
        const limitMsg = attendanceDescriptionLimitMessage(
            submitDescLimits.wordCount,
            submitDescLimits.charCount,
        );
        if (limitMsg) {
            setSubmitError(limitMsg);
            toast.error(limitMsg);
            return;
        }

        if (
            hasOverlappingAttendanceLog(currentLogs, {
                participantId: activeParticipantId,
                date: formData.dateOfEngagement,
                startTime: formData.startTime,
                endTime: formData.endTime,
            })
        ) {
            const message =
                "This student already has an attendance entry for this date/time. Please choose a non-overlapping session.";
            setSubmitError(message);
            toast.error(message);
            return;
        }

        const newEntry: Record<string, unknown> = {
            id: Math.random().toString(36).substring(2, 11),
            date: formData.dateOfEngagement,
            start_time: formData.startTime,
            end_time: formData.endTime,
            location: formData.organizationName,
            activity_type:
                formData.activityType === "Other" ? formData.otherActivity : formData.activityType,
            description: formData.description,
            evidence_file: evidenceFiles[0] || undefined,
            hours: numericHours,
            participantId: activeParticipantId,
            location_pin: formData.locationPin || undefined,
        };
        let mergedEntry: Record<string, unknown> = { ...newEntry };
        setIsSubmitting(true);
        setSubmitError(null);
        try {
            if (activeParticipantId) {
                let fetchOptions: RequestInit = {};

                const segments = activeParticipantId.split(":");
                const realId =
                    segments.length > 1 ? segments[segments.length - 1] : activeParticipantId;

                const looksLikeSeatId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(realId);
                if (!realId || realId === "anon" || !looksLikeSeatId) {
                    const message =
                        "This student is not linked to a participation record yet. Refresh the page or complete team registration first.";
                    setSubmitError(message);
                    toast.error(message);
                    return;
                }

                // Each file uploads in turn (large videos in parts, retried on a dropped connection).
                const evidenceUrls: string[] = [];
                for (const [index, file] of evidenceFiles.entries()) {
                    setUploadProgress({ index, total: evidenceFiles.length, fraction: 0 });
                    try {
                        evidenceUrls.push(
                            await uploadFileViaPresign(ATTENDANCE_EVIDENCE_PRESIGN_PATH, file, {
                                multipartBasePath: ATTENDANCE_EVIDENCE_MULTIPART_PATH,
                                onProgress: (fraction) => setUploadProgress({ index, total: evidenceFiles.length, fraction }),
                            }),
                        );
                    } catch (uploadErr) {
                        setUploadProgress(null);
                        const message =
                            uploadErr instanceof Error
                                ? uploadErr.message
                                : `Could not upload "${file.name}". Try again, or remove it and save the rest.`;
                        setSubmitError(message);
                        toast.error(message, { duration: 8000 });
                        return;
                    }
                }
                setUploadProgress(null);
                const presignedEvidenceUrl: string | undefined = evidenceUrls[0];

                const payload = {
                    participantId: realId,
                    dateOfEngagement: formData.dateOfEngagement,
                    startTime: formData.startTime,
                    endTime: formData.endTime,
                    organizationName: formData.organizationName,
                    activityType:
                        formData.activityType === "Other"
                            ? formData.otherActivity
                            : formData.activityType,
                    description: formData.description,
                    sessionHours: numericHours,
                    evidenceUploaded: Boolean(presignedEvidenceUrl),
                    evidenceUrl: presignedEvidenceUrl,
                    evidenceUrls: evidenceUrls.length ? evidenceUrls : undefined,
                    locationPin: formData.locationPin || undefined,
                };

                fetchOptions = {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(payload),
                };

                const res = await authenticatedFetch(
                    `/api/v1/engagement/${realId}/attendance`,
                    fetchOptions,
                );

                if (!res || !res.ok) {
                    const message = await resolveAttendanceSubmitError(res);
                    setSubmitError(message);
                    toast.error(message, { duration: 8000 });
                    return;
                }
                try {
                    const okBody = await res.json();
                    const saved = okBody?.data ?? okBody;
                    if (saved && typeof saved === "object") {
                        mergedEntry = {
                            ...normalizeEngagementAttendanceLog(saved as Record<string, unknown>, {
                                participantPrefixedId: activeParticipantId,
                            }),
                            participantId: activeParticipantId,
                            evidence_file:
                                (saved as { evidenceUrl?: string }).evidenceUrl ||
                                newEntry.evidence_file ||
                                undefined,
                            evidence_urls: evidenceUrls,
                        };
                    }
                } catch {
                    /* keep optimistic mergedEntry */
                }
            }

            updateSection("section1", {
                attendance_logs: [...currentLogs, mergedEntry],
            });

            onSuccess();
            setFormData({
                ...formData,
                description: "",
                otherActivity: "",
            });
            setEvidenceFiles([]);
        } catch (error) {
            const message =
                error instanceof Error && error.message.trim()
                    ? error.message.trim()
                    : "Network error while saving attendance. Check your connection and try again.";
            setSubmitError(message);
            toast.error(message, { duration: 8000 });
        } finally {
            setIsSubmitting(false);
            setUploadProgress(null);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="min-w-0 space-y-5">
            {/* Select Student */}
            <div className="space-y-1.5">
                <Label className={labelClass}>{lockParticipant ? "Logging for" : "Select Student"}</Label>
                <div className="relative">
                    <div className="pointer-events-none absolute left-3 top-1/2 z-10 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full bg-gradient-to-br from-[#0e7d74] to-[#2dd4bf] text-xs font-bold text-white">
                        {selectedInitial}
                    </div>
                    {lockParticipant ? (
                        <div
                            className={clsx(fieldClass, "flex w-full items-center pl-12 pr-3 cursor-not-allowed bg-slate-50 text-slate-700")}
                            aria-readonly="true"
                            title="Team members can log attendance only for themselves"
                        >
                            {selectedUser?.name || "You (Self)"}
                        </div>
                    ) : (
                    <>
                    <select
                        value={formData.participantId}
                        onChange={(e) => {
                            const newId = e.target.value;
                            setFormData({ ...formData, participantId: newId });
                            if (onParticipantChange) onParticipantChange(newId);
                        }}
                        className={clsx(fieldClass, "w-full appearance-none pl-12 pr-9")}
                        required
                    >
                        {verifiedUsers.length === 0 && (
                            <option value="">No verified students found</option>
                        )}
                        {verifiedUsers.map((u) => (
                            <option key={u.id} value={u.id}>
                                {u.name}
                            </option>
                        ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    </>
                    )}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 xl:grid-cols-1">
                <div className="space-y-1.5 min-w-0">
                    <Label className={labelClass}>Date</Label>
                    <Input
                        type="date"
                        value={formData.dateOfEngagement}
                        max={mounted ? new Date().toISOString().split("T")[0] : undefined}
                        onChange={(e) =>
                            setFormData({ ...formData, dateOfEngagement: e.target.value })
                        }
                        className={clsx(fieldClass, nativePickerClass)}
                        required
                    />
                </div>
                <div className="space-y-1.5 min-w-0">
                    <Label className={labelClass}>From</Label>
                    <Input
                        type="time"
                        step={60}
                        aria-label="From"
                        value={formData.startTime}
                        onChange={(e) =>
                            setFormData({ ...formData, startTime: e.target.value })
                        }
                        className={clsx(fieldClass, nativePickerClass)}
                        required
                    />
                </div>
                <div className="space-y-1.5 min-w-0">
                    <Label className={labelClass}>To</Label>
                    <Input
                        type="time"
                        step={60}
                        aria-label="To"
                        value={formData.endTime}
                        onChange={(e) =>
                            setFormData({ ...formData, endTime: e.target.value })
                        }
                        className={clsx(fieldClass, nativePickerClass)}
                        required
                    />
                </div>
            </div>

            {sessionHours != null ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#e6f6f4] px-3 py-1 text-xs font-extrabold text-[#0e7d74]">
                    ⏱️ = {formatSessionDuration(sessionHours)} this session ({sessionHours} h)
                </span>
            ) : formData.startTime && formData.endTime ? (
                <p className="text-xs text-amber-600">End time must be after start time.</p>
            ) : null}

            {/* Organization / Location */}
            <div className="space-y-1.5">
                <Label className={labelClass}>Organization / Location Name</Label>
                <Input
                    placeholder="Enter organization or location name"
                    value={formData.organizationName}
                    onChange={(e) =>
                        setFormData({ ...formData, organizationName: e.target.value })
                    }
                    className={fieldClass}
                    required
                />
            </div>

            {/* Pin exact location — search is always visible so students don't skip the pin */}
            <div className="space-y-1.5">
                <Label className={labelClass}>Pin Exact Location</Label>
                <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
                    <LocationPicker
                        initialLocation={(() => {
                            const pin = formData.locationPin;
                            if (!pin.includes(",")) return undefined;
                            const [lat, lng] = pin.split(",").map((s) => parseFloat(s.trim()));
                            if (!Number.isFinite(lat) || !Number.isFinite(lng)) return undefined;
                            return { lat, lng };
                        })()}
                        onLocationSelect={(loc) => {
                            setPinnedAddress(loc.address || "");
                            setFormData((prev) => ({
                                ...prev,
                                organizationName: prev.organizationName.trim()
                                    ? prev.organizationName
                                    : loc.address || prev.organizationName,
                                locationPin: `${loc.lat},${loc.lng}`,
                            }));
                        }}
                    />
                </div>
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-slate-400">
                    {formData.locationPin ? (
                        <>
                            <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-500" />
                            <span>
                                {pinnedAddress || formData.organizationName || "Location pinned"}
                                {formData.locationPin ? ` · GPS ${formData.locationPin}` : ""}
                            </span>
                        </>
                    ) : (
                        <>
                            <Info className="mt-0.5 h-3 w-3 shrink-0" />
                            <span>Search the site by name, or drop a pin on the map. Optional — pin helps verify your engagement site.</span>
                        </>
                    )}
                </p>
            </div>

            {/* Activity Type */}
            <div className="space-y-1.5">
                <Label className={labelClass}>Activity Type</Label>
                <div className="flex max-w-full flex-wrap gap-2">
                    {ACTIVITY_TYPES.map((t) => (
                        <button
                            key={t}
                            type="button"
                            onClick={() => setFormData({ ...formData, activityType: t })}
                            className={clsx(
                                "rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors",
                                formData.activityType === t
                                    ? "border-[#0e7d74] bg-[#0e7d74] text-white"
                                    : "border-[#dcebee] bg-white text-[#3c5a5c] hover:border-[#0e7d74] hover:text-[#0e7d74]",
                            )}
                        >
                            {t}
                        </button>
                    ))}
                </div>
                {formData.activityType === "Other" && (
                    <Input
                        placeholder="Specify activity type"
                        value={formData.otherActivity}
                        onChange={(e) =>
                            setFormData({ ...formData, otherActivity: e.target.value })
                        }
                        className={clsx(fieldClass, "mt-2")}
                        required
                    />
                )}
            </div>

            {/* Brief Description */}
            <div className="space-y-1.5">
                <Label className={labelClass}>What did you accomplish? · max 40 words</Label>
                <textarea
                    spellCheck
                    placeholder="e.g. Tested 6 water samples and briefed 40 residents"
                    value={formData.description}
                    maxLength={ATTENDANCE_DESCRIPTION_MAX_CHARS}
                    onChange={(e) =>
                        setFormData({ ...formData, description: e.target.value })
                    }
                    className={clsx(
                        "min-h-[110px] w-full resize-none rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 shadow-sm transition-colors placeholder:text-slate-400 focus:border-indigo-300 focus:ring-2 focus:ring-indigo-100",
                    )}
                    required
                    aria-invalid={descriptionOverLimit}
                    aria-describedby={
                        descriptionOverLimit ? "attendance-description-limit" : undefined
                    }
                />
                <div className="flex items-center justify-end gap-1 text-[11px] text-slate-400">
                    <span className={overWords ? "font-medium text-red-600" : undefined}>
                        {wordCount} / {ATTENDANCE_DESCRIPTION_MAX_WORDS} words
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className={overChars ? "font-medium text-red-600" : undefined}>
                        {charCount} / {ATTENDANCE_DESCRIPTION_MAX_CHARS} characters
                    </span>
                </div>
                {descriptionLimitMessage ? (
                    <p id="attendance-description-limit" className="text-xs text-red-600">
                        {descriptionLimitMessage}
                    </p>
                ) : null}
            </div>

            {/* Supporting Evidence */}
            <div className="space-y-1.5">
                <Label className={labelClass}>Supporting Evidence</Label>
                {evidenceFiles.length ? (
                    <div className="space-y-2">
                        {evidenceFiles.map((file, i) => (
                            <div
                                key={`${file.name}-${file.size}-${file.lastModified}`}
                                className="flex items-center justify-between rounded-xl border border-[#cbe7e3] bg-[#e6f6f4] px-4 py-3"
                            >
                                <div className="flex min-w-0 items-center gap-2">
                                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0e7d74]" />
                                    <span className="truncate text-sm font-medium text-[#0f5e57]">{file.name}</span>
                                    <span className="shrink-0 text-[11px] text-[#0f5e57]/70">{evidenceSizeLabel(file.size)}</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setEvidenceFiles((list) => list.filter((_, j) => j !== i))}
                                    disabled={isSubmitting}
                                    className="shrink-0 text-[#0e7d74]/70 hover:text-[#0e7d74] disabled:opacity-40"
                                    aria-label={`Remove ${file.name}`}
                                >
                                    <X className="h-4 w-4" />
                                </button>
                            </div>
                        ))}
                        {evidenceFiles.length < ATTENDANCE_EVIDENCE_MAX_FILES && !isSubmitting ? (
                            <label className="relative flex cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#cbe7e3] bg-[#f5fbfa] px-4 py-3 text-sm font-semibold text-[#0e7d74] transition-colors hover:border-[#0e7d74] hover:bg-[#e6f6f4]/50">
                                <input
                                    type="file"
                                    multiple
                                    accept={REPORT_ATTACHMENT_ACCEPT}
                                    onChange={(e) => {
                                        pickEvidence(e.target.files);
                                        e.target.value = "";
                                    }}
                                    className="absolute inset-0 z-10 cursor-pointer opacity-0"
                                    data-testid="attendance-evidence-add-more"
                                />
                                <Upload className="h-4 w-4" />
                                Add more files ({evidenceFiles.length}/{ATTENDANCE_EVIDENCE_MAX_FILES})
                            </label>
                        ) : null}
                    </div>
                ) : (
                    <div className="relative">
                        <input
                            type="file"
                            multiple
                            accept={REPORT_ATTACHMENT_ACCEPT}
                            onChange={(e) => {
                                pickEvidence(e.target.files);
                                e.target.value = "";
                            }}
                            className="absolute inset-0 z-10 cursor-pointer opacity-0"
                            data-testid="attendance-evidence-input"
                        />
                        <div className="flex flex-col items-center gap-1.5 rounded-xl border-2 border-dashed border-[#cbe7e3] bg-[#f5fbfa] px-4 py-8 text-center transition-colors hover:border-[#0e7d74] hover:bg-[#e6f6f4]/50">
                            <Upload className="h-5 w-5 text-[#0e7d74]" />
                            <span className="text-sm font-semibold text-slate-700">
                                <span className="text-[#0e7d74]">📸 Attach photos, videos or documents</span>
                            </span>
                            <span className="text-[11px] text-slate-400">
                                Select several at once · up to {ATTENDANCE_EVIDENCE_MAX_FILES} files, 500 MB each · JPG, PNG, HEIC, video, PDF, Word
                            </span>
                        </div>
                    </div>
                )}
                {uploadProgress ? (
                    <div className="space-y-1" role="status" aria-live="polite">
                        <div className="h-2 overflow-hidden rounded-full bg-[#e6f6f4]">
                            <div
                                className="h-full rounded-full bg-[#0e7d74] transition-[width] duration-300"
                                style={{ width: `${Math.round(uploadProgress.fraction * 100)}%` }}
                            />
                        </div>
                        <p className="text-[11px] font-semibold text-[#0f5e57]">{uploadProgressLabel(uploadProgress)}</p>
                    </div>
                ) : null}
            </div>

            {/* Submit */}
            <div className="space-y-3 pt-1">
                {submitError ? (
                    <div
                        role="alert"
                        className="flex gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-800"
                    >
                        <AlertCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden />
                        <p className="min-w-0 leading-relaxed">{submitError}</p>
                    </div>
                ) : null}

                <Button
                    type="submit"
                    disabled={isSubmitting || descriptionOverLimit || effectiveLocked}
                    className={clsx(
                        "h-12 w-full rounded-[13px] text-sm font-extrabold transition-all",
                        effectiveLocked
                            ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-slate-400 shadow-none"
                            : "bg-[#0e7d74] text-white shadow-sm hover:brightness-105",
                    )}
                >
                    {isSubmitting ? (
                        <Loader2 className="mx-auto h-4 w-4 animate-spin" />
                    ) : effectiveLocked ? (
                        <span className="flex items-center justify-center gap-2">
                            <Lock className="h-4 w-4" />
                            Record locked
                        </span>
                    ) : (
                        <span className="flex items-center justify-center gap-2">
                            <CheckCircle2 className="h-4 w-4" />
                            Save attendance entry
                        </span>
                    )}
                </Button>

                {effectiveLocked && setParticipationUnlocked && allowManualUnlock ? (
                    <div className="text-center">
                        <button
                            type="button"
                            onClick={() => setParticipationUnlocked(true)}
                            className="text-xs font-medium text-indigo-600 underline hover:text-indigo-800"
                        >
                            Unlock for editing
                        </button>
                    </div>
                ) : null}
            </div>
        </form>
    );
}
