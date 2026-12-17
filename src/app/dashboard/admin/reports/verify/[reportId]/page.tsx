"use client"

import { useCallback, useEffect, useMemo, useState, Suspense, type ReactNode } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { authenticatedFetch } from '@/utils/api';
import { distinctBeneficiaryTotal } from '@/app/dashboard/student/report/utils/activityReach';
import { consentReportedLabel, hasRiskBlockContent, riskFactorIds, riskFactorLabel } from '@/app/dashboard/student/report/utils/riskSafeguarding';
import { SafeguardingReviewNotes } from '@/components/verify/SafeguardingReviewNotes';
import { followupSummaryRows } from '@/app/dashboard/student/report/utils/sustainabilityFollowup';
import AdminReportFollowUpCard from './AdminReportFollowUpCard';
import { hasPublicSharePermission, isPublicMediaVisibility, mediaVisibilityTitle } from '@/app/dashboard/student/report/utils/mediaVisibility';
import {
    ArrowLeft,
    ChevronLeft,
    ChevronRight,
    BarChart3,
    CheckCircle2,
    ChevronDown,
    XCircle,
    ExternalLink,
    User,
    Building2,
    Calendar,
    Target,
    Users,
    Activity,
    TrendingUp,
    Package,
    Handshake,
    FileText,
    MessageSquare,
    MapPin,
    Clock as ClockIcon,
    AlertTriangle,
    List,
    PencilLine,
    Sparkles,
    Loader2,
    Download,
} from "lucide-react";
import { toast } from 'sonner';
import clsx from 'clsx';
import ReportPrintView from '../../../../student/report/components/ReportPrintView';
import { AttendanceLogsDossierTable } from "@/components/verify/AttendanceLogsDossierTable";
import { buildSection1AttendanceParticipantNameMap } from "@/utils/attendanceLogDisplay";
import { checkReportQuality, QualityAlert } from '@/utils/reportQuality';
import { isReportReturnedForRevision, isReportSentBackToStudent, reportRevisionStatusLabel } from '@/utils/reportRevisionState';
import { parseSection11AuditSummary, type ReportCIIauditMeta } from "@/lib/parseCIIauditSummary";
import type { ReportData } from "../../../../student/report/context/ReportContext";
import { calculateCII } from "../../../../student/report/utils/calculateCII";
import { formatSdgGoalPadded, mergeReportSdgSnapshotRows } from "../../../../student/report/utils/reportSdgMerge";
import { readPersistedCiiSnapshot, resolveCiiScoreMaxFromReport } from "@/utils/reportCiiSnapshot";
import { downloadAdminReportAiPayload } from "@/utils/adminRegenerateReportAiScore";
import { prepareReportForVerifyDossier } from "@/utils/reportTeamScope";
import { getReportProjectContextDisplay } from "@/utils/reportProjectContext";
import { VERIFY_DOSSIER_FIELD_GRID } from "@/utils/verifyDossierFieldGrid";
import {
    EngagementIndividualMetricsTable,
    engagementIndividualMetricsHaveTableRows,
} from "@/components/verify/EngagementIndividualMetricsTable";
import { CompetencyScoresTable } from "@/components/verify/CompetencyScoresTable";
import { formatSection7PakistanDialForDisplay } from "@/utils/reportSection7PakistanDial";
import { buildSection1ParticipationDisplay, resolveReportAuthorParticipationSnapshot } from "@/utils/reportSection1ParticipationDisplay";
import { Section1ParticipantProfileGrid } from "@/components/verify/Section1ParticipantProfileGrid";
import {
    normalizeSection1ParticipantRow,
    readSection1TeamFacultyEmails,
    type Section1DossierField,
} from "@/utils/section1ParticipantDossierFields";
import {
    formatReportPartnerStatusLabel,
    reportPartnerGateDisabled,
    reportPartnerStatusTone,
} from "@/utils/reportPartnerApprovalDisplay";
import RedFlagsSummaryList from "@/components/RedFlagsSummaryList";
import { summarizeAuditIssueText } from "@/lib/summarizeRedFlagDetails";
import { REVIEW_DOSSIER_FLASH_NAV, REVIEW_DOSSIER_FORM_NAV } from "../../../../student/report/utils/reportWizardNav";
import CommunityCiiAnalyser from "@/components/ciel/community-service/CommunityCiiAnalyser";
import AdminReviewPackageStrip from "../AdminReviewPackageStrip";
import ApprovalWhatsAppPanel, { openApprovalWhatsApp, reportInstitutionName } from "../ApprovalWhatsAppPanel";
import PartnerReportReminderPanel, { type ReportAdminContacts } from "../PartnerReportReminderPanel";
import { approvalWhatsappRecipients } from "@/utils/approvalShowcaseMessage";
import { ADMIN_REPORTS_TABLE_HREF, adminReviewReturnLabel, readAdminReviewReturn } from "@/utils/adminReviewReturn";
import type { ImpactPackageAudience } from "@/app/dashboard/student/report/impact-package/buildImpactPackageModel";
import ConfirmModal from "../../../_shared/ConfirmModal";
import { loadReviewQueue, neighbourInQueue } from "../../../_shared/reviewQueue";
import ReportEvidenceGallery, {
    classifyEvidenceGalleryKind,
    type ReportEvidenceGalleryItem,
} from "@/components/ciel/community-service/ReportEvidenceGallery";
import { displayReportHours } from "@/app/dashboard/student/report/utils/engagementMetrics";
import ReportReviewHistoryList from "@/components/ciel/ReportReviewHistoryList";
import {
    answeredSendBack,
    formatReviewEventTime,
    isReportReopenedByAdmin,
    openSendBack,
    readReviewHistory,
} from "@/utils/reportReviewHistory";

/** Same cap as the backend AdminReportVerifyDto (reason / feedback MaxLength). */
const DECISION_NOTE_MAX = 2000;

/** Super Admin review uses Impact Package. Flip to true to restore sections 1–9 + print dossier. */
const SHOW_ADMIN_LEGACY_DOSSIER = false;

function normalizeAuditMeta(raw: unknown, summaryText: string): ReportCIIauditMeta | null {
    const fallback = summaryText ? parseSection11AuditSummary(summaryText) : null;
    if (!raw) return fallback;

    if (typeof raw === "string") {
        const trimmed = raw.trim();
        if (!trimmed) return fallback;
        try {
            const parsed = JSON.parse(trimmed) as unknown;
            return normalizeAuditMeta(parsed, summaryText);
        } catch {
            return parseSection11AuditSummary(trimmed) ?? fallback;
        }
    }

    if (typeof raw !== "object") return fallback;
    const meta = raw as Partial<ReportCIIauditMeta>;
    if (!Array.isArray(meta.top_fixes)) return fallback;

    return {
        critical_red_flags: meta.critical_red_flags ?? null,
        moderate_issues: meta.moderate_issues ?? null,
        minor_issues: meta.minor_issues ?? null,
        credibility: meta.credibility ?? null,
        risk_level: meta.risk_level ?? null,
        top_fixes: meta.top_fixes.filter((fix): fix is string => typeof fix === "string"),
        final_remark: meta.final_remark ?? null,
        student_feedback: meta.student_feedback ?? null,
        needs_revision: Boolean(meta.needs_revision),
    };
}

function compactAlertText(value: string, max = 180): string {
    const normalized = value.replace(/\s+/g, " ").trim();
    if (normalized.length <= max) return normalized;
    return `${normalized.slice(0, max).trimEnd()}...`;
}

function buildQualityAlerts(reportData: unknown, section11Audit: ReportCIIauditMeta | null): QualityAlert[] {
    const baseAlerts = checkReportQuality(reportData);
    if (!section11Audit) return baseAlerts;

    const aiAlerts: QualityAlert[] = [];
    if (section11Audit.critical_red_flags) {
        aiAlerts.push({
            sectionId: "section11",
            severity: "error",
            message: `Critical red flags: ${compactAlertText(
                summarizeAuditIssueText(section11Audit.critical_red_flags) ?? section11Audit.critical_red_flags,
            )}`,
        });
    }
    if (section11Audit.moderate_issues) {
        aiAlerts.push({
            sectionId: "section11",
            severity: "warning",
            message: `Moderate issues: ${compactAlertText(
                summarizeAuditIssueText(section11Audit.moderate_issues) ?? section11Audit.moderate_issues,
            )}`,
        });
    }
    if (section11Audit.minor_issues) {
        aiAlerts.push({
            sectionId: "section11",
            severity: "warning",
            message: `Minor issues: ${compactAlertText(
                summarizeAuditIssueText(section11Audit.minor_issues) ?? section11Audit.minor_issues,
            )}`,
        });
    }
    if (section11Audit.top_fixes.length > 0) {
        aiAlerts.push({
            sectionId: "section11",
            severity: "warning",
            message: `Top fix needed: ${compactAlertText(section11Audit.top_fixes[0], 160)}`,
        });
    }

    return [...aiAlerts, ...baseAlerts];
}

interface ReportDetail {
    id: string;
    project_id?: string;
    /** Every CIEL PK send-back / reopen / approval with its full note, and every resubmit. */
    review_history?: unknown;
    student: {
        id?: string;
        name: string;
        email: string;
        university: string;
    };
    opportunityId?: string;
    /** Admin-only partner contact + public project code (newer backends). */
    admin_contacts?: ReportAdminContacts | null;
    opportunity: {
        id?: string;
        title: string;
        organization: string;
        organization_name?: string;
        city?: string;
        location_district?: string;
        start_date?: string;
        end_date?: string;
        hours?: number;
    };
    submission_date: string;
    status: string;
    partner_status: string;
    requires_partner_approval?: boolean;
    partner_required?: boolean;
    admin_status: string;
    faculty_status?: string;
    private_candidate?: boolean;
    review_route?: string;
    ciiV45Lock?: { locked?: boolean } | null;
    ciiV45?: {
        finalCII?: number | string;
        finalBadge?: { name?: string; level?: number } | null;
    } | null;
    section1: ReportData["section1"];
    section2: ReportData["section2"];
    section3: ReportData["section3"];
    section4: ReportData["section4"] & Record<string, unknown>;
    section5: ReportData["section5"];
    section6: ReportData["section6"];
    section7: ReportData["section7"];
    section8: ReportData["section8"];
    section9: ReportData["section9"];
    section10: ReportData["section10"];
    section11: ReportData["section11"];
    evidence_urls: string[];
    review_package?: {
        documents?: {
            flashcard?: { title?: string; href?: string };
            detailed_report?: { title?: string; href?: string };
            evidence?: { title?: string; count?: number; files?: ReportEvidenceGalleryItem[] };
        };
        admin_review_href?: string;
        ai_analyser_href?: string;
    } | null;
    /** Hours target for CII / engagement; falls back to opportunity hours or 16. */
    required_hours?: number;
}

type AdminEvidenceFile = {
    url: string;
    name: string;
    isImage: boolean;
    kind: ReturnType<typeof classifyEvidenceGalleryKind>;
};

