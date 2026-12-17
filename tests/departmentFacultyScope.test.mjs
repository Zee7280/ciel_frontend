// A listing's department scope admits the department's whole school / faculty, on the page (Apply
// button) and in the API alike. Reported: "Amanatullah is in BS Business Analytics, but this
// opportunity is open to BBA (Bachelor of Business Administration) students only."
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { academicFacultyOf, departmentScopeLabel, departmentScopeMatch } from "../src/utils/universityData.ts";

test("a BBA listing admits every Management Sciences programme, and nothing outside it", () => {
    const bba = "BBA (Bachelor of Business Administration)";
    for (const p of ["BS Business Analytics", "BS Business Intelligence & Analytics", "BIA", "BBA (Hons)", "BS Accounting and Finance", "BS Economics", "Management Sciences"]) {
        assert.equal(departmentScopeMatch(bba, p), true, p);
    }
    for (const p of ["BS Computer Science", "BS Architecture", "BS Applied Psychology", ""]) {
        assert.equal(departmentScopeMatch(bba, p), false, p);
    }
});

test("other schools widen the same way; unknown labels match only themselves", () => {
    assert.equal(departmentScopeMatch("Computer Science", "BS Software Engineering"), true);
    assert.equal(departmentScopeMatch("BS CS", "BS Data Science"), true);
    assert.equal(departmentScopeMatch("Computer Science", "BS Economics"), false);
    assert.equal(departmentScopeMatch("Electrical Engineering", "BS Civil Engineering"), true);
    assert.equal(departmentScopeMatch("Electrical Engineering", "BS Architecture"), false);
    assert.equal(departmentScopeMatch("Underwater Basket Weaving", "Basket Studies"), false);
    assert.equal(departmentScopeMatch("Underwater Basket Weaving", "Underwater Basket Weaving"), true);
    assert.equal(academicFacultyOf("School of Management Sciences"), "Management Sciences");
    assert.equal(academicFacultyOf(""), "");
    assert.equal(departmentScopeLabel(["BBA"]), "Management Sciences students (BBA)");
    assert.equal(departmentScopeLabel(["Underwater Basket Weaving"]), "Underwater Basket Weaving students");
});

test("frontend and backend keep the same faculty table (page never blocks what the API accepts)", () => {
    const fe = readFileSync(new URL("../src/utils/universityData.ts", import.meta.url), "utf8");
    const be = readFileSync(new URL("../../ciel_backend/src/platform-stats/faculty-breakdown.util.ts", import.meta.url), "utf8");
    // The source text from `const NAME` up to its closing bracket.
    const block = (src, name, close) => {
        const start = src.indexOf(`const ${name}`);
        assert.ok(start >= 0, name);
        return src.slice(start, src.indexOf(close, start));
    };
    const rules = (src) =>
        [...block(src, "FACULTY_RULES", "\n];").matchAll(/\[\s*(\/[^\n]*?\/[a-z]*),\s*["']([^"']+)["'],?\s*\]/g)].map((m) => `${m[1]} => ${m[2]}`);
    const abbreviations = (src) =>
        [...block(src, "PROGRAMME_ABBREVIATIONS", "\n};").matchAll(/^\s+(\w+): ["']([^"']+)["'],$/gm)].map((m) => `${m[1]}=${m[2]}`);
    assert.deepEqual(rules(fe), rules(be));
    assert.equal(rules(fe).length, 14);
    assert.deepEqual(abbreviations(fe), abbreviations(be));
    assert.equal(abbreviations(fe).length, 14);

    // Both sides call the same matcher in every department check.
    const api = readFileSync(new URL("../../ciel_backend/src/opportunities/university-scope.util.ts", import.meta.url), "utf8");
    assert.match(api, /departments\.some\(\(d\) => own\.some\(\(o\) => departmentScopeMatch\(d, o\)\)\)/);
    const apply = readFileSync(new URL("../../ciel_backend/src/students/students.service.ts", import.meta.url), "utf8");
    assert.match(apply, /ownUnits\.some\(\(o\) => departments\.some\(\(d\) => departmentScopeMatch\(d, o\)\)\)/);
    const page = readFileSync(new URL("../src/utils/studentOpportunityApplyEligibility.ts", import.meta.url), "utf8");
    assert.match(page, /departments\.some\(\(d\) => departmentScopeMatch\(d, dept\)\)/);
});
