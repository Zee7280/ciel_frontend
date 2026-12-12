"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { authenticatedFetch } from "@/utils/api";
import { groupTeamTrackingRows } from "@/utils/facultyTeamTracking";
import { reportRowToAwardCard, type CommunityAwardCard } from "@/utils/communityAwardModel";
import { extractFacultyMineOpportunityRows } from "@/utils/facultyMineOpportunities";
import { normalizeFacultyApprovalsResponse, type FacultyApprovalRow } from "@/utils/facultyApprovals";
import {
    fetchJoinApplicationsHistoryRows,
    normalizeOpportunityApplicationsListResponse,
    type OpportunityApplicationListRow,
} from "@/utils/opportunityApplicationsAdmin";
import { isCommunityReportRejected, isFacultyCommunityLiveCard, isFacultyCommunityWaiting, normalizeReviewStatus } from "@/utils/reviewQueue";
import { isReportPackageReleased } from "@/utils/reportPackageRelease";
import { displayRecordId, formatOpportunityCode } from "@/utils/displayIds";
import { displayOrganizationName } from "@/utils/displayOrganizationName";
import { getStoredCurrentUserEmail } from "@/utils/currentUser";
import { pickCiiV45DisplayScore } from "@/utils/reportCiiSnapshot";
import type { FacultyInboxItem } from "@/components/ciel/community-service/FacultyCsInbox";
import { mapTrackingRows, pickProjectFilterFields, type ProjectFilterFields } from "@/utils/projectTracking";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";

export const FACULTY_CS_BASE = "/dashboard/faculty/community-service";
export const FACULTY_CS_APPROVALS = "/dashboard/faculty/approvals";
export const FACULTY_CS_JOIN_APPS = "/dashboard/faculty/join-applications";
export const FACULTY_CS_REPORTS = "/dashboard/faculty/reports";
export const FACULTY_CS_HOURS = "/dashboard/faculty/attendance-review";

export type FacultyCsReportRow = {
    id: string;
    student_name: string;
    student_email?: string;
    project_title: string;
    organization_name?: string;
    project_id?: string;
    faculty_status?: string;
    status?: string;
    hours?: number;
    submission_date?: string;
    report_submitted_at?: string;
    updated_at?: string;
    university?: string | null;
    faculty_name?: string | null;
    story?: string | null;
    evidence_count?: number;
    participation_type?: string;
    member_hours?: Array<{ name: string; hours: number; required: number }>;
    /** Seat's team (tracking rows); rows of one team fold into one project card. */
    team_id?: string | null;
    is_team_lead?: boolean;
    team_members?: Array<{ name: string; email?: string; lead?: boolean }>;
    required_hours?: number;
    cii_analyser_run?: boolean;
    cii_provisional?: number | null;
    cii_locked?: boolean;
    cii_level_name?: string | null;
    cii_numeric_level?: number | null;
    /** R3: `L6_PENDING_QUALIFICATION` = a locked 90+ CII with no L6 award yet (no level name is sent). */
    cii_badge_status?: string | null;
    report_id?: string | null;
    hours_progress_pct?: number;
    progress_pct?: number;
    sections_complete?: number;
    sections_total?: number;
    last_activity_at?: string;
    draft_locked?: boolean;
    /** Communication bar (tracking rows): project deadline and the last "Complete your report" reminder. */
    project_end_date?: string | null;
    reporting_close_date?: string | null;
    days_left_to_report?: number | null;
    deadline_phase?: string | null;
    last_reminder_at?: string | null;
    last_reminder_channel?: string | null;
    reminders_sent?: number;
    /** Projects filters + WhatsApp reminder (newer backends). */
    student_programme?: string | null;
    student_faculty?: string | null;
    started_at?: string | null;
    /** CIEL PK admin rows only: wa.me digits for the student. */
    student_whatsapp?: string | null;
} & ProjectFilterFields;

export type FacultyCsMineRow = {
    id: string;
    title: string;
    status?: string;
    workflow_stage?: string | null;
    created_at?: string;
    // Present on the raw API row (spread in below) but not always populated on legacy records —
    // used only for the create-tab pipeline/status display, so every field here stays optional.
    partner_approval_status?: string | null;
    admin_approval_status?: string | null;
    requires_partner_approval?: boolean;
    partner_contact_name?: string | null;
    partner_contact_email?: string | null;
    rejection_reason?: string | null;
};

