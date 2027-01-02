import { flashcardPeopleRows, type FlashcardPeopleInput } from "@/utils/flashcardPeople";

/**
 * "Student · name · department" and "Instructor · name · department" on a report flashcard.
 * Used by every login's flashcards (student, faculty, university / NGO, partner, admin).
 */
export default function FlashcardPeople({
    className = "",
    tone = "light",
    ...people
}: FlashcardPeopleInput & { className?: string; tone?: "light" | "dark" }) {
    const rows = flashcardPeopleRows(people);
    const label = tone === "dark" ? "text-[#9fe2d7]" : "text-[#7a919a]";
    const name = tone === "dark" ? "text-white" : "text-[#16313d]";
    const dept = tone === "dark" ? "text-[#d7eeea]" : "text-[#5d737c]";
    return (
        <dl className={`grid gap-1 text-[11px] leading-snug ${className}`} data-flashcard-people>
            {rows.map((row) => (
                <div key={row.label} className="flex min-w-0 flex-wrap items-baseline gap-x-1.5">
                    <dt className={`shrink-0 text-[8.5px] font-black uppercase tracking-[0.1em] ${label}`}>{row.label}</dt>
                    <dd className="min-w-0 [overflow-wrap:anywhere]">
                        <span className={`font-semibold ${name}`}>{row.name}</span>
                        <span className={dept}> · {row.department}</span>
                    </dd>
                </div>
            ))}
        </dl>
    );
}
