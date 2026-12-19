"use client";

import React, { useEffect, useRef, useState } from "react";
import { Users, UserPlus, CheckCircle2, Shield, Trash2, Info } from "lucide-react";
import IdentityVerification, { Participant, participantSeatIsUnlinked } from "../../engagement/components/IdentityVerification";
import clsx from "clsx";
import { authenticatedFetch } from "@/utils/api";
import TeamRoleSelect from "@/components/ciel/TeamRoleSelect";
import { isSameEmail } from "@/utils/teamRoles";

export default function TeamVerification({
    projectId,
    members,
    onUpdateMembers,
    lockAddMembers = false,
    canRemoveMember,
    teamId = "",
    primaryFacultyEmail = "",
    secondaryFacultyEmail = "",
    teamLeadEmail = "",
    teamLeadName = "",
    currentUserEmail = "",
    maxMembers,
    fullListingMessage = "",
    allowedUniversities,
    prefillEmail = "",
}: {
    projectId: string;
    members: any[];
    onUpdateMembers: (newMembers: any[]) => void;
    lockAddMembers?: boolean;
    canRemoveMember?: (member: any, index: number) => boolean;
    teamId?: string;
    primaryFacultyEmail?: string;
    secondaryFacultyEmail?: string;
    teamLeadEmail?: string;
    /** The group's one Team Lead, shown first and named on the role drop-down. */
    teamLeadName?: string;
    /** The signed-in student: their own email is never usable on a teammate row. */
    currentUserEmail?: string;
    /** Max members besides the lead (opportunity seats − 1). Undefined = no cap known. */
    maxMembers?: number;
    /** Set when the cap comes from the listing having no free seats left (other teams took them). */
    fullListingMessage?: string;
    /** Opportunity university scope — forwarded to each member's IdentityVerification. */
    allowedUniversities?: string[];
    /** Open "Add team member" once with this email filled in (a student asked to join). */
    prefillEmail?: string;
}) {
    const [expandedIndex, setExpandedIndex] = useState<number | null>(null);
    // A teammate being added lives here until their OTP is confirmed. Only then do they join
    // `members` — so closing the panel halfway never leaves a "Pending" ghost seat in the draft
    // (which used to flip the report to "team" with nobody actually verified).
    const [draftOpen, setDraftOpen] = useState(false);

    /**
     * The backend refuses a new teammate seat without a CIEL account, so this fires only for an
     * older seat that was saved by email alone. Say so right here — a green chip the teammate
     * cannot see from their side is exactly the confusion this guards against.
     */
    const warnIfUnlinked = (participant: Participant) => {
        if (!participantSeatIsUnlinked(participant)) return;
        alert(
            `${participant.fullName || participant.email || "This teammate"} is verified, but this seat is not linked to a CIEL account, so it will not appear in their dashboard. Remove them and add them again with the email they registered on CIEL with.`,
        );
    };

    const handleMemberSuccess = (index: number, participant: Participant) => {
        const newMembers = [...members];
        // Re-verifying a teammate who is "Not on team" retries joining them to the team (Section 1
        // sends them to team formation again), so the old reason goes; a new failure puts it back.
        const { team_join_error: _oldJoinError, ...previous } = newMembers[index] ?? {};
        void _oldJoinError;
        newMembers[index] = {
            ...previous,
            ...participant,
            // Roster rows use the report's field names alongside the Participant shape.
            name: participant.fullName || newMembers[index]?.name,
            university: participant.universityName || newMembers[index]?.university,
            program: participant.academicProgram || newMembers[index]?.program,
            verified: true,
        };
        onUpdateMembers(newMembers);
        setExpandedIndex(null);
        warnIfUnlinked(participant);
    };

    const handleDraftSuccess = (participant: Participant) => {
        warnIfUnlinked(participant);
        onUpdateMembers([
            ...members,
            {
                ...participant,
                // Roster rows use the report's field names alongside the Participant shape.
                name: participant.fullName,
                university: participant.universityName,
                program: participant.academicProgram,
                semester: participant.semester ?? "",
                role: "Member",
                verified: true,
            },
        ]);
        setDraftOpen(false);
    };

    const removeMember = async (index: number) => {
        const member = members[index];
        if (canRemoveMember && !canRemoveMember(member, index)) {
            alert("You are not allowed to remove this team member.");
            return;
        }

        const name = member.fullName || member.name || member.email || "this teammate";
        if (!window.confirm(`Remove ${name} from this team? Their seat on this project is deleted.`)) return;

        const participantId = member.id || member.participantId;

        if (participantId) {
            try {
                const res = await authenticatedFetch(`/api/v1/engagement/${encodeURIComponent(participantId)}`, {
                    method: 'DELETE',
                });
                
                if (!res || !res.ok) {
                    const err = await res?.json().catch(() => ({}));
                    alert(err.message || "Failed to remove member record from backend.");
                    return;
                }
            } catch (error) {
                console.error("Error removing member:", error);
                alert("An error occurred while removing the team member.");
                return;
            }
        }

        const newMembers = [...members];
        newMembers.splice(index, 1);
        onUpdateMembers(newMembers);
    };

    const atCapacity = typeof maxMembers === "number" && members.length >= maxMembers;

    const capacityMessage =
        fullListingMessage ||
        `Team is full — ${(maxMembers ?? 0) + 1} seats = team lead + ${maxMembers} member${maxMembers === 1 ? "" : "s"}.`;

    const handleAddMember = () => {
        if (atCapacity) {
            alert(capacityMessage);
            return;
        }
        setExpandedIndex(null);
        setDraftEmail("");
        setDraftOpen(true);
    };

    // A join request opened this page: start the new-teammate form with the requester's email, once,
    // when the team can still take them and they are not on it already.
    const [draftEmail, setDraftEmail] = useState("");
    const prefillDoneRef = useRef(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const prefill = prefillEmail.trim().toLowerCase();
    const prefillOnceKey = `ciel_join_prefill:${projectId}:${prefill}`;
    const prefillAlreadyOnTeam =
        Boolean(prefill) &&
        (isSameEmail(prefill, teamLeadEmail) ||
            isSameEmail(prefill, currentUserEmail) ||
            members.some((member) => isSameEmail(String(member?.email || ""), prefill)));
    useEffect(() => {
        if (prefillDoneRef.current || !prefill || lockAddMembers || atCapacity || prefillAlreadyOnTeam) return;
        // Once the lead added or cancelled this teammate, coming back to Section 1 does not reopen it.
        try {
            if (sessionStorage.getItem(prefillOnceKey)) return;
        } catch {
            // Storage unavailable: prefill anyway.
        }
        prefillDoneRef.current = true;
        setExpandedIndex(null);
        setDraftEmail(prefill);
        setDraftOpen(true);
        window.setTimeout(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
    }, [prefill, lockAddMembers, atCapacity, prefillAlreadyOnTeam, prefillOnceKey]);
    const finishPrefill = () => {
        if (!draftEmail) return;
        try {
            sessionStorage.setItem(prefillOnceKey, "1");
        } catch {
            // ignore
        }
    };

    const expandedMember = expandedIndex != null ? members[expandedIndex] : null;
    const reservedEmails = [
        teamLeadEmail,
        currentUserEmail,
        ...members
            .map((member, idx) => (idx === expandedIndex ? "" : String(member?.email || "")))
            .filter(Boolean),
    ];
    const panelMember = draftOpen ? (draftEmail ? { email: draftEmail } : {}) : expandedMember;
    // A new teammate, or someone else's row: the signed-in student's own email is refused there.
    const ownEmailForPanel =
        !draftOpen && isSameEmail(expandedMember?.email, currentUserEmail) ? "" : currentUserEmail;
    const leadLabel = teamLeadName.trim() || teamLeadEmail.trim();

    return (
        <div className="space-y-2">
            <p className="cer-sub !mb-1">
                Add registered CIEL users — send OTP to their email before they appear as verified.
            </p>

            <div className="cer-note">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                    Only registered CIEL users can be added. Each member verifies by <b>OTP to their email</b> — that
                    links this opportunity to their dashboard.
                </p>
            </div>

            {/* Member chips */}
            {members.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                    {leadLabel ? (
                        <span
                            className="inline-flex items-center gap-2 rounded-full border border-[#0d2b33]/20 bg-[#eef6f8] py-1.5 pl-1.5 pr-3.5 text-sm font-semibold text-[var(--ink)]"
                            title="Each group has one Team Lead. Everyone else is a Teammate."
                            data-testid="team-lead-chip"
                        >
                            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0d2b33] text-[11px] font-bold text-white">
                                {leadLabel.charAt(0).toUpperCase()}
                            </span>
                            {leadLabel}
                            <span className="shrink-0 rounded-full bg-[#0d2b33] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                                Team Lead
                            </span>
                        </span>
                    ) : null}
                    {members.map((member, idx) => {
                        const mayRemove = canRemoveMember ? canRemoveMember(member, idx) : !lockAddMembers;
                        const isOpen = expandedIndex === idx;
                        const displayName = member.fullName || member.name || `Team Member ${idx + 1}`;
                        // Roster rows carry the seat's account id; a verified seat without one is invisible to that teammate.
                        const unlinked = Boolean(member.verified) && participantSeatIsUnlinked(member);
                        // Verified, but forming the team failed: they are not on the team.
                        const teamJoinError = typeof member.team_join_error === "string" ? member.team_join_error : "";
                        return (
                            <div key={idx} className="inline-flex items-center gap-1">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setDraftOpen(false);
                                        setExpandedIndex(isOpen ? null : idx);
                                    }}
                                    title={
                                        teamJoinError
                                            ? `${displayName}: not on your team yet — ${teamJoinError}`
                                            : unlinked
                                            ? `${displayName}: not linked to a CIEL account — they will not see this project. Remove and re-add with their registered email.`
                                            : `Teammate · ${member.university || "Pending university"}${member.email ? ` · ${member.email}` : ""}`
                                    }
                                    className={clsx(
                                        "inline-flex items-center gap-2 rounded-full border bg-white py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition-colors",
                                        member.verified ? "border-[var(--teal)]/40" : "border-[var(--line)]",
                                        isOpen && "border-[var(--teal)] ring-2 ring-[var(--teal-soft)]",
                                    )}
                                >
                                    <span
                                        className={clsx(
                                            "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold text-white",
                                            member.verified
                                                ? "bg-gradient-to-br from-[#0e7d74] to-[#2dd4bf]"
                                                : "bg-[var(--muted)]",
                                        )}
                                    >
                                        {displayName.charAt(0).toUpperCase()}
                                    </span>
                                    <span className="text-[var(--ink)]">{displayName}</span>
                                    {teamJoinError ? (
                                        <span
                                            className="shrink-0 rounded-full bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-rose-800"
                                            data-testid="teammate-not-on-team"
                                        >
                                            Not on team
                                        </span>
                                    ) : unlinked ? (
                                        <span
                                            className="shrink-0 rounded-full bg-amber-100 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-amber-800"
                                            data-testid="teammate-unlinked"
                                        >
                                            Not linked
                                        </span>
                                    ) : member.verified ? (
                                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--teal)]" />
                                    ) : (
                                        <span className="shrink-0 text-[10px] font-bold uppercase tracking-wide text-[var(--gold)]">
                                            Pending
                                        </span>
                                    )}
                                </button>
                                {mayRemove ? (
                                    <button
                                        type="button"
                                        onClick={() => removeMember(idx)}
                                        aria-label={`Remove ${displayName}`}
                                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[var(--muted)] transition-colors hover:bg-rose-50 hover:text-[var(--red)]"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                ) : null}
                            </div>
                        );
                    })}
                </div>
            )}

            {members.length === 0 ? (
                <div className="cer-hint !mb-0 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    No teammates yet — this report stays individual until you add members.
                </div>
            ) : members.some((m) => typeof m?.team_join_error === "string" && m.team_join_error) ? (
                <div className="cer-hint !mb-0 flex items-start gap-1.5 text-rose-800" data-testid="teammate-not-on-team-hint" role="alert">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                        {members
                            .filter((m) => typeof m?.team_join_error === "string" && m.team_join_error)
                            .map((m) => `${m.fullName || m.name || m.email}: ${m.team_join_error}`)
                            .join(" ")}{" "}
                        They are not on your team yet. Once the reason is sorted, open their name and verify them again to retry, or remove them, or contact CIEL PK.
                    </span>
                </div>
            ) : members.some((m) => m?.verified && participantSeatIsUnlinked(m)) ? (
                <div className="cer-hint !mb-0 flex items-start gap-1.5 text-amber-800" data-testid="teammate-unlinked-hint" role="alert">
                    <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>
                        {members
                            .filter((m) => m?.verified && participantSeatIsUnlinked(m))
                            .map((m) => m.fullName || m.name || m.email)
                            .join(", ")}{" "}
                        — verified, but not linked to a CIEL account, so this project will not appear in their dashboard. Remove and add them again with the email they registered on CIEL with.
                    </span>
                </div>
            ) : members.some((m) => m?.verified) ? (
                <div className="cer-hint !mb-0 flex items-center gap-1.5" data-testid="teammate-visibility-hint">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--teal)]" />
                    Verified teammates see this project under My Reports in their own CIEL account (they may need to refresh an open dashboard).
                </div>
            ) : null}

            {!lockAddMembers && !atCapacity && !draftOpen ? (
                <button
                    type="button"
                    onClick={handleAddMember}
                    className="cer-addbig mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-[#e6f6f4] px-4 py-3 text-[13px] font-semibold text-[#0e7d74] hover:bg-[#cfe9e6] transition-colors"
                >
                    <UserPlus className="h-4 w-4" />
                    Add team member — individual + academic configuration
                </button>
            ) : null}
            {!lockAddMembers && atCapacity ? (
                <div className="cer-hint !mb-0 flex items-center gap-1.5">
                    <Users className="h-3.5 w-3.5 shrink-0" />
                    <span data-testid="team-capacity-message">{capacityMessage}</span>
                </div>
            ) : null}

            {/* Expanded configure panel (existing member) or the new-teammate draft */}
            {prefill && prefillAlreadyOnTeam ? (
                <div className="cer-hint !mb-0 mt-3 flex items-center gap-1.5" data-testid="join-request-already-on-team">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--teal)]" />
                    {prefill} is already on your team.
                </div>
            ) : null}
            {panelMember ? (
                <div ref={panelRef} className="space-y-3 rounded-[13px] border-[1.5px] border-dashed border-[#cbe7e3] bg-[#fbfefd] p-3.5 sm:p-4">
                    <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                            <Shield className="h-3.5 w-3.5 shrink-0 text-[var(--teal)]" />
                            {draftOpen
                                ? "New teammate: enter their registered details, then send and confirm the email OTP. They join the team only once verified."
                                : "Enter registered details, then send and confirm the email OTP."}
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (draftOpen) finishPrefill();
                                setExpandedIndex(null);
                                setDraftOpen(false);
                            }}
                            className="shrink-0 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)]"
                        >
                            {draftOpen ? "Cancel" : "Close"}
                        </button>
                    </div>
                    <TeamRoleSelect
                        isLead={false}
                        leadName={leadLabel}
                        testId="report-team-role"
                        className="max-w-sm"
                    />
                    <IdentityVerification
                        key={draftOpen ? "draft" : `member-${expandedIndex}`}
                        projectId={projectId}
                        initialData={panelMember}
                        participationMode="team"
                        isTeamLead={false}
                        teamId={teamId}
                        primaryFacultyEmail={primaryFacultyEmail}
                        secondaryFacultyEmail={secondaryFacultyEmail}
                        reservedEmails={reservedEmails}
                        // The roster duplicate check is for a NEW teammate; an existing (Pending) member
                        // re-sending their own code is already on the roster by definition.
                        enforceUniqueOnProject={draftOpen}
                        ownEmail={ownEmailForPanel}
                        prefillFromProfile={false}
                        showSemester
                        allowedUniversities={allowedUniversities}
                        onSuccess={(p) => {
                            if (draftOpen) {
                                finishPrefill();
                                handleDraftSuccess(p);
                            } else {
                                handleMemberSuccess(expandedIndex as number, p);
                            }
                        }}
                    />
                </div>
            ) : null}
        </div>
    );
}
