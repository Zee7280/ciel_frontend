"use client";

import { useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { openWhatsApp, whatsappDigits, whatsappShareHref } from "@/utils/reminderLinks";
import { communityServiceCode, partnerReportApprovalWhatsappText } from "@/utils/cielWhatsappTemplates";
import { reportPartnerGateDisabled, reportPartnerStatusTone } from "@/utils/reportPartnerApprovalDisplay";

/** Admin-only contact block on `GET /admin/reports/:id` (older backends omit it). */
export type ReportAdminContacts = {
    opportunity_public_code?: string | null;
    partner?: {
        organization_name?: string | null;
        contact_person?: string | null;
        email?: string | null;
        whatsapp?: string | null;
    } | null;
};

type ReportForPartnerReminder = {
    status?: string | null;
    partner_status?: string | null;
    requires_partner_approval?: boolean | null;
    partner_required?: boolean | null;
    opportunityId?: string | null;
    opportunity?: { id?: string | null; title?: string | null; organization_name?: string | null; organization?: string | null } | null;
    admin_contacts?: ReportAdminContacts | null;
};

/** Partner approval is required, still pending, and the student has submitted the report. */
export function reportAwaitsPartnerApproval(report: ReportForPartnerReminder | null | undefined): boolean {
    if (!report || reportPartnerGateDisabled(report)) return false;
    if (reportPartnerStatusTone(report.partner_status) !== "pending") return false;
    const status = String(report.status || "").trim().toLowerCase();
    return status !== "" && status !== "draft" && status !== "rejected" && status !== "verified";
}

/** The partner message for this report, filled from the admin contact block with page fallbacks. */
export function partnerReminderTextForReport(report: ReportForPartnerReminder): string {
    const contacts = report.admin_contacts ?? {};
    const partner = contacts.partner ?? {};
    return partnerReportApprovalWhatsappText({
        organizationName: partner.organization_name || report.opportunity?.organization_name || report.opportunity?.organization,
        projectTitle: report.opportunity?.title,
        projectCode: contacts.opportunity_public_code || communityServiceCode(report.opportunity?.id || report.opportunityId),
        partnerEmail: partner.email,
    });
}

/**
 * Admin verify page, report waiting on the partner / NGO: WhatsApp the partner that the approval link
 * is in their email. Opens their chat when a number is on file, else WhatsApp's contact picker.
 */
export default function PartnerReportReminderPanel({ report }: { report: ReportForPartnerReminder }) {
    const [copied, setCopied] = useState(false);
    if (!reportAwaitsPartnerApproval(report)) return null;

    const partner = report.admin_contacts?.partner ?? {};
    const digits = whatsappDigits(partner.whatsapp || "");
    const text = partnerReminderTextForReport(report);
    const who = partner.contact_person || partner.organization_name || "partner";

    return (
        <div className="mb-6 rounded-2xl border border-[#e8d5ad] bg-[#fff8ea] p-4 sm:p-5">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <p className="text-sm font-bold text-[#5c3d0b]">Remind the partner on WhatsApp</p>
                <p className="text-xs font-medium text-[#7a6440]">The report is waiting for the NGO / partner&apos;s approval.</p>
            </div>
            <div className="flex flex-wrap gap-2">
                <a
                    href={digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : whatsappShareHref(text)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(event) => {
                        event.preventDefault();
                        openWhatsApp(text, digits);
                    }}
                    title={digits ? `Opens a WhatsApp chat with +${digits}` : "No partner number on file: WhatsApp opens with the message so you can pick the contact"}
                    className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-xl border border-[#9fcfae] bg-[#fffef9] px-3.5 py-2 text-sm font-semibold text-[#1f7a46] shadow-sm transition-colors hover:bg-[#e8f8ee]"
                >
                    <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                    <span>
                        WhatsApp {who}
                        {digits ? "" : <span className="ml-1 text-xs font-medium text-[#61716c]">· pick contact</span>}
                    </span>
                </a>
                <button
                    type="button"
                    onClick={() => {
                        void navigator.clipboard
                            ?.writeText(text)
                            .then(() => {
                                setCopied(true);
                                window.setTimeout(() => setCopied(false), 2500);
                            })
                            .catch(() => setCopied(false));
                    }}
                    className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-xl border border-[#d9dfd4] bg-[#fffef9] px-3.5 py-2 text-sm font-semibold text-[#143f3b] shadow-sm transition-colors hover:bg-[#f6f7ee]"
                >
                    <Copy className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                    {copied ? "Copied ✓" : "Copy message"}
                </button>
            </div>
        </div>
    );
}
