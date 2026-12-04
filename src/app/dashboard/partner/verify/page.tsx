"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { CheckCircle, Eye, Filter, Loader2, XCircle } from "lucide-react";
import { authenticatedFetch } from "@/utils/api";
import { toast } from "sonner";
import { Button } from "@/app/dashboard/student/report/components/ui/button";
import { Card } from "@/app/dashboard/student/report/components/ui/card";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/app/dashboard/student/report/components/ui/dialog";
import { Label } from "@/app/dashboard/student/report/components/ui/label";
import { Textarea } from "@/app/dashboard/student/report/components/ui/textarea";
import {
    extractFacultyApprovalsArray,
    normalizeFacultyApprovalsResponse,
    type ApprovalHistoryEntry,
    type FacultyApprovalRow,
} from "@/utils/facultyApprovals";
import { formatDisplayId } from "@/utils/displayIds";
import { getStoredCurrentUserId, getStoredOrganizationId } from "@/utils/currentUser";
import {
    buildOpportunityRecordFlashcard,
    StudentOpportunityFlashcard,
} from "@/app/dashboard/student/create-opportunity/StudentOpportunityFlashcard";
import { OpportunityWhatsAppLinks } from "@/components/opportunities/OpportunityWhatsAppLinks";
import { resolveStudentOpportunityWorkflow, type OpportunityWorkflowStage, isFacultyApprovalCompleteForPartnerGate } from "@/utils/opportunityWorkflow";
import { History } from "lucide-react";
import OpportunityApprovalCard, { buildOpportunityApprovalModel } from "@/components/ciel/community-service/OpportunityApprovalCard";
import { ApprovalFollowUpActions, ContactStudentActions } from "@/components/ciel/community-service/ApprovalFollowUpActions";
import { isOwnedByCurrentPartner } from "@/utils/partnerOpportunityOwnership";

/** Partner/NGO's own line has already been reached here — their pending decision IS the "Partner /
 * NGO" stage, so (unlike the Create Opportunity tab's "my own opportunity" pipeline) it's shown as
 * a real, live stage rather than skipped. */
function approvalHistoryLabel(entry: ApprovalHistoryEntry): string {
    const line = entry.line === "admin" ? "CIEL PK" : entry.line === "partner" ? "Partner / NGO" : "Faculty";
    if (entry.action === "recalled") return `Student recalled it from ${line} to edit`;
    if (entry.recordedBy === "admin" && entry.action === "approved") return `CIEL PK approved for ${line} (confirmed off-platform)`;
    const action =
        entry.action === "approved" ? "approved" : entry.action === "rejected" ? "rejected" : "requested revision on";
    return `${line} ${action}`;
}

type PartnerApprovalRow = FacultyApprovalRow & {
    workflowStageKey: OpportunityWorkflowStage;
    workflowLabel: string;
    queueMessage: string;
    partnerDecision: string;
    /** False until faculty step is done — backend returns 400 if partner acts earlier. */
    partnerDecisionActionsEnabled: boolean;
    /** The backend row as received: supervision, partner and creator details for the approval chain. */
    raw: Record<string, unknown>;
};

/** Drops undefined / null / blank-string values so they never overwrite a real field. */
function definedOnly(record: Record<string, unknown>): Record<string, unknown> {
    return Object.fromEntries(
        Object.entries(record).filter(([, value]) => value !== undefined && value !== null && !(typeof value === "string" && !value.trim())),
    );
}

/** A display name, or "" for the "—" / "Student" placeholders the normalizer fills in. */
function realName(value: unknown): string {
    const text = typeof value === "string" ? value.trim() : "";
    return text && text !== "—" && text !== "-" && text.toLowerCase() !== "student" ? text : "";
}

/** A phone number typed where a contact person's name was expected. */
function looksLikePhone(value: string): boolean {
    return /^[+\d][\d\s().-]{6,}$/.test(value.trim()) && value.replace(/\D/g, "").length >= 7;
}

function lower(value: unknown): string {
    if (value == null) return "";
    return String(value).trim().toLowerCase();
}

function pickStr(record: Record<string, unknown> | null, ...keys: string[]): string {
    if (!record) return "";
    for (const key of keys) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) return value.trim();
    }
    return "";
}

function pickObj(record: Record<string, unknown> | null, ...keys: string[]): Record<string, unknown> | null {
    if (!record) return null;
    for (const key of keys) {
        const value = record[key];
        if (value && typeof value === "object") return value as Record<string, unknown>;
    }
    return null;
}

function hasPartnerSignal(record: Record<string, unknown>) {
    const supervision =
        record.supervision && typeof record.supervision === "object"
            ? (record.supervision as Record<string, unknown>)
            : null;

    return (
        record.requires_partner_approval === true ||
        Boolean(lower(record.partner_approval_status ?? record.partner_status)) ||
        lower(record.workflow_stage ?? record.approval_stage).includes("partner") ||
        Boolean(record.external_partner_collaboration && typeof record.external_partner_collaboration === "object") ||
        Boolean(record.partner_organization && typeof record.partner_organization === "object") ||
        Boolean(
            pickStr(
                supervision,
                "partner_org_name",
                "external_partner_org_name",
                "partner_email",
                "external_partner_email",
            ),
        )
    );
}

