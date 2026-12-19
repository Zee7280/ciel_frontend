
"use client";

import { useEffect, useLayoutEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "../../report/components/ui/button";
import { authenticatedFetch } from "@/utils/api";
import { formatPktDateTime } from "@/utils/reportSupervisionApi";
import { resolveAttendanceApproverType } from "@/utils/attendanceApproverRouting";
import {
    extractOpportunityReturnRemarkSections,
    extractOpportunityReviewFeedback,
    formatOpportunityDetailStatusBadge,
} from "@/utils/opportunityWorkflow";
import { readDashboardNavRoleFromStorage, type DashboardNavRole } from "@/utils/dashboardNavRole";
import { formatDisplayId } from "@/utils/displayIds";
import {
    buildOpportunityRecordFlashcard,
    StudentOpportunityFlashcard,
} from "@/app/dashboard/student/create-opportunity/StudentOpportunityFlashcard";
import { OpportunityWhatsAppLinks } from "@/components/opportunities/OpportunityWhatsAppLinks";
import { Loader2, MapPin, Calendar, ArrowLeft, Printer, CheckCircle2, AlertCircle, Pencil } from "lucide-react";
import { toast } from "sonner";
import Link from "next/link";
import ApplicationDialog from "../components/ApplicationDialog";
import ListingTeamsJoin from "@/components/ciel/ListingTeamsJoin";
import {
    readStudentInstitutionFromBrowserStorage,
    resolveStudentUniversityApplyEligibility,
} from "@/utils/studentOpportunityApplyEligibility";
import { computeSeatsRemaining } from "@/utils/opportunityListing";
import {
    joinApplicationPendingLabel,
    pickJoinApplicationId,
    pickJoinApplicationStage,
} from "@/utils/studentJoinApplication";
import { buildJoinApplyFields, resolveStudentProjectActions } from "@/utils/studentProjectActions";
import { isStudentOpportunityLiveForReporting } from "@/utils/opportunityWorkflow";
import {
    applicationsOpenFromPayload,
    applyBlockedMessageFromPayload,
    applyClosedBannerTitle,
    attachApplyMaintenanceFromEnvelope,
} from "@/utils/studentApplyMaintenance";
import { peekStudentBrowsePayload } from "@/utils/student-community-cache";
import {
    buildStudentReportsCheckMap,
    pickReportStatusFromCheckRow,
} from "@/utils/studentBrowseReportCta";

type DisplayValue = string | number | null | undefined;

type OpportunityDetail = Record<string, unknown> & {
    title?: string;
    mode?: string;
    city?: string;
    start_date?: string;
    end_date?: string;
    description?: string;
    application_status?: string;
    applyLocked?: boolean;
    hasApplied?: boolean;
    isStudentOwner?: boolean;
    report_status?: string;
    organization_name?: string;
    partner_name?: string;
    organization?: { name?: string; city?: string };
    location?: { city?: string; venue?: string };
    timeline?: {
        start_date?: string;
        end_date?: string;
        volunteers_required?: DisplayValue;
        expected_hours?: DisplayValue;
        type?: string;
    };
    sdg?: DisplayValue;
    sdg_info?: {
        sdg_id?: string | number;
        target_id?: string | number;
        indicator_id?: string | number;
    };
    types?: string[];
    secondary_sdgs?: Array<Record<string, unknown>>;
    detail_view?: Record<string, unknown>;
    verification_method?: string[];
    volunteers_needed?: DisplayValue;
    hours?: DisplayValue;
    timeline_type?: string;
    objectives?: {
        beneficiaries_count?: DisplayValue;
        description?: string;
        beneficiaries_type?: string[] | string;
    };
    activity_details?: {
        student_responsibilities?: string;
        skills_gained?: string[];
    };
    supervision?: {
        supervisor_name?: string;
        role?: string;
        safe_environment?: boolean;
        supervised?: boolean;
        partner_org_name?: string;
        partner_contact_person?: string;
        partner_email?: string;
    };
};

function pickOpportunityOwnerId(opportunity: Record<string, unknown>): string {
    for (const key of ["creatorId", "creator_id", "created_by", "owner_id"]) {
        const raw = opportunity[key];
        if (typeof raw === "string" && raw.trim()) return raw.trim();
        if (typeof raw === "number") return String(raw);
    }
    const creator =
        opportunity.creator && typeof opportunity.creator === "object"
            ? (opportunity.creator as Record<string, unknown>)
            : null;
    const nestedId = creator?.id ?? creator?.user_id;
    if (typeof nestedId === "string" && nestedId.trim()) return nestedId.trim();
    if (typeof nestedId === "number") return String(nestedId);
    return "";
}

export default function OpportunityDetailsPage() {
    const params = useParams();
    const router = useRouter();
    const id = params.id as string;

    const [opportunity, setOpportunity] = useState<OpportunityDetail | null>(null);
    const [remindingFaculty, setRemindingFaculty] = useState(false);
    const [isLoading, setIsLoading] = useState(true);
    const [isPopupOpen, setIsPopupOpen] = useState(false);
    const [viewerNavRole, setViewerNavRole] = useState<DashboardNavRole | null>(null);

    useLayoutEffect(() => {
        setViewerNavRole(readDashboardNavRoleFromStorage() ?? "student");
    }, []);

    useEffect(() => {
        if (id) {
            fetchOpportunityDetails();
        }
    }, [id]);

    const applyEligibility = useMemo(() => {
        if (!opportunity) {
            return {
                canApply: true,
                isUniversityRestricted: false,
                blockedReason: null,
                listingRestrictionLabel: null,
                allowedUniversities: [] as string[],
            };
        }
        return resolveStudentUniversityApplyEligibility(
            opportunity as Record<string, unknown>,
            readStudentInstitutionFromBrowserStorage(),
        );
    }, [opportunity]);

    const fetchOpportunityDetails = async () => {
        try {
            let opData: Record<string, unknown> | null = null;

            const resBrowse = await authenticatedFetch(`/api/v1/students/opportunities/${id}`);
            if (resBrowse?.ok) {
                const dataBrowse = await resBrowse.json();
                if (dataBrowse.success && dataBrowse.data) {
                    opData = attachApplyMaintenanceFromEnvelope(
                        dataBrowse.data as Record<string, unknown>,
                        dataBrowse as Record<string, unknown>,
                    );
                }
            }

            // Student-created opportunities (pending approval) are not on the public browse API; use detail.
            if (!opData) {
                const resDetail = await authenticatedFetch(`/api/v1/opportunities/detail`, {
                    method: "POST",
                    body: JSON.stringify({ id }),
                });
                if (resDetail?.ok) {
                    const dataDetail = await resDetail.json();
                    if (dataDetail.success && dataDetail.data) {
                        opData = attachApplyMaintenanceFromEnvelope(
                            dataDetail.data as Record<string, unknown>,
                            dataDetail as Record<string, unknown>,
                        );
                    }
                }
            }

            if (!opData) {
                toast.error("Failed to fetch opportunity");
                setOpportunity(null);
                return;
            }

            const cachedBrowse = peekStudentBrowsePayload();
            if (cachedBrowse) {
                opData = attachApplyMaintenanceFromEnvelope(opData, cachedBrowse as Record<string, unknown>);
                const listed = Array.isArray(cachedBrowse.data)
                    ? cachedBrowse.data.find((row) => row && typeof row === "object" && String((row as { id?: unknown }).id) === String(id))
                    : null;
                if (listed && typeof listed === "object") {
                    const row = listed as Record<string, unknown>;
                    if (row.applications_open === false) {
                        opData = {
                            ...opData,
                            applications_open: false,
                            apply_blocked_reason: row.apply_blocked_reason ?? opData.apply_blocked_reason,
                            apply_blocked_message: row.apply_blocked_message ?? opData.apply_blocked_message,
                        };
                    }
                }
            }

            let myId: string | null = null;
            try {
                const raw = localStorage.getItem("ciel_user") || localStorage.getItem("user");
                if (raw) {
                    const u = JSON.parse(raw) as { id?: string | number; userId?: string | number };
                    const v = u.id ?? u.userId;
                    myId = v != null ? String(v) : null;
                }
            } catch {
                /* ignore */
            }

            const creatorStr = pickOpportunityOwnerId(opData);
            const isStudentOwner = Boolean(myId && creatorStr && creatorStr === myId);

            const joinFields = buildJoinApplyFields(opData);
            const application_status = joinFields.applicationStatus;
            const application_id = pickJoinApplicationId(opData);
            const application_stage = pickJoinApplicationStage(opData);
            const applyLocked = joinFields.applyLocked;
            const hasApplied = joinFields.hasApplied;

            let report_status: string | undefined;
            if (myId) {
                try {
                    const reportsRes = await authenticatedFetch(
                        `/api/v1/students/reports/check?studentId=${encodeURIComponent(myId)}`,
                    );
                    if (reportsRes?.ok) {
                        const reportsJson = (await reportsRes.json()) as { success?: boolean; data?: unknown };
                        if (reportsJson.success && Array.isArray(reportsJson.data)) {
                            const map = buildStudentReportsCheckMap(reportsJson.data);
                            report_status = pickReportStatusFromCheckRow(map.get(id));
                        }
                    }
                } catch {
                    /* ignore */
                }
            }

            setOpportunity({
                ...opData,
                application_status: application_status || undefined,
                application_id: application_id || undefined,
                application_stage: application_stage ?? undefined,
                hasApplied,
                applyLocked,
                isStudentOwner,
                report_status,
            });
        } catch (error) {
            console.error("Error fetching opportunity", error);
            toast.error("An error occurred while loading details");
            setOpportunity(null);
        } finally {
            setIsLoading(false);
        }
    };

    const handleApplyClick = () => {
        if (!opportunity) return;
        const raw = opportunity as Record<string, unknown>;
        if (!applicationsOpenFromPayload(raw)) {
            toast.error(
                applyBlockedMessageFromPayload(raw) || "This listing is not accepting new applications.",
            );
            return;
        }
        if (!applyEligibility.canApply) {
            toast.error(applyEligibility.blockedReason || "You cannot apply to this opportunity.");
            return;
        }
        setIsPopupOpen(true);
    };

    const handleApplySuccess = () => {
        void fetchOpportunityDetails();
    };

    if (isLoading) {
        return (
            <div className="flex justify-center items-center h-full min-h-[500px]">
                <Loader2 className="w-8 h-8 animate-spin text-slate-400" />
            </div>
        );
    }

    if (!opportunity) {
        return (
            <div className="flex flex-col items-center justify-center h-full min-h-[500px] space-y-4">
                <p className="text-slate-500 text-lg">Opportunity not found.</p>
                <Button onClick={() => router.back()} variant="outline">
                    <ArrowLeft className="w-4 h-4 mr-2" /> Go Back
                </Button>
            </div>
        );
    }

    const opportunitiesListHref =
        viewerNavRole === "admin"
            ? "/dashboard/admin/projects"
            : opportunity.isStudentOwner
              ? "/dashboard/student/paths/community-service?view=create"
              : "/dashboard/student/browse";
    const opportunitiesBackLabel =
        viewerNavRole === "admin"
            ? "Back to all projects"
            : opportunity.isStudentOwner
              ? "Back to My Opportunities"
              : "Back to Opportunities";
    const hideStudentApplyActions = viewerNavRole === "admin" && !opportunity.isStudentOwner;

    /** Re-sends the faculty approval request for a join request still with the named faculty (server throttles to one per 12 h). */
    const remindFaculty = async (applicationId: string) => {
        setRemindingFaculty(true);
        try {
            const res = await authenticatedFetch(`/api/v1/students/applications/${encodeURIComponent(applicationId)}/remind-faculty`, { method: "POST" });
            const body = (await res?.json().catch(() => null)) as
                | { data?: { sent?: boolean; next_allowed_at?: string; faculty_email?: string }; message?: string | string[] }
                | null;
            if (res?.ok && body?.data?.sent) {
                toast.success(`Request email re-sent to ${body.data.faculty_email ?? "your faculty member"}.`);
            } else if (res?.ok && body?.data?.next_allowed_at) {
                toast.info(`A reminder was sent recently. You can send the next one after ${formatPktDateTime(body.data.next_allowed_at)}.`);
            } else {
                const m = ([] as string[]).concat(body?.message ?? []).filter(Boolean).join(" ");
                toast.error(m || "The reminder could not be sent. Try again later.");
            }
        } catch {
            toast.error("Could not reach the server. Check your connection and try again.");
        } finally {
            setRemindingFaculty(false);
        }
    };
    const oppRecord = opportunity as Record<string, unknown>;
    const detailStatusBadgeLabel = formatOpportunityDetailStatusBadge(oppRecord);
    const detailWorkflowStageRaw =
        typeof (oppRecord.workflow_stage ?? oppRecord.workflowStage) === "string"
            ? String(oppRecord.workflow_stage ?? oppRecord.workflowStage).trim()
            : "";
    const remarkSections = extractOpportunityReturnRemarkSections(oppRecord);
    const reviewFeedback =
        remarkSections.length === 0 ? extractOpportunityReviewFeedback(oppRecord) : null;
    const projectActions =
        viewerNavRole === "admin"
            ? null
            : resolveStudentProjectActions({
                  raw: oppRecord,
                  isStudentOwner: Boolean(opportunity.isStudentOwner),
                  hasApplied: Boolean(opportunity.hasApplied),
                  applyLocked: Boolean(opportunity.applyLocked),
                  applicationStatus: opportunity.application_status || "",
                  live: isStudentOpportunityLiveForReporting(oppRecord),
              });

    const applyBlockedByUniversity =
        !hideStudentApplyActions &&
        !opportunity.isStudentOwner &&
        !opportunity.applyLocked &&
        !applyEligibility.canApply;
    const applyPausedMessage = applyBlockedMessageFromPayload(oppRecord);
    const applyCatalogClosed = !applicationsOpenFromPayload(oppRecord);

    return (
        <div className="w-full space-y-4 animate-in fade-in duration-500 pb-10">
            {applyBlockedByUniversity ? (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900 flex gap-3 items-start print:hidden">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-semibold">Applications are not open for your university on this listing</p>
                        <p className="text-rose-900/90 mt-1">{applyEligibility.blockedReason}</p>
                    </div>
                </div>
            ) : null}
            {applyCatalogClosed && !hideStudentApplyActions && !opportunity.isStudentOwner ? (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950 flex gap-3 items-start print:hidden">
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                    <div>
                        <p className="font-semibold">
                            {applyClosedBannerTitle(String(oppRecord.apply_blocked_reason || ""))}
                        </p>
                        <p className="text-amber-900/90 mt-1">
                            {applyPausedMessage ||
                                "This listing is not accepting new student applications. Existing reports and attendance continue."}
                        </p>
                    </div>
                </div>
            ) : null}
            {/* A private team takes no applications: its members ask the lead to add them instead. */}
            {applyCatalogClosed &&
            String(oppRecord.apply_blocked_reason || "") === "private_team" &&
            !hideStudentApplyActions &&
            !opportunity.isStudentOwner ? (
                <div className="print:hidden" data-testid="private-team-ask-lead">
                    <ListingTeamsJoin
                        opportunityId={id}
                        intro="This team is private, so nobody applies. If you are one of its members, pick it and ask the lead to add you."
                        fullHint="Contact the team lead directly."
                    />
                </div>
            ) : null}
            {/* Header — back + actions on one row; helper never squeezes under Print */}
            <div className="flex flex-col gap-3 print:hidden">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link
                        href={opportunitiesListHref}
                        className="text-slate-500 hover:text-slate-800 inline-flex items-center gap-2 text-sm font-medium shrink-0"
                    >
                        <ArrowLeft className="w-4 h-4" /> {opportunitiesBackLabel}
                    </Link>
                    <div className="flex flex-wrap items-center justify-end gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="gap-2 rounded-lg shadow-none"
                            onClick={() => window.print()}
                        >
                            <Printer className="w-4 h-4 shrink-0" />
                            <span className="sm:hidden">Print</span>
                            <span className="hidden sm:inline">Print / Save PDF</span>
                        </Button>

                        {!hideStudentApplyActions && projectActions ? (
                            <>
                                {projectActions.showEditResubmit ? (
                                    <Link
                                        href={`/dashboard/student/create-opportunity?edit=${encodeURIComponent(id)}`}
                                        className="inline-flex"
                                    >
                                        <Button className="gap-2 rounded-lg px-5 shadow-sm">
                                            <Pencil className="w-4 h-4 shrink-0" /> Edit & Resubmit
                                        </Button>
                                    </Link>
                                ) : null}
                                {projectActions.showJoinAppliedLocked ? (
                                    <span
                                        className="inline-flex h-10 items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-sm font-medium text-emerald-700"
                                        aria-label="Applied"
                                    >
                                        <CheckCircle2 className="w-4 h-4 shrink-0" /> Applied
                                    </span>
                                ) : null}
                                {projectActions.showJoinApplyAgain || projectActions.showJoinApplyNow ? (
                                    <Button
                                        onClick={handleApplyClick}
                                        disabled={!applyEligibility.canApply}
                                        title={applyEligibility.blockedReason || undefined}
                                        className={
                                            applyEligibility.canApply
                                                ? "gap-2 rounded-lg px-5 shadow-sm"
                                                : "cursor-not-allowed gap-2 rounded-lg bg-slate-300 px-5 text-slate-600 shadow-sm hover:bg-slate-300"
                                        }
                                    >
                                        {projectActions.joinCtaLabel}
                                    </Button>
                                ) : applyCatalogClosed && !opportunity.isStudentOwner && !projectActions.showJoinAppliedLocked ? (
                                    <Button
                                        type="button"
                                        disabled
                                        title={applyPausedMessage || undefined}
                                        className="cursor-not-allowed gap-2 rounded-lg bg-slate-300 px-5 text-slate-600 shadow-sm hover:bg-slate-300"
                                    >
                                        {projectActions.joinCtaLabel}
                                    </Button>
                                ) : null}
                            </>
                        ) : null}
                    </div>
                </div>
                {!hideStudentApplyActions && projectActions ? (
                    projectActions.helperMessage ? (
                        <p
                            className={`rounded-xl border px-3 py-2 text-xs leading-5 ${
                                projectActions.showListingClosed
                                    ? "border-rose-200 bg-rose-50 font-medium text-rose-800"
                                    : projectActions.showJoinApplyAgain
                                      ? "border-rose-200 bg-rose-50 font-medium text-rose-700"
                                      : "border-amber-200 bg-amber-50 font-medium text-amber-800"
                            }`}
                        >
                            {projectActions.helperMessage}
                        </p>
                    ) : projectActions.showJoinAppliedLocked &&
                      opportunity.application_status &&
                      ["pending", "pending_approval", "applied"].includes(opportunity.application_status) ? (
                        <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium leading-5 text-amber-800">
                            {joinApplicationPendingLabel(oppRecord)}
                        </p>
                    ) : null
                ) : null}
                {!hideStudentApplyActions &&
                projectActions?.showJoinAppliedLocked &&
                opportunity.application_id &&
                pickJoinApplicationStage(oppRecord) === "faculty" ? (
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                        <span>Faculty has not responded yet?</span>
                        <button
                            type="button"
                            disabled={remindingFaculty}
                            onClick={() => void remindFaculty(opportunity.application_id as string)}
                            className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50"
                        >
                            {remindingFaculty ? "Sending…" : "Re-send the request email"}
                        </button>
                    </div>
                ) : null}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white px-4 py-4 sm:px-5 sm:py-4">
                <div className="flex items-start justify-between gap-4">
                    <h1 className="min-w-0 text-xl font-bold leading-snug tracking-tight text-slate-900 sm:text-2xl">
                        {opportunity.title}
                    </h1>
                    <div className="shrink-0 pt-0.5 text-right">
                        <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                            Opportunity ID
                        </div>
                        <div className="mt-0.5 font-mono text-sm font-bold whitespace-nowrap text-slate-600" title={id}>
                            {formatDisplayId(id, "OPP")}
                        </div>
                    </div>
                </div>
                {Array.isArray(opportunity.types) && opportunity.types.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {opportunity.types.map((t: string) => (
                            <span
                                key={t}
                                className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600"
                            >
                                {t}
                            </span>
                        ))}
                    </div>
                ) : null}
                <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-slate-500">
                    <span className="inline-flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        {opportunity.location?.city || opportunity.city || "Remote"}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                        <Calendar className="h-3.5 w-3.5 shrink-0" />
                        {(() => {
                            const startRaw = opportunity.timeline?.start_date || opportunity.start_date;
                            const endRaw = opportunity.timeline?.end_date || opportunity.end_date;
                            const start = startRaw ? new Date(startRaw) : null;
                            const end = endRaw ? new Date(endRaw) : null;
                            const startOk = start && !Number.isNaN(start.getTime());
                            const endOk = end && !Number.isNaN(end.getTime());
                            if (startOk && endOk) return `${start.toLocaleDateString()} – ${end.toLocaleDateString()}`;
                            if (startOk) return start.toLocaleDateString();
                            if (endOk) return end.toLocaleDateString();
                            return "Flexible";
                        })()}
                    </span>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-bold uppercase text-blue-700">
                        {opportunity.mode || "On Site"}
                    </span>
                    {applyEligibility.listingRestrictionLabel ? (
                        <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-900">
                            {applyEligibility.listingRestrictionLabel}
                        </span>
                    ) : null}
                    <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-bold uppercase ${
                            detailStatusBadgeLabel === "Live"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                                : detailStatusBadgeLabel === "Completed"
                                  ? "border-slate-200 bg-slate-100 text-slate-800"
                                  : detailStatusBadgeLabel === "Rejected"
                                    ? "border-rose-200 bg-rose-50 text-rose-800"
                                    : "border-amber-200 bg-amber-50 text-amber-900"
                        }`}
                    >
                        {detailStatusBadgeLabel}
                    </span>
                </div>
                {detailWorkflowStageRaw ? (
                    <p className="mt-1.5 text-[11px] text-slate-500">
                        <span className="font-semibold text-slate-600">Pipeline step:</span>{" "}
                        {detailWorkflowStageRaw.replace(/_/g, " ")}
                    </p>
                ) : null}
            </div>

            {(remarkSections.length > 0 || reviewFeedback) && opportunity.isStudentOwner ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 print:hidden">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold uppercase tracking-wider text-rose-700">
                                Return remarks
                            </p>
                            {remarkSections.length > 0 ? (
                                <div className="mt-2 space-y-3">
                                    {remarkSections.map((s) => (
                                        <div key={s.label}>
                                            <p className="text-[10px] font-semibold text-rose-700">{s.label}</p>
                                            <p className="mt-0.5 text-sm text-rose-900 whitespace-pre-wrap">
                                                {s.text}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            ) : reviewFeedback ? (
                                <p className="mt-1 text-sm text-rose-900 whitespace-pre-wrap">{reviewFeedback}</p>
                            ) : null}
                        </div>
                        {projectActions?.showEditResubmit ? (
                            <Link href={`/dashboard/student/create-opportunity?edit=${encodeURIComponent(id)}`}>
                                <Button variant="outline" className="gap-2 border-rose-200 text-rose-700 hover:bg-rose-100">
                                    <Pencil className="w-4 h-4" /> Edit now
                                </Button>
                            </Link>
                        ) : null}
                    </div>
                </div>
            ) : null}

            <div className="overflow-hidden rounded-2xl print:border-none">
                <StudentOpportunityFlashcard
                    className="co-flash--page"
                    hideApplyCta
                    model={{
                        ...buildOpportunityRecordFlashcard(opportunity as Record<string, unknown>, {
                            studentName: opportunity.isStudentOwner ? "You" : undefined,
                            partnerOrg: opportunity.partner_name || opportunity.organization_name,
                        }),
                        eligible: applyEligibility.canApply,
                        eligibilityWhy:
                            applyEligibility.blockedReason ||
                            "Students who match the application scope can apply.",
                    }}
                />
            </div>

            {(() => {
                // The API includes the creator's phone only for the owner, designated reviewers and admin.
                const creator = (opportunity as Record<string, unknown>).creator;
                const cr = creator && typeof creator === "object" ? (creator as Record<string, unknown>) : null;
                // `partner_contact` is the creating organisation's own contact (signed-in viewers of a partner listing).
                const pcRaw = (opportunity as Record<string, unknown>).partner_contact;
                const pc = pcRaw && typeof pcRaw === "object" ? (pcRaw as Record<string, unknown>) : null;
                return (
                    <OpportunityWhatsAppLinks
                        className="print:hidden"
                        title={opportunity.title}
                        creatorName={typeof cr?.name === "string" ? cr.name : undefined}
                        creatorPhone={!opportunity.isStudentOwner && typeof cr?.phone === "string" ? cr.phone : undefined}
                        partnerName={typeof pc?.organization_name === "string" ? pc.organization_name : undefined}
                        partnerPhone={typeof pc?.whatsapp === "string" ? pc.whatsapp : undefined}
                        showAdmin={viewerNavRole !== "admin"}
                    />
                );
            })()}

            <ApplicationDialog
                opportunityId={isPopupOpen ? id : null}
                opportunityTitle={opportunity.title ?? "Opportunity"}
                allowedUniversities={applyEligibility.allowedUniversities}
                seatsRemaining={computeSeatsRemaining(opportunity as Record<string, unknown>)}
                attendanceApproverType={resolveAttendanceApproverType(opportunity)}
                open={isPopupOpen}
                onOpenChange={setIsPopupOpen}
                onSuccess={handleApplySuccess}
            />
        </div>
    );

}
