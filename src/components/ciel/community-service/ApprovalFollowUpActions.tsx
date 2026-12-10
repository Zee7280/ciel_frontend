"use client";

import { useState } from "react";
import { toast } from "sonner";
import { authenticatedFetch } from "@/utils/api";
import { mailtoHref, whatsappDigits, whatsappShareHref } from "@/utils/reminderLinks";

export type FollowUpRole = "student" | "faculty" | "partner" | "admin" | "none" | string | null | undefined;

function roleLabel(role: FollowUpRole, fallback: string) {
    if (role === "faculty") return fallback || "Faculty";
    if (role === "partner") return fallback || "Partner / NGO";
    if (role === "admin") return "CIEL PK";
    if (role === "student") return fallback || "Student";
    return fallback || "Reviewer";
}

export function buildFollowUpCopy(input: {
    title: string;
    publicCode?: string | null;
    currentlyWith?: string | null;
    nextStep?: string | null;
    openPath?: string | null;
}) {
    const publicCode = input.publicCode || "";
    const subject = publicCode
        ? `CIEL PK Community Service Approval · ${publicCode}`
        : `CIEL PK reminder — ${input.title}`;
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const openUrl = input.openPath ? `${origin}${input.openPath}` : origin;
    const emailBody = [
        "CIEL PK · Approval Reminder",
        `Opportunity: ${input.title}`,
        publicCode ? `ID: ${publicCode}` : "",
        `Current Status: ${input.currentlyWith || "In review"}`,
        input.nextStep ? `Next: ${input.nextStep}` : "",
        "",
        "Please review the opportunity when convenient.",
        openUrl ? `Open Approval: ${openUrl}` : "",
    ]
        .filter((line) => line !== "")
        .join("\n");
    const whatsappText = publicCode
        ? `Hi, ${publicCode} — ${input.title} is awaiting your approval on CIEL PK.\nPlease review here: ${openUrl}`
        : `Hi, ${input.title} is awaiting review on CIEL PK.`;
    return { subject, emailBody, whatsappText };
}

export async function postRemindReviewer(opportunityId: string): Promise<string> {
    const res = await authenticatedFetch(`/api/v1/student/opportunity/${encodeURIComponent(opportunityId)}/remind-reviewer`, {
        method: "POST",
    });
    const body = await res?.json().catch(() => null);
    const raw = body?.message;
    const message = Array.isArray(raw) ? raw.filter(Boolean).join(" ") : raw;
    if (!res?.ok || body?.success === false) {
        throw new Error(typeof message === "string" && message ? message : "Could not send the reminder.");
    }
    return typeof message === "string" && message ? message : "Reminder sent.";
}