const ADMIN_IMAGE_FILE_EXTENSION_RE = /\.(jpe?g|png|gif|webp|bmp|svg|heic|heif|avif)(\?|#|$)/i;

function isAdminImageEvidence(url: string, value: unknown): boolean {
    if (ADMIN_IMAGE_FILE_EXTENSION_RE.test(url)) return true;
    if (value && typeof value === "object") {
        const record = value as Record<string, unknown>;
        const mime = record.type || record.mimeType || record.mimetype;
        if (typeof mime === "string" && mime.startsWith("image/")) return true;
    }
    return false;
}

type AdminBlueprintRow = {
    label: string;
    value: unknown;
    fullWidth?: boolean;
};

const DOSSIER_NAV_SECTIONS = [
    ...REVIEW_DOSSIER_FORM_NAV.map((item) => ({
        id: item.id,
        label: item.label,
        wizard: item.wizard,
        icon:
            item.id === "section1"
                ? Users
                : item.id === "section2"
                  ? FileText
                  : item.id === "section3"
                    ? Target
                    : item.id === "section4"
                      ? Activity
                      : item.id === "section6"
                        ? Package
                        : item.id === "section7"
                          ? Handshake
                          : item.id === "section8"
                            ? FileText
                            : item.id === "section9"
                              ? MessageSquare
                              : Activity,
    })),
    {
        id: REVIEW_DOSSIER_FLASH_NAV.id,
        label: REVIEW_DOSSIER_FLASH_NAV.label,
        wizard: REVIEW_DOSSIER_FLASH_NAV.wizard,
        icon: FileText,
    },
] as const;

/** Sections 1–9: structured admin review fields. Flash/print: full print layout (collapsed by default). */
const REPORT_REVIEW_NAV_SECTIONS = DOSSIER_NAV_SECTIONS.slice(0, 9);
const PRINT_DOSSIER_NAV_SECTION = DOSSIER_NAV_SECTIONS[9];
const ALL_SECTION_IDS = DOSSIER_NAV_SECTIONS.map((s) => s.id);

/** Admin verify dossier: indigo accent + slate neutrals (matches `--color-report-*` in globals). */
const adminDossier = {
    shell: "min-h-screen bg-slate-50 font-sans text-slate-800 antialiased",
    card: "rounded-2xl border border-slate-200/90 bg-white shadow-sm",
    cardLg: "rounded-3xl border border-slate-200/90 bg-white shadow-sm",
    sectionIcon: "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700 ring-1 ring-indigo-100",
    sectionTitle: "text-xl font-bold tracking-tight text-slate-900 sm:text-2xl",
    microLabel: "text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500",
    inset: "rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2.5",
    tocBtn: "group flex w-full flex-row items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-slate-50",
    tocBtnActive: "bg-indigo-50 ring-1 ring-indigo-200/90 shadow-sm",
    navIcon: "h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-indigo-600",
    navIconActive: "text-indigo-700",
    navText: "min-w-0 flex-1 text-left text-sm font-medium leading-snug text-slate-700 transition-colors group-hover:text-slate-900",
    navTextActive: "font-semibold text-indigo-900",
    sectionCardActive: "ring-2 ring-indigo-500/70 border-indigo-300 shadow-md shadow-indigo-100/80",
    hub: "rounded-3xl bg-slate-900 p-6 text-white shadow-lg shadow-slate-300/40",
} as const;

function adminValueIsEmpty(value: unknown): boolean {
    if (value === null || value === undefined) return true;
    if (typeof value === "string") {
        const t = value.trim();
        if (!t) return true;
        const u = t.toUpperCase();
        if (u === "N/A" || u === "NA" || u === "NONE" || u === "NULL" || u === "UNDEFINED") return true;
    }
    if (Array.isArray(value)) return value.length === 0 || value.every((v) => adminValueIsEmpty(v));
    return false;
}

function adminObjectRecord(value: unknown): Record<string, unknown> {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function pickAdminValue(records: Record<string, unknown>[], keys: string[]): unknown {
    for (const record of records) {
        for (const key of keys) {
            const value = record[key];
            if (!adminValueIsEmpty(value)) return value;
        }
    }
    return undefined;
}

function joinAdminParts(parts: unknown[]): string {
    return parts
        .map((part) => {
            if (part === null || part === undefined) return "";
            return typeof part === "string" || typeof part === "number" ? String(part).trim() : "";
        })
        .filter(Boolean)
        .join(" · ");
}

function buildAdminProjectBlueprintRows(report: ReportDetail | null): AdminBlueprintRow[] {
    if (!report) return [];

    const root = adminObjectRecord(report);
    const opportunity = adminObjectRecord(report.opportunity);
    const objectives = adminObjectRecord(pickAdminValue([opportunity, root], ["objectives"]));
    const activityDetails = adminObjectRecord(pickAdminValue([opportunity, root], ["activity_details", "activityDetails", "activity"]));
    const supervision = adminObjectRecord(pickAdminValue([opportunity, root], ["supervision"]));
    const executingContext = adminObjectRecord(pickAdminValue([opportunity, root], ["executing_context", "executingContext"]));
    const partnerContext = adminObjectRecord(pickAdminValue([executingContext, root], ["partner", "partner_organization", "external_partner_collaboration"]));
    const independentContext = adminObjectRecord(
        pickAdminValue([executingContext, root], ["independent_community_activity", "independentCommunityActivity"]),
    );
    const safetyDeclaration = adminObjectRecord(pickAdminValue([opportunity, root], ["safety_declaration", "safetyDeclaration"]));
    const location = adminObjectRecord(pickAdminValue([opportunity, root], ["location"]));

    const supervisorSummary = joinAdminParts([
        pickAdminValue([supervision], ["supervisor_name", "supervisorName", "facultyName"]),
        pickAdminValue([supervision], ["role", "facultyDesignation"]),
        pickAdminValue([supervision], ["contact", "facultyOfficialEmail"]),
    ]);
    const partnerSummary = joinAdminParts([
        pickAdminValue([partnerContext, supervision], ["organization_name", "organizationName", "partner_org_name", "partnerOrgName"]),
        pickAdminValue([partnerContext, supervision], ["contact_person", "contactPerson", "partner_contact_person", "partnerContactPerson"]),
        pickAdminValue([partnerContext, supervision], ["official_email", "officialEmail", "partner_email", "partnerEmail"]),
    ]);
    const independentSummary = joinAdminParts([
        pickAdminValue([independentContext, supervision], ["activity_site_description", "activitySiteDescription", "independentSiteDescription"]),
        pickAdminValue([independentContext, supervision], ["local_contact_person", "localContactPerson", "independentLocalContact"]),
        pickAdminValue([independentContext, supervision], ["contact_number", "contactNumber", "independentContactPhone"]),
    ]);
    const locationSummary = joinAdminParts([
        pickAdminValue([location, opportunity, root], ["city", "district", "location_district", "locationDistrict"]),
        pickAdminValue([location, opportunity, root], ["venue", "address"]),
    ]);

    return [
        {
            label: "Opportunity title",
            value: pickAdminValue([opportunity, root], ["title", "project_title", "projectTitle"]),
            fullWidth: true,
        },
        {
            label: "Project objectives",
            value: pickAdminValue([objectives, opportunity, root], ["description", "objective", "objectives_description"]),
            fullWidth: true,
        },
        {
            label: "Expected beneficiaries",
            value: pickAdminValue([objectives, opportunity, root], ["beneficiaries_count", "beneficiariesCount", "beneficiary_count"]),
        },
        {
            label: "Beneficiary type",
            value: pickAdminValue([objectives, opportunity, root], ["beneficiaries_type", "beneficiariesType", "beneficiary_type"]),
        },
        {
            label: "Student responsibilities",
            value: pickAdminValue([activityDetails, opportunity, root], ["student_responsibilities", "studentResponsibilities", "responsibilities"]),
            fullWidth: true,
        },
        {
            label: "Skills to be gained",
            value: pickAdminValue([activityDetails, opportunity, root], ["skills_gained", "skillsGained", "skills"]),
        },
        {
            label: "Mode / location",
            value: joinAdminParts([pickAdminValue([opportunity, root], ["mode"]), locationSummary]),
        },
        {
            label: "Faculty supervision",
            value: supervisorSummary,
            fullWidth: true,
        },
        {
            label: "Partner / executing organization",
            value: partnerSummary,
            fullWidth: true,
        },
        {
            label: "Independent community activity",
            value: independentSummary,
            fullWidth: true,
        },
        {
            label: "Safe environment declared",
            value: pickAdminValue([safetyDeclaration, supervision], ["environment_safe_and_appropriate", "safe_environment"]),
        },
        {
            label: "Faculty oversight declared",
            value: pickAdminValue([safetyDeclaration, supervision], ["students_guided_and_supervised", "supervised"]),
        },
    ].filter((row) => !adminValueIsEmpty(row.value));
}

function pickEvidenceUrl(value: unknown): string {
    if (typeof value === "string") return value.trim();
    if (!value || typeof value !== "object") return "";

    const record = value as Record<string, unknown>;
    const url =
        record.url ||
        record.evidence_url ||
        record.file_url ||
        record.location ||
        record.path;

    return typeof url === "string" ? url.trim() : "";
}

function pickEvidenceName(value: unknown, fallback: string): string {
    if (typeof value === "string") {
        return value.split("?")[0].split("/").filter(Boolean).pop() || fallback;
    }
    if (!value || typeof value !== "object") return fallback;

    const record = value as Record<string, unknown>;
    const name =
        record.name ||
        record.fileName ||
        record.filename ||
        record.originalName;

    return typeof name === "string" && name.trim() ? name.trim() : fallback;
}

function collectAdminEvidenceFiles(report: ReportDetail | null): AdminEvidenceFile[] {
    if (!report) return [];

    const packaged = report.review_package?.documents?.evidence?.files;
    if (Array.isArray(packaged) && packaged.length) {
        const seen = new Set<string>();
        return packaged.reduce<AdminEvidenceFile[]>((files, item) => {
            const url = String(item?.url || "").trim();
            if (!url || seen.has(url)) return files;
            seen.add(url);
            const name = item?.name || pickEvidenceName(item, `Evidence ${files.length + 1}`);
            files.push({
                url,
                name,
                isImage: (item?.kind || classifyEvidenceGalleryKind(url, name)) === "image",
                kind: (item?.kind as AdminEvidenceFile["kind"]) || classifyEvidenceGalleryKind(url, name),
            });
            return files;
        }, []);
    }

    const section6 = report.section6 as { evidence_files?: unknown } | undefined;
    const section7 = report.section7 as {
        formalization_files?: unknown;
        partner_verification_files?: unknown;
    } | undefined;
    const logs = Array.isArray(report.section1?.attendance_logs) ? report.section1.attendance_logs : [];
    const candidates: unknown[] = [
        ...(Array.isArray(report.evidence_urls) ? report.evidence_urls : []),
        ...(Array.isArray(report.section8?.evidence_files) ? report.section8.evidence_files : []),
        ...(Array.isArray(section6?.evidence_files) ? section6.evidence_files : []),
        ...(Array.isArray(section7?.formalization_files) ? section7.formalization_files : []),
        ...(Array.isArray(section7?.partner_verification_files) ? section7.partner_verification_files : []),
        ...logs.map((log) => (log as { evidence_url?: unknown })?.evidence_url),
    ];

    const seen = new Set<string>();
    return candidates.reduce<AdminEvidenceFile[]>((files, item) => {
        const url = pickEvidenceUrl(item);
        if (!url || seen.has(url)) return files;
        seen.add(url);
        files.push({
            url,
            name: pickEvidenceName(item, `Evidence ${files.length + 1}`),
            isImage: isAdminImageEvidence(url, item),
            kind: classifyEvidenceGalleryKind(url, pickEvidenceName(item, "")),
        });
        return files;
    }, []);
}

function adminRecordArray(value: unknown): Record<string, unknown>[] {
    return Array.isArray(value)
        ? value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item))
        : [];
}

/** True when every non-empty item in the array looks like a file reference (string URL, or object with a url/path field) — as opposed to a plain tag/skill/SDG string array. */
function looksLikeFileArray(value: unknown[]): boolean {
    const items = value.filter((v) => v !== null && v !== undefined && v !== "");
    if (!items.length) return false;
    return items.every((item) => {
        if (typeof item === "string") return /^https?:\/\//i.test(item) || item.startsWith("/");
        return Boolean(item && typeof item === "object" && pickEvidenceUrl(item));
    });
}

