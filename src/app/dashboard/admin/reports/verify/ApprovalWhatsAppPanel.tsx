"use client";

import { useState } from "react";
import { Copy, MessageCircle } from "lucide-react";
import { openWhatsApp, whatsappDigits, whatsappShareHref } from "@/utils/reminderLinks";
import { approvalWhatsappRecipients } from "@/utils/approvalShowcaseMessage";
import { IMPACT_WALL_LINK_PLACEHOLDER, impactWallCongratsWhatsappText, type ImpactWallCongratsInput } from "@/utils/cielWhatsappTemplates";

/** Opens the participant's WhatsApp chat (or the contact picker) with the congratulations message prefilled. */
export function openApprovalWhatsApp(phone: string, details: ImpactWallCongratsInput = {}): void {
    openWhatsApp(impactWallCongratsWhatsappText(details), whatsappDigits(phone));
}

/** The institution named on the report (team lead's university first), else the fallback. */
export function reportInstitutionName(section1: unknown, fallback?: string | null): string {
    const s1 = section1 && typeof section1 === "object" ? (section1 as Record<string, unknown>) : {};
    const lead = s1.team_lead && typeof s1.team_lead === "object" ? (s1.team_lead as Record<string, unknown>) : {};
    for (const value of [lead.university, lead.university_name, s1.university, s1.university_name, fallback]) {
        if (typeof value === "string" && value.trim()) return value.trim();
    }
    return "";
}

/**
 * Admin verify page, approved reports: the "your impact is now part of a lasting legacy" WhatsApp
 * for the Team Lead (and each member if needed). The admin pastes the Impact Wall / social-media
 * post link once CIEL PK has posted it; until then the message keeps a placeholder. Package palette.
 */
export default function ApprovalWhatsAppPanel({
    section1,
    studentName,
    projectTitle,
    institutionName,
}: {
    section1: unknown;
    studentName?: string;
    projectTitle?: string | null;
    institutionName?: string | null;
}) {
    const [copied, setCopied] = useState(false);
    const [impactLink, setImpactLink] = useState("");
    const recipients = approvalWhatsappRecipients(section1, studentName);
    const institution = reportInstitutionName(section1, institutionName);
    const messageFor = (name: string) =>
        impactWallCongratsWhatsappText({ studentName: name, projectTitle, institutionName: institution, impactLink });

    return (
        <div className="mb-6 rounded-2xl border border-[#c9deb9] bg-[#eaf2df] p-4 sm:p-5">
            <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                <p className="text-sm font-bold text-[#0c312d]">Send congratulations on WhatsApp</p>
                <p className="text-xs font-medium text-[#61716c]">For the Team Lead, once CIEL PK has posted the project.</p>
            </div>
            <label className="mb-3 block">
                <span className="mb-1 block text-xs font-semibold text-[#143f3b]">Project Impact Wall link (paste after posting)</span>
                <input
                    type="url"
                    value={impactLink}
                    onChange={(event) => setImpactLink(event.target.value)}
                    placeholder={IMPACT_WALL_LINK_PLACEHOLDER}
                    className="w-full rounded-xl border border-[#d9dfd4] bg-[#fffef9] px-3 py-2 text-sm text-[#143f3b] outline-none focus:border-[#286b60]"
                />
            </label>
            <div className="flex flex-wrap gap-2">
                {recipients.map((person) => {
                    const digits = whatsappDigits(person.phone);
                    const text = messageFor(person.name);
                    return (
                        <a
                            key={person.key}
                            href={digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : whatsappShareHref(text)}
                            target="_blank"
                            rel="noopener noreferrer"
                            onClick={(event) => {
                                event.preventDefault();
                                openWhatsApp(text, digits);
                            }}
                            title={digits ? `Opens a WhatsApp chat with +${digits}` : "No mobile number on file: WhatsApp opens with the message so you can pick the contact"}
                            className="inline-flex min-h-[2.5rem] items-center gap-2 rounded-xl border border-[#9fcfae] bg-[#fffef9] px-3.5 py-2 text-sm font-semibold text-[#1f7a46] shadow-sm transition-colors hover:bg-[#e8f8ee]"
                        >
                            <MessageCircle className="h-4 w-4 shrink-0" strokeWidth={2} aria-hidden />
                            <span>
                                {person.name}
                                <span className="ml-1 text-xs font-medium text-[#61716c]">
                                    · {person.role}
                                    {digits ? "" : " · pick contact"}
                                </span>
                            </span>
                        </a>
                    );
                })}
                <button
                    type="button"
                    onClick={() => {
                        void navigator.clipboard
                            ?.writeText(messageFor(recipients[0]?.name || ""))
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