/** Email (platform) + WhatsApp (share sheet) for the current pending reviewer. No gate change. */
export function ApprovalFollowUpActions({
    opportunityId,
    currentlyWithRole,
    currentlyWith,
    title,
    publicCode,
    nextStep,
    openPath,
    phone,
    whatsappMessage,
    className,
}: {
    opportunityId: string;
    currentlyWithRole?: FollowUpRole;
    currentlyWith?: string | null;
    title: string;
    publicCode?: string | null;
    nextStep?: string | null;
    openPath?: string | null;
    /** The pending reviewer's WhatsApp number: the button then opens that chat, not the share sheet. */
    phone?: string | null;
    /** Replaces the default WhatsApp text (e.g. CIEL PK admin's partner approval request). */
    whatsappMessage?: string;
    className?: string;
}) {
    const [sending, setSending] = useState(false);
    const role = String(currentlyWithRole || "").toLowerCase();
    if (!opportunityId || !["faculty", "partner", "admin"].includes(role)) return null;
    const who = roleLabel(role, currentlyWith || "");
    const copy = buildFollowUpCopy({ title, publicCode, currentlyWith, nextStep, openPath });
    const waDigits = whatsappDigits(phone || "");
    const waText = whatsappMessage?.trim() ? whatsappMessage : copy.whatsappText;

    const sendEmail = async () => {
        if (sending) return;
        setSending(true);
        try {
            const message = await postRemindReviewer(opportunityId);
            toast.success(message);
        } catch (error) {
            toast.error(error instanceof Error ? error.message : "Could not send the reminder.");
        } finally {
            setSending(false);
        }
    };

    return (
        <div className={className || "grid w-full gap-2"}>
            <button
                type="button"
                disabled={sending}
                onClick={() => void sendEmail()}
                className="w-full rounded-[9px] bg-[#edf4fb] px-2.5 py-2 text-[10px] font-black text-[#376d9f] disabled:opacity-60"
            >
                {sending ? "Sending…" : `Email ${who}`}
            </button>
            <a
                href={waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}` : whatsappShareHref(waText)}
                target="_blank"
                rel="noopener noreferrer"
                data-ciel-followup-whatsapp={waDigits ? "direct" : "share"}
                title={waDigits ? `Open a WhatsApp chat with ${who} (${phone})` : `No WhatsApp number saved for ${who} — choose the chat in WhatsApp`}
                className="block w-full rounded-[9px] bg-[#e8f8ee] px-2.5 py-2 text-center text-[10px] font-black text-[#1f7a46]"
            >
                WhatsApp {who}
            </a>
        </div>
    );
}

export function ContactStudentActions({
    studentEmail,
    studentPhone,
    title,
    publicCode,
    /** When the student still needs to resubmit after a revision request. */
    reason = "draft",
}: {
    studentEmail?: string | null;
    /** Opens WhatsApp straight into the student's chat when known. */
    studentPhone?: string | null;
    title: string;
    publicCode?: string | null;
    reason?: "draft" | "revision";
}) {
    const code = publicCode || "";
    const subject =
        reason === "revision"
            ? code
                ? `CIEL PK · ${code} — revision still needed`
                : `CIEL PK reminder — ${title}`
            : code
              ? `CIEL PK · ${code} — draft still in progress`
              : `CIEL PK reminder — ${title}`;
    const body = [
        reason === "revision" ? "CIEL PK · Revision reminder" : "CIEL PK · Linked draft",
        `Opportunity: ${title}`,
        code ? `ID: ${code}` : "",
        reason === "revision"
            ? "A revision was requested on this opportunity. Please update and resubmit it from your CIEL PK dashboard."
            : "This is still a student draft. Approval is not requested yet.",
        reason === "revision"
            ? "Open your dashboard, edit the returned version, and submit again when ready."
            : "Please submit the opportunity when it is ready.",
    ]
        .filter(Boolean)
        .join("\n");
    const to = studentEmail && studentEmail.includes("@") ? studentEmail.trim() : "";
    const mailto = to ? mailtoHref(to, subject, body) : "";
    const waDigits = whatsappDigits(studentPhone || "");
    const waHref = waDigits ? `https://wa.me/${waDigits}?text=${encodeURIComponent(body)}` : whatsappShareHref(body);
    return (
        <div className="flex flex-wrap gap-1.5">
            {mailto ? (
                <a href={mailto} className="rounded-[10px] bg-[#edf4fb] px-3 py-2 text-[12px] font-black text-[#376d9f]">
                    ✉ Remind
                </a>
            ) : (
                <button
                    type="button"
                    disabled
                    title="No student email on this record"
                    className="cursor-not-allowed rounded-[10px] bg-[#edf4fb] px-3 py-2 text-[12px] font-black text-[#376d9f] opacity-50"
                >
                    ✉ Remind
                </button>
            )}
            <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                data-ciel-followup-whatsapp={waDigits ? "direct" : "share"}
                title={waDigits ? `WhatsApp the student (${studentPhone})` : "No WhatsApp number saved — choose the chat in WhatsApp"}
                className="rounded-[10px] bg-[#e8f8ee] px-3 py-2 text-[12px] font-black text-[#1f7a46]"
            >
                WhatsApp
            </a>
        </div>
    );
}
