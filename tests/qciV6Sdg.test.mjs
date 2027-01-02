// QCI Open Event v6: the built-in SDG analyser (client prototype v6, offline keyword engine).
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { SDG_NAMES, analyserOpinion, descriptionKey, descriptionTips, readDescription, sdgWhyLine } from "../src/utils/qciV6Sdg.ts";

const none = [];

test("a tree drive reads as SDG 15 (strong), with the student's own words and a target", () => {
    const list = readDescription({
        title: "Campus tree drive",
        description: "Students will plant 200 saplings along the canal road with residents of the neighbourhood.",
        activityType: "Tree plantation drive",
        orgs: none,
    });
    assert.equal(list[0].sdg, 15);
    assert.equal(list[0].strength, "strong");
    assert.equal(list[0].target, "15.2");
    assert.match(list[0].quote, /plant 200 saplings/);
    assert.match(list[0].line, /^This event supports SDG 15 \(Life on Land\) by planting trees and restoring forests\./);
    assert.ok(list.length <= 4);
});

test("Pinktober reads as SDG 3 (non-communicable disease)", () => {
    const list = readDescription({
        title: "Pinktober walk",
        description: "An awareness walk on breast cancer screening for 150 women and girls in the community.",
        activityType: "Pinktober event",
        orgs: none,
    });
    assert.equal(list[0].sdg, 3);
    assert.equal(list[0].target, "3.4");
});

test("SDG 17 is only ever a supporting goal, suggested when an organisation is named", () => {
    const base = {
        title: "Canal clean-up",
        description: "Students clean up litter and garbage along the canal bank and separate plastics for recycling.",
        activityType: "Community clean-up",
    };
    const withOrg = readDescription({ ...base, orgs: [{ name: "Green Lahore" }] });
    const last = withOrg[withOrg.length - 1];
    assert.equal(last.sdg, 17);
    assert.match(last.note, /Only as a supporting goal: you named Green Lahore\./);
    assert.notEqual(withOrg[0].sdg, 17);
    assert.ok(!readDescription({ ...base, orgs: none }).some((g) => g.sdg === 17));
});

test("no clear goal: nothing suggested; tips say what to add", () => {
    assert.deepEqual(readDescription({ title: "Our event", description: "We will meet and do something good together.", activityType: "", orgs: none }), []);
    assert.deepEqual(descriptionTips("We will meet and do something good."), ["how many (trees, people, packs)", "who benefits", "what students will actually do"]);
});

test("faculty sees the analyser's opinion next to each goal the lead chose", () => {
    const items = [{ sdg: 15, strength: "strong", target: "15.2" }];
    assert.deepEqual(analyserOpinion(15, items), { agree: true, text: "Analyser: strong match, target 15.2" });
    assert.deepEqual(analyserOpinion(4, items), { agree: false, text: "Chosen by the lead. The analyser did not find it in the description." });
});

test("the reading key changes when the text changes; names and lines are well formed", () => {
    const a = descriptionKey({ title: "A", description: "B", activityType: "C" });
    assert.notEqual(a, descriptionKey({ title: "A", description: "B2", activityType: "C" }));
    assert.equal(SDG_NAMES.length, 17);
    assert.equal(sdgWhyLine(4, "", ""), "This event supports SDG 4 (Quality Education).");
});
