import type { ReactNode } from "react";
import { formatOpportunityCode } from "@/utils/displayIds";
import {
    isFacultyApprovalCompleteForPartnerGate,
    resolveStudentOpportunityWorkflow,
} from "@/utils/opportunityWorkflow";
import { formatSentWaiting, mailtoHref, whatsappDigits } from "@/utils/reminderLinks";
import { readOpportunitySdgAlignments } from "@/utils/opportunityDetailView";
import { sdgNumbersInOrder } from "@/utils/sdgContribution";
import { SdgBadges } from "@/components/ciel/sdg/SdgBadge";
import { CIEL_SUPPORT_EMAIL, CIEL_SUPPORT_WHATSAPP_DISPLAY, formatPhoneDisplay } from "@/utils/cielContact";

export type ApprovalCardStepState = "done" | "cur" | "bad" | "locked";

export type ApprovalCardStep = {
    role: string;
    who?: string;
    state: ApprovalCardStepState;
    /** Optional pill override (e.g. live handoff “Not live yet” instead of generic Locked). */
    pill?: string;
    /** Where a reminder for this stage goes: the reviewer's email / WhatsApp as saved on the opportunity. */
    email?: string;
    phone?: string;
};

/** What the chain's email / WhatsApp links open with: the opportunity they are about. */
export type ApprovalChainContact = {
    title: string;
    /** Public code (CS-2026-316A); omitted when the row has none yet. */
    code?: string;
    /**
     * CIEL PK admin view only: the partner organisation the request goes to, the email its approval
     * link was sent to, and the opportunity code. The waiting Partner box (and the admin's "WhatsApp
     * partner" button) then open with the admin → partner approval request message.
     */
    partnerInvite?: { organizationName?: string; email?: string; code?: string };
    /**
     * CIEL PK admin view only: the faculty supervisor and the opportunity code. The waiting Faculty box
     * (and the admin's "WhatsApp faculty" button) then open with the admin → faculty approval request.
     */
    facultyInvite?: { facultyName?: string; code?: string };
    /**
     * CIEL PK admin view only: the stage the opportunity is waiting on. The Student box (WhatsApp and
     * email) then opens with the message asking the student to chase that approval.
     */
    studentNudge?: { studentName?: string; waitingOn: StudentNudgeWaitingOn };
};

/** Who a student-created opportunity is waiting on, for the admin's message to the student. */
export type StudentNudgeWaitingOn = "faculty" | "partner" | "faculty_and_partner";

/**
 * CIEL PK admin → student while the opportunity waits on faculty and/or the partner organisation. The
 * same text goes by WhatsApp and email; only the "Kindly request your …" line follows the stage.
 */
export function studentReviewerNudgeMessage(input: {
    studentName?: string;
    waitingOn: StudentNudgeWaitingOn;
    title: string;
    code?: string;
}): string {
    const name = (input.studentName || "").trim().replace(/\s+/g, " ") || "Student";
    const title = input.title.trim() || "your opportunity";
    const code = (input.code || "").trim();
    const reviewer =
        input.waitingOn === "partner"
            ? "partner organization"
            : input.waitingOn === "faculty_and_partner"
              ? "faculty member and partner organization"
              : "faculty member";
    return [
        `Dear ${name},`,
        "",
        "Your opportunity is currently undergoing the approval process on CIEL PK.",
        "",
        `📌 Opportunity: ${title}`,
        ...(code ? [`🆔 Opportunity ID: ${code}`] : []),
        "",
        `Kindly request your ${reviewer} to check their email and review and approve your opportunity.`,
        "",
        "Approval Sequence:",
        "1️⃣ Faculty Approval",
        "2️⃣ Partner Organization Approval (if applicable)",
        "3️⃣ CIEL PK Admin Approval",
        "",
        "Once all approvals are complete and your opportunity is published, you can:",
        "",
        "✅ Click on Start Report.",
        "✅ Add your team members in Section 1.",
        "✅ Record individual service hours with evidence.",
        "✅ Complete the remaining report sections collectively.",
        "",
        "Please follow up with the concerned stakeholders to avoid unnecessary delays.",
        "",
        "Your journey towards meaningful community impact starts here!",
        "",
        "Best regards,",
        "CIEL PK Admin Team",
        "🌐 https://cielpk.com",
    ].join("\n");
}

/** CIEL PK admin → faculty supervisor: the opportunity is waiting for the faculty's approval. */
export function facultyApprovalRequestMessage(input: { facultyName?: string; code?: string; title: string }): string {
    const name = (input.facultyName || "").trim().replace(/\s+/g, " ") || "Faculty Member";
    const title = input.title.trim() || "this opportunity";
    const code = (input.code || "").trim();
    return [
        `Dear ${name},`,
        "",
        "The following opportunity is awaiting your approval on CIEL PK:",
        "",
        `Opportunity: ${title}`,
        ...(code ? [`Opportunity ID: ${code}`] : []),
        "",
        "Kindly review it at your earliest convenience. If any changes are required, you may select Request Revision and provide your feedback.",
        "",
        "Once approved, the opportunity will automatically proceed to the next stage of the approval process.",
        "",
        "Thank you for supporting meaningful community engagement.",
        "",
        "Best regards,",
        "CIEL PK Team",
        "🌐 cielpk.com",
    ].join("\n");
}

