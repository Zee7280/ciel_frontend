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
