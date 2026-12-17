"use client";

import React from "react";
import type { ApplicationTeamMember } from "@/utils/opportunityApplicationsAdmin";

/**
 * A teammate's CIEL profile on a join application (what eligibility is checked against), and why
 * they are outside the listing when they are. Shared by the faculty and admin join queues.
 */
export default function ApplicationTeammateProfile({ member }: { member: ApplicationTeamMember }) {
    const profile = [member.university, member.department, member.program].filter(Boolean).join(" · ");
    return (
        <>
            {member.hasAccount === false ? (
                <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800" data-testid="teammate-no-account">
                    No CIEL account yet
                </span>
            ) : profile ? (
                <span className="block text-xs text-slate-500" data-testid="teammate-profile">
                    {profile}
                </span>
            ) : null}
            {member.scopeProblem ? (
                <span className="mt-0.5 block text-xs font-medium text-red-700" data-testid="teammate-scope-problem">
                    Outside this listing: {member.scopeProblem}
                </span>
            ) : null}
        </>
    );
}
