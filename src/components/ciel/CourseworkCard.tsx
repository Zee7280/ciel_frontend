"use client";

import { useState } from "react";
import type { CourseworkReminderResult } from "@/utils/courseworkReminder";
import { CheckCircle2, Sparkles, Users, ChevronDown, Star, Paperclip, ShieldAlert, AlertTriangle, Clock, Share2, Mail, MessageCircle } from "lucide-react";
import clsx from "clsx";
import { toast } from "sonner";
import { sdgData } from "@/utils/sdgData";
import RichSummaryText from "@/components/ciel/RichSummaryText";
import ReportVerificationQr from "@/components/ReportVerificationQr";
import {
    type CourseProjectEntry,
    resolveSectionSummaries,
    courseProjectStory,
    activeSectionKeys,
    SECTION_LABELS,
    stripEmoji,
    normalizeGroupMembers,
    rankMovement,
    courseworkRibbons,
} from "@/utils/courseProjectTypes";
import { courseworkStatusLabel } from "@/utils/courseworkSectionReview";
import { mailtoHref, whatsappShareHref, whatsappTargetedHref } from "@/utils/reminderLinks";
import { courseworkApprovedFiles, fileNameFromUrl } from "@/utils/courseworkFlashCard";
import { courseworkStudentNudge } from "@/utils/courseworkNudge";
import { CourseworkNudgeButtons } from "@/components/ciel/coursework/CourseworkNudgeButtons";
import CourseworkFlashCardModal, { type CourseworkFlashcardViewer } from "@/components/ciel/coursework/CourseworkFlashCardModal";

const BADGE_EMOJI: Record<string, string> = { Gold: "🥇", Silver: "🥈", Bronze: "🥉", Participant: "🎖️" };

function formatBadgeEmoji(format?: string) {
    if (!format) return "📄";
    const m = format.match(/^[^\s]+/);
    return m ? m[0] : "📄";
}

