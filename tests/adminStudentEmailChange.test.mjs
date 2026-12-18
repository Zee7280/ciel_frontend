// Admin Edit User: changing a student's email is explained (projects follow, same password) and the
// backend moves their project records with the account.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("edit form explains a student email change and the toast names the new sign-in email", () => {
    const page = read("src/app/dashboard/admin/users/page.tsx");
    assert.match(page, /isEditModalOpen && selectedUser\?\.role === "student"/);
    assert.match(page, /data-testid="admin-student-email-note"/);
    assert.match(page, /They now sign in with \$\{signInEmail\}\$\{payload\.password \? " and the new password" : " \(same password\)"\}/);
});

test("an admin who changes their own email is sent to sign in again", () => {
    const page = read("src/app/dashboard/admin/users/page.tsx");
    assert.match(page, /if \(emailChanged && isSelf\(selectedUser\)\) \{/);
    assert.match(page, /window\.location\.replace\("\/login"\);/);
});

test("Teams & enrollments → Update enrollment: email field on enrolled seats only, sent only when changed", () => {
    const page = read("src/app/dashboard/admin/projects/page.tsx");
    assert.match(page, /emailEditable: isMergeableTeamMember\(member\)/);
    assert.match(page, /linkedAccount: Boolean\(member\.studentUserId\?\.trim\(\)\)/);
    assert.match(page, /\{teamMemberEditor\.emailEditable \? \(/);
    assert.match(page, /data-testid="team-member-edit-email"/);
    assert.match(page, /nextEmail !== teamMemberEditor\.originalEmail\.toLowerCase\(\)/);
    assert.match(page, /body\.email = nextEmail;/);
    const svc = readFileSync(path.join(root, "../ciel_backend/src/opportunities/opportunity-applications.service.ts"), "utf8");
    assert.match(svc, /await this\.usersService\.update\(participation\.studentId, \{\s*email: nextEmail,\s*\}\);/);
    assert.match(svc, /if \(dto\.email\?\.trim\(\)\) throw pendingEmailRefused\(\);/);
});

test("Update enrollment: an email another CIEL account already uses moves the seat to that account", () => {
    const page = read("src/app/dashboard/admin/projects/page.tsx");
    assert.match(page, /emailOutcome === "rebound"/);
    assert.match(page, /This seat now belongs to the existing CIEL account \$\{nextEmail\}/);
    const svc = readFileSync(path.join(root, "../ciel_backend/src/opportunities/opportunity-applications.service.ts"), "utf8");
    assert.match(svc, /if \(owner && owner\.id !== participation\.studentId\) \{/);
    assert.match(svc, /await this\.rebindSeatToExistingAccount\(/);
    assert.match(svc, /emailChange = 'rebound';/);
});

test("backend: a student's email change moves project records in one transaction and ends old sessions", () => {
    const svc = readFileSync(path.join(root, "../ciel_backend/src/users/users.service.ts"), "utf8");
    assert.match(svc, /await cascadeStudentEmailChange\(/);
    assert.match(svc, /await manager\.increment\(User, \{ id \}, 'tokenVersion', 1\);/);
    assert.match(svc, /\(emailChanged && !cascadeStudentEmail\)/);
});
