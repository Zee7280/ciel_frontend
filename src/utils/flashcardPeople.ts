/**
 * The people every report flashcard names, in every login: the student and the instructor
 * (faculty supervisor), each with their department. No imports, so `npm test` loads it directly.
 */

export type FlashcardPeopleInput = {
    studentName?: unknown;
    studentDepartment?: unknown;
    instructorName?: unknown;
    instructorDepartment?: unknown;
};

export type FlashcardPersonRow = {
    label: "Student" | "Instructor";
    name: string;
    department: string;
};

/** Placeholders the API sends when a value is unknown ("Student", "Faculty", "—", "N/A"). */
const PLACEHOLDERS = new Set(["", "—", "-", "n/a", "na", "unknown", "student", "faculty", "faculty supervisor"]);

export function flashcardPersonText(value: unknown): string {
    const text = typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
    return PLACEHOLDERS.has(text.toLowerCase()) ? "" : text;
}

/** Student and Instructor rows; a missing name or department shows as "—" so the card layout stays the same. */
export function flashcardPeopleRows(input: FlashcardPeopleInput): FlashcardPersonRow[] {
    const dash = (v: unknown) => flashcardPersonText(v) || "—";
    return [
        { label: "Student", name: dash(input.studentName), department: dash(input.studentDepartment) },
        { label: "Instructor", name: dash(input.instructorName), department: dash(input.instructorDepartment) },
    ];
}