/** One flash card per submitted (or draft) coursework report — closed shows a 5-second read, "View all" expands the full story. */
export default function CourseworkCard({
    entry,
    defaultOpen = false,
    studentName,
    onFacultyReview,
    reviewing = false,
    studentReminder,
    remindDraftOwner = false,
    studentEmail,
    hideScore = true,
    onRemindFaculty,
    contactStudent,
    flashcardViewer,
}: {
    entry: CourseProjectEntry;
    defaultOpen?: boolean;
    /** Override for the ribbon's student name display (e.g. on a faculty/university deck showing someone else's card). */
    studentName?: string;
    /** Supplying this renders Approve/Reject actions in the footer — the faculty-review gate that makes a submitted entry "go live" for Merit Model ranking. */
    onFacultyReview?: (action: "approve" | "reject" | "revision") => void;
    reviewing?: boolean;
    /** "team" renders Email/WhatsApp buttons to nudge teammates on a draft; "faculty" renders the same to nudge the reviewing teacher on a submitted record. */
    studentReminder?: "team" | "faculty";
    /** Opposite direction from studentReminder: renders Email/WhatsApp buttons for a faculty viewer to nudge the student who owns this (still in-progress) draft. Requires studentEmail. */
    remindDraftOwner?: boolean;
    /** The draft owner's email — needed for remindDraftOwner (a plain CourseProjectEntry has no joined student record of its own). */
    studentEmail?: string;
    /** studentReminder="faculty" only: when supplied, "Email <teacher>" sends the reminder through CIEL PK
     * (server-side, once per 24h) and reports the outcome, instead of relying on a bare mailto: that does
     * nothing on devices without a mail client. The mailto: stays available as a secondary "open in my mail app". */
    onRemindFaculty?: () => Promise<CourseworkReminderResult>;
    /** The raw /100 quality score is faculty/university/CIEL-only by design — a student sees their
     * rank badge (and, once published, the downloadable report) but never the number itself.
     * Defaults to hidden (safe-by-default) — pass false explicitly on every faculty/university/CIEL
     * render where the score should show. */
    hideScore?: boolean;
    /** Faculty/admin viewer: renders Email / WhatsApp / Copy to reach the student about this record at
     * any stage (the message follows the record's status). WhatsApp opens the student's own chat when
     * `whatsappDigits` is known. Supersedes `remindDraftOwner` when both are given. */
    contactStudent?: { email?: string | null; whatsappDigits?: string } | null;
    /** Opt-in: renders "Open flashcard", which opens the full coursework portfolio package
     * (Flashcard · Detailed report · Evidence) worded for this viewer. Off by default. */
    flashcardViewer?: CourseworkFlashcardViewer;
}) {
    const [open, setOpen] = useState(defaultOpen);
    const [flashOpen, setFlashOpen] = useState(false);
    const [shareOpen, setShareOpen] = useState(false);
    const [remindingFaculty, setRemindingFaculty] = useState(false);

    const si = entry.studentInfo || {};
    const ai = entry.assignmentInfo || {};
    const sm = entry.sdgMapping || {};
    const re = entry.resultsInfo || {};
    const sdgEntries = sm.entries || [];
    const primaryFormat = ai.formats?.[0] ?? ai.format;
    const summaries = resolveSectionSummaries(entry);
    const story = courseProjectStory(entry);
    const isTeam = !!si.teamMode && si.teamMode !== "Individual" && si.teamMode !== "Solo";
    const groupMembers = normalizeGroupMembers(si.groupMembers).filter((m) => m.name?.trim());
    const groupSize = groupMembers.length + 1;
    const displayName = studentName || si.studentName || "Student";
    const initials = (si.teacherName || "? ?").split(" ").map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase();
    const integration = entry.reflectionInfo?.integrationLevel || entry.reflectionInfo?.sdgLinkHonesty;

    const proof = re.findings?.[0] || re.metrics?.[0]?.meaning || re.measurableImpact;
    const evidenceLabel = re.metrics?.length ? (re.metrics.some((m) => m.status === "Actual — measured") ? "Actual measured result" : re.metrics[0].status || "Result declared") : re.measured ? stripEmoji(re.measured) : re.evidenceStatus;
    const approval = entry.facultyApprovalStatus;
    const ribbons = courseworkRibbons(entry);
    const statusLabel = courseworkStatusLabel(entry, hideScore ? "student" : "other");
    const verifyPath = entry.verificationPublicSlug ? `/coursework/verify/${entry.verificationPublicSlug}` : null;
    const canShareBadge = statusLabel.tone === "approved" && !!verifyPath;

    const sectionsDone = Math.min(entry.stepCompleted ?? 0, 7);
    const completionPct = Math.round((sectionsDone / 7) * 100);
    const facultyReminder: { name: string; to: string; subject: string; body: string } | null =
        studentReminder === "faculty" && si.teacherEmail
            ? {
                  name: (si.teacherName || "there").split(" ")[0],
                  to: si.teacherEmail,
                  subject: `Reminder: "${entry.projectTitle || "my coursework"}" is awaiting your review on CIEL PK`,
                  body: `Hi ${si.teacherName || "there"},\n\nJust a friendly reminder that my coursework record "${entry.projectTitle || "coursework"}" (${entry.course || "coursework"}) has been submitted and is waiting for your approval on CIEL PK.\n\nThank you,\n${displayName}`,
              }
            : null;
    // Direct chat when the instructor's number is on the record; otherwise the generic share sheet
    // (and the button says so — "WhatsApp <name>" must not promise a chat it cannot open).
    const facultyWhatsappDigits = String(si.teacherWhatsappNumber || "").replace(/\D/g, "").replace(/^0+/, "");
    const facultyWhatsappDirect = !!facultyReminder && facultyWhatsappDigits.length >= 6;
    const facultyWhatsappHref = facultyReminder
        ? facultyWhatsappDirect
            ? whatsappTargetedHref(si.teacherWhatsappCode, si.teacherWhatsappNumber, `${facultyReminder.subject}\n\n${facultyReminder.body}`)
            : whatsappShareHref(`${facultyReminder.subject}\n\n${facultyReminder.body}`)
        : "";
    // One Email + WhatsApp pair per named teammate, each targeting that member's own number —
    // matches FYP's ThesisCard reminder pattern instead of one combined nudge to the whole team.
    const teamReminders = studentReminder === "team"
        ? groupMembers
              .filter((m) => m.email?.trim())
              .map((m) => {
                  const first = (m.name || "there").split(" ")[0];
                  const body = `Hi ${first},\n\nA quick reminder to help finish our coursework record "${entry.projectTitle || "coursework"}" on CIEL PK so we can submit it for faculty review.\n\nThanks,\n${displayName}`;
                  return {
                      name: first,
                      to: m.email as string,
                      subject: `Reminder: let's finish "${entry.projectTitle || "our coursework"}" on CIEL PK`,
                      body,
                      waHref: whatsappTargetedHref(m.whatsappCode, m.whatsappNumber, `Reminder: let's finish "${entry.projectTitle || "our coursework"}" on CIEL PK\n\n${body}`),
                  };
              })
        : [];
    const studentNudge = contactStudent ? courseworkStudentNudge(entry, displayName) : null;
    const remindOwnerReminder: { to: string; subject: string; body: string } | null =
        !contactStudent && remindDraftOwner && studentEmail
            ? {
                  to: studentEmail,
                  subject: `Reminder: continue "${entry.projectTitle || "your coursework"}" on CIEL PK`,
                  body: `Hi ${displayName},\n\nYour coursework record "${entry.projectTitle || "coursework"}" (${entry.course || "coursework"}) is ${completionPct}% complete on CIEL PK. Please continue and submit it for faculty review when it's ready.\n\nThanks,\n${si.teacherName || "Your instructor"}`,
              }
            : null;

    const shareBadge = async () => {
        if (typeof window === "undefined" || !verifyPath) return;
        const url = new URL(verifyPath, window.location.origin).href;
        const title = `${displayTitle} — CIEL coursework badge`;
        try {
            if (navigator.share) {
                await navigator.share({ title, url });
                return;
            }
        } catch {
            // user cancelled the native share sheet — fall through to clipboard
        }
        try {
            await navigator.clipboard.writeText(url);
            toast.success("Link copied");
        } catch {
            toast.error("Could not copy the link");
        }
    };
    // A brand-new, still-empty draft reads as a broken/orphaned record if labelled "Untitled" —
    // it's just not started yet. Once anything's been typed, fall back to the generic label instead.
    const displayTitle = entry.projectTitle || (entry.status === "draft" ? "New coursework report — tap to continue" : "Untitled coursework");

    return (
        <div className="overflow-hidden rounded-ciel-lg border border-[#dde8e5] bg-white shadow-[0_6px_20px_rgba(20,63,59,.06)]">
            {ribbons.length > 0 && entry.status === "submitted" && approval === "approved" ? (
                <div className="divide-y divide-[#f0e3c4] border-b border-[#ead8b8]">
                    {ribbons.map(({ level, ribbon }) => {
                        const movement = rankMovement(ribbon);
                        return (
                            <div key={level} className="bg-[#fff8ec] px-5 py-2 text-[10px] font-bold uppercase tracking-wide text-[#715a2d]">
                                {ribbon.rank === 1 ? "🥇" : ribbon.rank === 2 ? "🥈" : ribbon.rank === 3 ? "🥉" : "🏅"}{" "}
                                Ranked #{ribbon.rank} of {ribbon.of}
                                {ribbon.scope ? ` · ${ribbon.scope}` : ""}
                                {!hideScore && ribbon.total != null ? ` · ${ribbon.total}/100` : ""}
                                {ribbon.badgeLevel ? ` · ${BADGE_EMOJI[ribbon.badgeLevel]} ${ribbon.badgeLevel}` : ""}
                                {movement ? ` · ${movement.symbol} ${movement.label}` : ""}
                            </div>
                        );
                    })}
                </div>
            ) : null}
            {/* Ribbon */}
            <div className="border-b border-[#e6efed] bg-[#f7fbfa] p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-ciel-sm border border-[#d5eee8] bg-[#eef8f6] text-lg text-[#087c75]">
                            {formatBadgeEmoji(primaryFormat)}
                        </span>
                        <div className="min-w-0">
                            <p className="truncate text-base font-black text-ciel-text">{displayTitle}</p>
                            <p className="mt-0.5 truncate text-xs font-semibold uppercase tracking-wide text-ciel-text-soft">
                                {primaryFormat ? stripEmoji(primaryFormat).split(" (")[0] + " · " : ""}
                                {entry.course || "Course"} · {displayName}
                                {si.semester ? ` · ${si.semester}` : ""}
                                {si.universityName ? ` · ${si.universityName}` : ""}
                            </p>
                        </div>
                    </div>
                    {statusLabel.tone === "approved" ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> {statusLabel.label}
                        </span>
                    ) : statusLabel.tone === "rejected" ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-red-700">
                            <ShieldAlert className="h-3 w-3" /> {statusLabel.label}
                        </span>
                    ) : statusLabel.tone === "revision_requested" ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-300 bg-amber-100 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-800">
                            <AlertTriangle className="h-3 w-3" /> {statusLabel.label}
                        </span>
                    ) : statusLabel.tone === "under_review" ? (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-700">
                            <Clock className="h-3 w-3" /> {statusLabel.label}
                        </span>
                    ) : (
                        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-amber-700">
                            {statusLabel.label}
                        </span>
                    )}
                </div>

                {entry.status === "draft" && (
                    <div className="mt-3">
                        <div className="flex items-center justify-between text-[10px] font-bold text-ciel-text-mid">
                            <span>{sectionsDone} of 7 sections complete</span>
                            <span>{completionPct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e6efed]">
                            <div className="h-full rounded-full bg-[#087c75]" style={{ width: `${completionPct}%` }} />
                        </div>
                    </div>
                )}

                {sdgEntries.length > 0 && (
                    <div className="mt-4 flex min-w-0 items-center gap-1.5 overflow-x-auto">
                        <span className="shrink-0 text-[10px] font-black uppercase tracking-widest text-ciel-text-soft">SDGs</span>
                        {sdgEntries.map((en, i) => {
                            const sdg = sdgData.find((s) => s.number === en.goalNumber);
                            if (!sdg) return null;
                            const hint = [
                                `${sdg.number} ${sdg.title}`,
                                en.targets.length ? en.targets.join(", ") : "",
                            ]
                                .filter(Boolean)
                                .join(" · ");
                            return (
                                <span
                                    key={en.goalNumber}
                                    title={hint}
                                    className="inline-flex min-w-0 max-w-[9.75rem] shrink-0 items-center gap-1 whitespace-nowrap rounded-ciel-xs px-2 py-1 text-[10px] font-black text-white"
                                    style={{ backgroundColor: sdg.color }}
                                >
                                    {i === 0 ? <Star className="h-2.5 w-2.5 shrink-0 fill-current" /> : null}
                                    <span className="shrink-0">{sdg.number}</span>
                                    <span className="min-w-0 truncate">{sdg.title.toUpperCase()}</span>
                                    {en.targets.length ? (
                                        <span className="shrink-0 font-semibold opacity-90">· {en.targets.join(", ")}</span>
                                    ) : null}
                                </span>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Ten-second story */}
            <div className="p-5">
                <p className="text-sm leading-relaxed text-ciel-text">{story}</p>
                {proof ? (
                    <p className="mt-2.5 rounded-ciel-xs border border-dashed border-[#d5eee8] bg-[#f7fbfa] px-3 py-2 text-xs font-semibold text-ciel-text-mid">
                        📎 Strongest proof: {proof}
                    </p>
                ) : null}
                <div className="mt-3 flex flex-wrap gap-2">
                    {sm.origin && /student/i.test(sm.origin) ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ciel-indigo-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ciel-indigo">
                            <Sparkles className="h-3 w-3" /> Student-initiated SDG
                        </span>
                    ) : null}
                    {evidenceLabel ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ciel-amber-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ciel-amber">
                            {evidenceLabel}
                        </span>
                    ) : null}
                    {entry.isOwner === false && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ciel-indigo-soft px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-ciel-indigo">
                            <Users className="h-3 w-3" /> Team member
                        </span>
                    )}
                    {courseworkApprovedFiles(entry).map((url, i) => (
                        <a
                            key={`${url}-${i}`}
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(e) => e.stopPropagation()}
                            title={fileNameFromUrl(url, 80)}
                            className="inline-flex max-w-[12.5rem] items-center gap-1 rounded-full bg-ciel-green-soft px-2.5 py-1 text-[10px] font-bold text-ciel-green-deep hover:underline"
                        >
                            <Paperclip className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                                {i === 0 && entry.assignmentFileUrl ? "Assignment file" : fileNameFromUrl(url, 22)}
                            </span>
                        </a>
                    ))}
                    {isTeam && groupSize > 1 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef8f6] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#4b6f68]">
                            <Users className="h-3 w-3" /> {si.teamMode} of {groupSize}
                        </span>
                    )}
                    {integration ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#eef8f6] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-[#4b6f68]">
                            {stripEmoji(integration)}
                        </span>
                    ) : null}
                </div>

                {flashcardViewer ? (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            setFlashOpen(true);
                        }}
                        className="ciel-transition mt-4 flex w-full items-center justify-center gap-2 rounded-ciel-sm border border-[#092e35] bg-[#092e35] py-2.5 text-xs font-bold text-white hover:bg-[#0c625e]"
                    >
                        <span>🃏</span>
                        <span>Open flashcard — full report &amp; evidence</span>
                    </button>
                ) : null}
                {flashcardViewer && flashOpen ? (
                    // The modal is portaled, but React still bubbles its clicks up this tree — keep them from reaching clickable parents.
                    <div onClick={(e) => e.stopPropagation()}>
                        <CourseworkFlashCardModal entry={entry} viewer={flashcardViewer} studentName={displayName} onClose={() => setFlashOpen(false)} />
                    </div>
                ) : null}

                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        setOpen((o) => !o);
                    }}
                    className={clsx(
                        flashcardViewer ? "mt-2" : "mt-4",
                        "ciel-transition flex w-full items-center justify-center gap-2 rounded-ciel-sm border border-[#dde8e5] py-2.5 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]",
                    )}
                >
                    <span>📖</span>
                    <span>{open ? "Close" : "View all — summary of every section"}</span>
                    <ChevronDown className={clsx("h-3.5 w-3.5 transition-transform", open && "rotate-180")} />
                </button>

                {open && (
                    <div className="mt-4 space-y-3 border-t border-ciel-border pt-4">
                        <p className="text-[10px] font-black uppercase tracking-widest text-ciel-text-soft">Opened — the whole assignment, section by section</p>
                        {activeSectionKeys(entry).map((key) => {
                            const text = summaries[key];
                            if (!text) return null;
                            const meta = SECTION_LABELS[key];
                            return (
                                <div key={key} className="flex items-start gap-3">
                                    <span className="text-base">{meta.emoji}</span>
                                    <div className="min-w-0">
                                        <p className="text-xs font-black uppercase tracking-wide text-ciel-text-soft">{meta.label}</p>
                                        <p className="mt-0.5 text-sm leading-relaxed text-ciel-text"><RichSummaryText text={text} /></p>
                                    </div>
                                </div>
                            );
                        })}
                        {entry.addedNote ? (
                            <div className="flex items-start gap-3">
                                <span className="text-base">➕</span>
                                <div className="min-w-0">
                                    <p className="text-xs font-black uppercase tracking-wide text-ciel-text-soft">Student added</p>
                                    <p className="mt-0.5 text-sm leading-relaxed text-ciel-text">{entry.addedNote}</p>
                                </div>
                            </div>
                        ) : null}
                        {groupMembers.length > 0 && (
                            <div className="flex items-start gap-3">
                                <span className="text-base">👥</span>
                                <div className="min-w-0">
                                    <p className="text-xs font-black uppercase tracking-wide text-ciel-text-soft">Team members</p>
                                    <ul className="mt-1 space-y-1">
                                        {groupMembers.map((m, i) => (
                                            <li key={i} className="text-sm leading-relaxed text-ciel-text">
                                                {m.name}
                                                {m.email ? (
                                                    m.inviteStatus === "accepted" ? (
                                                        <span className="ml-1.5 text-xs font-bold text-ciel-green-deep">✅ Confirmed</span>
                                                    ) : (
                                                        <span className="ml-1.5 text-xs font-bold text-ciel-gold-deep">✉️ Invited</span>
                                                    )
                                                ) : null}
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Footer */}
            <div className="flex flex-col gap-3 border-t border-[#e6efed] bg-[#f7fbfa] px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#d5eee8] bg-[#eef8f6] text-[10px] font-black text-[#087c75]">
                        {initials || "?"}
                    </span>
                    <p className="min-w-0 flex-1 text-xs leading-relaxed text-ciel-text-mid">
                        {statusLabel.tone === "approved" ? (
                            <>Approved by <b className="text-ciel-text">{si.teacherName || "supervisor"}</b>{si.teacherEmail ? ` · ${si.teacherEmail}` : ""} — live in Merit Model rankings</>
                        ) : statusLabel.tone === "rejected" ? (
                            <>Rejected by <b className="text-ciel-text">{si.teacherName || "supervisor"}</b>{entry.facultyApprovalNote ? `: "${entry.facultyApprovalNote}"` : ""}</>
                        ) : statusLabel.tone === "revision_requested" ? (
                            <>Revision requested by <b className="text-ciel-text">{si.teacherName || "supervisor"}</b>{entry.facultyApprovalNote ? `: "${entry.facultyApprovalNote}"` : ""}</>
                        ) : statusLabel.tone === "under_review" ? (
                            <>Awaiting approval by <b className="text-ciel-text">{si.teacherName || "supervisor"}</b>{si.teacherEmail ? ` · ${si.teacherEmail}` : ""} — not yet ranked</>
                        ) : (
                            <>Draft — not yet submitted to <b className="text-ciel-text">{si.teacherName || "supervisor"}</b></>
                        )}
                        <br />
                        Live on: 🧑‍🎓 student portfolio · 🧑‍🏫 faculty deck
                    </p>
                </div>
                {(facultyReminder || remindOwnerReminder || studentNudge || canShareBadge || (onFacultyReview && entry.status === "submitted" && approval !== "approved")) && (
                    <div className="flex flex-wrap gap-2">
                        {studentNudge ? (
                            <CourseworkNudgeButtons
                                label={null}
                                variant="card"
                                email={contactStudent?.email}
                                whatsappDigits={contactStudent?.whatsappDigits}
                                subject={studentNudge.subject}
                                body={studentNudge.body}
                            />
                        ) : null}
                        {facultyReminder ? (
                            <>
                                {onRemindFaculty ? (
                                    <button
                                        type="button"
                                        disabled={remindingFaculty}
                                        title={`CIEL PK emails a reminder to ${facultyReminder.to}`}
                                        onClick={async (e) => {
                                            e.stopPropagation();
                                            if (remindingFaculty) return;
                                            setRemindingFaculty(true);
                                            try {
                                                const result = await onRemindFaculty();
                                                if (result.ok) toast.success(`Reminder emailed to ${result.to}`);
                                                else toast.error(result.message);
                                            } finally {
                                                setRemindingFaculty(false);
                                            }
                                        }}
                                        className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa] disabled:opacity-60"
                                    >
                                        <Mail className="h-3.5 w-3.5" /> {remindingFaculty ? "Sending…" : `Email ${facultyReminder.name}`}
                                    </button>
                                ) : null}
                                <a
                                    href={mailtoHref(facultyReminder.to, facultyReminder.subject, facultyReminder.body)}
                                    onClick={(e) => e.stopPropagation()}
                                    title={onRemindFaculty ? "Open a prefilled email in your own mail app instead" : `Email ${facultyReminder.to}`}
                                    className={clsx(
                                        "ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]",
                                        onRemindFaculty && "border-dashed",
                                    )}
                                >
                                    <Mail className="h-3.5 w-3.5" /> {onRemindFaculty ? "Open in my mail app" : `Email ${facultyReminder.name}`}
                                </a>
                                <a
                                    href={facultyWhatsappHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    title={
                                        facultyWhatsappDirect
                                            ? `Opens a WhatsApp chat with ${facultyReminder.name}`
                                            : "No instructor WhatsApp number saved — this opens WhatsApp so you can pick the contact. Add the number in Step 1 for a direct chat."
                                    }
                                    className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" /> {facultyWhatsappDirect ? `WhatsApp ${facultyReminder.name}` : "Share on WhatsApp"}
                                </a>
                            </>
                        ) : null}
                        {remindOwnerReminder ? (
                            <>
                                <a
                                    href={mailtoHref(remindOwnerReminder.to, remindOwnerReminder.subject, remindOwnerReminder.body)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                                >
                                    <Mail className="h-3.5 w-3.5" /> Email
                                </a>
                                <a
                                    href={whatsappShareHref(`${remindOwnerReminder.subject}\n\n${remindOwnerReminder.body}`)}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp
                                </a>
                            </>
                        ) : null}
                        {canShareBadge ? (
                            <button
                                type="button"
                                onClick={() => setShareOpen((o) => !o)}
                                className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                            >
                                <Share2 className="h-3.5 w-3.5" /> Share badge
                            </button>
                        ) : null}
                        {onFacultyReview && entry.status === "submitted" && approval !== "approved" ? (
                            <>
                                <button
                                    type="button"
                                    onClick={() => onFacultyReview("reject")}
                                    disabled={reviewing}
                                    className="ciel-transition rounded-ciel-xs border border-red-200 bg-white px-3 py-2 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                                >
                                    Reject
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onFacultyReview("revision")}
                                    disabled={reviewing}
                                    className="ciel-transition rounded-ciel-xs border border-amber-300 bg-white px-3 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                                >
                                    Request revision
                                </button>
                                <button
                                    type="button"
                                    onClick={() => onFacultyReview("approve")}
                                    disabled={reviewing}
                                    className="ciel-transition rounded-ciel-xs border border-[#087c75] bg-[#087c75] px-3 py-2 text-xs font-bold text-white hover:bg-[#0e4d4e] disabled:opacity-50"
                                >
                                    ✓ Approve — make live
                                </button>
                            </>
                        ) : null}
                    </div>
                )}
            </div>

            {teamReminders.length > 0 && (
                <div className="space-y-2 border-t border-[#e6efed] bg-[#f7fbfa] px-5 py-3.5">
                    <span className="text-[10px] font-black uppercase tracking-widest text-ciel-text-soft">Remind your team — each button names its recipient</span>
                    <div className="flex flex-wrap gap-2">
                        {teamReminders.map((r) => (
                            <div key={r.to} className="flex flex-wrap gap-2">
                                <a
                                    href={mailtoHref(r.to, r.subject, r.body)}
                                    onClick={(e) => e.stopPropagation()}
                                    className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                                >
                                    <Mail className="h-3.5 w-3.5" /> Email {r.name}
                                </a>
                                <a
                                    href={r.waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="ciel-transition flex items-center gap-1.5 rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                                >
                                    <MessageCircle className="h-3.5 w-3.5" /> WhatsApp {r.name}
                                </a>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {canShareBadge && shareOpen && (
                <div className="flex flex-col items-center gap-3 border-t border-ciel-border bg-white px-5 py-4">
                    <ReportVerificationQr impactVerifyUrl={verifyPath} caption="Scan to verify on CIEL" />
                    <button
                        type="button"
                        onClick={() => void shareBadge()}
                        className="ciel-transition rounded-ciel-xs border border-[#d7e4e1] bg-white px-3 py-2 text-xs font-bold text-[#174b43] hover:border-[#087c75]/40 hover:bg-[#f7fbfa]"
                    >
                        🔗 Copy / share link
                    </button>
                </div>
            )}
        </div>
    );
}
