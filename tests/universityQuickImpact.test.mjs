// University → Quick Community Impact dashboard (filters, CSV institutional package), and the QCI
// team lead's own "My hours were different" control.
// Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const u = await import(path.join(root, "src/utils/universityQuickImpact.ts"));
const read = (p) => readFileSync(path.join(root, p), "utf8");

const rec = (over) => ({
    id: over.id,
    publicId: over.publicId ?? null,
    title: over.title ?? `Activity ${over.id}`,
    activityType: "Environmental clean-up",
    date: "20 Nov 2026",
    activityDate: "2026-11-20",
    venue: "Lahore",
    summary: "",
    minutes: 90,
    hours: 1.5,
    students: 3,
    peopleReached: 40,
    evidenceCount: 1,
    sdgs: [{ n: 13, name: "Climate Action", color: "#3f7e44", main: true }],
    host: null,
    partners: [],
    department: "Social Work",
    kind: "team_log",
    ...over,
});

const rows = [
    rec({ id: "a", publicId: "CIEL-BNU-2026-0001", title: "Canal clean-up" }),
    rec({ id: "b", kind: "open_event", department: "Education", partners: ["Green NGO"] }),
    rec({ id: "c", title: "Blood drive" }),
];

test("filters: search (title, record ID, partner), type and department", () => {
    const ids = (f) => rows.filter((r) => u.matchesUniversityQci(r, { ...u.EMPTY_UNI_QCI_FILTERS, ...f })).map((r) => r.id);
    assert.deepEqual(ids({}), ["a", "b", "c"]);
    assert.deepEqual(ids({ search: "canal" }), ["a"]);
    assert.deepEqual(ids({ search: "bnu-2026" }), ["a"]);
    assert.deepEqual(ids({ search: "green ngo" }), ["b"]);
    assert.deepEqual(ids({ kind: "open_event" }), ["b"]);
    assert.deepEqual(ids({ kind: "team_log", department: "Social Work" }), ["a", "c"]);
    assert.equal(u.hoursLabel(12), "12h");
    assert.equal(u.hoursLabel(1.5), "1.5h");
});

test("institutional package CSV: header, counts only, formula cells defused", () => {
    const csv = u.universityQciCsv([rows[0], rec({ id: "z", title: "=cmd()", kind: "open_event" })]).split("\n");
    assert.equal(csv[0], u.UNI_QCI_CSV_HEADER.join(","));
    assert.match(csv[1], /^CIEL-BNU-2026-0001,Canal clean-up,Team log,Environmental clean-up,2026-11-20,Social Work,Lahore,3,1\.5,40,SDG 13,$/);
    assert.match(csv[2], /^,"'=cmd\(\)",Open event,/);
});

test("the university hub has the Quick Community Impact view and card", () => {
    const hub = read("src/app/dashboard/partner/community-service/UniversityCommunityServiceHub.tsx");
    assert.match(hub, /"qci",/);
    assert.match(hub, /view=qci/);
    assert.match(hub, /<UniversityQuickImpact \/>/);
    const page = read("src/components/ciel/community-service/quick-work/UniversityQuickImpact.tsx");
    for (const label of ["University impact dashboard", "Verified participants", "Verified person-hours", "SDG alignments", "Export institutional package (CSV)"]) {
        assert.ok(page.includes(label), label);
    }
    assert.ok(page.includes("UNI_QCI_ENDPOINT"));
    assert.equal(u.UNI_QCI_ENDPOINT, "/api/v1/partner/quick-impact/university");
});

test("QCI team lead can update their own hours from their record (faculty confirms)", () => {
    const ui = read("src/components/ciel/community-service/quick-work/open-event/QciOpenEventUi.tsx");
    assert.match(ui, /onMyHours\?: \(minutes: number\) => void/);
    assert.match(ui, /data-testid="qci-lead-my-hours-save"/);
    assert.doesNotMatch(ui, /Update your own hours from your participant view/, "the old notice pointed to a screen the lead cannot open");
    const lead = read("src/components/ciel/community-service/quick-work/open-event/QciOpenEventLead.tsx");
    assert.match(lead, /onMyHours=\{\(minutes\) =>/);
    assert.match(lead, /qciApi\.myHours\(e\.id, minutes\)/);
});
