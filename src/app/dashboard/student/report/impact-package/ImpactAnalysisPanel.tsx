"use client";

import type { ReportData } from "../context/ReportContext";
import type { ImpactPackageAudience } from "./buildImpactPackageModel";
import { shouldShowImpactPackageSectionScores } from "./buildImpactPackageModel";
import { CII_L6_PENDING_LABEL, isCiiL6Pending, pickCiiV45DisplayBadgeName, pickCiiV45DisplayScore } from "@/utils/reportCiiSnapshot";
import { CiiFinalOnePageSheet } from "@/components/ciel/community-service/CiiFinalOnePageSheet";

function asCii(data: ReportData): {
    finalCII?: number;
    finalBadge?: { name?: string; level?: number };
    sectionScores?: Array<{ dimension?: string; name?: string; score?: number; maximumPoints?: number }>;
    studentFeedback?: string;
    strengths?: unknown;
    developmentPriorities?: unknown;
    analysisSummary?: string;
} {
    return (data.ciiV45 && typeof data.ciiV45 === "object" ? data.ciiV45 : {}) as {
        finalCII?: number;
        finalBadge?: { name?: string; level?: number };
        sectionScores?: Array<{ dimension?: string; name?: string; score?: number; maximumPoints?: number }>;
        studentFeedback?: string;
        strengths?: unknown;
        developmentPriorities?: unknown;
        analysisSummary?: string;
    };
}

function asStringList(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.map((item) => String(item || "").trim()).filter(Boolean);
}

/** CII analysis sheet; also shown in the student v9 package after approval. */
export function ImpactAnalysisPanel({
    data,
    analyserHref,
    title,
    reportId,
    audience,
}: {
    data: ReportData;
    analyserHref?: string;
    title: string;
    reportId?: string;
    audience?: ImpactPackageAudience;
}) {
    const cii = asCii(data);
    const score = pickCiiV45DisplayScore(data.ciiV45, data.ciiV45Lock);
    const badgeName = pickCiiV45DisplayBadgeName(data.ciiV45, data.ciiV45Lock);
    const sections = Array.isArray(cii.sectionScores) ? cii.sectionScores : [];
    const summary = typeof cii.studentFeedback === "string" ? cii.studentFeedback.trim() : "";
    const overall = typeof cii.analysisSummary === "string" ? cii.analysisSummary.trim() : "";
    const lead = data.section1?.team_lead;
    const lock =
        data.ciiV45Lock && typeof data.ciiV45Lock === "object"
            ? (data.ciiV45Lock as { adminNote?: unknown; lockedAt?: unknown })
            : null;
    // R3: a locked 90+ CII with L6 pending is approved and kept, but carries no awarded badge.
    const l6Pending = isCiiL6Pending(data.ciiV45, data.ciiV45Lock);
    const badgeLevelRaw = l6Pending
        ? Number.NaN
        : Number((cii.finalBadge as { numericLevel?: unknown } | undefined)?.numericLevel ?? cii.finalBadge?.level);
    return (
        <div>
            <CiiFinalOnePageSheet
                title={title}
                studentName={lead?.fullName || lead?.name || "Student"}
                university={lead?.university}
                reportId={reportId || data.report_id || data.id}
                score={score}
                badgeName={l6Pending ? CII_L6_PENDING_LABEL : badgeName || cii.finalBadge?.name || null}
                badgeLevel={Number.isFinite(badgeLevelRaw) ? badgeLevelRaw : null}
                lockedAt={typeof lock?.lockedAt === "string" ? lock.lockedAt : null}
                sections={sections}
                showSectionScores={shouldShowImpactPackageSectionScores(audience ?? "student")}
                analysis={summary || overall}
                strengths={asStringList(cii.strengths)}
                limitations={asStringList(cii.developmentPriorities)}
                adminComment={String(lock?.adminNote || "").trim()}
            />
            {analyserHref ? (
                <p className="below-flash">
                    <a href={analyserHref}>Open full AI analyser →</a>
                </p>
            ) : null}
        </div>
    );
}