/** CIEL PK admin → partner organisation: the opportunity is waiting for the partner's approval. */
export function partnerApprovalRequestMessage(input: { organizationName?: string; email?: string; code?: string; title: string }): string {
    const org = (input.organizationName || "").trim() || "Partner";
    const title = input.title.trim() || "this opportunity";
    const code = (input.code || "").trim();
    const email = (input.email || "").trim();
    return [
        `Dear ${org} Team,`,
        "",
        "Greetings from CIEL PK – Community Impact Education Lab Pakistan!",
        "",
        "We are delighted to have you as a community impact partner. Through this collaboration, you have now started building your digital repository of community engagement, institutional collaborations and verified social impact.",
        "",
        "The following opportunity is awaiting your approval:",
        "",
        `Project: ${title}`,
        ...(code ? [`Opportunity ID: ${code}`] : []),
        ...(email ? [`Your Registered Email: ${email}`] : []),
        "",
        // No address on the form means no approval link was sent; registering is then the only way.
        email
            ? "An approval link has been sent to the above email address. Alternatively, you can register at cielpk.com under Organization or NGO using the same email address and approve the opportunity through your dashboard."
            : "You can register at cielpk.com under Organization or NGO and approve the opportunity through your dashboard.",
        "",
        "Your timely approval will enable students to proceed with their impact reporting while contributing to your organization's growing repository of community initiatives, volunteer contributions and measurable social impact.",
        "",
        "Together, let's make every contribution visible, measurable and meaningful.",
        "",
        "We look forward to building a lasting impact together!",
        "",
        "Team CIEL PK",
        "🌐 cielpk.com",
    ].join("\n");
}

/**
 * The default message a chain box's email / WhatsApp link opens with. The box that is waiting
 * ("cur") asks for the approval; every other box simply names the opportunity.
 */
export function approvalChainMessage(step: Pick<ApprovalCardStep, "role" | "who" | "state">, contact: ApprovalChainContact): string {
    const greeting =
        step.role === "Faculty"
            ? `Dear ${(step.who || "").trim().replace(/\s+/g, " ") || "Faculty"}`
            : step.role === "CIEL PK"
              ? "Hi CIEL PK team"
              : "Hi";
    const about = `"${contact.title}"${contact.code ? ` (${contact.code})` : ""}`;
    if (step.state === "cur" && contact.partnerInvite && (step.role === "Partner" || step.role === "NGO")) {
        return partnerApprovalRequestMessage({ ...contact.partnerInvite, title: contact.title });
    }
    if (step.state === "cur" && contact.facultyInvite && step.role === "Faculty") {
        return facultyApprovalRequestMessage({ ...contact.facultyInvite, title: contact.title });
    }
    if (step.role === "Student" && contact.studentNudge) {
        return studentReviewerNudgeMessage({ ...contact.studentNudge, title: contact.title, code: contact.code });
    }
    if (step.state === "cur") {
        return `${greeting}, ${about} is awaiting your approval on CIEL PK. Please review it when convenient.`;
    }
    return `${greeting}, I am contacting you about ${about} on CIEL PK.`;
}

export function approvalChainSubject(contact: ApprovalChainContact): string {
    return contact.code ? `CIEL PK Community Service Approval · ${contact.code}` : `CIEL PK · ${contact.title}`;
}

export type ApprovalCardPerson = {
    name: string;
    role: string;
    tone: "student" | "faculty" | "partner" | "university" | "ciel";
};

export type ApprovalViewer = "ngo" | "partner" | "faculty" | "university" | "admin" | "student";
/** `draft`: saved, never submitted (oversight only). `closed`: published, then closed by CIEL PK. */
export type ApprovalCardMode = "pending" | "revision" | "decided" | "waiting" | "draft" | "closed";

function lower(value: unknown): string {
    return String(value ?? "")
        .trim()
        .toLowerCase();
}

function pickStr(record: Record<string, unknown> | null | undefined, ...keys: string[]): string {
    if (!record) return "";
    for (const key of keys) {
        const value = record[key];
        if (typeof value === "string" && value.trim()) return value.trim();
    }
    return "";
}

/** Bookkeeping org created per student listing (`Student opportunity — <title> — <id8>`). Never a real university/partner. */
function isPlaceholderOpportunityOrgName(name: string): boolean {
    return /^student opportunity\b/i.test(name.trim());
}