function isLinkedDraftRow(row: PartnerApprovalRow) {
    return row.linkedDraft === true || lower(row.opportunityStatus) === "draft";
}

function isRevisionRequestedRow(row: PartnerApprovalRow) {
    if (isLinkedDraftRow(row)) return false;
    const status = lower(row.opportunityStatus);
    const stage = String(row.workflowStageKey || "").toLowerCase();
    return (
        row.partnerDecision === "revision_requested" ||
        lower(row.facultyApprovalStatus) === "revision_requested" ||
        stage === "revision" ||
        status === "revision"
    );
}

function isWaitingFacultyRow(row: PartnerApprovalRow) {
    if (isLinkedDraftRow(row) || isRevisionRequestedRow(row)) return false;
    return row.workflowStageKey === "pending_faculty";
}

function isPendingPartnerDecision(row: PartnerApprovalRow) {
    if (row.linkedDraft || lower(row.opportunityStatus) === "draft") return false;
    if (isRevisionRequestedRow(row) || isWaitingFacultyRow(row)) return false;
    return row.workflowStageKey === "pending_partner" || ["pending", "awaiting", "required"].includes(row.partnerDecision);
}

function mapPartnerApprovalRows(payload: unknown, currentUserId: string): PartnerApprovalRow[] {
    const rawRows = extractFacultyApprovalsArray(payload).filter(
        (item): item is Record<string, unknown> => Boolean(item && typeof item === "object"),
    );
    const rawMap = new Map<string, Record<string, unknown>>();

    for (const row of rawRows) {
        const id = pickStr(row, "id", "opportunity_id", "project_id", "opportunityId");
        if (id) rawMap.set(id, row);
    }

    return normalizeFacultyApprovalsResponse(payload)
        .map((row) => {
            const raw = rawMap.get(row.id) || {};
            const workflow = resolveStudentOpportunityWorkflow(raw);
            return {
                ...row,
                workflowStageKey: workflow.stage,
                workflowLabel: workflow.badgeLabel,
                queueMessage: workflow.queueMessage,
                partnerDecision: lower(raw.partner_approval_status ?? raw.partner_status),
                partnerDecisionActionsEnabled: isFacultyApprovalCompleteForPartnerGate(raw),
                raw,
            };
        })
        .filter((row) => {
            const raw = rawMap.get(row.id) || {};
            // `viewer_access.can_partner_review` is the backend's own answer to "would approve/reject
            // be honoured for this login?" — rows it refuses (e.g. an org colleague of the creator)
            // do not belong in the partner approval queue.
            const access = raw.viewer_access as { can_partner_review?: boolean } | undefined;
            if (access?.can_partner_review === false) return false;
            return !isOwnedByCurrentPartner(raw, currentUserId, getStoredOrganizationId()) && hasPartnerSignal(raw);
        });
}

function detailPartnerBlock(detail: Record<string, unknown>) {
    const supervision = pickObj(detail, "supervision");
    const ext = pickObj(detail, "external_partner_collaboration");
    const root = pickObj(detail, "partner_organization");
    const executing = pickObj(detail, "executing_context", "executingContext");
    const executingPartner = pickObj(executing, "partner");

    return {
        organization:
            pickStr(supervision, "partner_org_name", "external_partner_org_name", "partnerOrgName", "externalPartnerOrgName") ||
            pickStr(ext, "organization_name", "organizationName") ||
            pickStr(executingPartner, "organization_name", "organizationName") ||
            pickStr(root, "organization_name", "organizationName", "name"),
        contact:
            pickStr(supervision, "partner_contact_person", "external_partner_contact_person", "partnerContactPerson", "externalPartnerContactPerson") ||
            pickStr(ext, "contact_person", "contactPerson") ||
            pickStr(executingPartner, "contact_person", "contactPerson") ||
            pickStr(root, "contact_person", "contactPerson"),
        email:
            pickStr(supervision, "partner_email", "external_partner_email", "partnerEmail", "externalPartnerEmail") ||
            pickStr(ext, "official_email", "officialEmail", "email") ||
            pickStr(executingPartner, "official_email", "officialEmail", "email") ||
            pickStr(root, "official_email", "officialEmail", "email"),
        phone:
            pickStr(supervision, "partner_whatsapp_e164", "partner_phone", "external_partner_phone") ||
            pickStr(ext, "contact_phone", "phone", "whatsapp") ||
            pickStr(executingPartner, "contact_phone", "phone", "whatsapp") ||
            pickStr(root, "whatsapp", "phone", "contact_phone"),
    };
}

