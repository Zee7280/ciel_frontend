// The full name typed without its bracketed abbreviation is the same university, on the page (Apply
// button, admin faculty-scope warning) and in the API alike. Reported: BNU students could not apply
// to a "Selected universities only: Beaconhouse National University (BNU)" listing.
// Mirrors ciel_backend src/opportunities/university-scope.util.spec.ts.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { universityNamesLooselyMatch as match } from "../src/utils/universityData.ts";

const BNU = "Beaconhouse National University (BNU)";

test("BNU by any spelling matches the listed name, either way round", () => {
    for (const profile of [BNU, "BNU", "Beaconhouse National University", "beaconhouse  national university.", "Beaconhouse  National University (BNU)"]) {
        assert.equal(match(BNU, profile), true, profile);
        assert.equal(match(profile, BNU), true, profile);
    }
    assert.equal(match("Institute of Business Management (IoBM)", "Institute of Business Management"), true);
});

test("a campus, a non-abbreviation bracket or another university still does not match", () => {
    assert.equal(match("UET (Lahore)", "UET"), false);
    assert.equal(match("UET", "UET Taxila"), false);
    assert.equal(match("Forman Christian College (University)", "Forman Christian College"), false);
    assert.equal(match(BNU, "Beaconhouse National University, Lahore"), false);
    assert.equal(match(BNU, "Beaconhouse National University (Lahore)"), false);
    assert.equal(match(BNU, "National University"), false);
    assert.equal(match(BNU, "Lahore University of Management Sciences (LUMS)"), false);
    assert.equal(match(BNU, ""), false);
    assert.equal(match(BNU, null), false);
});

test("the Apply gate uses this same rule (no second copy to drift)", () => {
    const src = readFileSync(new URL("../src/utils/studentOpportunityApplyEligibility.ts", import.meta.url), "utf8");
    assert.match(src, /export function universityNamesMatch\(a: unknown, b: unknown\): boolean \{\s*return universityNamesLooselyMatch\(a, b\);\s*\}/);
});
