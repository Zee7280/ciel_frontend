// Security: open-redirect and unsafe-link checks (safeUrl.ts), and their use on the risky screens.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const u = await import(path.join(root, "src/utils/safeUrl.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

test("internal paths: same-origin only; backslash / tab / newline tricks are refused", () => {
    for (const ok of ["/dashboard", "/verify/partner?token=abc", "/a/b#c", "/login?next=%2Fdashboard"]) {
        assert.equal(u.isSafeInternalPath(ok), true, ok);
    }
    for (const bad of ["//evil.com", "/\\evil.com", "/\t/evil.com", "/\n/evil.com", "/\r//evil.com", "https://evil.com", "evil.com", "javascript:alert(1)", "", null, 7, "\\\\evil.com"]) {
        assert.equal(u.isSafeInternalPath(bad), false, JSON.stringify(bad));
    }
});

test("links opened in a new tab: http(s) only", () => {
    assert.equal(u.safeHttpUrl("https://bucket.s3.amazonaws.com/a.pdf"), "https://bucket.s3.amazonaws.com/a.pdf");
    assert.equal(u.safeHttpUrl("http://example.org/x"), "http://example.org/x");
    assert.equal(u.safeHttpUrl("/dashboard/x"), "/dashboard/x");
    // blob: (this app's own local previews) only when asked for.
    assert.equal(u.safeHttpUrl("blob:https://cielpk.com/1234"), null);
    assert.equal(u.safeHttpUrl("blob:https://cielpk.com/1234", { allowBlob: true }), "blob:https://cielpk.com/1234");
    for (const bad of ["javascript:fetch('//x/'+localStorage.ciel_token)", " JavaScript:alert(1)", "data:text/html,<script>1</script>", "vbscript:x", "/\\evil.com", "java\tscript:alert(1)", "", null]) {
        assert.equal(u.safeHttpUrl(bad), null, JSON.stringify(bad));
    }
});

test("student-supplied file links open through the http(s)-only helper", () => {
    for (const f of ["src/components/ciel/coursework/CourseworkImpactListCard.tsx", "src/components/ciel/coursework/CourseworkFlashCardModal.tsx", "src/app/dashboard/student/report/impact-package/ImpactPackage.tsx"]) {
        const src = read(f);
        assert.match(src, /openSafeUrl\(/, f);
        assert.doesNotMatch(src, /window\.open\((files\[0\]|file\.url|model\.files)/, f);
    }
});

test("login / signup / notification redirects use the strict check", () => {
    assert.match(read("src/utils/verificationReturnUrl.ts"), /if \(!isSafeInternalPath\(path\)\) return false;/);
    assert.match(read("src/utils/notificationLink.ts"), /isSafeInternalPath\(value\)/);
});
