"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { fetchStudentReportsList, peekStudentReportsList } from "@/utils/student-community-cache";
import type { ActiveProject } from "@/app/dashboard/student/types";
import { CommunityCrumb, HubBackButton } from "@/components/ciel/community-service/CommunityServiceHubChrome";
import { type CommunityAwardBadge, type CommunityServiceLevel } from "@/utils/communityAwardModel";
import { resolveCiiLevelBadge } from "@/utils/ciiLevelBadge";
import { isCommunityReportOnLiveDeck, isCommunityReportRejected } from "@/utils/reviewQueue";
import { readStoredCurrentUser } from "@/utils/currentUser";
import { sdgData } from "@/utils/sdgData";
import { studentImpactPackageHref } from "@/utils/studentImpactPackageHref";
import { CII_L6_PENDING_LABEL, isCiiL6Pending, pickCiiV45DisplayBadgeName, pickCiiV45DisplayScore } from "@/utils/reportCiiSnapshot";
import { displayOrganizationName } from "@/utils/displayOrganizationName";
import { QuickImpactViewer } from "@/components/ciel/community-service/quick-work/QuickImpactFlashcard";
import { MY_CONTRIBUTIONS_API, type MyContributionItem } from "@/components/ciel/MyResourceContributions";
import { ResourceCardModal } from "@/components/ciel/community-service/ResourceImpactCard";
import { reportCommunitySupported } from "@/utils/resourceImpactCard";
import {
    ImpactFiltersModal,
    ImpactMetrics,
    ImpactNotificationsModal,
    ImpactRecordCard,
    ImpactTabs,
    PendingContributionsModal,
    fieldClass,
    ghostBtn,
    labelClass,
    primaryActionClass,
    type PendingContribution,
} from "@/components/ciel/community-service/StudentImpactWallParts";
import { authenticatedFetch } from "@/utils/api";
import { quickWorkApi } from "@/utils/quickWorkApi";
import { quickImpactPublishedForViewer, type QuickWorkLog } from "@/utils/quickWorkRules";
import SdgContributionPanel from "@/components/ciel/sdg/SdgContributionPanel";
import { sdgContribution } from "@/utils/sdgContribution";
import { flashcardPeopleRows } from "@/utils/flashcardPeople";
import {
    EMPTY_IMPACT_FILTERS,
    IMPACT_KIND_SHORT,
    IMPACT_WALL_TABS,
    activeAdvancedCount,
    filterImpactRecords,
    impactAdvancedOptions,
    impactCategoryOptions,
    impactTabCounts,
    impactWallCsv,
    impactWallMetrics,
    impactYears,
    inImpactTab,
    qciImpactRecord,
    reportTeamNames,
    resourceImpactRecord,
    studentResourceCardData,
    teamResourceRecords,
    sciImpactRecord,
    sortImpactRecords,
    unseenImpactKeys,
    type ImpactWallFilters,
    type ImpactWallRecord,
    type ImpactWallSort,
    type ImpactWallTab,
} from "@/utils/studentImpactWall";

const HUB = "/dashboard/student/paths/community-service";

type WallRow = {
    id: string;
    /** Flashcard people: the report's student and instructor, each with a department. */
    student_name?: string | null;
    student_department?: string | null;
    student_programme?: string | null;
    instructor_name?: string | null;
    faculty_name?: string | null;
    instructor_department?: string | null;
    project_id?: string | null;
    opportunity_id?: string | null;
    project_title?: string;
    organization_name?: string;
    university?: string;
    faculty_status?: string;
    partner_status?: string;
    /** Backend's isReportPartnerStepSatisfied result — true for both an explicit partner
     * approval AND opportunities that never required one ('not_applicable'/'not_required'). */
    partner_verified?: boolean;
    status?: string;
    awardBadges?: CommunityAwardBadge[];
    awardBadgeHistory?: CommunityAwardBadge[];
    cii_score?: number | null;
    level?: CommunityServiceLevel;
    section1?: { metrics?: { total_verified_hours?: number } };
    section4?: { project_summary?: { distinct_total_beneficiaries?: number | null } };
    section9?: {
        competency_scores?: { cognitive?: number; practical?: number; social?: number; transformative?: number } | null;
    };
    required_hours?: number | null;
    sdgs?: unknown;
    /** Report + opportunity SDGs (newer API). */
    sdg_goals?: number[];
    public_id?: string | null;
    student_id?: string | null;
    admin_approved_at?: string | null;
    story?: string;
    executive_summary?: string;
    hours?: number;
    created_at?: string;
    impact_verify_url?: string | null;
    actions?: {
        certificate_url?: string | null;
        pdf_url?: string | null;
        report_url?: string | null;
        v17_url?: string | null;
        evidence_url?: string | null;
    };
    // Phase 3: CII v4.5 AI Analysis data for two-column display — this is the student's own
    // listing, so the backend redacts it (null until an Admin has locked it; no pre-lock
    // "provisional" release in v4.5, and no evidence/redFlags/facultyNote in the redacted shape).
    ciiV45?: {
        finalCII?: number;
        diagnosticCII?: number;
        baseCII?: number;
        knownBasePoints?: number;
        finalBadge?: { level: number; name: string } | null;
        recommendedBadge?: { level: number; name: string } | null;
        sectionScores?: Array<{
            dimension: string;
            name: string;
            score: number | null;
            maximumPoints: number;
        }>;
        extraMileUplift?: { total?: number | null };
        integrityPenalty?: { points?: number };
        strengths?: string[];
        developmentPriorities?: string[];
        /** v4.5 studentFeedback is always a plain string (v2's structured object is gone). */
        studentFeedback?: string;
    } | null;
    ciiV45Lock?: {
        locked?: boolean;
        lockedAt?: string;
        aiRecommendedScore?: number;
        adminApprovedScore?: number;
        scoreWasModerated?: boolean;
        scoreModerationReason?: string;
    } | null;
    // Phase 4: Independent AI analyses from My Impact Wall
    independentAiAnalyses?: Array<{
        id: string;
        runAt: string;
        runByUserId: string;
        runByRole: "faculty" | "university" | "ciel_admin";
        runByName?: string;
        score: number;
        level?: { level: number; name: string; quality: string };
        feedback?: {
            opening_praise?: string;
            why_score_is_high_or_low?: string;
            encouragement?: string;
            five_specific_actions?: string[];
        };
        note?: string;
    }> | null;
};

function WallAction({
    href,
    label,
    solid,
    external,
}: {
    href: string | null;
    label: string;
    solid?: boolean;
    external?: boolean;
}) {
    const cls = solid
        ? "rounded-[9px] bg-[#174b43] px-2.5 py-1.5 text-[9px] font-black text-white"
        : "rounded-[9px] bg-[#f0f4f5] px-2.5 py-1.5 text-[9px] font-black text-[#34505b]";
    if (!href) {
        return (
            <button type="button" onClick={() => toast.message(`${label} is not available yet`)} className={cls}>
                {label}
            </button>
        );
    }
    if (external) {
        return (
            <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>
                {label}
            </a>
        );
    }
    return (
        <Link href={href} className={cls}>
            {label}
        </Link>
    );
}