function detailStudentBlock(detail: Record<string, unknown>) {
    const user = pickObj(detail, "user");
    const student = pickObj(detail, "student");
    const creator = pickObj(detail, "creator");
    const profile = pickObj(detail, "student_profile", "creator_profile");

    return {
        name:
            pickStr(creator, "name", "full_name", "fullName") ||
            pickStr(detail, "creator_name", "student_name", "submitted_by_name", "owner_name", "creatorName", "studentName", "submittedByName", "ownerName") ||
            pickStr(student, "name", "full_name", "fullName") ||
            pickStr(user, "name", "fullName") ||
            pickStr(profile, "name", "full_name"),
        email:
            pickStr(creator, "email") ||
            pickStr(detail, "creator_email", "student_email", "submitted_by_email", "owner_email", "creatorEmail", "studentEmail", "submittedByEmail", "ownerEmail") ||
            pickStr(student, "email") ||
            pickStr(user, "email") ||
            pickStr(profile, "email"),
        phone:
            pickStr(creator, "phone", "contact", "mobile") ||
            pickStr(detail, "creator_phone", "student_contact", "student_phone"),
    };
}

function normalizeStrArray(value: unknown): string[] {
    if (!Array.isArray(value)) return [];
    return value.filter((item): item is string => typeof item === "string" && item.trim().length > 0).map((item) => item.trim());
}

function readStoredUserEmail(): string {
    if (typeof window === "undefined") return "";
    try {
        const raw = localStorage.getItem("ciel_user");
        if (!raw) return "";
        const j = JSON.parse(raw) as { email?: string };
        return typeof j.email === "string" ? j.email.trim().toLowerCase() : "";
    } catch {
        return "";
    }
}

function getExecutingOrgOfficialEmail(opp: Record<string, unknown> | null): string {
    if (!opp) return "";
    const raw = opp.executing_organization ?? opp.executingOrganization;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return "";
    const o = raw as Record<string, unknown>;
    const v = o.official_email ?? o.officialEmail;
    return typeof v === "string" ? v.trim().toLowerCase() : "";
}

function needsExecutingOrgPortalConfirm(opp: Record<string, unknown> | null): boolean {
    if (!opp) return false;
    const tok = opp.execution_verification_token ?? opp.executionVerificationToken;
    const hasTok = typeof tok === "string" && tok.trim().length > 0;
    const verified = opp.execution_verified === true || opp.executionVerified === true;
    return hasTok && !verified;
}

