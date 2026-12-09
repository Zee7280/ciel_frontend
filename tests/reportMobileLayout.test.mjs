// Student report on phones (checked at 390px): the toolbar + progress card must not stay pinned over
// the form, the 9 sections and the 5 Section 1 missions scroll sideways, and headings may wrap.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (p) => readFileSync(path.join(root, p), "utf8");
const css = read("src/app/dashboard/student/report/community-engagement-report.css");
const phone = css.slice(css.lastIndexOf("/* ───────── Phone & small-tablet layout"));

test("phone layout: sticky header released, progress and missions swipe, compact toolbar and padding", () => {
    assert.match(phone, /@media \(max-width: 800px\) \{\s+\/\*[^*]*\*\/\s+\.cer \.cer-sticky-head \{\s+position: static;/);
    assert.match(phone, /\.cer \.cer-journey-path \{\s+display: flex;[\s\S]*?overflow-x: auto;/);
    assert.match(phone, /\.cer \.cer-quest-grid \{\s+display: flex;[\s\S]*?overflow-x: auto;/);
    assert.match(phone, /\.cer \.cer-apph-actions > \.cer-actions \{\s+display: grid;/);
    assert.match(phone, /\.cer \.cer-wrap \{\s+padding: 2px 4px 0;/);
    assert.match(phone, /:is\(\.cer, \.cer-scope\) \.cer-secl \{\s+flex-wrap: wrap;/);
});

test("the open section is scrolled into view in the swipeable progress row", () => {
    const chrome = read("src/app/dashboard/student/report/ReportFormChrome.tsx");
    assert.match(chrome, /<div className="cer-journey-path" ref=\{pathRef\}>/);
    assert.match(chrome, /querySelector<HTMLElement>\("\.cer-journey-stop\.on"\)/);
});

test("Section 1 on phones: headings wrap, full crew names, activity type under the time", () => {
    const s1 = read("src/app/dashboard/student/report/components/Section1Participation.tsx");
    assert.doesNotMatch(s1, /<div className="mb-3 flex items-center gap-2">/);
    assert.match(s1, /line-clamp-2 break-words text-xs font-bold leading-snug text-\[#0d2b33\] sm:truncate/);
    assert.match(s1, /<div className="mt-3 grid grid-cols-3 gap-2 text-center">/);
    const card = read("src/app/dashboard/student/engagement/components/AttendanceSummaryTable.tsx");
    assert.match(card, /text-xs font-medium text-indigo-600 sm:hidden/);
    assert.match(card, /hidden text-xs font-medium text-indigo-600 sm:inline/);
});

test("impact package KPIs: the last tile spans the row only when the count is odd", () => {
    const pkg = read("src/app/dashboard/student/report/impact-package/v9/student-package-v9.css");
    assert.match(pkg, /\.spv9 \.kpi:last-child:nth-child\(odd\)\{grid-column:1\/-1;border-right:0\}/);
    assert.doesNotMatch(pkg, /\.spv9 \.kpi:last-child\{grid-column:1\/-1;border-bottom:0;border-right:0\}/);
});
