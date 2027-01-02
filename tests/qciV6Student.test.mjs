// QCI Open Event v6, student side: the /qci/in QR link, the two-reads rule, the scan ticket, the university email,
// the .ics calendar file and the pass time helpers (prototype v6).
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import {
    addRead,
    buildEventIcs,
    cleanJoinCode,
    deskMatches,
    icsUtcStamp,
    minutesSoFar,
    parseInHash,
    pktHhmm,
    readQrText,
    carriedIsFresh,
    ticketGoodUntil,
    ticketIsLive,
    secondsToNextQr,
    sixDigitCode,
    universityEmailError,
} from "../src/components/ciel/community-service/quick-work/qci-v6/student/qciV6StudentUtil.ts";

const SIG = "0123456789abcdef0123";

test("/qci/in hash: the join code is the part before the first dot, and the full scanned text is kept", () => {
    const hit = parseInHash(`#ABCD23.1a2b3c.${SIG}`, "https://cielpk.com");
    assert.deepEqual(hit, { joinCode: "ABCD23", text: `https://cielpk.com/qci/in#ABCD23.1a2b3c.${SIG}` });
    // a trailing slash on the origin does not double up
    assert.equal(parseInHash(`ABCD23.k.${SIG}`, "http://localhost:3000/")?.text, `http://localhost:3000/qci/in#ABCD23.k.${SIG}`);
});

test("/qci/in hash: anything that is not a check-in token is refused", () => {
    assert.equal(parseInHash("", "https://cielpk.com"), null);
    assert.equal(parseInHash("#ABCD23", "https://cielpk.com"), null);
    assert.equal(parseInHash(`#ABCD23.1a.${SIG.slice(0, 19)}`, "https://cielpk.com"), null);
    assert.equal(parseInHash(`#abcd23.1a.${SIG}`, "https://cielpk.com"), null);
    assert.equal(parseInHash(`#ABCD23.1a.${SIG}x`, "https://cielpk.com"), null);
});

test("join codes: v6 codes are A-Z and 2-9, 6 to 12 long", () => {
    assert.equal(cleanJoinCode("abcd-23"), "ABCD23");
    assert.equal(cleanJoinCode("ABC10X"), "");
    assert.equal(cleanJoinCode("AB2"), "");
});

test("a scanned text is checked locally with the server's wording before it is sent", () => {
    assert.deepEqual(readQrText(`https://cielpk.com/qci/in#ABCD23.a.${SIG}`, "ABCD23"), { ok: true, slot: 10 });
    assert.match(readQrText("https://cielpk.com/qci/join/ABCD23", "ABCD23").why, /registration QR/);
    assert.equal(readQrText("hello", "ABCD23").why, "This is not a CIEL PK check-in QR.");
    assert.equal(readQrText(`https://cielpk.com/qci/in#ZZZZ99.a.${SIG}`, "ABCD23").why, "This QR belongs to a different event.");
    // staging hosts work too
    assert.equal(readQrText(`http://localhost:3000/qci/in#ABCD23.a.${SIG}`, "ABCD23").ok, true);
});

test("online: two QRs in a row; the same picture never counts twice", () => {
    const r = (slot) => ({ text: `t${slot}`, slot, at: slot * 10000 });
    let reads = addRead([], r(5));
    assert.equal(reads.length, 1);
    reads = addRead(reads, r(5));
    assert.equal(reads.length, 1, "the same QR held up again is still one read");
    reads = addRead(reads, r(6));
    assert.deepEqual(
        reads.map((x) => x.slot),
        [5, 6],
    );
    assert.deepEqual(
        addRead([r(5)], r(9)).map((x) => x.slot),
        [9],
        "a gap starts again",
    );
});

