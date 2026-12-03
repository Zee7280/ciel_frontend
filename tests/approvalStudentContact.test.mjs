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

test("the admin's WhatsApp to the student asks them to chase the reviewer it is waiting on", () => {
    assert.match(card, /if \(step\.role === "Student" && contact\.studentNudge\) \{\s*return studentReviewerNudgeMessage\(/);
    assert.match(card, /viewer === "admin" && studentCreated && !facultyCreated && \(workflow\.stage === "pending_partner" \|\| workflow\.stage === "pending_faculty"\)/);
    assert.match(card, /is still waiting for approval from \$\{waitingOn\}\./);
    assert.match(card, /Please contact them and request them to approve it\./);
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
