// Homepage impact ledger: the caption multiplies out to the dividend, no decorative trend lines,
// "LIVE" really refreshes, and CIEL PK sees very large reach claims before they reach the ledger.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8");

test("the dividend rate keeps its paise (192.31), so the caption matches the headline dividend", () => {
    const route = read("app/api/v1/public/platform-stats/route.ts");
    assert.match(route, /dividend_hourly_rate_pkr: normalizeRate\(/);
    assert.doesNotMatch(route, /dividend_hourly_rate_pkr: normalizeCount\(/);
    assert.match(route, /dividend_hourly_rate_pkr: 192\.31,/);
    const hero = read("components/Hero.tsx");
    assert.match(hero, /maximumFractionDigits: 2/);
});

test("hero tiles carry no hard-coded sparkline (it looked like a real trend)", () => {
    const hero = read("components/Hero.tsx");
    assert.doesNotMatch(hero, /sparkPoints|sparkColor|<polyline/);
});

test("LIVE: one shared request re-read every minute while the tab is visible, edge cache about a minute", () => {
    const hook = read("utils/usePlatformStats.ts");
    assert.match(hook, /PLATFORM_STATS_REFRESH_MS = 60_000/);
    assert.match(hook, /visibilityState === "visible"/);
    assert.match(hook, /if \(store\.inFlight\) return store\.inFlight;/);
    assert.match(hook, /if \(!store\.listeners\.size\) stopPolling\(\);/);
    const route = read("app/api/v1/public/platform-stats/route.ts");
    assert.match(route, /s-maxage=60, stale-while-revalidate=60/);
    const hero = read("components/Hero.tsx");
    assert.match(hero, /LIVE · ~1 MIN/);
});

test("a report claiming 1,000+ people served is flagged on the review page", () => {
    const q = read("utils/reportQuality.ts");
    assert.match(q, /export const LARGE_BENEFICIARY_CLAIM = 1000;/);
    assert.match(q, /claimed >= LARGE_BENEFICIARY_CLAIM/);
    assert.match(q, /Large reach claim/);
    // Same Section 4 order the public ledger reads.
    assert.match(q, /distinct_total_beneficiaries\) \|\|[\s\S]*total_beneficiaries\) \|\|[\s\S]*my_beneficiaries\)/);
});

const testListing = await import(new URL("../src/utils/testListing.ts", import.meta.url).href);

test("CIEL PK test listings are recognised; real projects that mention a test are not", () => {
    for (const t of ["CIEL PK TEST 2: DO NOT APPLY: SOS Class Transformation", "Test1. Dont Apply (SOS CLASS UPGRADE)", "TEST – Campus Clean-Up and Recycling Drive"]) {
        assert.equal(testListing.isTestListingTitle(t), true, t);
    }
    for (const t of ["Blood Test Awareness Camp", "Testimonials of Lahore elders", "SOS Classroom Learning Environment Transformation Program", "", null]) {
        assert.equal(testListing.isTestListingTitle(t), false, String(t));
    }
});

test("live opportunities: no test or full listings, partner needs first, never 'Verified partner' for a student-led listing", () => {
    const s = read("components/LiveProjectsShowcase.tsx");
    assert.match(s, /isTestListingTitle\(title\)/);
    assert.match(s, /raw\.is_full === true \|\| raw\.applications_open === false/);
    assert.match(s, /studentLed \? "Student-led" : "Partner organisation"/);
    assert.doesNotMatch(s, /"Verified partner"/);
    assert.match(s, /Number\(a\.studentLed\) - Number\(b\.studentLed\)/);
});

test("spotlight: the community card is the top CIEL PK-approved record, not a hard-coded project", () => {
    const s = read("components/ShowcaseSpotlight.tsx");
    assert.doesNotMatch(s, /PILOT PROJECT #1|hours verifying end-to-end/);
    assert.match(s, /stats\?\.top_community_record/);
    const route = read("app/api/v1/public/platform-stats/route.ts");
    assert.match(route, /top_community_record: normalizeTopCommunityRecord\(d\.top_community_record\)/);
});

test("snapshot and footer: university label follows the count, real rate, no meaningless 100%", () => {
    const snap = read("components/ImpactSnapshot.tsx");
    assert.doesNotMatch(snap, /Founding university|PKR 192\/hr/);
    assert.match(snap, /universities === 1 \? "University on CIEL/);
    assert.match(snap, /dividend_hourly_rate_pkr \?\? 192\.31/);
    const footer = read("components/PartnersFooter.tsx");
    assert.doesNotMatch(footer, /value: "100%"/);
    assert.match(footer, /sdgs_touched_by_reports/);
    assert.match(read("components/ImpactCalculator.tsx"), /dividend_hourly_rate_pkr \?\? 192\.31/);
});