function isPlaceholderOpportunityOrg(org: Record<string, unknown> | null): boolean {
    if (!org) return false;
    const status = lower(org.verificationStatus ?? org.verification_status);
    if (status === "unclaimed_student_initiated") return true;
    return isPlaceholderOpportunityOrgName(pickStr(org, "name", "organization_name"));
}

function asObj(value: unknown): Record<string, unknown> | null {
    return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

function initials(name: string): string {
    const parts = name
        .split(/\s+/)
        .map((part) => part[0])
        .filter(Boolean);
    return (parts.join("") || "?").slice(0, 3).toUpperCase();
}

function ago(value: unknown): string {
    if (value == null || value === "") return "";
    const date = new Date(String(value));
    if (Number.isNaN(date.getTime())) return String(value);
    const days = Math.floor((Date.now() - date.getTime()) / 86_400_000);
    if (days < 1) return "today";
    if (days === 1) return "1 day ago";
    if (days < 60) return `${days} days ago`;
    return date.toLocaleDateString();
}

function lineState(status: string, currentAssigned: { value: boolean }, blocked: { value: boolean }): ApprovalCardStepState {
    if (status === "rejected" || status === "revision_requested" || status.includes("revision")) {
        blocked.value = true;
        return "bad";
    }
    if (blocked.value) return "locked";
    if (status === "approved" || status === "skipped" || status === "not_applicable" || status === "not_required") {
        return "done";
    }
    if (!currentAssigned.value) {
        currentAssigned.value = true;
        return "cur";
    }
    return "locked";
}

function pillLabel(state: ApprovalCardStepState, badWord: string): string {
    if (state === "done") return "Approved";
    if (state === "cur") return "Pending";
    if (state === "bad") return badWord;
    return "Locked";
}

export function ApprovalChain({
    steps,
    badWord = "Revision",
    contact,
}: {
    steps: ApprovalCardStep[];
    badWord?: string;
    /** When given, the email / phone lines open mail / WhatsApp with a message about this opportunity. */
    contact?: ApprovalChainContact;
}) {
    return (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
            {steps.map((step) => {
                const message = contact ? approvalChainMessage(step, contact) : "";
                const mailHref = contact && step.email ? mailtoHref(step.email, approvalChainSubject(contact), `${message}\n\n`) : "";
                const waDigits = step.phone ? whatsappDigits(step.phone) : "";
                const waHref = contact && waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(message)}` : "";
                return (
                <div
                    key={step.role}
                    className={
                        "rounded-[11px] border px-2.5 py-2 " +
                        (step.state === "done"
                            ? "border-[#bfe3d6] bg-[#f3fbf7]"
                            : step.state === "cur"
                              ? "border-[#e6a23c] bg-[#fffaf0]"
                              : step.state === "bad"
                                ? "border-[#f1c4c4] bg-[#fff5f5]"
                                : "border-[#dde5ea] bg-white")
                    }
                >
                    <b className="block text-[11.5px] text-[#16313d]">{step.role}</b>
                    {step.who ? <small className="mt-0.5 block text-[10.5px] text-[#6b7c86]">{step.who}</small> : null}
                    {step.email ? (
                        <small
                            data-ciel-step-email
                            title={step.email}
                            className="mt-0.5 block break-all text-[10px] leading-snug text-[#4d6069]"
                        >
                            {mailHref ? (
                                <a
                                    href={mailHref}
                                    data-ciel-step-email-link
                                    aria-label={`Email ${step.who || step.role} about this opportunity`}
                                    className="underline decoration-[#b9c9cf] underline-offset-2 hover:text-[#16313d]"
                                >
                                    ✉ {step.email}
                                </a>
                            ) : (
                                <>✉ {step.email}</>
                            )}
                        </small>
                    ) : null}
                    {step.phone ? (
                        <small data-ciel-step-phone className="mt-0.5 block text-[10px] leading-snug text-[#4d6069]">
                            {waHref ? (
                                <a
                                    href={waHref}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    data-ciel-step-whatsapp
                                    title="Open WhatsApp with a message about this opportunity"
                                    aria-label={`WhatsApp ${step.who || step.role} about this opportunity`}
                                    className="inline-flex items-center gap-1 font-bold text-[#1f7a46] hover:text-[#186238]"
                                >
                                    <span aria-hidden>💬</span> {step.phone}
                                    <span className="rounded-[6px] bg-[#e8f8ee] px-1 py-px text-[8.5px] font-black uppercase tracking-[0.04em]">WhatsApp</span>
                                </a>
                            ) : (
                                <>☎ {step.phone}</>
                            )}
                        </small>
                    ) : null}
                    <span
                        className={
                            "mt-1.5 inline-block rounded-[18px] px-2 py-0.5 text-[10.5px] font-black " +
                            (step.state === "done"
                                ? "bg-[#e8f5ef] text-[#1d765d]"
                                : step.state === "cur"
                                  ? "bg-[#fff3dc] text-[#9a6410]"
                                  : step.state === "bad"
                                    ? "bg-[#fdeeee] text-[#b34c4c]"
                                    : "bg-[#eef1f2] text-[#6d7a80]")
                        }
                    >
                        {step.pill || pillLabel(step.state, badWord)}
                    </span>
                </div>
                );
            })}
        </div>
    );
}

export function buildOpportunityApprovalModel(
    row: Record<string, unknown>,
    viewer: ApprovalViewer,
    options?: { orgName?: string; mode?: ApprovalCardMode },
) {
    const mode = options?.mode ?? "pending";
    const supervision = asObj(row.supervision);
    const partnerOrg = asObj(row.partner_organization);
    const collab = asObj(row.external_partner_collaboration);
    const executing = asObj(row.executing_context);
    const executingPartner = asObj(executing?.partner);
    const timeline = asObj(row.timeline);
    const organization = asObj(row.organization);
    const location = asObj(row.location);

    const creator = asObj(row.creator);
    const createdBy = lower(row.created_by_role ?? row.creator_role ?? row.createdByRole);
    const studentCreated =
        row.isStudentCreated === true ||
        row.is_student_created === true ||
        createdBy === "student" ||
        viewer === "student" ||
        (viewer === "faculty" && createdBy !== "faculty" && createdBy !== "ngo" && createdBy !== "partner" && createdBy !== "university");
    const facultyCreated = createdBy === "faculty";
    const facultyName =
        pickStr(row, "faculty_contact_name", "faculty_name", "facultyName") ||
        pickStr(supervision, "supervisor_name", "faculty_name", "contact_name");
    const studentName =
        pickStr(row, "student_name", "studentName", "creator_name", "creatorName", "submitted_by_name") ||
        pickStr(supervision, "student_name") ||
        (studentCreated && !facultyCreated ? pickStr(creator, "name") : "");
    const partnerNameRaw =
        pickStr(supervision, "partner_org_name", "external_partner_org_name") ||
        pickStr(collab, "organization_name") ||
        pickStr(executingPartner, "organization_name") ||
        pickStr(partnerOrg, "organization_name", "name") ||
        options?.orgName ||
        "";
    const partnerName =
        isPlaceholderOpportunityOrgName(partnerNameRaw) || isPlaceholderOpportunityOrg(partnerOrg)
            ? ""
            : partnerNameRaw;
    const orgName = pickStr(organization, "name", "organization_name");
    const universityName =
        pickStr(row, "university", "institution", "creator_university") ||
        pickStr(creator, "university", "institution") ||
        pickStr(supervision, "university", "institution", "faculty_university_name") ||
        (organization && !isPlaceholderOpportunityOrg(organization) && !isPlaceholderOpportunityOrgName(orgName)
            ? orgName
            : "");

    const requiresPartner =
        row.requires_partner_approval === true ||
        row.requiresPartnerApproval === true ||
        viewer === "ngo" ||
        viewer === "partner" ||
        Boolean(partnerName);

    const facultyStatus = lower(row.faculty_approval_status ?? row.facultyApprovalStatus);
    const partnerStatus = lower(row.partner_approval_status ?? row.partnerApprovalStatus ?? row.partner_status);
    const adminStatus = lower(row.admin_approval_status ?? row.adminApprovalStatus);
    const workflow = resolveStudentOpportunityWorkflow(row);
    const facultyDone =
        isFacultyApprovalCompleteForPartnerGate(row) ||
        facultyStatus === "approved" ||
        ["pending_partner", "pending_admin", "live"].includes(workflow.stage);

    const cursor = { value: false };
    const blocked = { value: false };
    const steps: ApprovalCardStep[] = [];

    // The opportunity's stakeholders (student, faculty, partner) and CIEL PK see each other's
    // WhatsApp numbers so they can contact each other; a university monitor does not.
    const stakeholderViewer = viewer !== "university";

    // A draft was never submitted: only its creator can act, every reviewer stays locked.
    const isDraft = lower(row.status) === "draft" || mode === "draft";
    if (studentCreated && !facultyCreated) {
        // The student's email stays CIEL PK admin only (asks them to chase a slow reviewer).
        const studentEmail = viewer === "admin" ? pickStr(row, "student_contact_email") || pickStr(creator, "email") : "";
        const studentPhone = stakeholderViewer
            ? formatPhoneDisplay(pickStr(row, "student_contact_phone") || pickStr(creator, "phone"))
            : "";
        steps.push({
            role: "Student",
            who: studentName || undefined,
            state: isDraft ? "cur" : "done",
            ...(isDraft ? { pill: "Draft" } : {}),
            email: studentEmail.includes("@") ? studentEmail : undefined,
            phone: studentPhone || undefined,
        });
        if (isDraft) cursor.value = true;
    } else if (isDraft) {
        steps.push({ role: "Creator", who: pickStr(creator, "name") || undefined, state: "cur", pill: "Draft" });
        cursor.value = true;
    }

    // Contact points for each stage, so whoever reads the chain knows where a reminder goes.
    // Only a real address: reviewer queue rows carry the faculty email as `supervision.contact`.
    const emailish = (value: string): string => (value.includes("@") ? value : "");
    const facultyEmail =
        emailish(pickStr(row, "faculty_contact_email", "faculty_email", "facultyEmail")) ||
        emailish(pickStr(supervision, "supervisor_email", "faculty_email", "official_email", "contact", "email"));
    const facultyPhone = formatPhoneDisplay(
        pickStr(row, "faculty_contact_phone", "faculty_phone") ||
            pickStr(supervision, "whatsapp_e164", "faculty_whatsapp", "supervisor_phone", "supervisor_whatsapp", "phone"),
    );
    const partnerEmail =
        emailish(pickStr(row, "partner_contact_email", "partner_email", "partnerEmail")) ||
        emailish(pickStr(supervision, "partner_email", "external_partner_email")) ||
        emailish(pickStr(collab, "contact_email", "official_email", "email")) ||
        emailish(pickStr(executingPartner, "official_email", "contact_email", "email")) ||
        (isPlaceholderOpportunityOrg(partnerOrg) ? "" : emailish(pickStr(partnerOrg, "contact_email", "official_email", "email")));
    const partnerPhone = formatPhoneDisplay(
        pickStr(row, "partner_contact_phone", "partner_phone") ||
            pickStr(supervision, "partner_whatsapp_e164", "partner_phone", "external_partner_phone") ||
            pickStr(collab, "contact_phone", "phone", "whatsapp") ||
            (isPlaceholderOpportunityOrg(partnerOrg) ? "" : pickStr(partnerOrg, "whatsapp", "phone", "contact_phone")),
    );

    const facultyLine = facultyDone ? "approved" : facultyStatus || (workflow.stage === "pending_faculty" ? "pending" : "");
    steps.push({
        role: "Faculty",
        who: facultyName || undefined,
        state: lineState(facultyLine, cursor, blocked),
        email: facultyEmail || undefined,
        phone: (stakeholderViewer && facultyPhone) || undefined,
    });

    if (requiresPartner) {
        const partnerLine =
            workflow.stage === "pending_partner"
                ? "pending"
                : workflow.stage === "pending_admin" || workflow.stage === "live"
                  ? "approved"
                  : partnerStatus || "";
        steps.push({
            role: viewer === "ngo" ? "NGO" : "Partner",
            who: partnerName || undefined,
            state: lineState(partnerLine, cursor, blocked),
            email: partnerEmail || undefined,
            phone: partnerPhone || undefined,
        });
    }

    // Prefer workflow stage over a stale admin_approval_status so "Pending CIEL" never
    // paints green Approved while the opportunity is still on the admin queue.
    const adminLine =
        workflow.stage === "live"
            ? "approved"
            : workflow.stage === "pending_admin"
              ? "pending"
              : adminStatus || "";
    steps.push({
        role: "CIEL PK",
        who: "Verification",
        state: lineState(adminLine, cursor, blocked),
        email: CIEL_SUPPORT_EMAIL,
        phone: CIEL_SUPPORT_WHATSAPP_DISPLAY,
    });

    const people: ApprovalCardPerson[] = [];
    if (studentName) people.push({ name: studentName, role: "Student", tone: "student" });
    if (facultyName) people.push({ name: facultyName, role: "Faculty", tone: "faculty" });
    if (partnerName) people.push({ name: partnerName, role: viewer === "ngo" ? "NGO" : "Partner", tone: "partner" });
    if (universityName && universityName !== partnerName && universityName !== facultyName && universityName !== studentName && !isPlaceholderOpportunityOrgName(universityName)) {
        people.push({ name: universityName, role: "University", tone: "university" });
    }
    people.push({ name: "CIEL PK", role: "Verification", tone: "ciel" });

    const version = typeof row.version === "number" && Number.isFinite(row.version) ? row.version : 1;
    const activity = ago(row.updated_at ?? row.updatedAt ?? row.submitted_at ?? row.submittedAt ?? row.created_at ?? row.createdAt);
    const currentlyWith = pickStr(row, "currently_with", "currentlyWith");
    const nextStep = pickStr(row, "next_step", "nextStep");
    const waitingStamp = formatSentWaiting(
        typeof row.waiting_since === "string"
            ? row.waiting_since
            : typeof row.waitingSince === "string"
              ? row.waitingSince
              : null,
    );
    const summaryRaw =
        pickStr(row, "summary", "description", "short_description") ||
        pickStr(asObj(row.objectives), "description") ||
        pickStr(asObj(row.activity_details), "summary", "description", "student_responsibilities");
    const summary =
        summaryRaw.length > 280 ? `${summaryRaw.slice(0, 277).trimEnd()}…` : summaryRaw;
    const start = pickStr(timeline, "start_date", "start");
    const end = pickStr(timeline, "end_date", "end");
    const place = pickStr(row, "location_name", "location_text") || pickStr(location, "address", "name", "city") || pickStr(timeline, "location");
    const hours =
        timeline?.hours_per_student ??
        timeline?.expected_hours ??
        timeline?.required_hours ??
        row.totalHours ??
        row.total_hours;
    const facts = [
        start && end ? `Project dates · ${start}–${end}` : start ? `Project start · ${start}` : end ? `Project end · ${end}` : "",
        place,
        hours ? `${hours}h/student` : "",
    ]
        .filter(Boolean)
        .join(" · ");

    const orgWord = viewer === "ngo" ? "NGO" : viewer === "partner" ? "Partner" : viewer === "faculty" ? "Faculty" : "CIEL PK";
    const rejected = workflow.stage === "rejected" || lower(row.status) === "rejected";
    let statusTitle = workflow.badgeLabel || `Pending ${orgWord} approval`;
    let statusText = activity ? `Opp v${version} · ${activity}` : `Opp v${version}`;
    let nextTitle = "Approve, request revision or reject";
    let nextText = "Your decision stays on this same opportunity. The next reviewer is notified only after you decide.";
    let accent: "act" | "rev" | "ok" | "" = rejected ? "rev" : workflow.stage === "live" ? "ok" : "act";
    let statusTone: "warn" | "bad" | "ok" | "" = rejected ? "bad" : workflow.stage === "live" ? "ok" : "warn";

    if (viewer === "university" || viewer === "student") {
        nextTitle = "No action required from you";
        nextText =
            viewer === "student"
                ? "This stays here until the current reviewer decides. You will be notified."
                : "Faculty, the named organization, and CIEL PK decide. You can open the flashcard.";
    } else if (facultyCreated && (viewer === "ngo" || viewer === "partner")) {
        statusTitle = "Acknowledgement requested";
        nextTitle = "Acknowledge that your organization agrees to this opportunity";
    } else if (viewer === "faculty") {
        statusTitle = "Pending Faculty approval";
        nextText = "Approve the academic fit, or send it back. Partner and CIEL PK stay locked until you decide.";
    } else if (viewer === "admin") {
        statusTitle = "Pending CIEL PK approval";
        nextText = "Final platform approval. Faculty and the named organization are already recorded on this version.";
    } else {
        statusTitle = `Pending ${orgWord} approval`;
        statusText = `Faculty approved · Opp v${version}${activity ? ` · ${activity}` : ""}`;
    }

    if (currentlyWith && mode === "pending") {
        statusTitle = `Currently with: ${currentlyWith}`;
        if (nextStep) nextText = `Next: ${nextStep}`;
    }

    if (mode === "waiting") {
        const draft = row.linked_draft === true || row.linkedDraft === true || lower(row.status) === "draft";
        statusTitle = draft ? "Linked Draft" : "Linked — Waiting for Faculty Approval";
        statusText = currentlyWith ? `Currently with: ${currentlyWith}` : statusText;
        nextTitle = "View only";
        nextText = draft
            ? "This is the same master record. Approve unlocks after the creator submits and Faculty decides."
            : "Same Opportunity ID. Approve / Revise / Reject unlock after Faculty approval.";
        accent = "act";
        statusTone = "warn";
    }

    if (mode === "draft") {
        statusTitle = "Draft — not submitted";
        statusText = activity ? `Saved by the creator · ${activity}` : "Saved by the creator";
        nextTitle = "Oversight only";
        nextText = "Faculty, partner and CIEL PK review start only after the creator submits it.";
        accent = "act";
        statusTone = "";
    } else if (mode === "closed") {
        statusTitle = "Closed";
        statusText = "CIEL PK closed this listing. Its approval record is kept.";
        nextTitle = "Listing closed";
        nextText = "No new applications. Teams, attendance and reports already submitted stay.";
        accent = "";
        statusTone = "";
    } else if (mode === "revision") {
        statusTitle = "Revision requested";
        statusText = "Waiting for the creator to resubmit this version.";
        nextTitle = "Waiting for resubmission";
        nextText = "The corrected version returns to this queue.";
        accent = "rev";
        statusTone = "bad";
    } else if (mode === "decided") {
        statusTitle = rejected ? "Rejected" : workflow.stage === "live" ? "Approved" : "Decided";
        nextTitle = "Decision recorded";
        nextText = "Open the record to see the version history.";
        accent = rejected ? "rev" : "ok";
        statusTone = rejected ? "bad" : "ok";
    }

    return {
        title: pickStr(row, "title", "project_title", "projectTitle", "name") || "Opportunity",
        idLabel: formatOpportunityCode(row),
        /** The opportunity the chain's email / WhatsApp links talk about. */
        chainContact: {
            title: pickStr(row, "title", "project_title", "projectTitle", "name") || "Opportunity",
            code: formatOpportunityCode(row) || undefined,
            ...(viewer === "admin" && requiresPartner
                ? {
                      partnerInvite: {
                          organizationName: partnerName || undefined,
                          email: partnerEmail || undefined,
                          code: formatOpportunityCode(row) || undefined,
                      },
                  }
                : {}),
            ...(viewer === "admin"
                ? { facultyInvite: { facultyName: facultyName || undefined, code: formatOpportunityCode(row) || undefined } }
                : {}),
            ...(viewer === "admin" && studentCreated && !facultyCreated && (workflow.stage === "pending_partner" || workflow.stage === "pending_faculty")
                ? {
                      studentNudge: {
                          studentName: studentName || undefined,
                          waitingOn: workflow.stage === "pending_partner" ? ("partner" as const) : ("faculty" as const),
                      },
                  }
                : {}),
        } satisfies ApprovalChainContact,
        versionLabel: `Opp v${version}`,
        statusPill: statusTitle,
        // "Sent … · Waiting …" only while someone is meant to act on it; a draft was never sent.
        lastActivity:
            mode === "draft"
                ? activity
                    ? `Last saved ${activity}`
                    : ""
                : waitingStamp && mode !== "decided" && mode !== "closed"
                  ? waitingStamp
                  : activity
                    ? `Last activity ${activity}`
                    : "",
        people,
        steps,
        summary,
        facts,
        // Primary + secondary goals of the listing, each a link to its goal page on the card.
        sdgs: sdgNumbersInOrder(readOpportunitySdgAlignments(row).map((a) => a.sdg_id)),
        accent,
        status: { label: "Status · Opportunity", title: statusTitle, text: statusText, tone: statusTone },
        next: { title: nextTitle, text: nextText },
    };
}

const AVATAR: Record<ApprovalCardPerson["tone"], string> = {
    student: "bg-[#dff1ed] text-[#145a4f]",
    faculty: "bg-[#fbe8d0] text-[#8a4e00]",
    partner: "bg-[#e6e0f7] text-[#5a2bb5]",
    university: "bg-[#dde9f5] text-[#2f5b86]",
    ciel: "bg-[#0e4d4e] text-white",
};

export default function OpportunityApprovalCard({
    title,
    idLabel,
    versionLabel,
    statusPill,
    lastActivity,
    people,
    steps,
    chainContact,
    summary,
    facts,
    sdgs,
    accent = "act",
    status,
    next,
    actions,
}: {
    title: string;
    idLabel?: string;
    versionLabel?: string;
    statusPill?: string;
    lastActivity?: string;
    people?: ApprovalCardPerson[];
    steps: ApprovalCardStep[];
    /** Opens the chain's email / WhatsApp links with a message about this opportunity (defaults to title + ID). */
    chainContact?: ApprovalChainContact;
    summary?: string;
    facts?: string;
    /** The listing's goals (numbers or labels), shown as links to each goal page. */
    sdgs?: ReadonlyArray<unknown>;
    accent?: "act" | "rev" | "ok" | "";
    status: { label: string; title: string; text?: string; tone?: "warn" | "bad" | "ok" | "" };
    next: { title: string; text?: string };
    actions?: ReactNode;
}) {
    return (
        <article
            className={
                "grid grid-cols-1 items-start gap-4 rounded-[18px] border border-[#dde5ea] bg-white p-4 transition hover:border-[#bcd4d8] hover:shadow-[0_8px_22px_rgba(24,52,64,.06)] lg:grid-cols-[minmax(0,1fr)_280px] lg:p-[16px_18px] " +
                (accent === "rev" ? "border-l-[5px] border-l-[#d7626a]" : accent === "act" ? "border-l-[5px] border-l-[#f2b23a]" : accent === "ok" ? "border-l-[5px] border-l-[#15988b]" : "")
            }
        >
            <div className="min-w-0">
                <h4 className="m-0 text-[15.5px] font-semibold text-[#16313d]">{title}</h4>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[#6b7c86]">
                    {idLabel ? (
                        <span className="rounded-lg bg-[#eef3f5] px-1.5 py-0.5 font-mono text-[11px] font-bold text-[#3f5661]">{idLabel}</span>
                    ) : null}
                    {versionLabel ? (
                        <span className="rounded-lg bg-[#f1eef8] px-1.5 py-0.5 text-[10px] font-black text-[#6b2bd9]">{versionLabel}</span>
                    ) : null}
                    {statusPill ? (
                        <span className="rounded-[18px] bg-[#fff3dc] px-2 py-0.5 text-[10.5px] font-black text-[#9a6410]">{statusPill}</span>
                    ) : null}
                    {lastActivity ? <span>{lastActivity}</span> : null}
                </div>
                {people && people.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap gap-2">
                        {people.map((person) => (
                            <span
                                key={`${person.tone}-${person.name}`}
                                className="inline-flex items-center gap-1.5 rounded-[20px] border border-[#dde5ea] bg-[#fbfcfd] py-1 pl-1 pr-2.5 text-[11.5px] text-[#16313d]"
                            >
                                <span className={`grid h-[22px] w-[22px] place-items-center rounded-full text-[10px] font-black ${AVATAR[person.tone]}`}>
                                    {initials(person.name)}
                                </span>
                                {person.name}
                                <small className="text-[10px] text-[#6b7c86]">{person.role}</small>
                            </span>
                        ))}
                    </div>
                ) : null}
                <div className="mt-3 rounded-[13px] border border-[#e8edef] bg-[#fafbfb] p-3">
                    <div className="mb-2 flex items-center justify-between gap-2 text-[11px] font-black uppercase tracking-[0.04em] text-[#4d6069]">
                        <span>Approval chain</span>
                        {versionLabel ? <span className="rounded-lg bg-[#f1eef8] px-1.5 py-0.5 text-[10px] normal-case tracking-normal text-[#6b2bd9]">{versionLabel}</span> : null}
                    </div>
                    <ApprovalChain
                        steps={steps}
                        badWord={status.tone === "bad" && status.title.toLowerCase().includes("reject") ? "Rejected" : "Revision"}
                        contact={chainContact ?? { title, code: idLabel || undefined }}
                    />
                </div>
                {summary ? (
                    <p className="mt-2.5 text-[12.5px] leading-relaxed text-[#3e515b]">
                        <span className="mb-0.5 mr-1 block text-[10px] font-black uppercase tracking-[0.04em] text-[#7b8a91]">
                            Opportunity detail
                        </span>
                        {summary}
                    </p>
                ) : null}
                {facts ? (
                    <p className="mt-1 text-[12px] text-[#6b7c86]">
                        <span className="mr-1 text-[10px] font-black uppercase tracking-[0.04em] text-[#7b8a91]">Dates · location · hours</span>
                        {facts}
                    </p>
                ) : null}
                {sdgNumbersInOrder(sdgs).length ? (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5" data-approval-sdgs>
                        <span className="text-[10px] font-black uppercase tracking-[0.04em] text-[#7b8a91]">SDGs</span>
                        <SdgBadges sdgs={sdgs} size="xs" />
                    </div>
                ) : null}
            </div>
            <div className="grid content-start gap-2.5 lg:border-l lg:border-[#dde5ea] lg:pl-4">
                <div
                    className={
                        "rounded-xl border px-3 py-2.5 " +
                        (status.tone === "bad"
                            ? "border-[#f1c4c4] bg-[#fff5f5]"
                            : status.tone === "ok"
                              ? "border-[#bfe3d6] bg-[#f3fbf7]"
                              : status.tone === "warn"
                                ? "border-[#f0d9a8] bg-[#fffaf0]"
                                : "border-[#dde5ea] bg-[#f8fafb]")
                    }
                >
                    <p
                        className={
                            "text-[9.5px] font-black uppercase tracking-[0.08em] " +
                            (status.tone === "bad" ? "text-[#b34c4c]" : status.tone === "ok" ? "text-[#1d765d]" : status.tone === "warn" ? "text-[#9a6410]" : "text-[#7b8a91]")
                        }
                    >
                        {status.label}
                    </p>
                    <b className="mt-0.5 block text-[13px] text-[#16313d]">{status.title}</b>
                    {status.text ? <small className="mt-0.5 block text-[11.5px] leading-snug text-[#6b7c86]">{status.text}</small> : null}
                </div>
                <div className="rounded-xl border border-[#bfe3d6] bg-[#f3fbf7] px-3 py-2.5">
                    <p className="text-[9.5px] font-black uppercase tracking-[0.08em] text-[#1d765d]">Next action</p>
                    <b className="mt-0.5 block text-[13px] text-[#16313d]">{next.title}</b>
                    {next.text ? <small className="mt-0.5 block text-[11.5px] leading-snug text-[#6b7c86]">{next.text}</small> : null}
                </div>
                {actions ? <div className="flex flex-wrap gap-1.5">{actions}</div> : null}
            </div>
        </article>
    );
}

export const approvalActionClass = {
    green: "rounded-[10px] bg-[#e8f5ef] px-3 py-2 text-[12px] font-black text-[#1d765d] hover:brightness-95",
    gold: "rounded-[10px] bg-[#f8f2e7] px-3 py-2 text-[12px] font-black text-[#765b25] hover:brightness-95",
    red: "rounded-[10px] bg-[#fdeeee] px-3 py-2 text-[12px] font-black text-[#b34c4c] hover:brightness-95",
    soft: "rounded-[10px] bg-[#eef2f3] px-3 py-2 text-[12px] font-black text-[#29454f] hover:brightness-95",
    purple: "rounded-[10px] bg-[#f1eef8] px-3 py-2 text-[12px] font-black text-[#6b2bd9] hover:brightness-95",
    blue: "rounded-[10px] bg-[#edf4fb] px-3 py-2 text-[12px] font-black text-[#376d9f] hover:brightness-95",
} as const;
