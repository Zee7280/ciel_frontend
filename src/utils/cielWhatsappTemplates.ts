/**
 * CIEL PK's approved WhatsApp messages, filled with each record's own details. There is no
 * messaging API: admin pages open a prefilled WhatsApp chat (or copy the text). Pure module (no
 * imports), so node:test can load it directly.
 *
 * Any detail that is missing falls back to neutral wording, never to "undefined" or an empty quote.
 */

export const CIEL_PK_INSTAGRAM_HANDLE = "@cielpakistan";
export const CIEL_PK_INSTAGRAM_URL = "https://www.instagram.com/cielpakistan/";

/** Shown in the congratulations message until the admin pastes the social-media post link. */
export const IMPACT_WALL_LINK_PLACEHOLDER = "[Project Impact Wall Link]";

const SIGN_OFF = ["Team CIEL PK", "🌐 cielpk.com"];

function clean(value: unknown): string {
    return typeof value === "string" || typeof value === "number" ? String(value).replace(/\s+/g, " ").trim() : "";
}

/** "Door of Awareness" → "Door of Awareness Team"; a name that already ends in "Team" is kept as is. */
function teamGreeting(organizationName: unknown): string {
    const org = clean(organizationName);
    if (!org) return "Dear Partner,";
    return /\bteam$/i.test(org) ? `Dear ${org},` : `Dear ${org} Team,`;
}

/** "BNU" → "BNU's"; "National College of Arts" → "National College of Arts'". */
function possessive(name: string): string {
    return /s$/i.test(name) ? `${name}'` : `${name}'s`;
}

/** Stable public label, same formula as the backend `communityServicePublicCode` (CS-YEAR-XXXX). */
export function communityServiceCode(id: unknown, createdAt?: unknown): string {
    const raw = clean(id);
    if (!raw) return "";
    const date = createdAt ? new Date(String(createdAt)) : null;
    const year = date && !Number.isNaN(date.getTime()) ? date.getFullYear() : new Date().getFullYear();
    const token = (raw.replace(/-/g, "").slice(-4).toUpperCase() || "0000").padStart(4, "0");
    return `CS-${year}-${token}`;
}

export type PartnerReportApprovalInput = {
    organizationName?: string | null;
    projectTitle?: string | null;
    projectCode?: string | null;
    partnerEmail?: string | null;
};

/** To the partner / NGO while a student's report waits for their approval (link already emailed). */
export function partnerReportApprovalWhatsappText(input: PartnerReportApprovalInput): string {
    const title = clean(input.projectTitle);
    const code = clean(input.projectCode);
    const email = clean(input.partnerEmail);
    return [
        teamGreeting(input.organizationName),
        "",
        "Thank you for supporting our students in their community engagement journey.",
        "",
        "The following report is currently awaiting your approval:",
        "",
        ...(title ? [`Project: ${title}`] : []),
        ...(code ? [`Project ID: ${code}`] : []),
        "",
        email
            ? `📩 CIEL PK has sent the report approval link to your email address: ${email}.`
            : "📩 CIEL PK has sent the report approval link to your registered email address.",
        "",
        "Kindly check your inbox or spam folder and review and approve the report at your earliest convenience.",
        "",
        "Through this collaboration, you have now started building your organization's digital repository of verified community impact, volunteer contributions, institutional partnerships and SDG achievements.",
        "",
        "Your timely approval will help our students complete their academic requirements on time.",
        "",
        ...SIGN_OFF,
    ].join("\n");
}

export type ImpactWallCongratsInput = {
    studentName?: string | null;
    projectTitle?: string | null;
    institutionName?: string | null;
    /** The social-media / Impact Wall post link the admin pastes; placeholder until then. */
    impactLink?: string | null;
};

/** To the team lead once CIEL PK has published the project on the Impact Wall and social media. */
export function impactWallCongratsWhatsappText(input: ImpactWallCongratsInput): string {
    const name = clean(input.studentName) || "Student";
    const title = clean(input.projectTitle);
    const institution = clean(input.institutionName);
    const link = clean(input.impactLink) || IMPACT_WALL_LINK_PLACEHOLDER;
    const project = title ? `Your project “${title}”` : "Your project";
    const walls = institution
        ? `${possessive(institution)} Impact Wall and CIEL PK's Impact Wall`
        : "your institution's Impact Wall and CIEL PK's Impact Wall";
    return [
        `Dear ${name},`,
        "",
        "🎉 Congratulations! Your impact is now part of a lasting legacy.",
        "",
        `${project} has been successfully verified and is now a permanent part of ${walls}.`,
        "",
        "Your dedication, efforts and contributions are now part of a growing digital repository of verified community impact, inspiring others to create meaningful change.",
        "",
        "🔗 View and share your impact:",
        link,
        "",
        "📸 Want to be featured and tagged on our Instagram? Simply share your Instagram handle along with those of your team members.",
        "",
        `Follow us at ${CIEL_PK_INSTAGRAM_HANDLE} and celebrate the incredible work being done by students like you across Pakistan.`,
        "",
        "Keep inspiring. Keep serving. Keep spreading the good work! 🇵🇰",
        "",
        ...SIGN_OFF,
    ].join("\n");
}

