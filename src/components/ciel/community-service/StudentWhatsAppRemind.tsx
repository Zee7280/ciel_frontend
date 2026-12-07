"use client";

import { openWhatsApp } from "@/utils/reminderLinks";
import { studentReminderText, type ReminderRow, type ReminderSender } from "@/utils/projectFilters";

/**
 * WhatsApp reminder to a student who has not finished their report, with where the report stands.
 * CIEL PK admin rows carry the student's number, so WhatsApp opens straight into their chat; faculty
 * and university never receive the number, so WhatsApp opens with the message ready to pick the chat.
 */
export default function StudentWhatsAppRemind({
    row,
    from,
    className = "",
}: {
    row: ReminderRow & { student_whatsapp?: string | null };
    /** Who the reminder is from: a dashboard label ("CIEL PK", "your faculty supervisor", "your university") or a sender. */
    from: string | ReminderSender;
    className?: string;
}) {
    const digits = String(row.student_whatsapp || "").replace(/\D/g, "");
    const direct = digits.length >= 10;
    return (
        <button
            type="button"
            onClick={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openWhatsApp(studentReminderText(row, from), direct ? digits : "");
            }}
            title={
                direct
                    ? "Opens WhatsApp in the student's chat with the reminder ready to send"
                    : "Opens WhatsApp with the reminder ready; choose the student's chat"
            }
            className={
                "inline-flex items-center gap-1.5 rounded-[10px] bg-[#e8f8ee] px-3 py-1.5 text-[11.5px] font-black text-[#1f7a46] hover:bg-[#d6f2e1] " +
                className
            }
            data-ciel-whatsapp-remind={direct ? "direct" : "pick"}
        >
            💬 {direct ? "WhatsApp student" : "WhatsApp reminder"}
        </button>
    );
}