type FlashState = {
    title: string;
    subtitle: string;
    stats: [string, string][];
    summary: string;
    impact: string;
    verify: string;
    pdf?: string | null;
    evidence?: string | null;
    certificate?: string | null;
    qr?: string | null;
    // Phase 3: AI Analysis data for two-column display. v4.5's redacted student-facing shape has
    // no per-file evidence, red flags, moderation reason text or faculty note — those only exist
    // in the full admin record — so this is deliberately thinner than the old v2 shape.
    aiAnalysis?: {
        aiScore: number | null;
        facultyScore: number | null;
        scoreWasAdjusted: boolean;
        levelName: string;
        sections: Array<{
            dimension: string;
            name: string;
            score: number | null;
            maximumPoints: number;
        }>;
        upliftTotal: number;
        integrityPenalty: number;
        feedback?: string;
        strengths: string[];
        developmentPriorities: string[];
        lockedAt?: string;
    } | null;
    // Verified impact flashcard: badge, checklist, metrics, path and skills built from the
    // admin-locked CII v4.5 record above — only present when aiAnalysis is present.
    flashcard?: {
        badgeSrc: string;
        badgeAlt: string;
        badgeTitle: string;
        checklist: Array<{ label: string; ok: boolean }>;
        metrics: Array<{ label: string; value: string }>;
        oneLiner?: string;
        path: Array<{ label: string; text: string }>;
        quality: { strongest: string[]; limitations: string[]; nextStep?: string };
        skills: Array<{ label: string; value: number }>;
    } | null;
    // Phase 4: Independent AI analyses (do not overwrite faculty-approved)
    independentAnalyses?: Array<{
        id: string;
        runAt: string;
        runByName?: string;
        runByRole: string;
        score: number;
        levelName?: string;
        note?: string;
    }>;
    reportId?: string;
    projectId?: string | null;
};

function yearOf(iso?: string): string {
    if (!iso) return "";
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "" : String(d.getFullYear());
}

function sdgNumbers(raw: unknown): number[] {
    if (!Array.isArray(raw)) return [];
    const out: number[] = [];
    for (const item of raw) {
        if (typeof item === "number" && Number.isFinite(item)) out.push(item);
        else if (typeof item === "string") {
            const n = parseInt(item.replace(/\D/g, ""), 10);
            if (Number.isFinite(n)) out.push(n);
        } else if (item && typeof item === "object") {
            // Section 3 rows carry `goal_number`; older payloads `goalNumber` / `sdg_id`.
            const o = item as { goalNumber?: unknown; goal_number?: unknown; sdg_id?: unknown };
            const n = parseInt(String(o.goal_number ?? o.goalNumber ?? o.sdg_id ?? "").replace(/\D/g, ""), 10);
            if (Number.isFinite(n)) out.push(n);
        }
    }
    return [...new Set(out)].filter((n) => n >= 1 && n <= 17);
}

/**
 * Every SDG on a report's flashcard, in order: the goals locked in when the opportunity was created
 * (`sdg_goals` from the API starts with them), then the team's added goals. Older responses
 * without `sdg_goals` fall back to the report's own Section 3 goals (`sdgs`).
 */
function reportSdgGoals(r: { sdg_goals?: unknown; sdgs?: unknown }): number[] {
    const goals = sdgNumbers(r.sdg_goals);
    return goals.length ? goals : sdgNumbers(r.sdgs);
}

function wallCiiScore(r: WallRow): number | null {
    return pickCiiV45DisplayScore(r.ciiV45, r.ciiV45Lock) ?? (typeof r.cii_score === "number" ? r.cii_score : null);
}

function wallBadgeName(r: WallRow, score: number | null): string {
    // R3: a locked 90+ CII with L6 pending has no awarded badge; never derive "Transformative" from the score.
    if (isCiiL6Pending(r.ciiV45, r.ciiV45Lock)) return CII_L6_PENDING_LABEL;
    return (
        pickCiiV45DisplayBadgeName(r.ciiV45, r.ciiV45Lock) ||
        r.ciiV45?.finalBadge?.name ||
        (score != null ? resolveCiiLevelBadge(score).title : "") ||
        r.level ||
        "Verified"
    );
}


/** "Student" and "Instructor" rows (name · department) for a report flashcard. */
function flashPeopleStats(r: WallRow): [string, string][] {
    return flashcardPeopleRows({
        studentName: r.student_name,
        studentDepartment: r.student_department || r.student_programme,
        instructorName: r.instructor_name || r.faculty_name,
        instructorDepartment: r.instructor_department,
    }).map((p) => [p.label, `${p.name} · ${p.department}`]);
}

function sdgLine(nums: number[]): string {
    if (!nums.length) return "No SDG mapping recorded.";
    return nums
        .map((n) => {
            const sdg = sdgData.find((s) => s.number === n);
            return sdg ? `SDG ${sdg.number} — ${sdg.title}` : `SDG ${n}`;
        })
        .join(" • ");
}

function studentName(): string {
    const user = readStoredCurrentUser();
    return typeof user?.name === "string" && user.name.trim() ? user.name.trim() : "Student";
}

type CompetencyScores = NonNullable<NonNullable<WallRow["section9"]>["competency_scores"]>;

/** Self-rated reflection competencies (Section 9 of the report) — the closest real equivalent
 * to a "skill capability" chart; not fabricated scores, just relabeled from CIEL's own framework. */
function competencySkills(scores: CompetencyScores | null | undefined): Array<{ label: string; value: number }> {
    if (!scores) return [];
    const items: Array<[string, number | undefined]> = [
        ["Cognitive", scores.cognitive],
        ["Practical", scores.practical],
        ["Social & Civic", scores.social],
        ["Transformative", scores.transformative],
    ];
    return items
        .filter((pair): pair is [string, number] => typeof pair[1] === "number" && pair[1] > 0)
        .map(([label, value]) => ({ label, value }));
}

/** Builds the richer "verified impact flashcard" visuals (badge, checklist, metric rail, path,
 * quality judgement, skills) entirely from the admin-locked CII v4.5 record — no new/fabricated
 * data, just a presentational layer on top of what CommunityCiiAnalyser already approved.
 * The redacted student-facing `ciiV45` carries no per-file evidence, red flags or faculty note
 * (those only exist in the full admin shape), so the checklist/metrics/path below lean on what
 * the redacted payload actually has: section scores, uplift total, integrity points, the overall
 * `strengths`/`developmentPriorities` and `studentFeedback` string. */
function buildFlashcardExtras(
    r: WallRow,
    cii: NonNullable<WallRow["ciiV45"]>,
    hours: number,
    facultyScore: number | null,
): NonNullable<FlashState["flashcard"]> {
    const l6Pending = isCiiL6Pending(cii, r.ciiV45Lock);
    const badge = resolveCiiLevelBadge(facultyScore ?? cii.finalCII ?? 0);
    const reach = r.section4?.project_summary?.distinct_total_beneficiaries;
    const sdgCount = reportSdgGoals(r).length;

    const checklist = [
        { label: "Faculty approved", ok: r.faculty_status === "approved" },
        { label: "Partner verified", ok: r.partner_verified ?? r.partner_status === "approved" },
        { label: "Hours compliant", ok: r.required_hours ? hours >= r.required_hours : hours > 0 },
        { label: "CIEL PK verified", ok: true },
        { label: "Privacy protected", ok: true },
    ];

    const metrics: Array<{ label: string; value: string }> = [
        { label: "Verified hours", value: hours ? `${Math.round(hours)}h` : "—" },
    ];
    if (r.required_hours) metrics.push({ label: "Required minimum", value: `${Math.round(r.required_hours)}h` });
    if (typeof reach === "number" && reach > 0) metrics.push({ label: "People reached", value: String(reach) });
    if (sdgCount) metrics.push({ label: "SDGs linked", value: String(sdgCount) });

    const path = [
        { label: "Need", text: "Community need documented in the baseline." },
        { label: "Student Action & Result", text: "Verified activities and outputs delivered in the field." },
        { label: "Continuity", text: "Handover and continuation reviewed by faculty." },
    ];

    // v4.5's redacted sectionScores carry no per-section narrative (no `good`/`limit`); the
    // overall strengths/developmentPriorities are the closest real equivalent.
    const strongest = (cii.strengths || []).slice(0, 3);
    const limitations = (cii.developmentPriorities || []).slice(0, 3);
    const nextStep = (cii.developmentPriorities || [])[0];

    return {
        badgeSrc: l6Pending ? "" : badge.src,
        badgeAlt: l6Pending ? "" : badge.alt,
        badgeTitle: l6Pending ? CII_L6_PENDING_LABEL : badge.title,
        checklist,
        metrics,
        oneLiner: cii.studentFeedback || r.story,
        path,
        quality: { strongest, limitations, nextStep },
        skills: competencySkills(r.section9?.competency_scores),
    };
}