test("the next QR countdown, a carried scan's freshness and the 3-minute scan ticket", () => {
    assert.equal(secondsToNextQr(1_700_000_000_000), 10);
    assert.equal(secondsToNextQr(1_700_000_003_200), 7);
    // a scan from the phone's own camera is sent only while its QR can still be live
    assert.equal(carriedIsFresh(1000, 12000), true);
    assert.equal(carriedIsFresh(1000, 17000), false);
    assert.equal(carriedIsFresh(5000, 1000), false);
    // the ticket is timed on this phone's clock from when it arrived, a few seconds short of 3 minutes
    const until = ticketGoodUntil(100_000);
    assert.equal(until, 275_000);
    assert.equal(ticketIsLive(until, 100_000 + 170_000), true);
    assert.equal(ticketIsLive(until, 100_000 + 176_000), false);
});

test("sign-in: university email ending in .edu or .edu.xx", () => {
    assert.equal(universityEmailError("ali@lums.edu.pk"), "");
    assert.equal(universityEmailError("ali@mit.edu"), "");
    assert.equal(universityEmailError("ali@gmail.com"), "Use your university email, ending in .edu.pk.");
    assert.equal(universityEmailError("ali@"), "Enter your university email.");
    assert.equal(universityEmailError("ali@uni.edu.pakistan"), "Use your university email, ending in .edu.pk.");
    assert.equal(sixDigitCode("482 915"), "482915");
    assert.equal(sixDigitCode("48291"), "");
});

test(".ics: Pakistan time converted to UTC, text escaped, CRLF lines", () => {
    assert.equal(icsUtcStamp("2027-01-10", "09:30"), "20270110T043000Z");
    assert.equal(icsUtcStamp("2027-01-10", "03:00"), "20270109T220000Z");
    assert.equal(icsUtcStamp("bad", "09:30"), "");
    const ics = buildEventIcs({
        joinCode: "ABCD23",
        title: "Tree drive; canal, road",
        location: "Canal Road\nLahore",
        eventDate: "2027-01-10",
        startTime: "09:30",
        endTime: "12:00",
        joinUrl: "https://cielpk.com/qci/join/ABCD23",
        nowMs: Date.UTC(2027, 0, 2, 8, 0, 0),
    });
    const lines = ics.split("\r\n");
    assert.equal(lines[0], "BEGIN:VCALENDAR");
    assert.equal(lines.at(-1), "END:VCALENDAR");
    assert.ok(lines.includes("UID:ABCD23@cielpk.com"));
    assert.ok(lines.includes("DTSTAMP:20270102T080000Z"));
    assert.ok(lines.includes("DTSTART:20270110T043000Z"));
    assert.ok(lines.includes("DTEND:20270110T070000Z"));
    assert.ok(lines.includes("SUMMARY:Tree drive\\; canal\\, road"));
    assert.ok(lines.includes("LOCATION:Canal Road Lahore"));
    assert.ok(lines.includes("DESCRIPTION:Check in: https://cielpk.com/qci/join/ABCD23"));
});

test("come and go: minutes so far run from the later of check-in and start to the earlier of now and end", () => {
    const start = "2027-01-10T04:30:00.000Z";
    const end = "2027-01-10T07:00:00.000Z";
    assert.equal(minutesSoFar("2027-01-10T04:20:00.000Z", Date.parse("2027-01-10T05:00:00.000Z"), start, end), 30);
    assert.equal(minutesSoFar("2027-01-10T05:00:00.000Z", Date.parse("2027-01-10T08:00:00.000Z"), start, end), 120);
    assert.equal(minutesSoFar(null, Date.now(), start, end), 0);
    assert.equal(pktHhmm("2027-01-10T06:05:00.000Z"), "11:05");
    assert.equal(pktHhmm(null), "");
});

test("marshal desk search: name, ID or department, any word order", () => {
    const p = { name: "Ayesha Khan", studentId: "2023-CS-101", department: "Computer Science" };
    assert.equal(deskMatches(p, ""), true);
    assert.equal(deskMatches(p, "khan ayesha"), true);
    assert.equal(deskMatches(p, "cs-101"), true);
    assert.equal(deskMatches(p, "science ali"), false);
});