function AdminFieldFileGrid({ files }: { files: unknown[] }) {
    return (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {files.map((item, index) => {
                const url = pickEvidenceUrl(item);
                const name = pickEvidenceName(item, `File ${index + 1}`);
                if (!url) return null;
                return isAdminImageEvidence(url, item) ? (
                    <a
                        key={`${url}-${index}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group overflow-hidden rounded-xl border border-slate-100 bg-slate-50/90 transition-colors hover:border-indigo-200"
                    >
                        <img src={url} alt={name} className="aspect-square w-full object-cover" />
                        <span className="block truncate px-2 py-1.5 text-[11px] font-semibold text-slate-700 group-hover:text-indigo-800">
                            {name}
                        </span>
                    </a>
                ) : (
                    <a
                        key={`${url}-${index}`}
                        href={url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="col-span-2 flex items-center gap-2 rounded-xl border border-slate-100 bg-slate-50/90 px-3 py-2.5 text-xs font-semibold text-indigo-700 underline decoration-indigo-200 underline-offset-2 transition-colors hover:bg-indigo-50/60 sm:col-span-3"
                    >
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                        <span className="truncate">{name}</span>
                    </a>
                );
            })}
        </div>
    );
}

function AdminFieldBody({ value }: { value: unknown }): ReactNode {
    if (adminValueIsEmpty(value)) {
        return (
            <span className="inline-flex max-w-full items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-500">
                Not provided
            </span>
        );
    }
    if (typeof value === "boolean") {
        return value ? (
            <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                Yes
            </span>
        ) : (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                No
            </span>
        );
    }
    if (typeof value === "string") {
        const t = value.trim();
        const lower = t.toLowerCase();
        if (lower === "yes" || lower === "true") {
            return (
                <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                    Yes
                </span>
            );
        }
        if (lower === "no" || lower === "false") {
            return (
                <span className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                    No
                </span>
            );
        }
        return <span className="whitespace-pre-line text-sm font-medium leading-relaxed text-slate-800">{t}</span>;
    }
    if (typeof value === "number" && !Number.isNaN(value)) {
        return <span className="text-sm font-medium tabular-nums text-slate-800">{value}</span>;
    }
    if (Array.isArray(value)) {
        if (looksLikeFileArray(value)) {
            return <AdminFieldFileGrid files={value} />;
        }
        const parts = value
            .map((v) => {
                if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") return String(v);
                if (v && typeof v === "object") {
                    return Object.entries(v as Record<string, unknown>)
                        .map(([key, entry]) => {
                            if (entry === null || entry === undefined) return "";
                            if (Array.isArray(entry)) {
                                const joined = entry
                                    .map((item) =>
                                        typeof item === "string" || typeof item === "number" || typeof item === "boolean"
                                            ? String(item)
                                            : "",
                                    )
                                    .filter(Boolean)
                                    .join(", ");
                                return joined ? `${key}: ${joined}` : "";
                            }
                            if (typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean") {
                                return `${key}: ${entry}`;
                            }
                            return "";
                        })
                        .filter(Boolean)
                        .join(" · ");
                }
                return "";
            })
            .map((s) => s.trim())
            .filter(Boolean);
        if (!parts.length) {
            return (
                <span className="inline-flex max-w-full items-center rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-xs font-medium text-slate-500">
                    Not provided
                </span>
            );
        }
        return <span className="text-sm font-medium leading-relaxed text-slate-800">{parts.join(", ")}</span>;
    }
    return <span className="text-sm font-medium leading-relaxed text-slate-800">{String(value)}</span>;
}

function SectionCollapseTrigger({
    sectionId,
    isOpen,
    onToggle,
}: {
    sectionId: string;
    isOpen: boolean;
    onToggle: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onToggle}
            className="shrink-0 rounded-xl p-2.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
            aria-expanded={isOpen}
            aria-controls={`${sectionId}-panel`}
            title={isOpen ? "Collapse section" : "Expand section"}
        >
            <ChevronDown className={clsx("h-5 w-5 transition-transform duration-200", isOpen && "-rotate-180")} />
        </button>
    );
}

function AdminReportDetailPage() {
    const params = useParams();
    const router = useRouter();
    const searchParams = useSearchParams();
    const ciiView = (searchParams.get("view") || "").trim().toLowerCase() === "cii-v4-5";
    const packageView = (searchParams.get("package") || "").trim() === "1";
    const packageDoc = (searchParams.get("doc") || "").trim().toLowerCase();
    const [report, setReport] = useState<ReportDetail | null>(null);
    const [loading, setLoading] = useState(true);
    /** Lets Admin see exactly what each stakeholder sees of the same Impact Package below, without
     * leaving this page or changing anyone's real access — the decision buttons further down always
     * act as Admin regardless of what's previewed here. */
    const [previewAudience, setPreviewAudience] = useState<ImpactPackageAudience>("admin");
    const [feedback, setFeedback] = useState('');
    const [isVerifying, setIsVerifying] = useState(false);
    const [isDownloadingAiPayload, setIsDownloadingAiPayload] = useState(false);
    const [showStickyActions, setShowStickyActions] = useState(false);
    /** The floating bar hides while the decision card itself is on screen, so it never covers its buttons. */
    const [decisionCardInView, setDecisionCardInView] = useState(false);
    /** Back returns to the list this report was opened from (Reports for review board or the table). */
    // Read once on the client; the first render is the loading screen, so there is no hydration mismatch.
    const [returnHref] = useState(() => (typeof window === "undefined" ? ADMIN_REPORTS_TABLE_HREF : readAdminReviewReturn()));
    const [qualityAlerts, setQualityAlerts] = useState<QualityAlert[]>([]);
    const [section11Audit, setSection11Audit] = useState<ReportCIIauditMeta | null>(null);
    const [sectionOpen, setSectionOpen] = useState<Record<string, boolean>>(() =>
        Object.fromEntries(
            DOSSIER_NAV_SECTIONS.map((s) => [s.id, s.id !== PRINT_DOSSIER_NAV_SECTION.id]),
        ) as Record<string, boolean>,
    );
    const [activeSectionId, setActiveSectionId] = useState<string>("section1");

    const toggleSection = (id: string) => setSectionOpen((prev) => ({ ...prev, [id]: !prev[id] }));

    const expandReportSections = () =>
        setSectionOpen((prev) => {
            const next = { ...prev };
            for (const s of REPORT_REVIEW_NAV_SECTIONS) next[s.id] = true;
            return next;
        });
    const collapseReportSections = () =>
        setSectionOpen((prev) => {
            const next = { ...prev };
            for (const s of REPORT_REVIEW_NAV_SECTIONS) next[s.id] = false;
            return next;
        });
    const openPrintDossier = () => setSectionOpen((prev) => ({ ...prev, [PRINT_DOSSIER_NAV_SECTION.id]: true }));

    const scrollToSection = useCallback((id: string) => {
        if (id === PRINT_DOSSIER_NAV_SECTION.id) {
            setSectionOpen((prev) => ({ ...prev, [PRINT_DOSSIER_NAV_SECTION.id]: true }));
        }
        setActiveSectionId(id);
        requestAnimationFrame(() => {
            document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
        });
    }, []);

    const sectionCardClass = useCallback(
        (sectionId: string) =>
            clsx(
                adminDossier.cardLg,
                "scroll-mt-8 p-6 sm:p-8",
                (activeSectionId === sectionId || (sectionId === "section4" && activeSectionId === "section5")) &&
                    adminDossier.sectionCardActive,
            ),
        [activeSectionId],
    );

    const ciiSnapshot = useMemo(() => {
        if (!report) return null;
        try {
            const persisted = readPersistedCiiSnapshot(report);
            if (persisted?.evaluation_framework_version === "v4.5" || persisted?.evaluation_framework_version === "v5.0") {
                return persisted;
            }
            const reqH =
                typeof report.required_hours === "number" && report.required_hours > 0
                    ? report.required_hours
                    : typeof report.opportunity?.hours === "number" && report.opportunity.hours > 0
                      ? report.opportunity.hours
                      : 16;
            const payload = {
                ...report,
                required_hours: reqH,
                project_id:
                    typeof report.project_id === "string" && report.project_id.trim()
                        ? report.project_id
                        : String(report.id),
            } as ReportData;
            const calculated = calculateCII(payload);
            return persisted
                ? {
                      ...calculated,
                      ...persisted,
                      totalScore: Math.round(persisted.totalScore),
                      breakdown: persisted.breakdown ?? calculated.breakdown,
                      suggestions: persisted.suggestions ?? calculated.suggestions,
                  }
                : calculated;
        } catch {
            return null;
        }
    }, [report]);

    const ciiScoreMax = report ? resolveCiiScoreMaxFromReport(report) : 100;

    const section1ParticipationDisplay = useMemo(() => {
        if (!report?.section1) return null;
        const reqH =
            typeof report.required_hours === "number" && report.required_hours > 0
                ? report.required_hours
                : typeof report.opportunity?.hours === "number" && report.opportunity.hours > 0
                  ? report.opportunity.hours
                  : 16;
        return buildSection1ParticipationDisplay({
            section1: report.section1,
            requiredHours: reqH,
            reportForFaculty: report,
            projectData: report.opportunity,
        });
    }, [report]);

    const reportAuthorParticipation = useMemo(() => {
        if (!report?.section1) return null;
        return resolveReportAuthorParticipationSnapshot(report.section1, report.student);
    }, [report]);

    const evidenceFiles = useMemo(() => collectAdminEvidenceFiles(report), [report]);
    const sdgMappingRows = useMemo(
        () => (report ? mergeReportSdgSnapshotRows(report, report.section3 as ReportData["section3"]) : []),
        [report],
    );
    const projectContextDisplay = useMemo(() => getReportProjectContextDisplay(report), [report]);
    const projectBlueprintRows = useMemo(() => buildAdminProjectBlueprintRows(report), [report]);
    const section4Blocks = useMemo(() => adminRecordArray(report?.section4?.activity_blocks), [report]);
    const section4Outputs = useMemo(
        () =>
            section4Blocks.flatMap((block, blockIndex) =>
                adminRecordArray(block.outputs).map((output, outputIndex) => ({
                    blockTitle: pickAdminValue([block], ["title", "primary_category", "primaryCategory"]) || `Activity ${blockIndex + 1}`,
                    output,
                    key: `${blockIndex}-${outputIndex}`,
                })),
            ),
        [section4Blocks],
    );
    const section4TotalSessions = useMemo(() => {
        const section4 = adminObjectRecord(report?.section4);
        const explicit = pickAdminValue([section4], ["total_sessions", "totalSessions"]);
        if (!adminValueIsEmpty(explicit)) return explicit;
        const total = section4Blocks.reduce((sum, block) => sum + (parseInt(String(block.sessions_count ?? "0"), 10) || 0), 0);
        return total > 0 ? total : section4Blocks.length || undefined;
    }, [report, section4Blocks]);

    useEffect(() => {
        fetchReportDetail();

        const handleScroll = () => {
            setShowStickyActions(window.scrollY > 600);
        };
        window.addEventListener("scroll", handleScroll);
        return () => window.removeEventListener("scroll", handleScroll);
    }, [params.reportId]);

    const hasReport = Boolean(report);
    useEffect(() => {
        const el = hasReport && !loading ? document.getElementById("actions") : null;
        if (!el || typeof IntersectionObserver === "undefined") return;
        const observer = new IntersectionObserver(([entry]) => setDecisionCardInView(entry.isIntersecting), {
            rootMargin: "0px 0px -120px 0px",
        });
        observer.observe(el);
        return () => observer.disconnect();
    }, [hasReport, loading]);

    useEffect(() => {
        if (!report) return;

        const syncActiveSectionFromScroll = () => {
            const scrollAnchor = window.scrollY + 140;
            let current: string = ALL_SECTION_IDS[0];
            for (const id of ALL_SECTION_IDS) {
                const el = document.getElementById(id);
                if (!el) continue;
                if (el.offsetTop <= scrollAnchor) {
                    current = id;
                }
            }
            setActiveSectionId(current);
        };

        syncActiveSectionFromScroll();
        window.addEventListener("scroll", syncActiveSectionFromScroll, { passive: true });
        window.addEventListener("resize", syncActiveSectionFromScroll);
        return () => {
            window.removeEventListener("scroll", syncActiveSectionFromScroll);
            window.removeEventListener("resize", syncActiveSectionFromScroll);
        };
    }, [report, sectionOpen]);

    const fetchReportDetail = async () => {
        try {
            setLoading(true);
            const apiUrl = `/api/v1/admin/reports/${params.reportId}`;

            const response = await authenticatedFetch(apiUrl);

            if (response?.ok) {
                const data = await response.json();

                // Backend might return { success, data } or { report }
                const raw = data.data || data.report || data;
                const reportData = prepareReportForVerifyDossier(raw as Record<string, unknown>) as unknown as ReportDetail;
                const section11Text = String(reportData?.section11?.summary_text || "").trim();
                const parsedAudit = normalizeAuditMeta(reportData?.section11?.audit_meta, section11Text);
                setReport(reportData);
                setSection11Audit(parsedAudit);
                setQualityAlerts(buildQualityAlerts(reportData, parsedAudit));
            } else {
                const errorText = await response?.text().catch(() => 'No error text');
                console.error('❌ API Error:', response?.status, errorText);
                toast.error('Failed to load report');
            }
        } catch (error) {
            console.error('💥 Error fetching report:', error);
            toast.error('Failed to load report');
        } finally {
            setLoading(false);
        }
    };

    const handleDownloadAiPayload = async () => {
        if (!report || isDownloadingAiPayload) return;

        setIsDownloadingAiPayload(true);
        try {
            const result = await downloadAdminReportAiPayload(String(params.reportId));
            if (!result.success) {
                toast.error(result.error || "Failed to download AI payload");
                return;
            }
            toast.success("AI payload JSON downloaded");
        } catch (error) {
            console.error("AI payload download failed:", error);
            toast.error("Failed to download AI payload");
        } finally {
            setIsDownloadingAiPayload(false);
        }
    };

    const handleOpenAiAnalyzer = () => {
        router.push(`/dashboard/admin/reports/verify/${params.reportId}?view=cii-v4-5`);
    };

    const reportIdStr = String(params.reportId);
    const [queueIds, setQueueIds] = useState<string[]>([]);
    const [pendingDecision, setPendingDecision] = useState<
        { apiAction: 'approve' | 'reject' | 'unlock' | 'close'; stage: 'confirm' | 'force' } | null
    >(null);

    useEffect(() => {
        setQueueIds(loadReviewQueue());
    }, [reportIdStr]);

    const queueNav = useMemo(() => neighbourInQueue(queueIds, reportIdStr), [queueIds, reportIdStr]);

    const goToReport = useCallback(
        (id: string | null) => {
            if (id) router.push(`/dashboard/admin/reports/verify/${id}`);
        },
        [router],
    );

    // j = next, k = previous report in the filtered queue; ignored while typing.
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.metaKey || e.ctrlKey || e.altKey) return;
            if (pendingDecision) return;
            const el = e.target as HTMLElement | null;
            const tag = el?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable) return;
            if (e.key === 'j' && queueNav.next) goToReport(queueNav.next);
            else if (e.key === 'k' && queueNav.prev) goToReport(queueNav.prev);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [queueNav, goToReport, pendingDecision]);

    /** Verified / paid reports need an explicit force flag to be rejected or reopened. */
    const isFinalised = (r: ReportDetail | null): boolean => {
        if (!r) return false;
        const st = String(r.status || '').trim().toLowerCase();
        return st === 'verified' || st === 'paid' || String(r.admin_status || '').trim().toLowerCase() === 'approved';
    };

    /** 'closed' = CIEL PK Admin retracted an already-published report (e.g. fraud found later). */
    const isReportClosed = (r: ReportDetail | null): boolean =>
        String(r?.status || '').trim().toLowerCase() === 'closed';

    /**
     * Why Approve cannot be used right now — mirrors the server's verifyReport guards so the button
     * explains itself instead of failing with a toast after the click. null = approvable.
     */
    const approveBlockedReason = (r: ReportDetail | null): string | null => {
        if (!r) return 'Loading…';
        const st = String(r.status || '').trim().toLowerCase();
        if (isReportClosed(r)) return 'This report was closed. Reopen it and wait for the student to resubmit.';
        if (r.admin_status === 'approved') return 'Already approved.';
        if (isReportSentBackToStudent(r) || st === 'rejected') {
            return 'Sent back to the student. You can approve it after they resubmit.';
        }
        if (st === '' || st === 'draft' || st === 'continue') return 'The student has not submitted this report yet.';
        const facultyOk = String(r.faculty_status || '').trim().toLowerCase() === 'approved';
        if (r.ciiV45Lock?.locked !== true && !facultyOk) {
            return 'Run and confirm the CII analysis first — the score must be locked before publishing.';
        }
        return null;
    };

    const handleVerify = (action: 'approve' | 'reject' | 'unlock' | 'close', intent: 'decision' | 'editable' = 'decision') => {
        const apiAction: 'approve' | 'reject' | 'unlock' | 'close' =
            intent === 'editable' ? 'unlock' : action;

        if ((apiAction === 'reject' || apiAction === 'unlock' || apiAction === 'close') && !feedback.trim()) {
            toast.error(
                apiAction === 'unlock'
                    ? 'Please provide notes so the student knows what to edit'
                    : apiAction === 'close'
                        ? 'Please provide a reason for closing this report'
                        : 'Please provide notes/feedback for rejection',
            );
            return;
        }
        setPendingDecision({ apiAction, stage: 'confirm' });
    };

    const executeVerify = async (apiAction: 'approve' | 'reject' | 'unlock' | 'close', force: boolean) => {
        try {
            setIsVerifying(true);
            const userData = JSON.parse(localStorage.getItem('ciel_user') || '{}');

            const response = await authenticatedFetch(`/api/v1/admin/reports/${params.reportId}/verify`,
                {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        action: apiAction,
                        feedback: feedback.trim() || undefined,
                        reason: feedback.trim() || undefined,
                        verified_by: userData.id,
                        ...(force ? { force: true } : {}),
                    })
                }
            );

            if (response?.ok) {
                if (apiAction === 'approve') {
                    // Approval issues the certificate: offer the "showcase your project" WhatsApp to the student.
                    const lead = approvalWhatsappRecipients(report?.section1, report?.student?.name)[0];
                    toast.success('Report approved successfully!', {
                        duration: 15000,
                        description: 'Send the student the congratulations message on WhatsApp.',
                        action: {
                            label: 'WhatsApp student',
                            onClick: () =>
                                openApprovalWhatsApp(lead?.phone || '', {
                                    studentName: lead?.name,
                                    projectTitle: report?.opportunity?.title,
                                    institutionName: reportInstitutionName(report?.section1, report?.student?.university),
                                }),
                        },
                    });
                } else {
                    toast.success(
                        apiAction === 'unlock'
                            ? 'Report returned to student for edits.'
                            : apiAction === 'close'
                                ? 'Report closed and removed from published results.'
                                : 'Report sent back to the student for revision.',
                    );
                }
                setPendingDecision(null);
                // The table's queue only drives "next" when the report was opened from the table.
                const nextId = returnHref === ADMIN_REPORTS_TABLE_HREF ? queueNav.next : null;
                setTimeout(
                    () => router.push(nextId ? `/dashboard/admin/reports/verify/${nextId}` : returnHref),
                    1200,
                );
            } else {
                const payload = response ? await response.json().catch(() => ({})) : {};
                const msg =
                    (payload as { message?: string }).message ||
                    (apiAction === 'unlock' ? 'Failed to make report editable' : 'Failed to verify report');
                toast.error(msg);
                setPendingDecision(null);
            }
        } catch (error) {
            console.error('Verification error:', error);
            toast.error('An error occurred');
            setPendingDecision(null);
        } finally {
            setIsVerifying(false);
        }
    };

    const onDecisionConfirmed = () => {
        if (!pendingDecision) return;
        const { apiAction, stage } = pendingDecision;
        // 'close' only ever targets an already-finalised report (that's the point of it), so it
        // doesn't need the same forced-override step reject/unlock use to protect a *live* result.
        const needsForce = apiAction !== 'approve' && apiAction !== 'close' && isFinalised(report);
        if (needsForce && stage === 'confirm') {
            setPendingDecision({ apiAction, stage: 'force' });
            return;
        }
        void executeVerify(apiAction, needsForce);
    };

    const decisionCopy = (apiAction: 'approve' | 'reject' | 'unlock' | 'close') => {
        const who = report?.student?.name || 'the student';
        if (apiAction === 'approve') {
            return {
                title: 'Approve this report?',
                label: 'Approve report',
                body: `Approving publishes the review package for ${who} to the student, partner/NGO, faculty, university and admin views. The student is notified.`,
            };
        }
        if (apiAction === 'reject') {
            return {
                title: 'Reject this report?',
                label: 'Reject report',
                body: `${who} is notified with your notes and the report is marked as needing revision.`,
            };
        }
        if (apiAction === 'close') {
            return {
                title: 'Close this published report?',
                label: 'Close report',
                body: `This retracts ${who}'s report from every published view (impact wall, certificates, leaderboards) and keeps your reason on record. The locked AI/admin score is preserved as a historical record, not deleted.`,
            };
        }
        return {
            title: 'Make this report editable?',
            label: 'Return for edits',
            body: `The report is unlocked so ${who} can revise and resubmit it. Their notes below are shared with them.`,
        };
    };

    const LabelValue = ({ label, value, fullWidth = false }: { label: string; value: unknown; fullWidth?: boolean }) => (
        <div className={clsx("mb-4 flex min-w-0 flex-col", fullWidth && "md:col-span-2")}>
            <span className={clsx(adminDossier.microLabel, "mb-1.5 block tracking-wide")}>{label}</span>
            <div className={clsx(adminDossier.inset, "text-justify")}>
                <AdminFieldBody value={value} />
            </div>
        </div>
    );

    const renderSection1DossierField = (field: Section1DossierField) => (
        <LabelValue key={field.label} label={field.label} value={field.value} fullWidth={field.fullWidth} />
    );

    const section1FacultyEmails = useMemo(
        () => readSection1TeamFacultyEmails(report?.section1 as Record<string, unknown> | undefined),
        [report?.section1],
    );

    if (loading) {
        return (
            <div className={clsx(adminDossier.shell, "flex items-center justify-center p-8")}>
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
            </div>
        );
    }

    if (!report) {
        return (
            <div className={clsx(adminDossier.shell, "flex items-center justify-center p-8")}>
                <div className="text-center">
                    <h2 className="mb-2 text-2xl font-bold text-slate-900">Report Not Found</h2>
                    <button
                        type="button"
                        onClick={() => router.push(returnHref)}
                        className="mt-4 rounded-lg bg-indigo-600 px-4 py-2 font-bold text-white hover:bg-indigo-700"
                    >
                        Go Back
                    </button>
                </div>
            </div>
        );
    }

    if (ciiView) {
        return <CommunityCiiAnalyser publisher="ciel_pk" />;
    }

    return (
        <div className={clsx(adminDossier.shell, "p-0 sm:p-6 lg:p-8")}>
            <div className="max-w-7xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex flex-col items-stretch justify-between gap-3 sm:flex-row sm:items-center">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => router.push(returnHref)}
                            className="flex items-center gap-2 px-4 py-2.5 text-slate-700 hover:bg-white rounded-lg font-medium transition-all"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            Back
                            <span className="hidden text-xs font-normal text-slate-500 sm:inline">to {adminReviewReturnLabel(returnHref)}</span>
                        </button>
                        <Link
                            href="/dashboard/admin/community-service"
                            className="rounded-lg px-3 py-2 text-sm font-semibold text-[#0e7d74] hover:bg-white"
                        >
                            Community Service
                        </Link>
                        <Link
                            href="/dashboard/admin/reports/verify"
                            className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-white"
                        >
                            Student reports
                        </Link>
                        {queueNav.index >= 0 ? (
                            <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-1 py-0.5" aria-label="Queue navigation">
                                <button
                                    type="button"
                                    onClick={() => goToReport(queueNav.prev)}
                                    disabled={!queueNav.prev}
                                    title="Previous report (k)"
                                    aria-label="Previous report"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                >
                                    <ChevronLeft className="h-4 w-4" />
                                </button>
                                <span className="px-1 text-xs font-semibold tabular-nums text-slate-600">
                                    {queueNav.index + 1} / {queueNav.total}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => goToReport(queueNav.next)}
                                    disabled={!queueNav.next}
                                    title="Next report (j)"
                                    aria-label="Next report"
                                    className="inline-flex h-9 w-9 items-center justify-center rounded-md text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                                >
                                    <ChevronRight className="h-4 w-4" />
                                </button>
                            </div>
                        ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <span className="rounded-xl border border-[#c9deb9] bg-[#eaf2df] px-4 py-2 text-xs font-semibold uppercase tracking-widest text-[#0c312d]">
                            Admin report review
                        </span>
                        <span className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold uppercase tracking-widest text-slate-600">
                            Super admin
                        </span>
                    </div>
                </div>
                {/* One card: preview strip, the Impact Package, review notices and the final decision */}
                <div className="mb-20 overflow-hidden rounded-3xl border border-[#ced6ca] bg-[#f0efe8] shadow-sm">
                <div className="flex flex-wrap items-center gap-2 border-b border-[#d9dfd4] bg-[#fffef9] px-5 py-3 sm:px-7">
                    <span className={clsx(adminDossier.microLabel, "shrink-0 text-[#61716c]")}>Preview package as</span>
                    <div className="flex flex-wrap gap-1.5">
                        {(
                            [
                                ["admin", "CIEL PK Admin (you)"],
                                ["student", "Student"],
                                ["faculty", "Faculty"],
                                ["university", "University"],
                                ["partner", "Partner / NGO"],
                                ["public", "Public visitor"],
                            ] as [ImpactPackageAudience, string][]
                        ).map(([value, label]) => (
                            <button
                                key={value}
                                type="button"
                                onClick={() => setPreviewAudience(value)}
                                className={clsx(
                                    "rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                                    previewAudience === value
                                        ? "bg-[#0c312d] text-white shadow-sm"
                                        : "bg-[#f0efe8] text-[#61716c] hover:bg-[#e6ebdf]",
                                )}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                    {previewAudience !== "admin" ? (
                        <span className="ml-auto text-[11px] font-medium text-amber-700">
                            Preview only — your own admin access and the decision buttons below are unaffected.
                        </span>
                    ) : null}
                </div>
                <AdminReviewPackageStrip
                    reportId={String(params.reportId)}
                    report={report as unknown as Record<string, unknown>}
                    fallbackFiles={evidenceFiles}
                    highlight={packageView}
                    audience={previewAudience}
                    embedded
                    initialDoc={
                        packageDoc === "flashcard" ||
                        packageDoc === "report" ||
                        packageDoc === "evidence" ||
                        packageDoc === "analysis"
                            ? packageDoc
                            : null
                    }
                />
                {(report.private_candidate || report.review_route === "ciel_pk") ? (
                    <div className="mx-5 mb-5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-950 sm:mx-7">
                        <p className="font-semibold">Private candidate route — CIEL PK reviews this report.</p>
                        <p className="mt-1 text-violet-800">
                            Run the AI analyzer, confirm the final score, then publish. Faculty does not review this listing.
                        </p>
                        <Link
                            href={`/dashboard/admin/reports/verify/${params.reportId}?view=cii-v4-5`}
                            className="mt-2 inline-flex font-semibold text-[#0e7d74] underline"
                        >
                            Open CIEL PK AI analyzer
                        </Link>
                    </div>
                ) : null}

                {/* Quality Insight Banner */}
                {qualityAlerts.length > 0 && (
                    <div className="mx-5 mb-5 rounded-2xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-6 sm:mx-7">
                        <div className="flex items-center gap-3 mb-4">
                            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-lg shadow-amber-200">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <h2 className="text-lg font-black text-slate-900 leading-none">Impact Quality Insights</h2>
                                <p className="text-xs text-amber-700 font-bold mt-1 uppercase tracking-wider">
                                    {section11Audit ? "AI-Driven Audit + Automated Checks" : "AI-Driven Automated Checks"}
                                </p>
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                            {qualityAlerts.map((alert, idx) => (
                                <div key={idx} className={clsx(
                                    "p-3 rounded-2xl border flex items-start gap-3 transition-all",
                                    alert.severity === 'error' ? "bg-red-50 border-red-100 text-red-700" : "bg-white border-amber-100 text-amber-700"
                                )}>
                                    <div className={clsx(
                                        "w-2 h-2 rounded-full mt-1.5 shrink-0",
                                        alert.severity === 'error' ? "bg-red-500" : "bg-amber-500"
                                    )} />
                                    <p className="text-xs font-bold leading-relaxed">{alert.message}</p>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Report sections (form tabs 1–9) + flash/print (10) */}
                {SHOW_ADMIN_LEGACY_DOSSIER ? (
                <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
                    {/* Sticky table of contents */}
                    <div className="space-y-4 lg:sticky lg:top-8 lg:col-span-3">
                        <div className={clsx(adminDossier.card, "p-5 sm:p-6")}>
                            <div className="mb-4 flex items-center justify-between gap-2">
                                <h3 className={clsx(adminDossier.microLabel, "flex items-center gap-2 tracking-widest text-slate-400")}>
                                    <List className="h-4 w-4 text-indigo-600" strokeWidth={2} />
                                    Report review
                                </h3>
                                <div className="flex gap-1">
                                    <button
                                        type="button"
                                        onClick={expandReportSections}
                                        className="rounded-lg px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-indigo-700 hover:bg-indigo-50"
                                    >
                                        Expand
                                    </button>
                                    <button
                                        type="button"
                                        onClick={collapseReportSections}
                                        className="rounded-lg px-2 py-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 hover:bg-slate-100"
                                    >
                                        Collapse
                                    </button>
                                </div>
                            </div>
                            <p className={clsx(adminDossier.microLabel, "mb-2 text-slate-400")}>Sections 1–9</p>
                            <div className="space-y-0.5">
                                {REPORT_REVIEW_NAV_SECTIONS.map((section) => {
                                    const isActive = activeSectionId === section.id;
                                    return (
                                        <button
                                            key={section.id}
                                            type="button"
                                            onClick={() => scrollToSection(section.id)}
                                            className={clsx(adminDossier.tocBtn, isActive && adminDossier.tocBtnActive)}
                                        >
                                            <section.icon
                                                className={clsx(adminDossier.navIcon, isActive && adminDossier.navIconActive)}
                                                strokeWidth={2}
                                            />
                                            <span className={clsx(adminDossier.navText, isActive && adminDossier.navTextActive)}>
                                                {section.wizard}. {section.label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <div className="my-4 border-t border-slate-100" />
                            <p className={clsx(adminDossier.microLabel, "mb-2 text-slate-400")}>Print dossier</p>
                            <button
                                type="button"
                                onClick={() => scrollToSection(PRINT_DOSSIER_NAV_SECTION.id)}
                                className={clsx(
                                    adminDossier.tocBtn,
                                    activeSectionId === PRINT_DOSSIER_NAV_SECTION.id && adminDossier.tocBtnActive,
                                )}
                            >
                                <PRINT_DOSSIER_NAV_SECTION.icon
                                    className={clsx(
                                        adminDossier.navIcon,
                                        activeSectionId === PRINT_DOSSIER_NAV_SECTION.id && adminDossier.navIconActive,
                                    )}
                                    strokeWidth={2}
                                />
                                <span
                                    className={clsx(
                                        adminDossier.navText,
                                        activeSectionId === PRINT_DOSSIER_NAV_SECTION.id && adminDossier.navTextActive,
                                    )}
                                >
                                    {PRINT_DOSSIER_NAV_SECTION.wizard}. {PRINT_DOSSIER_NAV_SECTION.label}
                                    {!sectionOpen.section11 ? (
                                        <span className="ml-1 text-xs font-normal text-slate-400">(collapsed)</span>
                                    ) : null}
                                </span>
                            </button>
                        </div>

                        {/* Quick Status Summary */}
                        <div className={adminDossier.hub}>
                            <p className="mb-3 text-[10px] font-semibold uppercase tracking-widest text-slate-400">Decision hub</p>
                            <div className="space-y-4">
                                <div className="border-b border-white/10 pb-4">
                                    <p className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-400">
                                        <BarChart3 className="h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden />
                                        CII index (institutional)
                                    </p>
                                    {ciiSnapshot ? (
                                        <>
                                            <p className="text-2xl font-bold tabular-nums tracking-tight text-white">
                                                {ciiSnapshot.totalScore}
                                                <span className="text-lg font-semibold text-slate-400">/{ciiScoreMax}</span>
                                            </p>
                                            <p className="mt-1 line-clamp-3 text-[11px] font-medium leading-snug text-slate-400">
                                                {ciiSnapshot.level}
                                            </p>
                                        </>
                                    ) : (
                                        <p className="text-sm font-medium text-slate-500">—</p>
                                    )}
                                </div>
                                <div>
                                    <p className="mb-1 text-xs font-medium text-slate-400">Reflection competency avg.</p>
                                    <p className="text-2xl font-bold tabular-nums tracking-tight">
                                        {report.section9?.competency_scores
                                            ? (
                                                  Object.values(report.section9.competency_scores as Record<string, unknown>).reduce(
                                                      (a: number, b: unknown) => a + Number(b || 0),
                                                      0,
                                                  ) / 12
                                              ).toFixed(1)
                                            : "0.0"}
                                        <span className="text-lg font-semibold text-slate-500">/5.0</span>
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => {
                                        const el = document.getElementById("actions");
                                        el?.scrollIntoView({ behavior: "smooth" });
                                    }}
                                    className="w-full rounded-xl bg-indigo-500 py-3 text-sm font-semibold text-white shadow-lg shadow-black/25 transition-colors hover:bg-indigo-400"
                                >
                                    Jump to action
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* All Sections rendered vertically */}
                    <div className="space-y-6 lg:col-span-9 sm:space-y-7">
                        {/* Section 1 */}
                        <div id="section1" className={sectionCardClass("section1")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Users className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>01. Participation profile</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section1"
                                    isOpen={Boolean(sectionOpen.section1)}
                                    onToggle={() => toggleSection("section1")}
                                />
                            </div>

                            {sectionOpen.section1 ? (
                            <div id="section1-panel" className="space-y-5">
                                <LabelValue label="Participation Type" value={report.section1?.participation_type} />
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Privacy consent" value={report.section1?.privacy_consent} />
                                    <LabelValue label="Faculty supervisor email" value={section1ParticipationDisplay?.facultySupervisorEmail || report.section1?.faculty_supervisor_email} />
                                    <LabelValue label="Attendance verification status" value={section1ParticipationDisplay?.attendanceVerificationStatus || report.section1?.attendance_verification_status} />
                                    <LabelValue label="Attendance requested at" value={report.section1?.attendance_verification_requested_at} />
                                    <LabelValue label="Attendance verification locked" value={report.section1?.attendance_verification_locked} />
                                    <LabelValue label="Email notified" value={report.section1?.attendance_verification_email_notified} />
                                    <LabelValue label="Review checklist" value={report.section1?.review_checked} fullWidth />
                                    <LabelValue label="Verified summary" value={report.section1?.verified_summary} fullWidth />
                                    <LabelValue label="Primary faculty email" value={section1FacultyEmails.primary} />
                                    <LabelValue label="Secondary faculty email" value={section1FacultyEmails.secondary} />
                                </div>
                                {reportAuthorParticipation && !reportAuthorParticipation.isTeamLeadAuthor ? (
                                    <div className="mt-4">
                                        <h3 className="mb-3 border-b border-slate-100 pb-1 text-sm font-bold text-slate-800">
                                            Report author (filing student)
                                        </h3>
                                        <Section1ParticipantProfileGrid
                                            participant={normalizeSection1ParticipantRow(
                                                reportAuthorParticipation.memberIndex >= 0
                                                    ? report.section1?.team_members?.[reportAuthorParticipation.memberIndex]
                                                    : report.section1?.team_lead,
                                            )}
                                            hoursDisplay={
                                                section1ParticipationDisplay && reportAuthorParticipation.memberIndex >= 0
                                                    ? section1ParticipationDisplay.memberHoursLine(
                                                          reportAuthorParticipation.memberIndex,
                                                          report.section1?.team_members?.[reportAuthorParticipation.memberIndex]
                                                              ?.hours,
                                                      )
                                                    : section1ParticipationDisplay?.teamLeadHours
                                            }
                                            renderField={renderSection1DossierField}
                                        />
                                    </div>
                                ) : null}
                                <div className="mt-4">
                                    <h3 className="mb-3 border-b border-slate-100 pb-1 text-sm font-bold text-slate-800">Team lead</h3>
                                    <Section1ParticipantProfileGrid
                                        participant={report.section1?.team_lead}
                                        hoursDisplay={section1ParticipationDisplay?.teamLeadHours || report.section1?.team_lead?.hours}
                                        renderField={renderSection1DossierField}
                                    />
                                </div>
                                {report.section1?.team_members && report.section1.team_members.length > 0 && (
                                    <div className="mt-4 space-y-4">
                                        <h3 className="border-b border-slate-100 pb-1 text-sm font-bold text-slate-800">
                                            Team members ({report.section1.team_members.length})
                                        </h3>
                                        {adminRecordArray(report.section1.team_members).map((member, index) => (
                                            <div key={index} className="rounded-2xl border border-slate-100 bg-white p-4 shadow-sm">
                                                <p className="mb-3 text-sm font-bold text-slate-900">
                                                    {String(member.fullName || member.name || `Member ${index + 1}`)}
                                                </p>
                                                <Section1ParticipantProfileGrid
                                                    participant={member}
                                                    hoursDisplay={
                                                        section1ParticipationDisplay?.memberHoursLine(index, member.hours) ||
                                                        (member.hours != null ? String(member.hours) : undefined)
                                                    }
                                                    renderField={renderSection1DossierField}
                                                />
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {report.section1?.metrics ? (
                                    <div className="mt-4">
                                        <h3 className={clsx(adminDossier.microLabel, "mb-3 border-b border-slate-100 pb-2 text-slate-400")}>
                                            Engagement metrics
                                        </h3>
                                        <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                            <LabelValue label="Total verified hours" value={displayReportHours(report.section1.metrics.total_verified_hours, report.section1.attendance_logs)} />
                                            <LabelValue label="Verified session count" value={report.section1.metrics.verified_session_count} />
                                            <LabelValue label="Total active days" value={report.section1.metrics.total_active_days} />
                                            <LabelValue label="Engagement span" value={report.section1.metrics.engagement_span} />
                                            <LabelValue label="Attendance frequency" value={report.section1.metrics.attendance_frequency} />
                                            <LabelValue label="Weekly continuity" value={report.section1.metrics.weekly_continuity} />
                                            <LabelValue label="EIS score" value={report.section1.metrics.eis_score} />
                                            <LabelValue label="Engagement category" value={report.section1.metrics.engagement_category} />
                                            <LabelValue label="HEC compliance" value={report.section1.metrics.hec_compliance} />
                                            <div className="mb-4 flex min-w-0 flex-col md:col-span-2">
                                                <span className={clsx(adminDossier.microLabel, "mb-1.5 block tracking-wide")}>
                                                    Red flags
                                                </span>
                                                <div className={clsx(adminDossier.inset, "text-justify")}>
                                                    <RedFlagsSummaryList flags={report.section1.metrics.redFlags} />
                                                </div>
                                            </div>
                                            {engagementIndividualMetricsHaveTableRows(report.section1.metrics.individual_metrics) ? (
                                                <div className="mb-4 flex min-w-0 flex-col md:col-span-2">
                                                    <span className={clsx(adminDossier.microLabel, "mb-1.5 block tracking-wide")}>
                                                        Individual metrics
                                                    </span>
                                                    <EngagementIndividualMetricsTable
                                                        report={report}
                                                        value={report.section1.metrics.individual_metrics}
                                                        insetClassName={clsx(adminDossier.inset, "p-0 overflow-hidden")}
                                                    />
                                                </div>
                                            ) : (
                                                <LabelValue
                                                    label="Individual metrics"
                                                    value={report.section1.metrics.individual_metrics}
                                                    fullWidth
                                                />
                                            )}
                                            <LabelValue label="Non-compliant" value={report.section1.metrics.isNonCompliant} />
                                        </div>
                                    </div>
                                ) : null}

                                {report.section1?.attendance_logs && report.section1.attendance_logs.length > 0 && (
                                    <div className="mt-6">
                                        <h3 className={clsx(adminDossier.microLabel, "mb-3 border-b border-slate-100 pb-2 text-slate-400")}>
                                            Attendance & evidence logs
                                        </h3>
                                        <AttendanceLogsDossierTable
                                            logs={report.section1.attendance_logs}
                                            participantNames={buildSection1AttendanceParticipantNameMap({
                                                section1: report.section1,
                                                student: report.student,
                                            })}
                                            headerClassName={clsx(
                                                "text-[9px] font-black uppercase tracking-widest text-white",
                                                "bg-slate-900",
                                            )}
                                        />
                                    </div>
                                )}
                            </div>
                            ) : null}
                        </div>

                        {/* Section 2 */}
                        <div id="section2" className={sectionCardClass("section2")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <FileText className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>02. Project context</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section2"
                                    isOpen={Boolean(sectionOpen.section2)}
                                    onToggle={() => toggleSection("section2")}
                                />
                            </div>

                            {sectionOpen.section2 ? (
                            <div id="section2-panel" className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-5">
                                        <div className={clsx(adminDossier.sectionIcon, "h-10 w-10")}>
                                            <Building2 className="h-5 w-5" strokeWidth={1.75} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className={clsx(adminDossier.microLabel, "mb-1 text-slate-400")}>Partner organization</p>
                                            <AdminFieldBody
                                                value={projectContextDisplay.partnerOrganization}
                                            />
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-5">
                                        <div className={clsx(adminDossier.sectionIcon, "h-10 w-10")}>
                                            <MapPin className="h-5 w-5" strokeWidth={1.75} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className={clsx(adminDossier.microLabel, "mb-1 text-slate-400")}>Project location</p>
                                            <AdminFieldBody value={projectContextDisplay.projectLocation} />
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-5">
                                        <div className={clsx(adminDossier.sectionIcon, "h-10 w-10")}>
                                            <Calendar className="h-5 w-5" strokeWidth={1.75} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className={clsx(adminDossier.microLabel, "mb-1 text-slate-400")}>Timeline</p>
                                            <p className="text-sm font-medium text-slate-800">{projectContextDisplay.timelineLabel}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-start gap-4 rounded-2xl border border-slate-100 bg-slate-50/90 p-5">
                                        <div className={clsx(adminDossier.sectionIcon, "h-10 w-10")}>
                                            <ClockIcon className="h-5 w-5" strokeWidth={1.75} />
                                        </div>
                                        <div className="min-w-0">
                                            <p className={clsx(adminDossier.microLabel, "mb-1 text-slate-400")}>Credit hours</p>
                                            <p className="text-sm font-medium text-slate-800">{projectContextDisplay.creditHoursLabel}</p>
                                        </div>
                                    </div>
                                </div>

                                {projectBlueprintRows.length > 0 ? (
                                    <div className="border-t border-slate-100 pt-5">
                                        <h3 className={clsx(adminDossier.microLabel, "mb-3 text-slate-400")}>Opportunity blueprint</h3>
                                        <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                            {projectBlueprintRows.map((row) => (
                                                <LabelValue key={row.label} label={row.label} value={row.value} fullWidth={row.fullWidth} />
                                            ))}
                                        </div>
                                    </div>
                                ) : null}

                                <div className="border-t border-slate-100 pt-5">
                                    <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                        <LabelValue label="Problem category" value={report.section2?.problem_category} />
                                        <LabelValue label="Primary beneficiary" value={report.section2?.primary_beneficiary} />
                                        <LabelValue label="Discipline" value={report.section2?.discipline} />
                                        <LabelValue label="Problem Statement" value={report.section2?.problem_statement} fullWidth />
                                        <LabelValue label="Disciplinary contribution" value={report.section2?.discipline_contribution} fullWidth />
                                        <LabelValue label="Baseline evidence" value={report.section2?.baseline_evidence} fullWidth />
                                        <LabelValue label="Baseline evidence other" value={report.section2?.baseline_evidence_other} fullWidth />
                                        <LabelValue label="Baseline other entries" value={report.section2?.baseline_other_entries} fullWidth />
                                        <LabelValue label="Section summary" value={report.section2?.summary_text} fullWidth />
                                        <div className="col-span-full">
                                            <SafeguardingReviewNotes block={report.section2} />
                                        </div>
                                        {hasRiskBlockContent(report.section2) ? (
                                            <>
                                                <LabelValue label="Risks identified (2.3)" value={riskFactorIds(report.section2?.risk_factors).map(riskFactorLabel).join(", ")} fullWidth />
                                                <LabelValue label="Risk mitigation" value={report.section2?.risk_mitigation} fullWidth />
                                                <LabelValue label="Consent for photos and data (student-reported)" value={consentReportedLabel(report.section2?.risk_consent)} />
                                                <LabelValue label="Safeguarding lead on site" value={report.section2?.risk_safeguarding_lead} />
                                                <LabelValue label="Unresolved risks" value={report.section2?.risk_unresolved} fullWidth />
                                            </>
                                        ) : null}
                                    </div>
                                </div>
                            </div>
                            ) : null}
                        </div>

                        {/* Section 3 */}
                        <div id="section3" className={sectionCardClass("section3")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Target className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>03. SDG mapping</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section3"
                                    isOpen={Boolean(sectionOpen.section3)}
                                    onToggle={() => toggleSection("section3")}
                                />
                            </div>
                            {sectionOpen.section3 ? (
                            <div id="section3-panel" className="space-y-5">
                                <LabelValue label="Contribution logic / purpose" value={report.section3?.contribution_intent_statement} fullWidth />
                                <LabelValue label="Student contribution intent" value={report.section3?.student_contribution_intent_statement} fullWidth />
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Validation status" value={report.section3?.validation_status} />
                                    <LabelValue label="Summary stage" value={report.section3?.summary_stage} />
                                    <LabelValue label="Section summary" value={report.section3?.summary_text} fullWidth />
                                </div>
                                {sdgMappingRows.length > 0 ? (
                                    <div className="rounded-[2rem] border-[3px] border-slate-900 bg-slate-50 p-5 sm:p-6">
                                        <div className="mb-5 flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                                            <div>
                                                <p className={adminDossier.microLabel}>CIEL impact protocol</p>
                                                <h3 className="mt-1 text-xl font-black uppercase tracking-tight text-slate-900">Strategic SDGs</h3>
                                            </div>
                                            <Target className="h-12 w-12 shrink-0 text-slate-900 opacity-10" strokeWidth={1.5} />
                                        </div>
                                        <div className="flex flex-wrap gap-2">
                                            {sdgMappingRows.map((sdg) => (
                                                <span
                                                    key={`chip-${sdg.source}-${sdg.role}-${sdg.goalNumber}`}
                                                    className="inline-flex items-center rounded-xl bg-slate-900 px-3 py-2 text-sm font-black leading-none text-white"
                                                >
                                                    SDG {formatSdgGoalPadded(sdg.goalNumber)}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-4 text-sm font-semibold text-slate-500">
                                        No SDG mapping found in this report payload.
                                    </div>
                                )}
                                {sdgMappingRows.length > 0 && (
                                    <div>
                                        <h3 className={clsx(adminDossier.microLabel, "mb-2 border-b border-slate-100 pb-2 text-slate-400")}>
                                            All aligned SDGs
                                        </h3>
                                        <div className="grid grid-cols-1 gap-3">
                                            {sdgMappingRows.map((sdg) => (
                                                <div key={`${sdg.source}-${sdg.role}-${sdg.goalNumber}`} className="rounded-xl border border-slate-100 bg-slate-50/90 p-3">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="inline-block rounded bg-indigo-600 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">
                                                            Goal {sdg.goalNumber}
                                                        </span>
                                                        <span className="text-sm font-semibold text-slate-800">{sdg.title}</span>
                                                        <span className="rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-slate-500">
                                                            {sdg.source} {sdg.role}
                                                        </span>
                                                    </div>
                                                    {(sdg.targetId || sdg.indicatorId || sdg.justification) && (
                                                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                                                            {[sdg.targetId ? `Target ${sdg.targetId}` : "", sdg.indicatorId ? `Indicator ${sdg.indicatorId}` : "", sdg.justification]
                                                                .filter(Boolean)
                                                                .join(" · ")}
                                                        </p>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                                {report.section3?.registered_secondary_contributions && Object.keys(report.section3.registered_secondary_contributions).length > 0 ? (
                                    <LabelValue
                                        label="Registered secondary SDG contributions (3.1)"
                                        value={Object.entries(report.section3.registered_secondary_contributions)
                                            .sort(([a], [b]) => Number(a) - Number(b))
                                            .map(([goal, text]) => `SDG ${goal}: ${String(text || "").trim() || "— not provided"}`)}
                                        fullWidth
                                    />
                                ) : null}
                                {Array.isArray(report.section3?.secondary_sdgs) && report.section3.secondary_sdgs.length > 0 ? (
                                    <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                        <LabelValue label="Raw secondary SDG entries" value={report.section3.secondary_sdgs} fullWidth />
                                    </div>
                                ) : null}
                            </div>
                            ) : null}
                        </div>

                        {/* Section 4 */}
                        <div id="section4" className={sectionCardClass("section4")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Activity className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>04. Activities & outputs</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section4"
                                    isOpen={Boolean(sectionOpen.section4)}
                                    onToggle={() => toggleSection("section4")}
                                />
                            </div>
                            {sectionOpen.section4 ? (
                            <div id="section4-panel" className="space-y-6">
                                <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
                                    <div className="space-y-4">
                                        <h3 className={clsx(adminDossier.microLabel, "border-b border-slate-100 pb-2 text-slate-400")}>
                                            Engagement details
                                        </h3>
                                        <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                            <LabelValue label="Total Beneficiaries" value={distinctBeneficiaryTotal(report.section4) || undefined} />
                                            <LabelValue label="Total Sessions" value={section4TotalSessions} />
                                            <LabelValue label="Counting method" value={report.section4?.project_summary?.counting_method} />
                                            <LabelValue label="Overall overlap" value={report.section4?.project_summary?.overall_overlap} />
                                            <LabelValue label="Overall delivery mode" value={report.section4?.project_summary?.overall_delivery_mode} />
                                            <LabelValue label="Overall implementation model" value={report.section4?.project_summary?.overall_implementation_model} />
                                            <LabelValue label="Overall geographic reach" value={report.section4?.project_summary?.overall_geographic_reach} />
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <h3 className={clsx(adminDossier.microLabel, "border-b border-slate-100 pb-2 text-slate-400")}>
                                            Core activities
                                        </h3>
                                        {section4Blocks.length > 0 ? (
                                            <div className="space-y-3">
                                                {section4Blocks.map((act, i) => (
                                                    <div key={String(act.id ?? i)} className="rounded-2xl border border-slate-100 bg-slate-50/90 p-4">
                                                        <p className="mb-3 text-sm font-black text-slate-900">
                                                            {String(act.title || `Activity ${i + 1}`)}
                                                        </p>
                                                        <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                                            <LabelValue label="Primary category" value={act.primary_category} />
                                                            <LabelValue label="Sub-category" value={act.sub_category} />
                                                            <LabelValue label="Other category" value={act.other_category_text} />
                                                            <LabelValue label="Status" value={act.status} />
                                                            <LabelValue label="Delivery mode" value={act.delivery_mode} />
                                                            <LabelValue label="Implementation models" value={act.implementation_models} />
                                                            <LabelValue label="Sessions count" value={act.sessions_count} />
                                                            <LabelValue label="Geographic reach" value={act.geographic_reach} />
                                                            <LabelValue label="Geographic sub-category" value={act.geographic_sub_category} />
                                                            <LabelValue label="Description" value={act.description} fullWidth />
                                                            <LabelValue label="Delivery explanation" value={act.delivery_explanation} fullWidth />
                                                            <LabelValue label="Serves beneficiaries" value={act.serves_beneficiaries} />
                                                            <LabelValue label="Beneficiaries reached" value={act.beneficiaries_reached} />
                                                            <LabelValue label="Beneficiary categories" value={act.beneficiary_categories} fullWidth />
                                                            <LabelValue label="Relevance types" value={act.relevance_types} fullWidth />
                                                            <LabelValue label="Overlap status" value={act.overlap_status} />
                                                            <LabelValue label="Beneficiary description" value={act.beneficiary_description} fullWidth />
                                                            <LabelValue label="Site note" value={act.site_note} fullWidth />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        ) : (
                                            <AdminFieldBody value={null} />
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <h3 className={clsx(adminDossier.microLabel, "border-b border-slate-100 pb-2 text-slate-400")}>
                                        Tangible outputs
                                    </h3>
                                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                                        {section4Outputs.length > 0 ? (
                                            section4Outputs.map(({ blockTitle, output, key }) => (
                                                <div key={key} className="rounded-2xl border border-slate-100 bg-slate-50/90 p-4">
                                                    <p className="text-sm font-black text-slate-900">{String(output.title || "Output")}</p>
                                                    <p className={clsx(adminDossier.microLabel, "mt-1 text-slate-400")}>{String(blockTitle)}</p>
                                                    <div className={clsx("mt-3", VERIFY_DOSSIER_FIELD_GRID)}>
                                                        <LabelValue label="Type" value={output.type} />
                                                        <LabelValue label="Quantity" value={output.quantity} />
                                                        <LabelValue label="Unit" value={output.unit} />
                                                        <LabelValue label="Shared" value={output.is_shared} />
                                                        <LabelValue label="Verification note" value={output.verification_note} fullWidth />
                                                    </div>
                                                </div>
                                            ))
                                        ) : (
                                            <div className="rounded-2xl border border-slate-100 bg-slate-50/90 p-4">
                                                <AdminFieldBody value={null} />
                                            </div>
                                        )}
                                    </div>
                                </div>
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Project implementation explanation" value={report.section4?.project_summary?.project_implementation_explanation} fullWidth />
                                    <LabelValue label="Section summary" value={report.section4?.summary_text} fullWidth />
                                </div>
                                <div id="section5" className="scroll-mt-8 space-y-6 border-t border-slate-100 pt-6">
                                    <div className="flex items-center gap-3">
                                        <div className={adminDossier.sectionIcon}>
                                            <TrendingUp className="h-6 w-6" strokeWidth={1.75} />
                                        </div>
                                        <div>
                                            <p className={clsx(adminDossier.microLabel, "text-indigo-600")}>Section 4 · Part B</p>
                                            <h3 className="text-lg font-bold tracking-tight text-slate-900">Outcomes & results</h3>
                                        </div>
                                    </div>
                                {Array.isArray(report.section5?.measurable_outcomes) && report.section5.measurable_outcomes.length > 0 ? (
                                    <div className="space-y-4">
                                        <h3 className={clsx(adminDossier.microLabel, "border-b border-slate-100 pb-2 text-slate-400")}>
                                            Measurable outcome details
                                        </h3>
                                        <div className="grid grid-cols-1 gap-4">
                                            {adminRecordArray(report.section5.measurable_outcomes).map((outcome, index) => (
                                                <div key={String(outcome?.id ?? index)} className="rounded-2xl border border-slate-100 bg-slate-50/90 p-5">
                                                    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                                                        <div>
                                                            <p className={clsx(adminDossier.microLabel, "text-slate-400")}>Outcome {index + 1}</p>
                                                            <p className="mt-1 text-base font-bold text-slate-900">
                                                                {String(outcome?.metric_other || outcome?.metric || outcome?.outcome_area_other || outcome?.outcome_area || "Measured outcome")}
                                                            </p>
                                                        </div>
                                                        <span className="rounded-full border border-indigo-100 bg-white px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-700">
                                                            {Array.isArray(outcome?.confidence_level) && outcome.confidence_level.length
                                                                ? outcome.confidence_level.join(", ")
                                                                : String(outcome?.confidence_level || "Confidence not provided")}
                                                        </span>
                                                    </div>
                                                    <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                                        <LabelValue label="Outcome area" value={outcome?.outcome_area_other || outcome?.outcome_area} />
                                                        <LabelValue label="Metric category" value={outcome?.metric_category} />
                                                        <LabelValue label="Outcome sub-category" value={outcome?.outcome_sub_category} />
                                                        <LabelValue label="Unit" value={outcome?.unit_other || outcome?.unit} />
                                                        <LabelValue label="Baseline" value={outcome?.baseline} />
                                                        <LabelValue label="Endline / achieved" value={outcome?.endline} />
                                                        <LabelValue label="Measurement explanation" value={outcome?.measurement_explanation} fullWidth />
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                ) : null}
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Observed Change" value={report.section5?.observed_change} fullWidth />
                                    <LabelValue label="Challenges" value={report.section5?.challenges} fullWidth />
                                    <LabelValue label="Section Summary" value={report.section5?.summary_text} fullWidth />
                                </div>
                                </div>
                            </div>
                            ) : null}
                        </div>

                        {/* Section 6 — wizard 5 */}
                        <div id="section6" className={sectionCardClass("section6")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Package className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>05. Resources</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section6"
                                    isOpen={Boolean(sectionOpen.section6)}
                                    onToggle={() => toggleSection("section6")}
                                />
                            </div>
                            {sectionOpen.section6 ? (
                            <div id="section6-panel" className="space-y-5">
                                <LabelValue label="Used external resources" value={report.section6?.use_resources} />
                                {report.section6?.resources && report.section6.resources.length > 0 && (
                                    <div className="mt-4 overflow-x-auto">
                                        <table className="min-w-[620px] w-full border-collapse border border-slate-200 text-sm">
                                            <thead>
                                                <tr className="bg-slate-50 text-left">
                                                    <th className="border border-slate-200 p-2">Type</th>
                                                    <th className="border border-slate-200 p-2">Amount</th>
                                                    <th className="border border-slate-200 p-2">Source</th>
                                                    <th className="border border-slate-200 p-2">Purpose</th>
                                                    <th className="border border-slate-200 p-2">Verification</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {adminRecordArray(report.section6.resources).map((r, i) => (
                                                    <tr key={i}>
                                                        <td className="border border-slate-200 p-2">{String(r.type_other || r.type || "")}</td>
                                                        <td className="border border-slate-200 p-2">{String(r.amount || "")} {String(r.unit_other || r.unit || "")}</td>
                                                        <td className="border border-slate-200 p-2">
                                                            {[...(Array.isArray(r.sources) ? r.sources : []), r.source_other || r.source]
                                                                .filter(Boolean)
                                                                .join(", ")}
                                                        </td>
                                                        <td className="border border-slate-200 p-2">{String(r.purpose || "")}</td>
                                                        <td className="border border-slate-200 p-2">{Array.isArray(r.verification) ? r.verification.join(", ") : String(r.verification || "")}</td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                )}
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Resource evidence files" value={report.section6?.evidence_files} fullWidth />
                                    <LabelValue label="Section summary" value={report.section6?.summary_text} fullWidth />
                                </div>
                            </div>
                            ) : null}
                        </div>

                        {/* Section 7 */}
                        <div id="section7" className={sectionCardClass("section7")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Handshake className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>06. Partnerships</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section7"
                                    isOpen={Boolean(sectionOpen.section7)}
                                    onToggle={() => toggleSection("section7")}
                                />
                            </div>
                            {sectionOpen.section7 ? (
                            <div id="section7-panel" className="space-y-5">
                                <LabelValue label="Has partners" value={report.section7?.has_partners} />
                                {report.section7?.partners && report.section7.partners.length > 0 && (
                                    <div className="space-y-2">
                                        {adminRecordArray(report.section7.partners).map((p, i) => (
                                            <div
                                                key={i}
                                                className="rounded-xl border border-slate-100 bg-slate-50/90 p-3 text-sm text-slate-800"
                                            >
                                                <span className="font-semibold text-slate-900">{String(p.name || "")}</span>{" "}
                                                <span className="text-slate-500">({String(p.type_other || p.type || "")})</span>
                                                {[p.pakistan_contact_name, p.pakistan_contact_number, p.pakistan_contact_email].some(Boolean) && (
                                                    <div className="mt-1.5 space-y-0.5 text-slate-600 text-xs">
                                                        {Boolean(p.pakistan_contact_name) && <div>Contact (Pakistan): {String(p.pakistan_contact_name)}</div>}
                                                        {Boolean(p.pakistan_contact_number) && (
                                                            <div>
                                                                Phone:{" "}
                                                                {formatSection7PakistanDialForDisplay(p.pakistan_contact_number)}
                                                            </div>
                                                        )}
                                                        {Boolean(p.pakistan_contact_email) && <div>Email: {String(p.pakistan_contact_email)}</div>}
                                                    </div>
                                                )}
                                                {Boolean(p.role) && (
                                                    <div className="mt-1.5 text-slate-600">Role: {Array.isArray(p.role) ? p.role.join(", ") : String(p.role)}</div>
                                                )}
                                                {Boolean(p.contribution) && (
                                                    <div className="mt-1.5 text-slate-600">
                                                        Contributions: {Array.isArray(p.contribution) ? p.contribution.join(", ") : String(p.contribution)}
                                                    </div>
                                                )}
                                                {Boolean(p.verification) && (
                                                    <div className="mt-1.5 text-slate-600">Verification: {String(p.verification)}</div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Formalization status" value={report.section7?.formalization_status} fullWidth />
                                    <LabelValue label="Formalization files" value={report.section7?.formalization_files} fullWidth />
                                    <LabelValue label="Section summary" value={report.section7?.summary_text} fullWidth />
                                </div>
                            </div>
                            ) : null}
                        </div>

                        {/* Section 8 */}
                        <div id="section8" className={sectionCardClass("section8")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <FileText className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>07. Evidence</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section8"
                                    isOpen={Boolean(sectionOpen.section8)}
                                    onToggle={() => toggleSection("section8")}
                                />
                            </div>
                            {sectionOpen.section8 ? (
                            <div id="section8-panel" className="space-y-5">
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Has evidence" value={report.section8?.has_evidence} />
                                    <LabelValue label="Media visibility" value={mediaVisibilityTitle(report.section8?.media_visible) || "Restricted"} />
                                    <LabelValue label="Public share permission" value={isPublicMediaVisibility(report.section8?.media_visible) ? (hasPublicSharePermission(report.section8) ? "Confirmed" : "Pending") : "Not required"} />
                                    <LabelValue label="Partner verification" value={report.section8?.partner_verification} />
                                    <LabelValue label="Partner verification type" value={report.section8?.partner_verification_type} />
                                </div>
                                <LabelValue label="Description" value={report.section8?.description} fullWidth />
                                <LabelValue label="Evidence types" value={report.section8?.evidence_types} fullWidth />
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Authentic evidence" value={report.section8?.ethical_compliance?.authentic} />
                                    <LabelValue label="Informed consent" value={report.section8?.ethical_compliance?.informed_consent} />
                                    <LabelValue label="No harm" value={report.section8?.ethical_compliance?.no_harm} />
                                    <LabelValue label="Privacy respected" value={report.section8?.ethical_compliance?.privacy_respected} />
                                    <LabelValue label="Partner verification files" value={report.section8?.partner_verification_files} fullWidth />
                                    <LabelValue label="Section summary" value={report.section8?.summary_text} fullWidth />
                                </div>

                                <div>
                                    <h3 className={clsx(adminDossier.microLabel, "mb-3 text-slate-400")}>Evidence files</h3>
                                    <ReportEvidenceGallery files={evidenceFiles} emptyLabel="No files attached to this submission." />
                                </div>
                            </div>
                            ) : null}
                        </div>

                        {/* Section 9 */}
                        <div id="section9" className={sectionCardClass("section9")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <MessageSquare className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>08. Reflection & growth</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section9"
                                    isOpen={Boolean(sectionOpen.section9)}
                                    onToggle={() => toggleSection("section9")}
                                />
                            </div>
                            {sectionOpen.section9 ? (
                            <div id="section9-panel" className="space-y-6">
                                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                    <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-5">
                                        <p className={clsx(adminDossier.microLabel, "mb-2 text-indigo-700")}>Academic integration</p>
                                        <AdminFieldBody value={report.section9?.academic_integration} />
                                    </div>
                                    <div className="rounded-2xl border border-slate-200 bg-slate-50/90 p-5">
                                        <p className={clsx(adminDossier.microLabel, "mb-2 text-slate-500")}>Competency average (12 items)</p>
                                        <p className="text-lg font-semibold tabular-nums text-slate-900">
                                            {report.section9?.competency_scores
                                                ? (
                                                      Object.values(report.section9.competency_scores as Record<string, unknown>).reduce(
                                                          (a: number, b: unknown) => a + Number(b || 0),
                                                          0,
                                                      ) / 12
                                                  ).toFixed(1)
                                                : "0.0"}{" "}
                                            <span className="text-sm font-medium text-slate-500">/ 5.0</span>
                                        </p>
                                    </div>
                                </div>

                                <LabelValue label="Disciplinary / academic application" value={report.section9?.academic_application} fullWidth />
                                <LabelValue label="Personal learning & insights" value={report.section9?.personal_learning} fullWidth />
                                <LabelValue label="Sustainability & systems reflection" value={report.section9?.sustainability_reflection} fullWidth />
                                {report.section9?.competency_scores ? (
                                    <div className="rounded-2xl border border-slate-100 bg-slate-50/90 p-4">
                                        <h3 className={clsx(adminDossier.microLabel, "mb-3 border-b border-slate-100 pb-2 text-slate-400")}>
                                            Individual competency scores
                                        </h3>
                                        <CompetencyScoresTable scores={report.section9.competency_scores} className="-mx-1" />
                                    </div>
                                ) : null}
                                <LabelValue label="Section summary" value={report.section9?.summary_text} fullWidth />
                            </div>
                            ) : null}
                        </div>

                        {/* Section 10 */}
                        <div id="section10" className={sectionCardClass("section10")}>
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <Activity className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <h2 className={adminDossier.sectionTitle}>09. Sustainability</h2>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section10"
                                    isOpen={Boolean(sectionOpen.section10)}
                                    onToggle={() => toggleSection("section10")}
                                />
                            </div>
                            {sectionOpen.section10 ? (
                            <div id="section10-panel" className="space-y-5">
                                <div className={VERIFY_DOSSIER_FIELD_GRID}>
                                    <LabelValue label="Continuation status" value={report.section10?.continuation_status} />
                                    <LabelValue label="Mechanisms" value={report.section10?.mechanisms} fullWidth />
                                    <LabelValue label="Sustainability details" value={report.section10?.continuation_details} fullWidth />
                                    <LabelValue label="Scaling potential" value={report.section10?.scaling_potential} fullWidth />
                                    <LabelValue label="Policy influence" value={report.section10?.policy_influence} fullWidth />
                                    <LabelValue label="Section summary" value={report.section10?.summary_text} fullWidth />
                                    {followupSummaryRows(report.section10, { includeEmail: true }).map((row) => (
                                        <LabelValue key={row.label} label={row.label} value={row.value} fullWidth={row.fullWidth} />
                                    ))}
                                </div>
                                <AdminReportFollowUpCard reportId={String(report.id)} />
                            </div>
                            ) : null}
                        </div>

                        {/* Print dossier — collapsed until admin opens it */}
                        <div
                            id="section11"
                            className={clsx(sectionCardClass("section11"), "relative overflow-hidden p-8 shadow-md sm:p-10 md:p-12")}
                        >
                            <div className="mb-5 flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                                <div className="flex min-w-0 flex-1 items-center gap-3">
                                    <div className={adminDossier.sectionIcon}>
                                        <FileText className="h-6 w-6" strokeWidth={1.75} />
                                    </div>
                                    <div className="min-w-0">
                                        <p className={clsx(adminDossier.microLabel, "mb-1 text-indigo-600")}>Print dossier</p>
                                        <h2 className={adminDossier.sectionTitle}>10. Executive impact dossier</h2>
                                        <p className="mt-1 text-sm text-slate-500">
                                            Full print layout — flash card view, separate from sections 1–9. Open only when you need the executive summary.
                                        </p>
                                    </div>
                                </div>
                                <SectionCollapseTrigger
                                    sectionId="section11"
                                    isOpen={Boolean(sectionOpen.section11)}
                                    onToggle={() => toggleSection("section11")}
                                />
                            </div>
                            {sectionOpen.section11 ? (
                            <div id="section11-panel" className="relative z-10">
                                <div className="pointer-events-none absolute right-0 top-0 p-6 opacity-[0.04] sm:p-8">
                                    <FileText className="h-48 w-48 text-slate-900 sm:h-64 sm:w-64" />
                                </div>
                                <div className="text-left">
                                    <ReportPrintView projectData={report.opportunity} reportData={{ ...report }} showCiiSections />
                                </div>
                            </div>
                            ) : (
                            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/90 px-4 py-8 text-center">
                                <p className="text-sm font-medium text-slate-600">
                                    Print dossier is collapsed so you can focus on report sections above.
                                </p>
                                <button
                                    type="button"
                                    onClick={openPrintDossier}
                                    className="mt-4 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-indigo-700"
                                >
                                    <FileText className="h-4 w-4" strokeWidth={2} />
                                    Open print dossier
                                </button>
                            </div>
                            )}
                        </div>
                    </div>
                </div>
                ) : null}

                <div
                    id="actions"
                    className="relative scroll-mt-8 border-t border-[#d9dfd4] bg-[#fffef9]"
                >
                    {/* Student, opportunity and status: one header for the decision below */}
                    <div className="flex flex-col gap-6 border-b border-[#d9dfd4] p-6 sm:p-8 lg:flex-row lg:items-start lg:justify-between">
                        <div className="flex min-w-0 items-start gap-4 sm:gap-5">
                            <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full border-4 border-[#e6ebdf] bg-[#0c312d] font-serif text-xl font-bold text-[#d9ed93]">
                                {report.student.name.charAt(0)}
                            </div>
                            <div className="min-w-0">
                                <h2 className="text-2xl font-bold tracking-tight text-[#143f3b]">{report.student.name}</h2>
                                <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1.5 text-sm font-medium text-[#61716c]">
                                    {report.student.email ? (
                                        <span className="flex min-w-0 items-center gap-2">
                                            <User className="h-4 w-4 shrink-0 text-[#8c9f94]" aria-hidden />
                                            <span className="break-all">{report.student.email}</span>
                                        </span>
                                    ) : null}
                                    {report.student.university ? (
                                        <span className="flex items-center gap-2">
                                            <Building2 className="h-4 w-4 shrink-0 text-[#8c9f94]" aria-hidden />
                                            {report.student.university}
                                        </span>
                                    ) : null}
                                    {report.submission_date ? (
                                        <span className="flex items-center gap-2">
                                            <Calendar className="h-4 w-4 shrink-0 text-[#8c9f94]" aria-hidden />
                                            Submitted{" "}
                                            {new Date(report.submission_date).toLocaleDateString("en-US", {
                                                month: "long",
                                                day: "numeric",
                                                year: "numeric",
                                            })}
                                        </span>
                                    ) : null}
                                </div>
                                {report.opportunity?.title ? (
                                    <div className="mt-4 inline-flex max-w-full flex-col rounded-xl border border-[#d9dfd4] bg-[#f6f7ee] px-4 py-2.5">
                                        <span className={clsx(adminDossier.microLabel, "text-[#61716c]")}>Opportunity</span>
                                        <span className="truncate text-base font-bold text-[#143f3b]">{report.opportunity.title}</span>
                                        {report.opportunity.organization ? (
                                            <span className="truncate text-xs font-medium text-[#61716c]">{report.opportunity.organization}</span>
                                        ) : null}
                                    </div>
                                ) : null}
                            </div>
                        </div>

                        <div className="flex shrink-0 flex-col items-stretch gap-3 sm:flex-row sm:items-center lg:flex-col lg:items-end">
                            {ciiSnapshot ? (
                                <div className="flex items-center justify-between gap-4 rounded-2xl border border-[#d6e4c7] bg-[#eaf2df] px-4 py-3 lg:min-w-[14rem] lg:flex-col lg:items-end lg:gap-1">
                                    <span className={clsx(adminDossier.microLabel, "flex items-center gap-2 text-[#286b60]")}>
                                        <BarChart3 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                        CII index
                                    </span>
                                    <div className="text-right">
                                        <p className="text-3xl font-bold tabular-nums tracking-tight text-[#143f3b]">
                                            {ciiSnapshot.totalScore}
                                            <span className="text-base font-semibold text-[#61716c]">/{ciiScoreMax}</span>
                                        </p>
                                        <p className="max-w-[14rem] text-xs font-medium leading-snug text-[#286b60]">{ciiSnapshot.level}</p>
                                    </div>
                                </div>
                            ) : null}
                            <div className="flex flex-wrap items-center gap-2 lg:justify-end">
                                <span
                                    className={clsx(
                                        "rounded-lg border px-3 py-1.5 text-xs font-bold uppercase tracking-wide",
                                        report.status === "verified" && "border-green-200 bg-green-50 text-green-700",
                                        report.status === "submitted" && "border-[#e8d5ad] bg-[#fff1d8] text-[#744c10]",
                                        report.status === "partner_verified" && "border-indigo-200 bg-indigo-50 text-indigo-700",
                                        isReportSentBackToStudent(report) && "border-red-200 bg-red-50 text-red-700",
                                    )}
                                    data-testid="admin-report-status-badge"
                                >
                                    {isReportReopenedByAdmin(report) && !isReportReturnedForRevision(report)
                                        ? "Reopened for changes"
                                        : reportRevisionStatusLabel(report)}
                                    {openSendBack(readReviewHistory(report.review_history))
                                        ? ` · Revision ${openSendBack(readReviewHistory(report.review_history))?.round}`
                                        : ""}
                                </span>
                                <span className="rounded-lg border border-[#d9dfd4] bg-[#fffef9] px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wide text-[#61716c]">
                                    {reportPartnerGateDisabled(report) ? "NGO review" : "NGO decision"}{" "}
                                    <span
                                        className={clsx(
                                            reportPartnerStatusTone(report.partner_status) === "approved" && "text-green-600",
                                            reportPartnerStatusTone(report.partner_status) === "rejected" && "text-red-600",
                                            reportPartnerStatusTone(report.partner_status) === "muted" && "text-slate-500",
                                            reportPartnerStatusTone(report.partner_status) === "pending" && "text-slate-500",
                                        )}
                                    >
                                        {reportPartnerGateDisabled(report)
                                            ? "Not required"
                                            : formatReportPartnerStatusLabel(report.partner_status)}
                                    </span>
                                </span>
                            </div>
                        </div>
                    </div>

                    <div className="p-6 sm:p-8">
                        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                            <div>
                                <p className={clsx(adminDossier.microLabel, "mb-2 text-[#286b60]")}>Final decision</p>
                                <h3 className="mb-1 text-2xl font-bold tracking-tight text-[#143f3b]">Student report approval</h3>
                                <p className="text-sm font-medium text-[#61716c]">
                                    Review the Impact Package above before making a final determination on this impact report.
                                </p>
                            </div>
                            <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
                                <button
                                    type="button"
                                    onClick={handleOpenAiAnalyzer}
                                    disabled={isVerifying}
                                    className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-xl border border-[#c9deb9] bg-[#eaf2df] px-4 py-2.5 text-sm font-semibold text-[#0c312d] shadow-sm transition-colors hover:bg-[#d9eece] disabled:cursor-not-allowed disabled:opacity-60"
                                    title="Open the CIEL PK Community Impact Analyzer (CII rubric R3) for this report"
                                >
                                    <Sparkles className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                    Run AI Analyzer
                                </button>
                                <button
                                    type="button"
                                    onClick={handleDownloadAiPayload}
                                    disabled={isDownloadingAiPayload || isVerifying}
                                    className="inline-flex min-h-[2.75rem] items-center justify-center gap-2 rounded-xl border border-[#d9dfd4] bg-[#fffef9] px-4 py-2.5 text-sm font-semibold text-[#143f3b] shadow-sm transition-colors hover:bg-[#e6ebdf] disabled:cursor-not-allowed disabled:opacity-60"
                                    title="Download JSON payload sent to the AI Analyzer"
                                >
                                    {isDownloadingAiPayload ? (
                                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                                    ) : (
                                        <Download className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                    )}
                                    Download AI JSON
                                </button>
                            </div>
                        </div>

                        <PartnerReportReminderPanel report={report} />

                        {String(report.admin_status || "").trim().toLowerCase() === "approved" ? (
                            <ApprovalWhatsAppPanel
                                section1={report.section1}
                                studentName={report.student?.name}
                                projectTitle={report.opportunity?.title}
                                institutionName={report.student?.university}
                            />
                        ) : null}

                        <div className="space-y-6">
                            <AdminReviewHistoryPanel history={readReviewHistory(report.review_history)} />
                            <div>
                                <label className={clsx(adminDossier.microLabel, "mb-3 block text-[#61716c]")}>
                                    Decision feedback / notes
                                </label>
                                <textarea spellCheck={true}
                                    value={feedback}
                                    maxLength={DECISION_NOTE_MAX}
                                    onChange={(e) => setFeedback(e.target.value)}
                                    data-testid="admin-decision-note"
                                    placeholder="Provide detailed feedback for the student..."
                                    className="min-h-[120px] w-full rounded-2xl border border-[#d9dfd4] bg-[#f6f7ee] p-5 text-sm font-medium text-[#143f3b] transition-all focus:border-[#286b60] focus:outline-none focus:ring-4 focus:ring-[#d9eece] sm:rounded-3xl sm:p-6"
                                />
                                <p className="mt-3 flex flex-wrap justify-between gap-2 text-[10px] font-medium uppercase tracking-wide text-[#61716c]">
                                    <span>Required for rejection or edit return; shared with the student in full and kept in the review history.</span>
                                    <span data-testid="admin-decision-note-count" className={feedback.length >= DECISION_NOTE_MAX ? "text-red-600" : undefined}>
                                        {feedback.length}/{DECISION_NOTE_MAX}
                                    </span>
                                </p>
                            </div>

                            <div className="flex flex-col gap-3 border-t border-[#d9dfd4] pt-5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end">
                                <button
                                    type="button"
                                    onClick={() => handleVerify("reject", "editable")}
                                    disabled={isVerifying || isReportSentBackToStudent(report)}
                                    className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl border border-[#e8d5ad] bg-[#fff1d8] px-5 py-2.5 text-sm font-semibold text-[#744c10] shadow-sm transition-colors hover:bg-[#fbe6bf] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 focus-visible:ring-offset-2 sm:w-auto"
                                    title="Return this report so the student can revise and resubmit it."
                                >
                                    <PencilLine className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                    {isReportReturnedForRevision(report)
                                        ? "Returned for revision"
                                        : isReportReopenedByAdmin(report)
                                          ? "Reopened for editing"
                                          : "Make editable"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleVerify("approve")}
                                    disabled={isVerifying || approveBlockedReason(report) !== null}
                                    title={approveBlockedReason(report) ?? "Publish this report and release the package."}
                                    className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl border border-[#0c312d] bg-[#0c312d] px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#286b60] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 focus-visible:ring-offset-2 sm:w-auto"
                                >
                                    <CheckCircle2 className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                    {report.admin_status === "approved" ? "Approved" : "Approve"}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleVerify("reject")}
                                    disabled={isVerifying || isReportSentBackToStudent(report)}
                                    className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl border border-[#e3c3bd] bg-[#fffef9] px-5 py-2.5 text-sm font-semibold text-[#a64237] shadow-sm transition-colors hover:bg-[#f7ece5] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-300 focus-visible:ring-offset-2 sm:w-auto"
                                >
                                    <XCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                    {isReportSentBackToStudent(report) ? "Revision requested" : "Reject"}
                                </button>
                                {isFinalised(report) && !isReportClosed(report) ? (
                                    <button
                                        type="button"
                                        onClick={() => handleVerify("close")}
                                        disabled={isVerifying}
                                        className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-800 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-slate-900 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-400 focus-visible:ring-offset-2 sm:w-auto"
                                        title="Retract this already-published report (e.g. fraud found after publication). The locked score stays on record; the report stops counting everywhere it was published."
                                    >
                                        <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                        Close (retract publication)
                                    </button>
                                ) : null}
                                {isReportClosed(report) ? (
                                    <span className="inline-flex min-h-[2.75rem] w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-slate-100 px-5 py-2.5 text-sm font-semibold text-slate-600 sm:w-auto">
                                        <AlertTriangle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                                        Closed
                                    </span>
                                ) : null}
                            </div>
                        </div>
                    </div>
                </div>
                </div>
            </div>

            {pendingDecision ? (
                (() => {
                    const copy = decisionCopy(pendingDecision.apiAction);
                    const finalised = pendingDecision.apiAction !== 'approve' && isFinalised(report);
                    const notes = feedback.trim();
                    if (pendingDecision.stage === 'force') {
                        return (
                            <ConfirmModal
                                open
                                tone="danger"
                                title="Final confirmation: override a verified report"
                                confirmLabel="Override and continue"
                                requireTyped="OVERRIDE"
                                busy={isVerifying}
                                onConfirm={() => onDecisionConfirmed()}
                                onCancel={() => setPendingDecision(null)}
                            >
                                <p className="font-medium text-red-700">
                                    This sends a forced {pendingDecision.apiAction === 'reject' ? 'rejection' : 'unlock'}. The decision is
                                    recorded against your admin account and cannot be undone automatically.
                                </p>
                            </ConfirmModal>
                        );
                    }
                    return (
                        <ConfirmModal
                            open
                            tone={pendingDecision.apiAction === 'approve' ? 'default' : 'danger'}
                            title={finalised ? `Warning: this report is already verified. ${copy.title}` : copy.title}
                            confirmLabel={finalised ? 'Continue' : copy.label}
                            busy={isVerifying}
                            onConfirm={() => onDecisionConfirmed()}
                            onCancel={() => setPendingDecision(null)}
                        >
                            <div className="space-y-2">
                                <p>{copy.body}</p>
                                {finalised ? (
                                    <p className="rounded-lg border border-red-200 bg-red-50 p-2 font-medium text-red-700">
                                        This report was already approved or paid. Changing it may affect certificates, payments and
                                        published results. You will be asked to confirm once more.
                                    </p>
                                ) : null}
                                {notes ? (
                                    <p className="break-words rounded-lg bg-slate-50 p-2 text-xs text-slate-700">
                                        <span className="font-semibold">Notes: </span>
                                        {notes.length > 300 ? `${notes.slice(0, 300)}…` : notes}
                                    </p>
                                ) : null}
                            </div>
                        </ConfirmModal>
                    );
                })()
            ) : null}

            {/* Sticky Action Bar for quick access while scrolling */}
            {showStickyActions && !decisionCardInView && !isVerifying && report.admin_status !== "approved" && (
                <div className="fixed bottom-24 left-1/2 z-50 w-full max-w-3xl -translate-x-1/2 px-3 duration-500 animate-in fade-in slide-in-from-bottom-10 sm:px-6 lg:bottom-8">
                    <div className="flex flex-col gap-3 rounded-[2rem] border border-white/10 bg-[#0c312d]/95 p-3 shadow-2xl ring-1 ring-white/15 backdrop-blur-xl sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:p-4">
                        <div className="ml-1 flex items-center gap-3 sm:ml-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-white/20 bg-[#286b60] text-sm font-bold text-[#d9ed93]">
                                {report.student.name.charAt(0)}
                            </div>
                            <div className="hidden min-w-0 md:block">
                                <p className="mb-1 text-[10px] font-semibold uppercase tracking-widest text-[#d9eece]">Approval context</p>
                                <p className="max-w-[200px] truncate text-sm font-semibold text-white">{report.student.name}</p>
                            </div>
                        </div>

                        <div className="grid shrink-0 grid-cols-2 gap-2 sm:flex sm:items-center sm:gap-3">
                            <button
                                type="button"
                                onClick={() => handleVerify("approve")}
                                disabled={
                                    (report.private_candidate || report.review_route === "ciel_pk") &&
                                    report.ciiV45Lock?.locked !== true
                                }
                                className="flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full bg-[#d9ed93] px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-[#0c312d] shadow-lg shadow-black/20 transition-transform hover:bg-[#e6f4b0] disabled:cursor-not-allowed disabled:opacity-50 active:scale-95 sm:px-6"
                            >
                                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} /> Approve
                            </button>
                            <button
                                type="button"
                                onClick={() => handleVerify("reject")}
                                className="flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full bg-white/10 px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-white transition-colors hover:bg-white/20 active:scale-95 sm:px-6"
                            >
                                <XCircle className="h-3.5 w-3.5 text-red-400" strokeWidth={2} /> Reject
                            </button>
                            <button
                                type="button"
                                onClick={() => handleVerify("reject", "editable")}
                                disabled={isReportReturnedForRevision(report)}
                                className="flex min-h-[2.75rem] items-center justify-center gap-2 rounded-full bg-amber-500 px-5 py-2.5 text-xs font-semibold uppercase tracking-widest text-slate-950 shadow-lg shadow-amber-950/20 transition-transform hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-50 active:scale-95 sm:px-6"
                                title="Return this report so the student can revise and resubmit it."
                            >
                                <PencilLine className="h-3.5 w-3.5" strokeWidth={2} /> Editable
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    const el = document.getElementById("actions");
                                    el?.scrollIntoView({ behavior: "smooth" });
                                }}
                                className="rounded-full p-2.5 min-h-[2.75rem] min-w-[2.75rem] text-white transition-colors hover:bg-white/10"
                                title="Notes & full actions"
                            >
                                <MessageSquare className="h-4 w-4" strokeWidth={2} />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function AdminReportVerifyPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-screen items-center justify-center bg-slate-50">
                    <div className="h-12 w-12 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
                </div>
            }
        >
            <AdminReportDetailPage />
        </Suspense>
    );
}

/**
 * What the student was asked, in full, so a resubmitted report can be checked against it, and
 * the whole review history with every note. Before this the decision box always opened empty
 * and the earlier note was gone once the student resubmitted.
 */
function AdminReviewHistoryPanel({ history }: { history: ReturnType<typeof readReviewHistory> }) {
    if (!history.length) return null;
    const open = openSendBack(history);
    const answered = open ? null : answeredSendBack(history);
    return (
        <div className="space-y-3" data-testid="admin-review-history">
            {open ? (
                <div className="rounded-2xl border border-red-200 bg-red-50 p-4" data-testid="admin-review-open">
                    <p className="text-sm font-bold text-red-800">
                        Revision {open.round}: waiting for the student to {open.kind === "unlocked" ? "submit" : "resubmit"}
                    </p>
                    <p className="mt-0.5 text-xs text-red-700">
                        {open.kind === "unlocked" ? "Reopened for editing" : "Sent back for changes"} · {formatReviewEventTime(open.at)}
                        {open.by_name ? ` · by ${open.by_name}` : ""}
                    </p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                        {open.note || "No written note was attached."}
                    </p>
                </div>
            ) : null}
            {answered ? (
                <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4" data-testid="admin-review-answered">
                    <p className="text-sm font-bold text-sky-900">
                        Resubmitted after revision {answered.sendBack.round} · {formatReviewEventTime(answered.resubmit.at)}
                    </p>
                    <p className="mt-0.5 text-xs text-sky-800">Check that these changes were made:</p>
                    <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-900">
                        {answered.sendBack.note || "No written note was attached."}
                    </p>
                </div>
            ) : null}
            <details className="rounded-2xl border border-[#d9dfd4] bg-[#fffef9] p-4">
                <summary className="cursor-pointer text-xs font-bold uppercase tracking-wide text-[#61716c]">
                    Review history ({history.length})
                </summary>
                <div className="mt-3">
                    <ReportReviewHistoryList history={history} testId="admin-review-history-list" />
                </div>
            </details>
        </div>
    );
}
