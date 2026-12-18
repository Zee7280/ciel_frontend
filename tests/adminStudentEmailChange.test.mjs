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

test("backend: a student's email change moves project records in one transaction and ends old sessions", () => {
    const svc = readFileSync(path.join(root, "../ciel_backend/src/users/users.service.ts"), "utf8");
    assert.match(svc, /await cascadeStudentEmailChange\(/);
    assert.match(svc, /await manager\.increment\(User, \{ id \}, 'tokenVersion', 1\);/);
    assert.match(svc, /\(emailChanged && !cascadeStudentEmail\)/);
});
