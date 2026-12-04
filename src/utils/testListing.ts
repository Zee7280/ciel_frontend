/**
 * CIEL PK's own end-to-end test listings ("CIEL PK TEST 2: DO NOT APPLY: …", "Test1. Dont Apply (…)",
 * "TEST – Campus Clean-Up …"). Kept out of the public homepage. Same rule as the backend's
 * `isTestListingTitle` (src/common/test-listing.util.ts): a real project that merely mentions a
 * test ("Blood Test Awareness Camp") stays.
 */
const DO_NOT_APPLY = /\bdo\s*n[o']?t\s+apply\b|\bdont\s+apply\b/i;
const LEADING_TEST = /^\s*(?:ciel\s*pk\s*)?test(?:ing)?\s*\d*\s*[:.\-–—)(]/i;

export function isTestListingTitle(title: unknown): boolean {
    if (typeof title !== "string") return false;
    const t = title.trim();
    if (!t) return false;
    return DO_NOT_APPLY.test(t) || LEADING_TEST.test(t);
}