export type DraftOpportunityReminderInput = {
    studentName?: string | null;
    projectTitle?: string | null;
};

/** To a student whose community engagement opportunity is still saved as a draft. */
export function draftOpportunityReminderWhatsappText(input: DraftOpportunityReminderInput): string {
    const name = clean(input.studentName) || "Student";
    const title = clean(input.projectTitle);
    return [
        `Dear ${name},`,
        "",
        `Your community engagement opportunity${title ? ` “${title}”` : ""} is currently saved as a draft on the CIEL PK dashboard.`,
        "",
        "⚠️ Action Required:",
        "",
        "▪️ Complete all the required opportunity details and submit it for approval.",
        "▪️ Once approved and published, add your team members and click Start Report.",
        "▪️ Begin documenting your activities, service hours, partnerships, resource contributions and supporting evidence.",
        "",
        "Please expedite this process to avoid delays in completing your community engagement requirements.",
        "",
        "Remember, saving an opportunity as a draft does not initiate the approval process.",
        "",
        "🌱 Take the next step towards making your community impact visible, measurable and sustainable.",
        "",
        ...SIGN_OFF,
    ].join("\n");
}

export type RevisionOpportunityReminderInput = {
    studentName?: string | null;
    projectTitle?: string | null;
    code?: string | null;
    /** Who returned it ("Faculty", "Partner", "CIEL PK"), when known. */
    returnedBy?: string | null;
    reason?: string | null;
};

/** To a student whose opportunity was returned for revision and is waiting for their resubmission. */
export function revisionOpportunityReminderWhatsappText(input: RevisionOpportunityReminderInput): string {
    const name = clean(input.studentName) || "Student";
    const title = clean(input.projectTitle);
    const code = clean(input.code);
    const by = clean(input.returnedBy);
    const reason = clean(input.reason);
    return [
        `Dear ${name},`,
        "",
        `Your opportunity${title ? ` “${title}”` : ""} has been returned for revision${by ? ` by ${by}` : ""} on CIEL PK.`,
        ...(code ? ["", `🆔 Opportunity ID: ${code}`] : []),
        ...(reason ? ["", `📝 Requested changes: ${reason}`] : []),
        "",
        "⚠️ Action Required:",
        "",
        "▪️ Open the opportunity from your CIEL PK dashboard.",
        "▪️ Make the requested changes.",
        "▪️ Resubmit it so the approval process can continue.",
        "",
        "The approval process stays paused until you resubmit.",
        "",
        ...SIGN_OFF,
    ].join("\n");
}

export type ImpactInstagramCaptionInput = {
    projectTitle?: string | null;
    studentName?: string | null;
    institutionName?: string | null;
    organizationName?: string | null;
    hours?: number | null;
    sdgLine?: string | null;
    verifyUrl?: string | null;
};

/** Caption CIEL PK pastes into its Instagram post for a verified project. Public-safe details only. */
export function impactInstagramCaption(input: ImpactInstagramCaptionInput): string {
    const title = clean(input.projectTitle);
    const who = [clean(input.studentName), clean(input.institutionName)].filter(Boolean).join(" · ");
    const org = clean(input.organizationName);
    const hours = typeof input.hours === "number" && Number.isFinite(input.hours) && input.hours > 0 ? Math.round(input.hours) : 0;
    const sdg = clean(input.sdgLine);
    const verify = clean(input.verifyUrl);
    return [
        `🎉 Verified community impact${title ? `: “${title}”` : ""}`,
        "",
        ...(who ? [`👥 ${who}`] : []),
        ...(org ? [`🤝 In partnership with ${org}`] : []),
        ...(hours ? [`⏱️ ${hours} service hours`] : []),
        ...(sdg && sdg !== "—" ? [`🌍 ${sdg}`] : []),
        ...(verify ? [`🔗 Verify: ${verify}`] : []),
        "",
        "Now a permanent part of CIEL PK's Impact Wall. Keep inspiring. Keep serving. 🇵🇰",
        "",
        "#CIELPK #CommunityEngagement #StudentImpact #SDGs #Pakistan",
    ].join("\n");
}
