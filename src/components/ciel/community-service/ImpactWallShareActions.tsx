"use client";

import { useState } from "react";
import { toast } from "sonner";
import { openInNewTab, openWhatsApp, whatsappDigits } from "@/utils/reminderLinks";
import { awardCardSdgLine, type CommunityAwardCard } from "@/utils/communityAwardModel";
import {
    CIEL_PK_INSTAGRAM_URL,
    IMPACT_WALL_LINK_PLACEHOLDER,
    impactInstagramCaption,
    impactWallCongratsWhatsappText,
} from "@/utils/cielWhatsappTemplates";

type Props = {
    card: CommunityAwardCard;
    /** CIEL PK admin rows only: the report owner's (team lead's) number. Empty → WhatsApp contact picker. */
    studentWhatsapp?: string | null;
};

/**
 * CIEL PK admin · My Impact Wall card: once the project is posted on social media, WhatsApp the
 * team lead the congratulations message with the post link (pasted here), and an Instagram button
 * that copies a ready caption and opens CIEL PK's Instagram.
 */
export default function ImpactWallShareActions({ card, studentWhatsapp }: Props) {
    const [open, setOpen] = useState(false);
    const [link, setLink] = useState("");
    const digits = whatsappDigits(studentWhatsapp || "");

    const sendWhatsapp = () => {
        openWhatsApp(
            impactWallCongratsWhatsappText({
                studentName: card.student_name,
                projectTitle: card.project_title,
                institutionName: card.university && card.university !== "—" ? card.university : "",
                impactLink: link,
            }),
            digits,
        );
    };

    const shareInstagram = () => {
        const caption = impactInstagramCaption({
            projectTitle: card.project_title,
            studentName: card.student_name,
            institutionName: card.university && card.university !== "—" ? card.university : "",
            organizationName: card.organization_name,
            hours: card.hours,
            sdgLine: awardCardSdgLine(card),
            verifyUrl: card.impact_verify_url,
        });
        // Start the copy while this tab still has focus, and open the tab inside the click (popup blockers).
        const copied = navigator.clipboard?.writeText(caption) ?? Promise.reject(new Error("no clipboard"));
        openInNewTab(CIEL_PK_INSTAGRAM_URL);
        copied.then(
            () => toast.success("Instagram caption copied", { description: "Paste it into the CIEL PK Instagram post." }),
            () => toast.error("Could not copy the caption"),
        );
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="text-[10.5px] font-black text-[#1f7a46] hover:underline"
                title={digits ? `WhatsApp the team lead (+${digits})` : "No number on file: WhatsApp opens so you can pick the contact"}
            >
                WhatsApp team lead →
            </button>
            <button type="button" onClick={shareInstagram} className="text-[10.5px] font-black text-[#c13584] hover:underline">
                Instagram →
            </button>
            {open ? (
                <div className="flex basis-full flex-wrap items-center gap-2">
                    <input
                        type="url"
                        value={link}
                        onChange={(event) => setLink(event.target.value)}
                        placeholder={IMPACT_WALL_LINK_PLACEHOLDER}
                        aria-label="Project Impact Wall link"
                        className="min-w-0 flex-1 rounded-lg border border-[#dde5ea] bg-white px-2 py-1 text-[11px] text-[#16313d] outline-none focus:border-[#0e7d74]"
                    />
                    <button
                        type="button"
                        onClick={sendWhatsapp}
                        className="rounded-lg bg-[#1f7a46] px-2.5 py-1 text-[10.5px] font-black text-white hover:bg-[#17633a]"
                    >
                        Send
                    </button>
                </div>
            ) : null}
        </>
    );
}
