import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const card = read("src/components/ciel/community-service/OpportunityApprovalCard.tsx");

test("Student box: WhatsApp for the stakeholders (faculty, partner, CIEL PK), email for CIEL PK admin only", () => {
    assert.match(card, /const studentEmail = viewer === "admin" \? pickStr\(row, "student_contact_email"\) \|\| pickStr\(creator, "email"\) : "";/);
    assert.match(card, /const studentPhone = stakeholderViewer\s*\? formatPhoneDisplay\(pickStr\(row, "student_contact_phone"\) \|\| pickStr\(creator, "phone"\)\)\s*: "";/);
    assert.match(card, /role: "Student",[\s\S]{0,200}email: studentEmail\.includes\("@"\) \? studentEmail : undefined,\s*phone: studentPhone \|\| undefined,/);
});

test("the admin's WhatsApp / email to the student asks them to chase the stage it is waiting on", () => {
    assert.match(card, /if \(step\.role === "Student" && contact\.studentNudge\) \{\s*return studentReviewerNudgeMessage\(/);
    assert.match(card, /viewer === "admin" && studentCreated && !facultyCreated && \(workflow\.stage === "pending_partner" \|\| workflow\.stage === "pending_faculty"\)/);
    assert.match(card, /waitingOn: workflow\.stage === "pending_partner" \? \("partner" as const\) : \("faculty" as const\),/);
    for (const line of [
        "`Dear ${name},`",
        "Your opportunity is currently undergoing the approval process on CIEL PK.",
        "`📌 Opportunity: ${title}`",
        "...(code ? [`🆔 Opportunity ID: ${code}`] : []),",
        "`Kindly request your ${reviewer} to check their email and review and approve your opportunity.`",
        '"Approval Sequence:",\n        "1️⃣ Faculty Approval",\n        "2️⃣ Partner Organization Approval (if applicable)",\n        "3️⃣ CIEL PK Admin Approval",',
        "Once all approvals are complete and your opportunity is published, you can:",
        '"✅ Click on Start Report.",\n        "✅ Add your team members in Section 1.",\n        "✅ Record individual service hours with evidence.",\n        "✅ Complete the remaining report sections collectively.",',
        "Please follow up with the concerned stakeholders to avoid unnecessary delays.",
        "Your journey towards meaningful community impact starts here!",
        '"Best regards,",\n        "CIEL PK Admin Team",\n        "🌐 https://cielpk.com",',
    ]) {
        assert.ok(card.includes(line), line);
    }
    // Only the "Kindly request your …" line follows the stage.
    assert.match(
        card,
        /input\.waitingOn === "partner"\s*\? "partner organization"\s*: input\.waitingOn === "faculty_and_partner"\s*\? "faculty member and partner organization"\s*: "faculty member";/,
    );
});

test("the admin approvals page's WhatsApp reminder to the student sends the same message", () => {
    const admin = read("src/app/dashboard/admin/approvals/page.tsx");
    assert.match(
        admin,
        /return studentReviewerNudgeMessage\(\{ studentName, waitingOn: kind, title, code: formatOpportunityCode\(row\) \|\| undefined \}\);/,
    );
    // Final CIEL PK review keeps its own note: nothing for the student to chase.
    assert.match(admin, /if \(kind === "admin_review"\) \{/);
    assert.ok(!admin.includes("is currently awaiting partner approval."), "old partner reminder text removed");
});

test("faculty approvals rows carry the stakeholders' WhatsApp numbers into the approval chain", () => {
    const util = read("src/utils/facultyApprovals.ts");
    const page = read("src/app/dashboard/faculty/approvals/page.tsx");
    // The BFF maps the rows once and the page maps them again, so both key spellings are read.
    assert.match(util, /studentPhone: pickStr\(r, "studentPhone", "student_contact_phone"\) \|\| null,/);
    assert.match(util, /facultyPhone: pickStr\(r, "facultyPhone", "faculty_contact_phone"\) \|\| null,/);
    assert.match(util, /partnerPhone: pickStr\(r, "partnerPhone", "partner_contact_phone"\) \|\| null,/);
    // Both card lists (just approved + the tab list) pass them on.
    assert.equal((page.match(/student_contact_phone: project\.studentPhone,/g) || []).length, 2);
    assert.equal((page.match(/partner_contact_phone: project\.partnerPhone,/g) || []).length, 2);
});

test("the WhatsApp / email message greets the faculty by full name, not just the title", () => {
    assert.match(card, /\? `Dear \$\{\(step\.who \|\| ""\)\.trim\(\)\.replace\(\/\\s\+\/g, " "\) \|\| "Faculty"\}`/);
});