export default function VerifyWorkPage() {
    const [tab, setTab] = useState<"pending" | "history" | "linked" | "revision" | "waiting">("pending");
    const [rows, setRows] = useState<PartnerApprovalRow[]>([]);
    const [search, setSearch] = useState("");
    const [isLoading, setIsLoading] = useState(true);
    const [detailOpen, setDetailOpen] = useState(false);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailRecord, setDetailRecord] = useState<Record<string, unknown> | null>(null);
    const [detailSourceRow, setDetailSourceRow] = useState<PartnerApprovalRow | null>(null);
    const [detailActionId, setDetailActionId] = useState<string | null>(null);
    const [approveSubmittingId, setApproveSubmittingId] = useState<string | null>(null);
    const [rejectOpen, setRejectOpen] = useState(false);
    const [rejectTargetId, setRejectTargetId] = useState<string | null>(null);
    const [rejectComment, setRejectComment] = useState("");
    const [rejectSubmitting, setRejectSubmitting] = useState(false);
    const [feedbackMode, setFeedbackMode] = useState<"revise" | "reject_permanent">("revise");
    const [execVerifySubmitting, setExecVerifySubmitting] = useState(false);
    const [historyRow, setHistoryRow] = useState<PartnerApprovalRow | null>(null);
    const autoOpenedIdRef = useRef<string | null>(null);

    useEffect(() => {
        void loadQueue();
    }, []);

    const loadQueue = async () => {
        setIsLoading(true);
        try {
            const res = await authenticatedFetch("/api/v1/opportunities?partner_id=me");
            if (!res?.ok) {
                toast.error("Could not load partner approval requests");
                setRows([]);
                return;
            }

            const json = await res.json();
            setRows(mapPartnerApprovalRows(json, getStoredCurrentUserId()));
        } catch (error) {
            console.error("Failed to load partner approval queue", error);
            toast.error("Could not load partner approval requests");
            setRows([]);
        } finally {
            setIsLoading(false);
        }
    };

    const openDetails = async (id: string, options?: { showActions?: boolean; sourceRow?: PartnerApprovalRow }) => {
        setDetailOpen(true);
        setDetailLoading(true);
        setDetailRecord(null);
        setDetailSourceRow(options?.sourceRow ?? (rows.find((row) => row.id === id) || null));
        setDetailActionId(options?.showActions ? id : null);
        try {
            const res = await authenticatedFetch("/api/v1/opportunities/detail", {
                method: "POST",
                body: JSON.stringify({ id }),
            });

            if (!res?.ok) {
                toast.error("Could not load opportunity details");
                setDetailOpen(false);
                setDetailActionId(null);
                setDetailSourceRow(null);
                return;
            }

            const json = await res.json();
            setDetailRecord((json?.data as Record<string, unknown>) || null);
        } catch (error) {
            console.error("Failed to load opportunity detail", error);
            toast.error("Could not load opportunity details");
            setDetailOpen(false);
            setDetailActionId(null);
            setDetailSourceRow(null);
        } finally {
            setDetailLoading(false);
        }
    };

    const handleApprove = async (id: string) => {
        if (approveSubmittingId === id) return;
        const listRow = rows.find((r) => r.id === id);
        const detailMatches =
            detailRecord &&
            id === pickStr(detailRecord, "id", "opportunity_id", "opportunityId");
        const facultyGateOk =
            listRow != null
                ? listRow.partnerDecisionActionsEnabled
                : detailMatches
                  ? isFacultyApprovalCompleteForPartnerGate(detailRecord as Record<string, unknown>)
                  : true;
        if (!facultyGateOk) {
            toast.error("Partner verification is only available after faculty approval.");
            return;
        }
        setApproveSubmittingId(id);
        try {
            const res = await authenticatedFetch(`/api/v1/partner/approvals/${id}/approve`, {
                method: "POST",
            });
            if (res?.ok) {
                toast.success("Partner approval submitted");
                setRows((prev) =>
                    prev.map((row) =>
                        row.id === id
                            ? {
                                  ...row,
                                  partnerDecision: "approved",
                                  workflowStageKey: "pending_admin",
                                  workflowLabel: "Pending Admin Approval (Final)",
                                  queueMessage: "Partner approval is complete. This request is now waiting for CIEL Admin.",
                              }
                            : row,
                    ),
                );
                setDetailOpen(false);
                setDetailActionId(null);
                setDetailRecord(null);
                setDetailSourceRow(null);
                void loadQueue();
            } else {
                let message = "Failed to submit partner approval";
                try {
                    const payload = (await res?.json?.()) as Record<string, unknown> | null;
                    const nested = pickObj(payload, "data");
                    message =
                        pickStr(payload, "message", "error", "detail") ||
                        pickStr(nested, "message", "error", "detail") ||
                        message;
                } catch {
                    // Keep default message when server body is not JSON.
                }
                toast.error(message);
            }
        } catch (error) {
            console.error("Failed to approve partner request", error);
            toast.error("Error connecting to server");
        } finally {
            setApproveSubmittingId((prev) => (prev === id ? null : prev));
        }
    };

    const openRejectDialog = (id: string, mode: "revise" | "reject_permanent" = "revise") => {
        setRejectTargetId(id);
        setFeedbackMode(mode);
        setRejectComment("");
        setRejectOpen(true);
    };

    const closeRejectDialog = () => {
        setRejectOpen(false);
        setRejectTargetId(null);
        setRejectComment("");
    };

    const handleConfirmExecutingOrg = async (opportunityId: string) => {
        if (!opportunityId || execVerifySubmitting) return;
        setExecVerifySubmitting(true);
        try {
            const res = await authenticatedFetch(`/api/v1/opportunities/verify-executing-org`, {
                method: "POST",
                body: JSON.stringify({ id: opportunityId }),
            });
            if (res?.ok) {
                toast.success("Execution details confirmed.");
                if (detailRecord && pickStr(detailRecord, "id", "opportunity_id", "opportunityId") === opportunityId) {
                    const res2 = await authenticatedFetch("/api/v1/opportunities/detail", {
                        method: "POST",
                        body: JSON.stringify({ id: opportunityId }),
                    });
                    if (res2?.ok) {
                        const json = await res2.json().catch(() => ({}));
                        setDetailRecord((json?.data as Record<string, unknown>) || null);
                    }
                }
                void loadQueue();
            } else {
                const data = await res?.json().catch(() => ({}));
                toast.error(pickStr(data as Record<string, unknown>, "message", "error", "detail") || "Could not confirm");
            }
        } catch {
            toast.error("Could not confirm execution details");
        } finally {
            setExecVerifySubmitting(false);
        }
    };

    const confirmReject = async () => {
        if (!rejectTargetId) return;
        const listRow = rows.find((r) => r.id === rejectTargetId);
        const detailMatches =
            detailRecord &&
            rejectTargetId === pickStr(detailRecord, "id", "opportunity_id", "opportunityId");
        const facultyGateOk =
            listRow != null
                ? listRow.partnerDecisionActionsEnabled
                : detailMatches
                  ? isFacultyApprovalCompleteForPartnerGate(detailRecord as Record<string, unknown>)
                  : true;
        if (!facultyGateOk) {
            toast.error("Partner verification is only available after faculty approval.");
            closeRejectDialog();
            return;
        }
        const reason = rejectComment.trim();
        if (reason.length < 3) {
            toast.error("Please add feedback for the student (at least 3 characters).");
            return;
        }
        setRejectSubmitting(true);
        try {
            const actionPath = feedbackMode === "revise" ? "revise" : "reject";
            const res = await authenticatedFetch(`/api/v1/partner/approvals/${rejectTargetId}/${actionPath}`, {
                method: "POST",
                body: JSON.stringify({ reason }),
            });
            if (res?.ok) {
                toast.success(
                    feedbackMode === "revise"
                        ? "Revision requested. The student can edit and resubmit."
                        : "Permanently rejected. The student cannot edit this opportunity.",
                );
                setDetailOpen(false);
                setDetailActionId(null);
                setDetailRecord(null);
                setDetailSourceRow(null);
                closeRejectDialog();
                void loadQueue();
            } else {
                toast.error("Failed to reject request");
            }
        } catch (error) {
            console.error("Failed to reject partner request", error);
            toast.error("Error connecting to server");
        } finally {
            setRejectSubmitting(false);
        }
    };

    const filtered = useMemo(() => {
        const visible =
            tab === "pending"
                ? rows.filter(isPendingPartnerDecision)
                : tab === "linked"
                  ? rows.filter(isLinkedDraftRow)
                  : tab === "waiting"
                    ? rows.filter(isWaitingFacultyRow)
                  : tab === "revision"
                    ? rows.filter(isRevisionRequestedRow)
                    : rows.filter(
                          (row) =>
                              !isPendingPartnerDecision(row) &&
                              !isLinkedDraftRow(row) &&
                              !isWaitingFacultyRow(row) &&
                              !isRevisionRequestedRow(row),
                      );
        const q = search.trim().toLowerCase();
        if (!q) return visible;

        return visible.filter((row) =>
            [
                row.projectTitle,
                row.studentName,
                row.studentId,
                row.studentEmail || "",
                row.publicCode || "",
                row.currentlyWith || "",
                row.workflowLabel,
                row.queueMessage,
            ]
                .join(" ")
                .toLowerCase()
                .includes(q),
        );
    }, [rows, search, tab]);

    const partnerBlock = detailRecord ? detailPartnerBlock(detailRecord) : null;
    const detailPartnerActionsEnabled =
        Boolean(detailRecord) && isFacultyApprovalCompleteForPartnerGate(detailRecord as Record<string, unknown>);
    const studentBlock = detailRecord ? detailStudentBlock(detailRecord) : null;
    const detailCreatorId = detailRecord
        ? pickStr(detailRecord, "creatorId", "creator_id", "student_id", "studentId", "created_by")
        : "";
    const detailOppId = detailRecord ? pickStr(detailRecord, "id", "opportunity_id", "opportunityId") : "";
    const execOfficialDialog = getExecutingOrgOfficialEmail(detailRecord);
    const needsExecDialog = needsExecutingOrgPortalConfirm(detailRecord);
    const userEmailDialog = readStoredUserEmail();
    const canExecDialog =
        needsExecDialog && !!userEmailDialog && !!execOfficialDialog && userEmailDialog === execOfficialDialog;

    useEffect(() => {
        if (typeof window === "undefined") return;
        const currentSearch = new URLSearchParams(window.location.search);
        const nextTab = currentSearch.get("tab");
        if (nextTab === "pending" || nextTab === "history" || nextTab === "linked" || nextTab === "revision" || nextTab === "waiting") {
            setTab(nextTab);
        }
    }, []);

    useEffect(() => {
        if (typeof window === "undefined") return;
        if (isLoading) return;
        const currentSearch = new URLSearchParams(window.location.search);
        const opportunityId = currentSearch.get("opportunity") || currentSearch.get("id");
        if (!opportunityId || autoOpenedIdRef.current === opportunityId) return;

        const requestedTab = currentSearch.get("tab");
        const targetTab =
            requestedTab === "history"
                ? "history"
                : requestedTab === "linked"
                  ? "linked"
                  : requestedTab === "waiting"
                    ? "waiting"
                  : requestedTab === "revision"
                    ? "revision"
                    : "pending";
        const sourceRows =
            targetTab === "history"
                ? rows.filter(
                      (row) =>
                          !isPendingPartnerDecision(row) &&
                          !isLinkedDraftRow(row) &&
                          !isWaitingFacultyRow(row) &&
                          !isRevisionRequestedRow(row),
                  )
                : targetTab === "linked"
                  ? rows.filter(isLinkedDraftRow)
                  : targetTab === "waiting"
                    ? rows.filter(isWaitingFacultyRow)
                  : targetTab === "revision"
                    ? rows.filter(isRevisionRequestedRow)
                    : rows.filter(isPendingPartnerDecision);
        if (!sourceRows.some((row) => row.id === opportunityId)) return;

        autoOpenedIdRef.current = opportunityId;
        void openDetails(opportunityId, { showActions: targetTab === "pending" });
    }, [isLoading, rows]);

    return (
        <div className="w-full space-y-6 pb-20">
            <div>
                <h1 className="text-2xl font-bold text-slate-900">Verify Work</h1>
                <p className="text-slate-500">
                    Opportunities created by students or faculty that name your organization as a partner. Approve them,
                    ask for changes, or decline.
                </p>
            </div>

            <div className="flex flex-wrap gap-2">
                <Button variant={tab === "pending" ? "default" : "outline"} size="sm" className="h-10" onClick={() => setTab("pending")}>
                    Pending Requests
                </Button>
                <Button variant={tab === "waiting" ? "default" : "outline"} size="sm" className="h-10" onClick={() => setTab("waiting")}>
                    Waiting for Faculty
                </Button>
                <Button variant={tab === "revision" ? "default" : "outline"} size="sm" className="h-10" onClick={() => setTab("revision")}>
                    Revision Requested
                </Button>
                <Button variant={tab === "linked" ? "default" : "outline"} size="sm" className="h-10" onClick={() => setTab("linked")}>
                    Linked Drafts
                </Button>
                <Button variant={tab === "history" ? "default" : "outline"} size="sm" className="h-10" onClick={() => setTab("history")}>
                    Approval History
                </Button>
            </div>

            <div className="flex gap-4 items-center bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <div className="relative flex-1">
                    <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Search by student name, ID, email, or project title..."
                        className="w-full pl-10 pr-4 py-2 border border-slate-200 rounded-lg text-sm bg-slate-50 focus:bg-white focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                    />
                </div>
            </div>

            <div className="grid gap-6">
                {isLoading ? (
                    <div className="text-center py-12 text-slate-500 text-sm">
                        <Loader2 className="w-8 h-8 animate-spin mx-auto" />
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-12 bg-white rounded-xl border border-dashed border-slate-300">
                        <div className="mx-auto w-12 h-12 bg-green-50 rounded-full flex items-center justify-center mb-4">
                            <CheckCircle className="w-6 h-6 text-green-500" />
                        </div>
                        <h3 className="text-lg font-bold text-slate-900">
                            {tab === "pending"
                                ? "No pending partner approvals"
                                : tab === "linked"
                                  ? "No linked drafts"
                                  : tab === "waiting"
                                    ? "Nothing waiting on Faculty"
                                  : tab === "revision"
                                    ? "No revision requests"
                                    : "No partner approval history yet"}
                        </h3>
                        <p className="text-slate-500">
                            {tab === "pending"
                                ? "When an opportunity lists your organisation as partner and your review step is due, it will appear here."
                                : tab === "linked"
                                  ? "When a student names your organisation on a draft, it appears here. You can view it, but you cannot approve until they submit and faculty has cleared."
                                  : tab === "waiting"
                                    ? "Linked opportunities stay here until Faculty approves. Same Opportunity ID — view only."
                                  : tab === "revision"
                                    ? "Opportunities sent back to the student stay here until they resubmit."
                                    : "Past partner-linked workflow items will appear here."}
                        </p>
                    </div>
                ) : (
                    filtered.map((row) => (
                        <Card key={row.id} className="overflow-hidden border-0 bg-transparent shadow-none">
                            <OpportunityApprovalCard
                                {...buildOpportunityApprovalModel(
                                    {
                                        // Full backend row first (faculty / partner / creator names for the chain),
                                        // then the normalized fields that are actually present.
                                        ...row.raw,
                                        ...definedOnly({
                                        id: row.id,
                                        title: row.projectTitle,
                                        version: row.version,
                                        faculty_approval_status: row.facultyApprovalStatus,
                                        partner_approval_status: row.partnerApprovalStatus,
                                        admin_approval_status: row.adminApprovalStatus,
                                        requires_partner_approval: true,
                                        status: row.opportunityStatus,
                                        workflow_stage: row.workflowStage,
                                        total_hours: row.totalHours,
                                        sdg: row.sdg,
                                        summary: row.queueMessage,
                                        submitted_at: row.submittedDate,
                                        public_code: row.publicCode,
                                        currently_with: row.currentlyWith,
                                        currently_with_role: row.currentlyWithRole,
                                        next_step: row.nextStep,
                                        waiting_since: row.waitingSince,
                                        }),
                                        student_name: realName(row.studentName) || undefined,
                                        isStudentCreated: true,
                                    },
                                    "partner",
                                    {
                                        mode:
                                            tab === "history"
                                                ? "decided"
                                                : tab === "revision"
                                                  ? "revision"
                                                  : tab === "waiting" || tab === "linked"
                                                    ? "waiting"
                                                  : "pending",
                                    },
                                )}
                                actions={
                                    <div className="grid w-full gap-2">
                                    {tab === "pending" ? (
                                        <>
                                            {!row.partnerDecisionActionsEnabled ? (
                                                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                                                    Faculty approval is required before you can approve or reject (CIEL rule).
                                                </p>
                                            ) : null}
                                            <Button
                                                className="w-full bg-green-600 hover:bg-green-700"
                                                onClick={() => void handleApprove(row.id)}
                                                disabled={approveSubmittingId === row.id || !row.partnerDecisionActionsEnabled}
                                            >
                                                {approveSubmittingId === row.id ? (
                                                    <>
                                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving...
                                                    </>
                                                ) : (
                                                    <>
                                                        <CheckCircle className="w-4 h-4 mr-2" /> Approve
                                                    </>
                                                )}
                                            </Button>
                                            <Button
                                                variant="outline"
                                                className="w-full border-amber-300 text-amber-900 hover:bg-amber-50"
                                                onClick={() => openRejectDialog(row.id, "revise")}
                                                disabled={!row.partnerDecisionActionsEnabled}
                                            >
                                                <XCircle className="w-4 h-4 mr-2" /> Request revision
                                            </Button>
                                            <Button
                                                variant="destructive"
                                                className="w-full"
                                                onClick={() => openRejectDialog(row.id, "reject_permanent")}
                                                disabled={!row.partnerDecisionActionsEnabled}
                                            >
                                                <XCircle className="w-4 h-4 mr-2" /> Reject permanently
                                            </Button>
                                        </>
                                    ) : null}
                                    <Button
                                        variant="outline"
                                        className="w-full"
                                        onClick={() => void openDetails(row.id, { showActions: tab === "pending", sourceRow: row })}
                                    >
                                        <Eye className="w-4 h-4 mr-2" /> Review details
                                    </Button>
                                    {tab === "linked" || tab === "waiting" || tab === "revision" ? (
                                        <ContactStudentActions
                                            studentEmail={row.studentEmail}
                                            title={row.projectTitle}
                                            publicCode={row.publicCode}
                                        />
                                    ) : null}
                                    {tab !== "pending" && tab !== "revision" && !isLinkedDraftRow(row) ? (
                                        <ApprovalFollowUpActions
                                            opportunityId={row.id}
                                            currentlyWithRole={row.currentlyWithRole}
                                            currentlyWith={row.currentlyWith}
                                            title={row.projectTitle}
                                            publicCode={row.publicCode}
                                            nextStep={row.nextStep}
                                            openPath={`/dashboard/admin/approvals?opportunity=${encodeURIComponent(row.id)}&tab=pending`}
                                        />
                                    ) : null}
                                    {row.approvalHistory && row.approvalHistory.length > 0 ? (
                                        <Button variant="outline" className="w-full" onClick={() => setHistoryRow(row)}>
                                            <History className="w-4 h-4 mr-2" /> History
                                        </Button>
                                    ) : null}
                                    </div>
                                }
                            />
                        </Card>
                    ))
                )}
            </div>

            <Dialog
                open={detailOpen}
                onOpenChange={(open) => {
                    setDetailOpen(open);
                    if (!open) {
                        setDetailRecord(null);
                        setDetailActionId(null);
                        setDetailSourceRow(null);
                    }
                }}
            >
                <DialogContent className="max-h-[90vh] w-[calc(100vw-2rem)] max-w-3xl overflow-y-auto">
                    <DialogHeader>
                        <DialogTitle>Partner approval request</DialogTitle>
                        <DialogDescription>
                            Review the student-submitted partner-linked opportunity before you approve it or return it with
                            comments.
                        </DialogDescription>
                    </DialogHeader>
                    {detailLoading ? (
                        <div className="flex justify-center py-12 text-slate-500">
                            <Loader2 className="w-8 h-8 animate-spin" />
                        </div>
                    ) : detailRecord ? (
                        <div className="space-y-6 text-sm">
                            <div>
                                <h3 className="font-bold text-lg text-slate-900">{pickStr(detailRecord, "title") || "Student opportunity"}</h3>
                                <p className="text-slate-500 mt-1">{resolveStudentOpportunityWorkflow(detailRecord).badgeLabel}</p>
                            </div>

                            <div className="rounded-xl border border-blue-100 bg-blue-50/60 p-4">
                                <p className="text-xs font-bold text-blue-800 uppercase mb-2">Student / creator</p>
                                <ul className="space-y-1 text-slate-800">
                                    <li>
                                        <span className="text-slate-500">Name:</span>{" "}
                                        {studentBlock?.name ||
                                            detailSourceRow?.studentName ||
                                            (detailCreatorId ? formatDisplayId(detailCreatorId, "STU") : "—")}
                                    </li>
                                    <li><span className="text-slate-500">Email:</span> {studentBlock?.email || detailSourceRow?.studentEmail || "—"}</li>
                                </ul>
                                <OpportunityWhatsAppLinks
                                    className="mt-3"
                                    title={pickStr(detailRecord, "title")}
                                    creatorName={studentBlock?.name || detailSourceRow?.studentName}
                                    creatorPhone={studentBlock?.phone}
                                />
                            </div>

                            {partnerBlock ? (
                                <div className="rounded-xl border border-amber-100 bg-amber-50/60 p-4">
                                    <p className="text-xs font-bold text-amber-900 uppercase mb-2">Partner block</p>
                                    <ul className="space-y-1 text-slate-800">
                                        <li><span className="text-slate-500">Organization:</span> {partnerBlock.organization || "—"}</li>
                                        <li>
                                            <span className="text-slate-500">Contact person:</span>{" "}
                                            {partnerBlock.contact && !looksLikePhone(partnerBlock.contact) ? partnerBlock.contact : "—"}
                                        </li>
                                        <li>
                                            <span className="text-slate-500">WhatsApp:</span>{" "}
                                            {partnerBlock.phone || (partnerBlock.contact && looksLikePhone(partnerBlock.contact) ? partnerBlock.contact : "") || "—"}
                                        </li>
                                        <li><span className="text-slate-500">Email:</span> {partnerBlock.email || "—"}</li>
                                    </ul>
                                </div>
                            ) : null}

                            <div className="rounded-xl border border-slate-200 p-4" data-testid="partner-request-stage">
                                <p className="text-xs font-bold text-slate-500 uppercase mb-2">Where it is now</p>
                                <p className="text-slate-800">{resolveStudentOpportunityWorkflow(detailRecord).queueMessage}</p>
                            </div>
                            <StudentOpportunityFlashcard
                                model={buildOpportunityRecordFlashcard(detailRecord, {
                                    partnerOrg: String(detailRecord.partner_name || ""),
                                })}
                            />
                            {needsExecDialog && detailOppId ? (
                                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                                    <p className="text-xs font-bold text-emerald-900 uppercase mb-2">Executing organization confirmation</p>
                                    <p className="text-slate-800 mb-3">
                                        {canExecDialog
                                            ? "Confirm that you have reviewed this opportunity as the official executing-organization contact."
                                            : `Only the official executing-organization contact (${execOfficialDialog || "email on file"}) can complete this step — sign in with that CIEL account.`}
                                    </p>
                                    {canExecDialog ? (
                                        <Button
                                            className="bg-emerald-600 hover:bg-emerald-700"
                                            disabled={execVerifySubmitting}
                                            onClick={() => void handleConfirmExecutingOrg(detailOppId)}
                                        >
                                            {execVerifySubmitting ? (
                                                <>
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Confirming…
                                                </>
                                            ) : (
                                                <>
                                                    <CheckCircle className="w-4 h-4 mr-2" /> Confirm execution details
                                                </>
                                            )}
                                        </Button>
                                    ) : null}
                                </div>
                            ) : null}
                            {detailActionId && !detailPartnerActionsEnabled ? (
                                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950">
                                    Partner verification is only available after faculty approval. This request will unlock approve/reject once
                                    faculty has approved.
                                </div>
                            ) : null}
                            {detailActionId ? (
                                <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-slate-200">
                                    <Button
                                        variant="outline"
                                        className="border-amber-300 text-amber-900 hover:bg-amber-50"
                                        onClick={() => detailActionId && openRejectDialog(detailActionId, "revise")}
                                        disabled={!detailPartnerActionsEnabled}
                                    >
                                        <XCircle className="w-4 h-4 mr-2" /> Request revision
                                    </Button>
                                    <Button
                                        variant="destructive"
                                        onClick={() =>
                                            detailActionId && openRejectDialog(detailActionId, "reject_permanent")
                                        }
                                        disabled={!detailPartnerActionsEnabled}
                                    >
                                        <XCircle className="w-4 h-4 mr-2" /> Reject permanently
                                    </Button>
                                    <Button
                                        className="bg-green-600 hover:bg-green-700"
                                        onClick={() => void handleApprove(detailActionId)}
                                        disabled={approveSubmittingId === detailActionId || !detailPartnerActionsEnabled}
                                    >
                                        {approveSubmittingId === detailActionId ? (
                                            <>
                                                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Approving...
                                            </>
                                        ) : (
                                            <>
                                                <CheckCircle className="w-4 h-4 mr-2" /> Approve
                                            </>
                                        )}
                                    </Button>
                                </div>
                            ) : null}
                        </div>
                    ) : null}
                </DialogContent>
            </Dialog>
            <Dialog open={rejectOpen} onOpenChange={(open) => !open && !rejectSubmitting && closeRejectDialog()}>
                <DialogContent className="w-[calc(100vw-2rem)] max-w-md sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {feedbackMode === "revise" ? "Request revision" : "Reject permanently"}
                        </DialogTitle>
                        <DialogDescription>
                            {feedbackMode === "revise"
                                ? "The student can edit and resubmit. Explain what to fix."
                                : "This closes the opportunity. The student cannot edit or resubmit."}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        <Label htmlFor="partner-reject-comment">Comments for the student</Label>
                        <Textarea
                            id="partner-reject-comment"
                            value={rejectComment}
                            onChange={(e) => setRejectComment(e.target.value)}
                            placeholder="e.g. Please confirm the execution scope and partner responsibilities before resubmitting."
                            className="min-h-[120px]"
                            disabled={rejectSubmitting}
                        />
                    </div>
                    <DialogFooter className="gap-2 sm:gap-0">
                        <Button type="button" variant="outline" onClick={closeRejectDialog} disabled={rejectSubmitting}>
                            Cancel
                        </Button>
                        <Button
                            type="button"
                            variant={feedbackMode === "revise" ? "default" : "destructive"}
                            className={feedbackMode === "revise" ? "bg-amber-600 hover:bg-amber-700" : undefined}
                            onClick={() => void confirmReject()}
                            disabled={rejectSubmitting}
                        >
                            {rejectSubmitting ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Sending…
                                </>
                            ) : (
                                <>
                                    <XCircle className="w-4 h-4 mr-2" />{" "}
                                    {feedbackMode === "revise" ? "Send revision request" : "Confirm permanent reject"}
                                </>
                            )}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog open={!!historyRow} onOpenChange={(open) => !open && setHistoryRow(null)}>
                <DialogContent className="w-[calc(100vw-2rem)] max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Version & approval history</DialogTitle>
                        <DialogDescription>
                            {historyRow?.projectTitle} — actor, action, timestamp and version. Nothing is overwritten silently.
                        </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2 py-2">
                        {(historyRow?.approvalHistory ?? [])
                            .slice()
                            .reverse()
                            .map((entry, i) => (
                                <div key={i} className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm">
                                    <p className="font-semibold text-slate-800">
                                        {approvalHistoryLabel(entry)}
                                        <span className="ml-2 text-xs font-normal text-slate-400">Opp v{entry.version}</span>
                                    </p>
                                    <p className="text-xs text-slate-500">
                                        {entry.actorName || "—"} · {new Date(entry.at).toLocaleString()}
                                    </p>
                                    {entry.reason ? <p className="mt-1 text-xs text-slate-600">&ldquo;{entry.reason}&rdquo;</p> : null}
                                </div>
                            ))}
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
