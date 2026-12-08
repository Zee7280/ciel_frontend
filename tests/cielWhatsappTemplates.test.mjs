// CIEL PK's approved WhatsApp messages: partner report approval, Impact Wall congratulations, draft
// reminder. Each is filled from the record and never shows "undefined" when a detail is missing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const t = await import(path.join(root, "src/utils/cielWhatsappTemplates.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("partner report approval: org, project, CS code and email filled in", () => {
    const text = t.partnerReportApprovalWhatsappText({
        organizationName: "Door of Awareness",
        projectTitle: "Skills That Shape Futures: Empowering Children Through Practical and Digital Education",
        projectCode: "CS-2026-E6C1",
        partnerEmail: "ngo@doorofawareness.org",
    });
    assert.ok(text.startsWith("Dear Door of Awareness Team,\n\nThank you for supporting our students in their community engagement journey."));
    assert.match(text, /\nProject: Skills That Shape Futures: Empowering Children Through Practical and Digital Education\nProject ID: CS-2026-E6C1\n/);
    assert.match(text, /📩 CIEL PK has sent the report approval link to your email address: ngo@doorofawareness\.org\./);
    assert.match(text, /Kindly check your inbox or spam folder/);
    assert.match(text, /digital repository of verified community impact, volunteer contributions, institutional partnerships and SDG achievements\./);
    assert.ok(text.endsWith("Team CIEL PK\n🌐 cielpk.com"));
});

test("partner report approval: missing details fall back, no 'Team Team', no undefined", () => {
    const text = t.partnerReportApprovalWhatsappText({ organizationName: "Edhi Team" });
    assert.ok(text.startsWith("Dear Edhi Team,\n"));
    assert.match(text, /to your registered email address\./);
    assert.doesNotMatch(text, /undefined|null|Project:|Project ID:/);
    assert.ok(t.partnerReportApprovalWhatsappText({}).startsWith("Dear Partner,\n"));
});

test("CS code matches the backend formula", () => {
    assert.equal(t.communityServiceCode("8f3a2b10-1111-4222-8333-0000000e6c1", "2026-03-02T10:00:00Z"), "CS-2026-E6C1");
    assert.equal(t.communityServiceCode(""), "");
});

test("Impact Wall congratulations: student, project, institution and pasted link", () => {
    const text = t.impactWallCongratsWhatsappText({
        studentName: "Ayesha Khan",
        projectTitle: "Clean Water Drive",
        institutionName: "Beaconhouse National University",
        impactLink: "https://www.instagram.com/p/abc/",
    });
    assert.ok(text.startsWith("Dear Ayesha Khan,\n\n🎉 Congratulations! Your impact is now part of a lasting legacy."));
    assert.match(text, /Your project “Clean Water Drive” has been successfully verified and is now a permanent part of Beaconhouse National University's Impact Wall and CIEL PK's Impact Wall\./);
    assert.match(text, /🔗 View and share your impact:\nhttps:\/\/www\.instagram\.com\/p\/abc\/\n/);
    assert.match(text, /Follow us at @cielpakistan/);
    assert.match(text, /Keep inspiring\. Keep serving\. Keep spreading the good work! 🇵🇰/);
});

test("Impact Wall congratulations: link placeholder until the admin pastes it", () => {
    const text = t.impactWallCongratsWhatsappText({});
    assert.ok(text.startsWith("Dear Student,"));
    assert.match(text, /\n\[Project Impact Wall Link\]\n/);
    assert.match(text, /permanent part of your institution's Impact Wall/);
    assert.doesNotMatch(text, /undefined|null/);
});

test("draft reminder: student and title, approved steps", () => {
    const text = t.draftOpportunityReminderWhatsappText({ studentName: "Ali", projectTitle: "Tree Plantation" });
    assert.ok(text.startsWith("Dear Ali,\n\nYour community engagement opportunity “Tree Plantation” is currently saved as a draft on the CIEL PK dashboard."));
    assert.match(text, /⚠️ Action Required:\n\n▪️ Complete all the required opportunity details and submit it for approval\.\n▪️ Once approved and published, add your team members and click Start Report\.\n▪️ Begin documenting/);
    assert.match(text, /saving an opportunity as a draft does not initiate the approval process\./);
    assert.ok(text.endsWith("Team CIEL PK\n🌐 cielpk.com"));
    assert.match(t.draftOpportunityReminderWhatsappText({}), /^Dear Student,\n\nYour community engagement opportunity is currently saved/);
});

test("Instagram caption: public-safe details only", () => {
    const caption = t.impactInstagramCaption({ projectTitle: "Clean Water Drive", studentName: "Ayesha", institutionName: "BNU", hours: 16, sdgLine: "—" });
    assert.match(caption, /“Clean Water Drive”/);
    assert.match(caption, /⏱️ 16 service hours/);
    assert.doesNotMatch(caption, /🌍|undefined|@\w+\.\w+/);
});

test("wired in their places", () => {
    const verify = read("src/app/dashboard/admin/reports/verify/[reportId]/page.tsx");
    assert.match(verify, /<PartnerReportReminderPanel report=\{report\} \/>/);
    const wall = read("src/app/dashboard/admin/community-service/page.tsx");
    assert.match(wall, /<ImpactWallShareActions card=\{c\} studentWhatsapp=\{studentWhatsappByReport\.get\(c\.id\)\} \/>/);
    assert.match(read("src/app/dashboard/admin/projects/page.tsx"), /draftOpportunityReminderWhatsappText\(/);
    assert.match(read("src/app/dashboard/admin/projects/ProjectTrackerModal.tsx"), /draftOpportunityReminderWhatsappText\(/);
    assert.match(read("src/components/ciel/community-service/ImpactWallShareActions.tsx"), /CIEL_PK_INSTAGRAM_URL/);
});