function pickStr(item: Record<string, unknown>, ...keys: string[]): string | undefined {
    for (const key of keys) {
        const value = item[key];
        if (typeof value === "string" && value.trim()) return value;
    }
    return undefined;
}

export type FacultyCsDraftProgressRow = {
    id: string;
    student_name: string;
    project_title: string;
    project_id?: string | null;
    organization_name?: string;
    hours?: number;
    required_hours?: number;
    progress_pct: number;
    sections_complete?: number;
    sections_total?: number;
    updated_at?: string;
    last_activity_at?: string | null;
    project_end_date?: string | null;
    reporting_close_date?: string | null;
    student_programme?: string | null;
    student_faculty?: string | null;
    started_at?: string | null;
} & ProjectFilterFields;

export function isFacultyCsReportRevision(row: FacultyCsReportRow): boolean {
    const key = normalizeReviewStatus(row.faculty_status);
    return key === "revision_requested" || key === "revisions_requested" || key === "changes_requested" || key === "returned";
}

export function isFacultyCsOppRevision(row: FacultyApprovalRow): boolean {
    const key = normalizeReviewStatus(row.opportunityStatus || row.workflowStage);
    return key === "revision_requested" || key === "revisions_requested" || key === "returned" || key.includes("revision");
}

export function useFacultyCommunityServiceData() {
    const [rows, setRows] = useState<FacultyCsReportRow[]>([]);
    const [draftRows, setDraftRows] = useState<FacultyCsDraftProgressRow[]>([]);
    const [cards, setCards] = useState<CommunityAwardCard[]>([]);
    const [mineRows, setMineRows] = useState<FacultyCsMineRow[]>([]);
    const [pendingOppRows, setPendingOppRows] = useState<FacultyApprovalRow[]>([]);
    const [linkedDraftRows, setLinkedDraftRows] = useState<FacultyApprovalRow[]>([]);
    const [historyOppRows, setHistoryOppRows] = useState<FacultyApprovalRow[]>([]);
    const [revisionOppRows, setRevisionOppRows] = useState<FacultyApprovalRow[]>([]);
    const [pendingAppRows, setPendingAppRows] = useState<OpportunityApplicationListRow[]>([]);
    const [historyAppRows, setHistoryAppRows] = useState<OpportunityApplicationListRow[]>([]);
    const [hoursProjectCount, setHoursProjectCount] = useState(0);
    const [trackingRows, setTrackingRows] = useState<FacultyCsReportRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [reloadTick, setReloadTick] = useState(0);
    const reload = useCallback(() => setReloadTick((n) => n + 1), []);
    // Live sync: students' hours, report progress and approvals refresh while the hub is open.
    useLiveRefresh(reload);

    useEffect(() => {
        let cancelled = false;
        const facultyEmail = getStoredCurrentUserEmail();
        const approvalQs = new URLSearchParams({ status: "pending" });
        const historyQs = new URLSearchParams({ status: "history" });
        const draftQs = new URLSearchParams({ status: "linked_drafts" });
        // Returned for correction: the API keeps these out of "pending" and "history", so the
        // "Revision with student" tab reads its own list.
        const revisionQs = new URLSearchParams({ status: "revision" });
        if (facultyEmail) {
            approvalQs.set("faculty_email", facultyEmail);
            historyQs.set("faculty_email", facultyEmail);
            draftQs.set("faculty_email", facultyEmail);
            revisionQs.set("faculty_email", facultyEmail);
        }

        Promise.all([
            authenticatedFetch("/api/v1/faculty/reports", {}, { redirectToLogin: false }).then((r) => (r?.ok ? r.json() : null)),
            authenticatedFetch("/api/v1/faculty/community-service/award-cards", {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            authenticatedFetch("/api/v1/opportunities/faculty/mine?scope=authored", {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            authenticatedFetch(`/api/v1/faculty/approvals?${approvalQs.toString()}`, {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            authenticatedFetch(`/api/v1/faculty/approvals?${historyQs.toString()}`, {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            authenticatedFetch(`/api/v1/faculty/approvals?${draftQs.toString()}`, {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            authenticatedFetch("/api/v1/faculty/applications?status=pending", {}, { redirectToLogin: false }).then((r) =>
                r?.ok ? r.json() : null,
            ),
            fetchJoinApplicationsHistoryRows("/api/v1/faculty/applications"),
            // Reports still being written: progress only, never answers (opens after student submits).
            authenticatedFetch("/api/v1/faculty/reports/progress", {}, { redirectToLogin: false }).then((r) => (r?.ok ? r.json() : null)),
            authenticatedFetch("/api/v1/faculty/community-service/tracking", {}, { redirectToLogin: false })
                .then((r) => (r?.ok ? r.json() : null))
                .catch(() => null),
            authenticatedFetch(`/api/v1/faculty/approvals?${revisionQs.toString()}`, {}, { redirectToLogin: false })
                .then((r) => (r?.ok ? r.json() : null))
                .catch(() => null),
        ])
            .then(([list, award, mine, approvals, history, drafts, apps, appHistory, progress, tracking, revisions]) => {
                if (cancelled) return;
                setDraftRows(
                    (Array.isArray(progress?.data) ? progress.data : [])
                        .filter((item: unknown) => item && typeof item === "object")
                        .map((item: Record<string, unknown>) => ({
                            ...pickProjectFilterFields(item),
                            id: String(item.id || ""),
                            student_name: pickStr(item, "student_name") || "Student",
                            project_title: pickStr(item, "project_title") || "Report",
                            project_id: pickStr(item, "project_id") ?? null,
                            organization_name: displayOrganizationName(pickStr(item, "organization_name")),
                            hours: typeof item.hours === "number" ? item.hours : 0,
                            required_hours: typeof item.required_hours === "number" ? item.required_hours : undefined,
                            last_activity_at: pickStr(item, "last_activity_at", "updated_at") ?? null,
                            project_end_date: pickStr(item, "project_end_date") ?? null,
                            reporting_close_date: pickStr(item, "reporting_close_date") ?? null,
                            progress_pct: typeof item.progress_pct === "number" ? item.progress_pct : 0,
                            sections_complete: typeof item.sections_complete === "number" ? item.sections_complete : undefined,
                            sections_total: typeof item.sections_total === "number" ? item.sections_total : undefined,
                            updated_at: pickStr(item, "updated_at"),
                            student_programme: pickStr(item, "student_programme") ?? null,
                            student_faculty: pickStr(item, "student_faculty") ?? null,
                            started_at: pickStr(item, "started_at") ?? null,
                        }))
                        .filter((row: FacultyCsDraftProgressRow) => Boolean(row.id)),
                );
                const mappedMine = extractFacultyMineOpportunityRows(mine)
                    .map((raw) => {
                        const id = String(raw.id ?? raw._id ?? raw.opportunity_id ?? "").trim();
                        return {
                            id,
                            title: pickStr(raw, "title", "name", "opportunity_title") || "Opportunity",
                            status: pickStr(raw, "status"),
                            workflow_stage: pickStr(raw, "workflow_stage", "workflowStage", "approval_stage") || null,
                            created_at: pickStr(raw, "created_at", "createdAt"),
                            ...raw,
                        } as FacultyCsMineRow;
                    })
                    .filter((row) => row.id);
                setMineRows(mappedMine);
                // Faculty CS hub = personal / named-supervisor work only.
                // Pure university_scope rows appear after Faculty↔University assignment and belong
                // on the university / dashboard university view — not this personal Review queue.
                const isPersonalApproval = (row: { approvalVisibility?: string }) =>
                    row.approvalVisibility !== "university_scope";
                setPendingOppRows(normalizeFacultyApprovalsResponse(approvals).filter(isPersonalApproval));
                setHistoryOppRows(normalizeFacultyApprovalsResponse(history).filter(isPersonalApproval));
                setLinkedDraftRows(normalizeFacultyApprovalsResponse(drafts).filter(isPersonalApproval));
                setRevisionOppRows(normalizeFacultyApprovalsResponse(revisions).filter(isPersonalApproval));
                setPendingAppRows(normalizeOpportunityApplicationsListResponse(apps));
                setHistoryAppRows(appHistory.rows);
                const mappedRows: FacultyCsReportRow[] = (Array.isArray(list?.data) ? list.data : [])
                        .filter((item: unknown) => item && typeof item === "object")
                        .map((item: Record<string, unknown>) => {
                            const metrics =
                                item.metrics && typeof item.metrics === "object"
                                    ? (item.metrics as Record<string, unknown>)
                                    : {};
                            const hoursRaw = item.hours ?? metrics.total_verified_hours ?? metrics.total_hours;
                            const hours =
                                typeof hoursRaw === "number" && Number.isFinite(hoursRaw)
                                    ? hoursRaw
                                    : typeof hoursRaw === "string" && Number.isFinite(Number(hoursRaw))
                                      ? Number(hoursRaw)
                                      : 0;
                            const ciiRaw =
                                item.cii_provisional ??
                                item.ciiProvisional ??
                                pickCiiV45DisplayScore(item.ciiV45, item.ciiV45Lock ?? item.cii_v45_lock);
                            const ciiProvisional =
                                typeof ciiRaw === "number" && Number.isFinite(ciiRaw)
                                    ? ciiRaw
                                    : typeof ciiRaw === "string" && ciiRaw.trim() && Number.isFinite(Number(ciiRaw))
                                      ? Number(ciiRaw)
                                      : null;
                            const levelRaw = item.cii_numeric_level ?? item.ciiNumericLevel;
                            return {
                                id: String(item.id || ""),
                                student_name: pickStr(item, "student_name", "studentName") || "Student",
                                student_email: (() => {
                                    const email = pickStr(item, "student_email", "studentEmail");
                                    return email && email.includes("@") ? email : undefined;
                                })(),
                                project_title: pickStr(item, "project_title", "projectTitle") || "Report",
                                organization_name: displayOrganizationName(pickStr(item, "organization_name", "organizationName")),
                                project_id: pickStr(item, "project_id", "projectId", "opportunity_id", "opportunityId"),
                                faculty_status: pickStr(item, "faculty_status", "facultyStatus"),
                                status: pickStr(item, "status"),
                                hours,
                                submission_date: pickStr(item, "submission_date", "submissionDate"),
                                report_submitted_at: pickStr(item, "report_submitted_at", "reportSubmittedAt"),
                                cii_analyser_run: item.cii_analyser_run === true || item.ciiAnalyserRun === true || ciiProvisional != null,
                                cii_provisional: ciiProvisional,
                                cii_locked:
                                    item.cii_locked === true ||
                                    item.cii_locked === "true" ||
                                    item.ciiLocked === true ||
                                    item.ciiLocked === "true",
                                cii_level_name: pickStr(item, "cii_level_name", "ciiLevelName") || null,
                                cii_badge_status: pickStr(item, "cii_badge_status", "ciiBadgeStatus") || null,
                                cii_numeric_level:
                                    typeof levelRaw === "number" && Number.isFinite(levelRaw)
                                        ? levelRaw
                                        : typeof levelRaw === "string" && Number.isFinite(Number(levelRaw))
                                          ? Number(levelRaw)
                                          : null,
                                university: pickStr(item, "university") || null,
                                faculty_name: pickStr(item, "faculty_name", "facultyName") || null,
                                story: pickStr(item, "story") || null,
                                evidence_count:
                                    typeof item.evidence_count === "number" && Number.isFinite(item.evidence_count)
                                        ? item.evidence_count
                                        : Number(item.evidence_count || 0) || 0,
                                participation_type: pickStr(item, "participation_type", "participationType") || "individual",
                                required_hours:
                                    typeof item.required_hours === "number" && Number.isFinite(item.required_hours)
                                        ? item.required_hours
                                        : 16,
                                member_hours: Array.isArray(item.member_hours)
                                    ? item.member_hours
                                          .filter((row): row is Record<string, unknown> => Boolean(row && typeof row === "object"))
                                          .map((row) => ({
                                              name: pickStr(row, "name") || "Student",
                                              hours: Number(row.hours || 0) || 0,
                                              required: Number(row.required || 16) || 16,
                                          }))
                                    : [],
                                updated_at: pickStr(item, "updated_at", "updatedAt"),
                            };
                        })
                        .filter((r: FacultyCsReportRow) => r.id);
                const mappedTracking: FacultyCsReportRow[] = mapTrackingRows(tracking);
                setTrackingRows(mappedTracking);
                const hoursSource = mappedTracking.length ? mappedTracking : mappedRows;
                setHoursProjectCount(
                    new Set(
                        hoursSource
                            .filter(
                                (r) =>
                                    Boolean(r.project_id) &&
                                    (r.hours || 0) + 1e-9 < (r.required_hours || 16),
                            )
                            .map((r) => r.project_id as string),
                    ).size,
                );
                setRows(mappedRows);
                setCards(Array.isArray(award?.data) ? award.data : []);
                setLoading(false);
            })
            .catch(() => {
                if (cancelled) return;
                setRows([]);
                setDraftRows([]);
                setCards([]);
                setMineRows([]);
                setPendingOppRows([]);
                setLinkedDraftRows([]);
                setHistoryOppRows([]);
                setRevisionOppRows([]);
                setPendingAppRows([]);
                setHistoryAppRows([]);
                setHoursProjectCount(0);
                setTrackingRows([]);
                setLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [reloadTick]);

    const liveRows = useMemo(() => rows.filter((r) => isFacultyCommunityLiveCard(r)), [rows]);
    const projectRows = useMemo(
        () => (trackingRows.length ? groupTeamTrackingRows(trackingRows) : rows),
        [trackingRows, rows],
    );
    const revisionReports = useMemo(() => rows.filter(isFacultyCsReportRevision), [rows]);
    const pendingReports = useMemo(
        () => rows.filter((r) => isFacultyCommunityWaiting(r) && !isFacultyCsReportRevision(r)),
        [rows],
    );
    const decidedReports = useMemo(
        () => rows.filter((r) => isFacultyCommunityLiveCard(r) || isCommunityReportRejected(r)),
        [rows],
    );
    const activeProjects = useMemo(
        () => projectRows.filter((r) => !isFacultyCommunityLiveCard(r) && !isCommunityReportRejected(r)),
        [projectRows],
    );
    const projectLiveRows = useMemo(
        () => projectRows.filter((r) => isFacultyCommunityLiveCard(r)),
        [projectRows],
    );
    // Returned for correction and not yet resubmitted (a resubmitted row is back in "pending").
    const revisionOpps = useMemo(() => {
        const seen = new Set([...pendingOppRows, ...linkedDraftRows].map((row) => row.id));
        const rows = [...revisionOppRows, ...historyOppRows.filter(isFacultyCsOppRevision)];
        return rows.filter((row) => (seen.has(row.id) ? false : (seen.add(row.id), true)));
    }, [revisionOppRows, historyOppRows, pendingOppRows, linkedDraftRows]);
    const deckCards = useMemo(() => {
        const liveIds = new Set(liveRows.map((r) => r.id));
        const byId = new Map<string, CommunityAwardCard>();
        for (const card of cards) {
            if (liveIds.has(card.id) || isFacultyCommunityLiveCard(card)) byId.set(card.id, card);
        }
        for (const row of liveRows) {
            if (!byId.has(row.id)) byId.set(row.id, reportRowToAwardCard(row));
        }
        return Array.from(byId.values());
    }, [cards, liveRows]);

    const inboxItems: FacultyInboxItem[] = useMemo(
        () => [
            ...pendingOppRows.map((row) => ({
                key: `opp-${row.id}`,
                kind: "opp" as const,
                title: row.projectTitle,
                meta: `${formatOpportunityCode(row)} · ${row.studentName} · submitted ${row.submittedDate}`,
                href: `${FACULTY_CS_BASE}?view=review&tab=opps&opportunity=${encodeURIComponent(row.id)}`,
                cta: "View Flashcard & Approve",
                studentEmail: row.studentEmail,
            })),
            ...pendingReports.map((row) => ({
                key: `rep-${row.id}`,
                kind: "report" as const,
                title: row.project_title,
                meta: `${displayRecordId(row, "RPT")} · ${row.student_name}${row.hours ? ` · ${row.hours}h` : ""} · ${
                    typeof row.cii_provisional === "number"
                        ? `System CII ${Math.round(row.cii_provisional)} (Provisional)`
                        : row.cii_analyser_run
                          ? "AI report quality ready · evidence pending"
                          : "Analyzer not run"
                }`,
                href: isReportPackageReleased(row) ? `${FACULTY_CS_REPORTS}/${row.id}` : `${FACULTY_CS_REPORTS}?tab=waiting`,
                cta: isReportPackageReleased(row) ? "Open Impact Package" : "Awaiting CIEL PK approval →",
                studentEmail: row.student_email,
            })),
        ],
        [pendingOppRows, pendingReports],
    );

    return {
        loading,
        rows,
        draftRows,
        mineRows,
        pendingOppRows,
        linkedDraftRows,
        historyOppRows,
        pendingAppRows,
        historyAppRows,
        hoursProjectCount,
        liveRows,
        projectRows,
        projectLiveRows,
        pendingReports,
        revisionReports,
        decidedReports,
        activeProjects,
        revisionOpps,
        deckCards,
        inboxItems,
        pendingOppReviews: pendingOppRows.length,
        pendingApps: pendingAppRows.length,
        reload,
    };
}