/**
 * Phase 3: Two-Column Modal — Flash Card | AI Analysis & Score
 * 
 * When student opens the record, they see the same two-column presentation
 * that faculty used for review. Student can view but cannot edit.
 */
function CommunityFlashModal({ flash, onClose }: { flash: FlashState; onClose: () => void }) {
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        window.addEventListener("keydown", onKey);
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener("keydown", onKey);
        };
    }, [onClose]);

    const ai = flash.aiAnalysis;
    const hasTwoColumns = Boolean(ai);
    const fc = flash.flashcard;

    return (
        <div
            className="fixed inset-0 z-[999] flex items-center justify-center overflow-auto bg-[rgba(7,28,35,.58)] p-4 sm:p-6"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
            role="presentation"
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="cs-flash-title"
                className={`max-h-[95vh] overflow-auto rounded-[26px] bg-white shadow-[0_28px_70px_rgba(0,0,0,.24)] ${
                    hasTwoColumns ? "w-[min(1100px,96vw)]" : "w-[min(760px,96vw)]"
                }`}
            >
                {/* Header */}
                <div className="relative bg-[linear-gradient(125deg,#0e4d4e,#117669)] px-[26px] py-6 text-white">
                    <button
                        type="button"
                        onClick={onClose}
                        className="absolute right-3.5 top-3.5 grid h-[34px] w-[34px] place-items-center rounded-full border-0 bg-white/16 text-[17px] font-black text-white"
                        aria-label="Close"
                    >
                        ×
                    </button>
                    <span className="inline-block rounded-[14px] border border-white/18 bg-white/14 px-2 py-1.5 text-[9px] font-black">
                        VERIFIED COMMUNITY SERVICE RECORD
                    </span>
                    <h3 id="cs-flash-title" className="mb-1.5 mt-1.5 text-2xl font-semibold">
                        {flash.title}
                    </h3>
                    <p className="m-0 text-xs text-[#d8efea]">{flash.subtitle}</p>
                </div>

                {/* Body: Two-column layout when AI analysis exists */}
                <div className={`grid gap-5 p-5 sm:p-[26px] ${hasTwoColumns ? "lg:grid-cols-2" : ""}`}>
                    {/* LEFT COLUMN: Flash Card */}
                    <div className="min-w-0">
                        <h4 className="mb-3 text-[10px] font-black uppercase tracking-[0.1em] text-[#70808a]">
                            Flash Card
                        </h4>
                        <div className="rounded-[16px] border border-[#dde5ea] bg-[#fbfcfe] p-4">
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                {flash.stats.map(([label, value]) => (
                                    <div key={label} className="rounded-[11px] border border-[#dde5ea] bg-white p-2.5">
                                        <span className="text-[8px] font-black uppercase text-[#70808a]">{label}</span>
                                        <strong className="mt-1 block text-base text-[#16313d]">{value}</strong>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 border-t border-[#dde5ea] pt-4">
                                <h5 className="m-0 mb-1.5 text-[12px] font-semibold text-[#16313d]">Project Snapshot</h5>
                                <p className="m-0 text-[11px] leading-[1.55] text-[#70808a]">{flash.summary}</p>
                            </div>
                            <div className="mt-3 border-t border-[#dde5ea] pt-3">
                                <h5 className="m-0 mb-1.5 text-[12px] font-semibold text-[#16313d]">Impact &amp; SDG Linkage</h5>
                                <p className="m-0 text-[11px] leading-[1.55] text-[#70808a]">{flash.impact}</p>
                            </div>
                            <div className="mt-3 border-t border-[#dde5ea] pt-3">
                                <h5 className="m-0 mb-1.5 text-[12px] font-semibold text-[#16313d]">Verification Status</h5>
                                <p className="m-0 text-[11px] leading-[1.55] text-[#70808a]">{flash.verify}</p>
                                <div className="mt-2 flex flex-wrap gap-1.5">
                                    <span className="rounded-lg bg-[#e8f5ef] px-2 py-1 text-[8px] font-black text-[#1d765d]">✓ Faculty Approved</span>
                                    <span className="rounded-lg bg-[#e8f5ef] px-2 py-1 text-[8px] font-black text-[#1d765d]">✓ CIEL PK Verified</span>
                                </div>
                            </div>
                            <div className="mt-3 flex flex-wrap gap-1.5 border-t border-[#dde5ea] pt-3">
                                <WallAction href={studentImpactPackageHref(flash.projectId, "print") || flash.pdf || null} label="PDF Report" />
                                <WallAction href={studentImpactPackageHref(flash.projectId, "certificate") || flash.certificate || null} label="Certificate" />
                                <WallAction href={studentImpactPackageHref(flash.projectId, "package") || null} label="View package" />
                            </div>
                        </div>
                    </div>

                    {/* RIGHT COLUMN: AI Analysis & Score (only if available) */}
                    {ai && (
                        <div className="min-w-0">
                            <h4 className="mb-3 text-[10px] font-black uppercase tracking-[0.1em] text-[#70808a]">
                                AI Analysis &amp; Score
                            </h4>
                            <div className="rounded-[16px] border border-[#e0daf0] bg-[#faf9ff] p-4">
                                {/* Score Display */}
                                <div className="flex items-center gap-4">
                                    <div className="grid h-[72px] w-[72px] place-items-center rounded-full bg-[linear-gradient(135deg,#6d28d9,#a78bfa)]">
                                        <span className="text-[22px] font-black text-white">
                                            {Math.round(ai.facultyScore ?? ai.aiScore ?? 0)}
                                        </span>
                                    </div>
                                    <div>
                                        <span className="inline-block rounded-full bg-[#f1ebfd] px-2.5 py-1 text-[9px] font-black text-[#6d28d9]">
                                            VERIFIED
                                        </span>
                                        <div className="mt-1 text-[14px] font-bold text-[#16313d]">{ai.levelName}</div>
                                        {ai.scoreWasAdjusted && (
                                            <div className="mt-1 text-[10px] text-[#8b600a]">
                                                AI {Math.round(ai.aiScore ?? 0)} → Faculty {Math.round(ai.facultyScore ?? 0)}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Uplift & Penalty */}
                                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-[#e0daf0] pt-3">
                                    <div className="rounded-lg bg-[#e9f8f0] p-2 text-center">
                                        <span className="text-[8px] font-black text-[#16865a]">EXTRA-MILE UPLIFT</span>
                                        <div className="text-[12px] font-bold text-[#16865a]">+{ai.upliftTotal.toFixed(1)}</div>
                                    </div>
                                    <div className="rounded-lg bg-[#fff3dc] p-2 text-center">
                                        <span className="text-[8px] font-black text-[#8b600a]">PENALTY</span>
                                        <div className="text-[12px] font-bold text-[#8b600a]">-{ai.integrityPenalty}</div>
                                    </div>
                                </div>

                                {/* Feedback */}
                                {ai.feedback && (
                                    <div className="mt-3 border-t border-[#e0daf0] pt-3">
                                        <span className="text-[9px] font-black text-[#8b82a6]">FEEDBACK</span>
                                        <p className="mt-1.5 text-[10px] leading-relaxed text-[#5d5775]">
                                            {ai.feedback}
                                        </p>
                                        {ai.developmentPriorities.length > 0 && (
                                            <div className="mt-2">
                                                <span className="text-[8px] font-black text-[#8b82a6]">IMPROVEMENT ACTIONS</span>
                                                <ul className="mt-1 list-inside list-disc space-y-0.5 text-[10px] text-[#5d5775]">
                                                    {ai.developmentPriorities.slice(0, 3).map((action, i) => (
                                                        <li key={i}>{action}</li>
                                                    ))}
                                                </ul>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {/* Lock Info */}
                                {ai.lockedAt && (
                                    <div className="mt-3 border-t border-[#e0daf0] pt-2 text-center text-[9px] text-[#8b82a6]">
                                        🔒 Record locked {new Date(ai.lockedAt).toLocaleDateString()}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Verified Impact Flashcard: badge, checklist, metric rail, path,
                    quality judgement and skills — all built from the same admin-locked CII v4.5
                    record shown in the AI Analysis column above. */}
                {fc && ai && (
                    <div className="border-t border-[#dde5ea] px-5 py-5 sm:px-[26px]">
                        <div className="flex flex-col items-center gap-3 rounded-[18px] bg-[linear-gradient(125deg,#052c37,#0b4850,#0d7c72)] p-5 text-center text-white sm:flex-row sm:text-left">
                            {fc.badgeSrc ? (
                                <img src={fc.badgeSrc} alt={fc.badgeAlt} className="h-20 w-20 rounded-full bg-white object-contain shadow-[0_10px_24px_rgba(0,0,0,.2)]" />
                            ) : null}
                            <div>
                                <span className="text-[9px] font-black uppercase tracking-[0.14em] text-[#b8f2e8]">Verified Impact Badge</span>
                                <div className="mt-1 text-lg font-semibold">{fc.badgeTitle}</div>
                                {fc.oneLiner && <p className="mt-1.5 max-w-xl text-[11px] italic leading-relaxed text-[#d8f1ee]">“{fc.oneLiner}”</p>}
                            </div>
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                            {fc.checklist.map((c) => (
                                <div
                                    key={c.label}
                                    className={`rounded-[11px] border px-2.5 py-2 text-center text-[9px] font-black ${c.ok ? "border-[#cce9df] bg-[#eaf8f4] text-[#1a6c5d]" : "border-[#e5dccb] bg-[#faf6ec] text-[#8a6414]"}`}
                                >
                                    {c.ok ? "✓" : "•"} {c.label}
                                </div>
                            ))}
                        </div>

                        <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                            {fc.metrics.map((m) => (
                                <div key={m.label} className="rounded-[11px] border border-[#dde5ea] bg-[#fbfcfe] p-2.5 text-center">
                                    <strong className="block text-base text-[#16313d]">{m.value}</strong>
                                    <span className="mt-0.5 block text-[7.8px] font-black uppercase tracking-wide text-[#70808a]">{m.label}</span>
                                </div>
                            ))}
                        </div>

                        <h4 className="mb-2 mt-5 text-[10px] font-black uppercase tracking-[0.1em] text-[#70808a]">Need → Action → Continuity</h4>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            {fc.path.map((p, i) => (
                                <div key={p.label} className="relative rounded-[14px] border border-[#dde5ea] bg-[#fbfdfd] p-3">
                                    <span className="mb-1.5 inline-grid h-5 w-5 place-items-center rounded-[7px] bg-[#082f3a] text-[9px] font-black text-white">{i + 1}</span>
                                    <b className="block text-[9px] font-black uppercase tracking-wide text-[#16313d]">{p.label}</b>
                                    <p className="mt-1 text-[10px] leading-relaxed text-[#5f737b]">{p.text}</p>
                                </div>
                            ))}
                        </div>


                        {(fc.quality.strongest.length > 0 || fc.quality.limitations.length > 0 || fc.quality.nextStep) && (
                            <div className="mt-5 grid grid-cols-1 gap-2 sm:grid-cols-3">
                                {fc.quality.strongest.length > 0 && (
                                    <div className="rounded-[15px] border border-[#cce9df] bg-[#eaf8f4] p-3">
                                        <b className="text-[10px] text-[#16694f]">✓ Strongest signals</b>
                                        <ul className="mt-1.5 list-inside list-disc space-y-1 text-[9px] leading-relaxed text-[#2d6654]">
                                            {fc.quality.strongest.map((g, i) => <li key={i}>{g}</li>)}
                                        </ul>
                                    </div>
                                )}
                                {fc.quality.nextStep && (
                                    <div className="rounded-[15px] border border-[#efdfb6] bg-[#fff9e9] p-3">
                                        <b className="text-[10px] text-[#875f16]">⚠ Critical next step</b>
                                        <p className="mt-1.5 text-[9px] leading-relaxed text-[#6b5b3f]">{fc.quality.nextStep}</p>
                                    </div>
                                )}
                                {fc.quality.limitations.length > 0 && (
                                    <div className="rounded-[15px] border border-[#e0daf0] bg-[#f5f1fb] p-3">
                                        <b className="text-[10px] text-[#5b3f8f]">◌ Limitations</b>
                                        <ul className="mt-1.5 list-inside list-disc space-y-1 text-[9px] leading-relaxed text-[#5d5775]">
                                            {fc.quality.limitations.map((l, i) => <li key={i}>{l}</li>)}
                                        </ul>
                                    </div>
                                )}
                            </div>
                        )}

                        {fc.skills.length > 0 && (
                            <>
                                <h4 className="mb-2 mt-5 text-[10px] font-black uppercase tracking-[0.1em] text-[#70808a]">Reflection competency profile</h4>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {fc.skills.map((s) => (
                                        <div key={s.label} className="rounded-[13px] border border-[#dde5ea] bg-[#fbfdfd] p-2.5">
                                            <div className="flex items-center justify-between text-[9px] font-black text-[#16313d]">
                                                <span>{s.label}</span>
                                                <span>{s.value.toFixed(1)}/5</span>
                                            </div>
                                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[#e8efef]">
                                                <div className="h-full rounded-full bg-[linear-gradient(90deg,#0b8278,#3bc3b5)]" style={{ width: `${Math.min(100, (s.value / 5) * 100)}%` }} />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </>
                        )}

                    </div>
                )}

                {/* Phase 4: Independent AI Analyses Section */}
                {flash.independentAnalyses && flash.independentAnalyses.length > 0 && (
                    <div className="border-t border-[#dde5ea] bg-[#fefcf8] px-5 py-4 sm:px-[26px]">
                        <h4 className="mb-3 text-[10px] font-black uppercase tracking-[0.1em] text-[#8b7355]">
                            Additional AI Analyses (Do Not Override Faculty-Approved Score)
                        </h4>
                        <div className="space-y-2">
                            {flash.independentAnalyses.map((ia) => (
                                <div
                                    key={ia.id}
                                    className="flex items-center justify-between rounded-lg border border-[#e8dcc8] bg-white p-3"
                                >
                                    <div>
                                        <span className="text-[11px] font-semibold text-[#5a4832]">
                                            Score: {Math.round(ia.score)}
                                            {ia.levelName && <span className="ml-2 text-[10px] text-[#8b7355]">({ia.levelName})</span>}
                                        </span>
                                        <div className="mt-0.5 text-[9px] text-[#8b7355]">
                                            Run by {ia.runByName || ia.runByRole} on{" "}
                                            {new Date(ia.runAt).toLocaleDateString()}
                                        </div>
                                        {ia.note && (
                                            <div className="mt-1 text-[9px] italic text-[#6b5b3f]">{ia.note}</div>
                                        )}
                                    </div>
                                    <div className="rounded-full bg-[#f5eee0] px-2 py-1 text-[8px] font-black text-[#8b7355]">
                                        INDEPENDENT
                                    </div>
                                </div>
                            ))}
                        </div>
                        <p className="mt-2 text-[9px] text-[#8b7355]">
                            These analyses are for reference only. The faculty-approved score remains the official record.
                        </p>
                    </div>
                )}

                {/* Footer */}
                <div className="border-t border-[#dde5ea] bg-[#f8fafb] px-[26px] py-4 text-center text-[10px] text-[#70808a]">
                    This verified record is the official approved version distributed across CIEL PK.
                    <br />
                    Student → Faculty → University → CIEL PK
                </div>
            </div>
        </div>
    );
}

const WALL_SEEN_PREFIX = "ciel.studentImpactWall.seen.";

type LoadState = "loading" | "ok" | "failed";

function liveWallRows(list: unknown): WallRow[] {
    return ((Array.isArray(list) ? list : []) as WallRow[]).filter((r) => isCommunityReportOnLiveDeck(r) && !isCommunityReportRejected(r));
}

function readSeen(viewer: string): string[] | null {
    try {
        const raw = window.localStorage.getItem(WALL_SEEN_PREFIX + viewer);
        if (raw == null) return null;
        const parsed: unknown = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed.filter((k): k is string => typeof k === "string") : null;
    } catch {
        return null;
    }
}

function writeSeen(viewer: string, keys: string[]) {
    try {
        window.localStorage.setItem(WALL_SEEN_PREFIX + viewer, JSON.stringify(keys));
    } catch {
        /* private mode: markers simply reset */
    }
}

const EMPTY_TAB_TEXT: Record<ImpactWallTab, string> = {
    overview:
        "Only verified records appear here. When Faculty and CIEL PK approve your Community Service report or Quick Impact log, or verify a resource you contributed, it lands here.",
    sci: "When Faculty signs off a Community Service report and CIEL PK publishes it, its package appears here and in My Impact Portfolio.",
    qci: "Approved Quick Community Impact activities appear here after final CIEL PK publication.",
    resources:
        "Resources your team used in a published project (report Section 5), and contributions a student team named you for once CIEL PK verifies their report, appear here.",
};

/**
 * Student · Community Service · My Impact Wall: every verified record in one place, in four tabs —
 * Overview, Structured Community Impact (published reports), Quick Community Impact (CIEL PK approved
 * logs) and Resource Contributions (verified gifts to other teams' projects). Analytics, filters, sort
 * and CSV follow the open tab and its filters; records verified since the last visit are marked NEW.
 */
export default function CommunityImpactWall(_props: {
    projects?: ActiveProject[];
    verifiedHours?: number;
    wallCount?: number;
    completion?: number;
}) {
    const cachedReports = peekStudentReportsList();
    const [rows, setRows] = useState<WallRow[]>(() => liveWallRows(cachedReports));
    const [sciState, setSciState] = useState<LoadState>(cachedReports ? "ok" : "loading");
    const [qciLogs, setQciLogs] = useState<QuickWorkLog[]>([]);
    const [qciState, setQciState] = useState<LoadState>("loading");
    const [contributions, setContributions] = useState<MyContributionItem[]>([]);
    const [pending, setPending] = useState<PendingContribution[]>([]);
    const [resState, setResState] = useState<LoadState>("loading");
    const [flash, setFlash] = useState<FlashState | null>(null);
    const [viewer, setViewer] = useState<{ id: string | null; key: string } | null>(null);
    const [tab, setTab] = useState<ImpactWallTab>("overview");
    const [filters, setFilters] = useState<ImpactWallFilters>(EMPTY_IMPACT_FILTERS);
    const [sort, setSort] = useState<ImpactWallSort>("recent");
    const [modal, setModal] = useState<null | "filters" | "notifications" | "pending">(null);
    const [qciOpen, setQciOpen] = useState<{ log: QuickWorkLog; view: "flash" | "certificate" } | null>(null);
    const [resourceOpen, setResourceOpen] = useState<ImpactWallRecord | null>(null);
    /** Section 5 resources + team names of each published report, by report id (from the report detail). */
    const [teamProjects, setTeamProjects] = useState<Map<string, { resources: unknown; teamNames: string[]; community: string }>>(() => new Map());
    const [teamState, setTeamState] = useState<LoadState>("loading");
    const teamFetched = useRef(new Set<string>());
    /** Record keys already seen; undefined until read, null when there is no list yet (nothing is NEW). */
    const [seen, setSeen] = useState<string[] | null | undefined>(undefined);
    const [highlight, setHighlight] = useState<string | null>(null);

    useEffect(() => {
        const user = readStoredCurrentUser();
        const id = typeof user?.id === "string" && user.id ? user.id : null;
        const email = typeof user?.email === "string" ? user.email.trim().toLowerCase() : "";
        const params = new URLSearchParams(window.location.search);
        // "CII / Badges / Certificates" deep-links to the ranked records (?filter=ranked).
        const ranked = params.get("filter") === "ranked";
        const wall = params.get("wall");
        void Promise.resolve().then(() => {
            setViewer({ id, key: id || email || "me" });
            if (ranked) {
                setTab("sci");
                setFilters({ ...EMPTY_IMPACT_FILTERS, category: "Ranked" });
            } else if (wall === "sci" || wall === "qci" || wall === "resources") {
                setTab(wall);
            }
        });
    }, []);

    useEffect(() => {
        let cancelled = false;
        fetchStudentReportsList()
            .then((list) => {
                if (cancelled) return;
                setRows(liveWallRows(list));
                setSciState("ok");
            })
            .catch(() => {
                if (!cancelled) setSciState((s) => (s === "ok" ? s : "failed"));
            });
        quickWorkApi
            .mine()
            .then((mine) => {
                if (cancelled) return;
                setQciLogs(quickImpactPublishedForViewer(mine.logs));
                setQciState("ok");
            })
            .catch(() => {
                if (!cancelled) setQciState("failed");
            });
        authenticatedFetch(MY_CONTRIBUTIONS_API, {}, { redirectToLogin: false })
            .then(async (res) => {
                if (!res || !res.ok) throw new Error("contributions unavailable");
                const body = (await res.json()) as { items?: MyContributionItem[]; pending?: PendingContribution[] };
                if (cancelled) return;
                setContributions((body.items || []).filter((i) => i && i.id));
                setPending(Array.isArray(body.pending) ? body.pending : []);
                setResState("ok");
            })
            .catch(() => {
                if (!cancelled) setResState("failed");
            });
        return () => {
            cancelled = true;
        };
    }, []);

    // The listing carries no Section 5, so each published report's detail (the call the package page
    // makes) supplies the team's own resources. Fetched once per report; a failure is retried on the
    // next change of the list.
    useEffect(() => {
        if (sciState === "loading") return;
        const todo = rows.filter((r) => !teamFetched.current.has(r.id) && (r.project_id || r.opportunity_id)).slice(0, 30);
        todo.forEach((r) => teamFetched.current.add(r.id));
        void Promise.all(
            todo.map(async (r) => {
                try {
                    const res = await authenticatedFetch(`/api/v1/student/reports/${encodeURIComponent(String(r.project_id || r.opportunity_id))}`, {}, { redirectToLogin: false });
                    if (!res || !res.ok) throw new Error("report unavailable");
                    const body = (await res.json()) as Record<string, unknown> | null;
                    const data = (body && typeof body.data === "object" && body.data ? body.data : body) as Record<string, unknown> | null;
                    const section6 = data?.section6 as { resources?: unknown } | null | undefined;
                    return {
                        id: r.id,
                        ok: true as const,
                        resources: section6?.resources ?? [],
                        teamNames: reportTeamNames(data?.section1),
                        community: reportCommunitySupported(data),
                    };
                } catch {
                    teamFetched.current.delete(r.id);
                    return { id: r.id, ok: false as const };
                }
            }),
        ).then((results) => {
            if (results.length) {
                setTeamProjects((prev) => {
                    const next = new Map(prev);
                    for (const x of results) if (x.ok) next.set(x.id, { resources: x.resources, teamNames: x.teamNames, community: x.community });
                    return next;
                });
            }
            const failed = results.some((x) => !x.ok);
            setTeamState((s) => (failed ? "failed" : s === "failed" ? s : "ok"));
        });
    }, [rows, sciState]);

    const sciRows = useMemo(() => {
        const map = new Map<string, WallRow>();
        for (const r of rows) map.set(`sci:${r.id}`, r);
        return map;
    }, [rows]);
    const qciByKey = useMemo(() => new Map(qciLogs.map((l) => [`qci:${l.id}`, l])), [qciLogs]);

    const records = useMemo<ImpactWallRecord[]>(() => {
        const viewerId = viewer?.id ?? null;
        const sci = rows.map((r) => {
            const cii = wallCiiScore(r);
            return sciImpactRecord(r as unknown as Record<string, unknown>, { viewerId, cii, recognition: wallBadgeName(r, cii) });
        });
        const sciByReport = new Map(sci.map((r) => [r.id, r]));
        const rowById = new Map(rows.map((r) => [r.id, r]));
        const sciKeyByOpportunity = new Map(rows.filter((r) => r.opportunity_id).map((r) => [String(r.opportunity_id), `sci:${r.id}`]));
        const team = [...teamProjects].flatMap(([id, p]) => {
            const project = sciByReport.get(id);
            return project
                ? teamResourceRecords({ sci: project, resources: p.resources, teamNames: p.teamNames, university: rowById.get(id)?.university, community: p.community })
                : [];
        });
        return [
            ...sci,
            ...qciLogs.map((l) => qciImpactRecord(l as unknown as Record<string, unknown>)),
            ...team,
            ...contributions.map((c) => resourceImpactRecord(c as unknown as Record<string, unknown>, sciKeyByOpportunity)),
        ];
    }, [rows, qciLogs, contributions, viewer, teamProjects]);
    const recordByKey = useMemo(() => new Map(records.map((r) => [r.key, r])), [records]);

    const loading = sciState === "loading" || qciState === "loading" || resState === "loading" || teamState === "loading";
    const allOk = sciState === "ok" && qciState === "ok" && resState === "ok" && teamState === "ok";

    // NEW markers: compare with the keys seen on earlier visits. The first visit (nothing stored)
    // records everything as seen — only when every source loaded, so a failed source is not later
    // reported as "new".
    useEffect(() => {
        if (loading || !viewer || seen !== undefined) return;
        const stored = readSeen(viewer.key);
        const keys = records.map((r) => r.key);
        void Promise.resolve().then(() => {
            if (stored === null) {
                if (allOk) writeSeen(viewer.key, keys);
                setSeen(allOk ? keys : null);
                return;
            }
            setSeen(stored);
            const fresh = unseenImpactKeys(records, stored);
            if (fresh.length) {
                toast(fresh.length === 1 ? "New verified impact record" : `${fresh.length} new verified impact records`, {
                    description: "Verified since your last visit.",
                    action: { label: "View", onClick: () => setModal("notifications") },
                });
            }
        });
    }, [loading, viewer, seen, records, allOk]);

    const unseen = useMemo(() => new Set(seen ? unseenImpactKeys(records, seen) : []), [records, seen]);
    const markRead = useCallback(
        (keys: string[]) => {
            if (!viewer) return;
            setSeen((prev) => {
                if (!prev) return prev;
                const next = [...new Set([...prev, ...keys])];
                writeSeen(viewer.key, next);
                return next;
            });
        },
        [viewer],
    );

    const changeTab = useCallback((next: ImpactWallTab) => {
        setTab(next);
        setFilters(EMPTY_IMPACT_FILTERS);
        setSort((s) => (s === "rank" && next !== "sci" ? "recent" : s));
    }, []);

    const base = useMemo(() => filterImpactRecords(records, tab, filters), [records, tab, filters]);
    const visible = useMemo(() => sortImpactRecords(base, sort), [base, sort]);
    const metrics = useMemo(() => impactWallMetrics(base, tab), [base, tab]);
    // Every filter but the goal itself, so picking a goal never makes the other goals look empty.
    const sdgPanel = useMemo(() => sdgContribution(filterImpactRecords(records, tab, { ...filters, sdg: "" })), [records, tab, filters]);
    const counts = useMemo(() => impactTabCounts(records), [records]);
    const newCounts = useMemo(() => impactTabCounts(records.filter((r) => unseen.has(r.key))), [records, unseen]);
    const categories = useMemo(() => impactCategoryOptions(records, tab), [records, tab]);
    const years = useMemo(() => impactYears(records.filter((r) => inImpactTab(r, tab))), [records, tab]);
    const advancedOptions = useMemo(() => impactAdvancedOptions(records, tab), [records, tab]);
    const advancedCount = activeAdvancedCount(filters);
    const anyFilter = Object.values(filters).some(Boolean);
    const unseenRecords = useMemo(() => sortImpactRecords(records.filter((r) => unseen.has(r.key)), "recent"), [records, unseen]);
    const tabCount = counts[tab];
    const failedKinds = [sciState === "failed" ? "Structured Community Impact" : "", qciState === "failed" ? "Quick Community Impact" : "", resState === "failed" ? "Resource Contributions" : ""].filter(Boolean);

    const setFilter = (key: keyof ImpactWallFilters) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [key]: e.target.value }));

    const exportCsv = () => {
        const blob = new Blob([impactWallCsv(visible)], { type: "text/csv;charset=utf-8" });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `my-impact-${tab}.csv`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };

    const resourceOpenCard = resourceOpen ? studentResourceCardData(resourceOpen) : null;

    const openLinked = (r: ImpactWallRecord) => {
        const target = r.resource?.linkedKey ? recordByKey.get(r.resource.linkedKey) : undefined;
        if (target) goToRecord(target);
    };

    const goToRecord = (r: ImpactWallRecord) => {
        setModal(null);
        changeTab(r.kind);
        markRead([r.key]);
        setHighlight(r.key);
        window.setTimeout(() => document.getElementById(`impact-${r.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" }), 80);
        window.setTimeout(() => setHighlight((h) => (h === r.key ? null : h)), 2600);
    };

    const actionsFor = (r: ImpactWallRecord) => {
        const primaryCls = primaryActionClass(r.kind);
        if (r.kind === "sci") {
            const row = sciRows.get(r.key);
            const projectId = row?.project_id || row?.opportunity_id;
            const packageHref = studentImpactPackageHref(projectId, "package", { from: "wall" });
            const certificateHref = studentImpactPackageHref(projectId, "certificate", { from: "wall" }) || row?.actions?.certificate_url || null;
            return {
                primary: packageHref ? (
                    <Link href={packageHref} className={primaryCls} onClick={() => markRead([r.key])}>
                        View package →
                    </Link>
                ) : (
                    <button type="button" className={primaryCls} onClick={() => toast.message("Package is not available yet")}>
                        View package →
                    </button>
                ),
                secondary: certificateHref ? (
                    <Link href={certificateHref} className={ghostBtn} onClick={() => markRead([r.key])}>
                        Certificate
                    </Link>
                ) : (
                    <button type="button" className={ghostBtn} onClick={() => toast.message("Certificate is not available yet")}>
                        Certificate
                    </button>
                ),
            };
        }
        if (r.kind === "qci") {
            const log = qciByKey.get(r.key);
            return {
                primary: (
                    <button
                        type="button"
                        className={primaryCls}
                        onClick={() => {
                            if (!log) return;
                            markRead([r.key]);
                            setQciOpen({ log, view: "flash" });
                        }}
                    >
                        View package →
                    </button>
                ),
                secondary: (
                    <button
                        type="button"
                        className={ghostBtn}
                        onClick={() => {
                            if (!log?.certificate?.code) {
                                toast.message("Certificate is not issued yet");
                                return;
                            }
                            markRead([r.key]);
                            setQciOpen({ log, view: "certificate" });
                        }}
                    >
                        Certificate
                    </button>
                ),
            };
        }
        // Resources: the card's own "View contribution" only (the modal links the project and acknowledgement).
        return {
            primary: (
                <button
                    type="button"
                    className={primaryCls}
                    onClick={() => {
                        markRead([r.key]);
                        setResourceOpen(r);
                    }}
                >
                    View contribution →
                </button>
            ),
            secondary: null,
        };
    };

    // Two-column flashcard + locked CII analysis for one published report (kept from the earlier wall).
    const openFlash = (r: WallRow) => {
        const hours = Number(r.hours || r.section1?.metrics?.total_verified_hours || 0);
        const year = yearOf(r.created_at);
        const sdgs = reportSdgGoals(r);
        const uni = r.university || displayOrganizationName(r.organization_name) || "Community Service";
        const reportHref = r.project_id || r.opportunity_id ? `/dashboard/student/report?projectId=${encodeURIComponent(String(r.project_id || r.opportunity_id))}` : null;

        // Phase 3: Build AI Analysis data from ciiV45 + ciiV45Lock (redacted student shape —
        // null until an Admin has locked it; no pre-lock provisional release in v4.5).
        const cii = r.ciiV45;
        const lock = r.ciiV45Lock;
        const facultyScore = cii ? pickCiiV45DisplayScore(cii, lock) : null;
        const aiAnalysis = cii
            ? {
                  aiScore: lock?.aiRecommendedScore ?? facultyScore ?? cii.finalCII ?? cii.diagnosticCII ?? null,
                  facultyScore,
                  scoreWasAdjusted: lock?.scoreWasModerated ?? false,
                  levelName: isCiiL6Pending(cii, lock) ? CII_L6_PENDING_LABEL : cii.finalBadge?.name || r.level || "Approved",
                  sections: cii.sectionScores || [],
                  upliftTotal: cii.extraMileUplift?.total || 0,
                  integrityPenalty: cii.integrityPenalty?.points || 0,
                  feedback: cii.studentFeedback,
                  strengths: cii.strengths || [],
                  developmentPriorities: cii.developmentPriorities || [],
                  lockedAt: lock?.lockedAt,
              }
            : null;

        const flashcard = cii ? buildFlashcardExtras(r, cii, hours, facultyScore) : null;

        // Phase 4: Build independent analyses list
        const independentAnalyses = (r.independentAiAnalyses || []).map((a) => ({
            id: a.id,
            runAt: a.runAt,
            runByName: a.runByName,
            runByRole: a.runByRole,
            score: a.score,
            levelName: a.level?.name,
            note: a.note,
        }));

        setFlash({
            title: r.project_title || "Community service",
            subtitle: `${studentName()} • ${uni}${year ? ` • ${year}` : ""}`,
            stats: [
                ["Composite Indicator Score", r.cii_score != null ? String(r.cii_score) : "Approved"],
                ["Community Service Level", r.level || "Faculty Approved"],
                ["Verified Hours", hours ? `${Math.round(hours)}h` : "—"],
                ...flashPeopleStats(r),
            ],
            summary:
                r.story ||
                r.executive_summary ||
                "Approved Community Service report with verified field activity.",
            impact: sdgLine(sdgs),
            verify: "Faculty verified. This record appears on My Community Service Impact and My Impact Portfolio.",
            pdf: r.actions?.pdf_url,
            evidence: r.actions?.evidence_url || reportHref,
            certificate: r.actions?.certificate_url,
            qr: r.impact_verify_url,
            aiAnalysis,
            flashcard,
            independentAnalyses,
            reportId: r.id,
            projectId: r.project_id || r.opportunity_id || null,
        });
    };

    const sectionTitle = tab === "overview" ? "My verified impact" : IMPACT_WALL_TABS.find((t) => t.id === tab)?.label;

    return (
        <div className="mx-auto max-w-[1500px] pb-16 text-[#16383e]">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <CommunityCrumb role="Student" view="My Impact Wall" />
                <button type="button" className={ghostBtn} onClick={() => setModal("notifications")} aria-label={`Notifications, ${unseen.size} new`}>
                    Notifications{" "}
                    <span className="ml-1 rounded-full bg-[#e7efef] px-2 py-0.5 text-[11px] text-[#28504e]">{unseen.size}</span>
                </button>
            </div>
            <HubBackButton href={HUB} label="← Back to Community Service" />

            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0 max-w-3xl">
                    <h1 className="text-[34px] font-semibold tracking-tight text-[#143f3b] sm:text-[40px]">My Impact Wall</h1>
                    <p className="mt-1 text-[14px] leading-relaxed text-[#657b81]">
                        Your verified engagement, achievements and generosity — all in one place.
                    </p>
                </div>
                <Link
                    href="/dashboard/student/impact?area=Community%20Service"
                    className="rounded-[9px] border border-[#105c55] bg-[#105c55] px-4 py-2.5 text-[13px] font-semibold text-white hover:opacity-95"
                >
                    View full portfolio ↗
                </Link>
            </div>

            <section className="my-5 rounded-[18px] bg-[linear-gradient(110deg,#104d4e,#168d79)] p-[18px] text-white sm:p-[25px]">
                <small className="text-[12px] tracking-wide text-[#bce8dd]">YOUR PERSONAL IMPACT JOURNEY</small>
                <h2 className="mt-1 text-[28px] font-semibold leading-tight sm:text-[32px]">Every contribution counts.</h2>
                <p className="mt-2 max-w-3xl text-[14px] leading-relaxed text-[#d0eee7]">
                    Whether you lead a project, join a quick activity or donate resources, your verified contribution deserves recognition.
                </p>
                <button
                    type="button"
                    onClick={() => changeTab("resources")}
                    className="mt-3 rounded-[9px] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#105c55] hover:shadow-[0_2px_8px_#143b4020]"
                >
                    Explore my resource contributions →
                </button>
            </section>

            <ImpactTabs tab={tab} counts={counts} newCounts={newCounts} onChange={changeTab} />
            <ImpactMetrics metrics={metrics} />
            <SdgContributionPanel
                data={sdgPanel}
                title="My SDG contribution"
                lead="Your verified records on each UN Sustainable Development Goal, for the tab and filters you have chosen."
                kindLabels={IMPACT_KIND_SHORT}
                pickedGoal={filters.sdg ? Number(filters.sdg) : null}
                onPick={(goal) => setFilters((f) => ({ ...f, sdg: f.sdg === String(goal) ? "" : String(goal) }))}
            />

            <section className="my-[18px] rounded-[15px] border border-[#dce7e7] bg-white p-5" aria-labelledby="impactWallSection">
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div>
                        <h2 id="impactWallSection" className="text-[24px] font-semibold leading-tight sm:text-[27px]">
                            {sectionTitle}
                        </h2>
                        <small className="text-[12px] text-[#657b81]">Only verified and published records appear here. Analytics reflect current filters.</small>
                    </div>
                    <div className="flex flex-wrap gap-2.5">
                        <button type="button" className={ghostBtn} onClick={() => setModal("filters")}>
                            ☷ Filters{advancedCount ? ` (${advancedCount})` : ""}
                        </button>
                        <button type="button" className={ghostBtn} onClick={exportCsv} disabled={!visible.length}>
                            Export CSV
                        </button>
                    </div>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-[2fr_1fr_1fr_1fr]">
                    <div className="col-span-2 lg:col-span-1">
                        <label className={labelClass} htmlFor="impact-search">
                            Search
                        </label>
                        <input id="impact-search" type="search" className={fieldClass} placeholder="Title, ID or organisation" value={filters.q} onChange={setFilter("q")} />
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="impact-year">
                            Year
                        </label>
                        <select id="impact-year" className={fieldClass} value={filters.year} onChange={setFilter("year")}>
                            <option value="">All years</option>
                            {years.map((y) => (
                                <option key={y} value={y}>
                                    {y}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className={labelClass} htmlFor="impact-category">
                            {tab === "qci" ? "Activity type" : "Category"}
                        </label>
                        <select id="impact-category" className={fieldClass} value={filters.category} onChange={setFilter("category")}>
                            <option value="">All categories</option>
                            {categories.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="col-span-2 lg:col-span-1">
                        <label className={labelClass} htmlFor="impact-sort">
                            Sort by
                        </label>
                        <select id="impact-sort" className={fieldClass} value={sort} onChange={(e) => setSort(e.target.value as ImpactWallSort)}>
                            <option value="recent">Most recent</option>
                            <option value="old">Oldest first</option>
                            <option value="title">Title A–Z</option>
                            {tab === "sci" ? <option value="rank">University rank</option> : null}
                        </select>
                    </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                    <small className="text-[12px] text-[#657b81]">
                        Showing {visible.length} of {tabCount} {tabCount === 1 ? "record" : "records"}
                        {advancedCount ? ` · ${advancedCount} advanced ${advancedCount === 1 ? "filter" : "filters"} applied` : ""}
                    </small>
                    <button type="button" className={ghostBtn} onClick={() => setFilters(EMPTY_IMPACT_FILTERS)} disabled={!anyFilter}>
                        Clear filters
                    </button>
                </div>

                {tab === "resources" ? (
                    <div className="my-3 rounded-[10px] border border-[#f1dbb4] bg-[#fff7e8] p-3 text-[13px] leading-relaxed text-[#78531d]">
                        Resources your team used in a published project are credited to the whole team, as the report shows. Contributions
                        to other teams are recognised independently of project participation. Neither earns attendance hours, CII scores or
                        SCI/QCI rankings. Pending claims are not part of published impact.{" "}
                        <button type="button" className={`${ghostBtn} mt-1.5 sm:mt-0`} onClick={() => setModal("pending")}>
                            View contribution status{pending.length ? ` (${pending.length} pending)` : ""}
                        </button>
                    </div>
                ) : null}

                {failedKinds.length ? (
                    <p className="mt-3 text-[12px] text-[#8a6414]">{failedKinds.join(", ")} could not be loaded right now. Refresh to try again.</p>
                ) : null}

                {loading && !records.length ? (
                    <p className="py-10 text-center text-[13px] text-[#657b81]">Loading verified records…</p>
                ) : !tabCount ? (
                    <div className="mt-4 rounded-2xl border border-dashed border-[#cbe7e3] bg-[#fbfefd] px-5 py-10 text-center text-[13px] text-[#657b81]">
                        {EMPTY_TAB_TEXT[tab]}
                    </div>
                ) : !visible.length ? (
                    <div className="mt-4 px-5 py-9 text-center text-[13px] text-[#657b81]">No matching impact records. Try clearing your filters.</div>
                ) : (
                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                        {visible.map((r) => {
                            const { primary, secondary } = actionsFor(r);
                            return (
                                <ImpactRecordCard
                                    key={r.key}
                                    record={r}
                                    isNew={unseen.has(r.key)}
                                    highlighted={highlight === r.key}
                                    primary={primary}
                                    secondary={secondary}
                                    onOpenLinked={r.resource?.linkedKey && recordByKey.has(r.resource.linkedKey) ? () => openLinked(r) : undefined}
                                />
                            );
                        })}
                    </div>
                )}
            </section>

            {modal === "filters" ? (
                <ImpactFiltersModal
                    value={filters}
                    options={advancedOptions}
                    onClose={() => setModal(null)}
                    onApply={(next) => {
                        setFilters((f) => ({ ...f, ...next }));
                        setModal(null);
                    }}
                />
            ) : null}
            {modal === "notifications" ? (
                <ImpactNotificationsModal
                    records={unseenRecords}
                    onView={goToRecord}
                    onMarkAll={() => markRead(unseenRecords.map((r) => r.key))}
                    onClose={() => setModal(null)}
                />
            ) : null}
            {modal === "pending" ? <PendingContributionsModal pending={pending} onClose={() => setModal(null)} /> : null}
            {resourceOpen && resourceOpenCard ? (
                <ResourceCardModal
                    title={resourceOpen.title}
                    data={resourceOpenCard}
                    note={
                        resourceOpen.resource?.by === "team"
                            ? "From Section 5 of the published report. Team resources are credited to the whole team, as the report shows; they do not add attendance hours, CII scores or rankings."
                            : "Verified donations are recognised on their own: they do not earn attendance hours, CII scores or SCI/QCI rankings."
                    }
                    onOpenLinked={
                        resourceOpen.resource?.linkedKey && recordByKey.has(resourceOpen.resource.linkedKey)
                            ? () => {
                                  const r = resourceOpen;
                                  setResourceOpen(null);
                                  openLinked(r);
                              }
                            : undefined
                    }
                    projectUrl={resourceOpen.resource?.projectUrl}
                    onClose={() => setResourceOpen(null)}
                />
            ) : null}
            {qciOpen ? <QuickImpactViewer log={qciOpen.log} initialView={qciOpen.view} onClose={() => setQciOpen(null)} /> : null}
            {flash ? <CommunityFlashModal flash={flash} onClose={() => setFlash(null)} /> : null}
        </div>
    );
}
