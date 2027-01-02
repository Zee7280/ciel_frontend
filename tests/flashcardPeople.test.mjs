// Every report flashcard, in every login, names the student and the instructor with their departments.
// Run: npm test
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { flashcardPeopleRows, flashcardPersonText } from "../src/utils/flashcardPeople.ts";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");

test("student and instructor rows carry name and department", () => {
    assert.deepEqual(
        flashcardPeopleRows({
            studentName: "Hira Batool",
            studentDepartment: "BS Applied Psychology",
            instructorName: "Dr Imran Aslam",
            instructorDepartment: "Social Sciences",
        }),
        [
            { label: "Student", name: "Hira Batool", department: "BS Applied Psychology" },
            { label: "Instructor", name: "Dr Imran Aslam", department: "Social Sciences" },
        ],
    );
});

test("placeholders and missing values show as a dash, never as 'Faculty' / 'Student'", () => {
    assert.deepEqual(
        flashcardPeopleRows({ studentName: "Student", studentDepartment: "—", instructorName: "Faculty", instructorDepartment: null }),
        [
            { label: "Student", name: "—", department: "—" },
            { label: "Instructor", name: "—", department: "—" },
        ],
    );
    assert.equal(flashcardPersonText("  Dr   Sana  "), "Dr Sana");
    assert.equal(flashcardPersonText("N/A"), "");
    assert.equal(flashcardPersonText(42), "");
});

test("every login's report flashcard shows the people block", () => {
    for (const p of [
        "src/components/ciel/community-service/CommunityFlashCard.tsx", // admin, partner, NGO walls
        "src/components/ciel/community-service/StudentImpactWallParts.tsx", // student wall cards
        "src/components/ciel/community-service/UniversityImpactWallParts.tsx", // university / NGO wall
        "src/components/ciel/community-service/FacultyImpactWallParts.tsx", // faculty wall
        "src/app/dashboard/partner/reports/page.tsx", // partner report cards
    ]) {
        assert.match(read(p), /<FlashcardPeople\b/, p);
    }
    for (const p of [
        "src/app/dashboard/student/paths/community-service/CommunityImpactWall.tsx", // student flashcard modal
        "src/app/dashboard/student/impact/StudentImpactPortfolioTable.tsx", // student portfolio flashcard
    ]) {
        assert.match(read(p), /\.\.\.flashPeopleStats\(r\)/, p);
    }
});

test("the wall records read the API's department fields", () => {
    assert.match(read("src/utils/studentImpactWall.ts"), /instructorDepartment: str\(row\.instructor_department\)/);
    assert.match(read("src/utils/universityImpactWall.ts"), /instructorDepartment: clean\(card\.faculty_department\)/);
    assert.match(read("src/utils/facultyImpactWallFilters.ts"), /instructorDepartment: str\(card\.faculty_department\)/);
});
