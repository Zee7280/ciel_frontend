"use client";

import React from "react";
import { leadRoleOptions, teamRoleHint, teammateRoleOptions } from "@/utils/teamRoles";

/**
 * "Role in this group" drop-down. The lead's own row shows Team Lead (fixed); a person being added
 * is a Teammate, with Team Lead listed but disabled because the group already has its lead.
 */
export default function TeamRoleSelect({
    isLead,
    leadName = "",
    testId,
    className = "",
}: {
    isLead: boolean;
    leadName?: string;
    testId?: string;
    className?: string;
}) {
    const options = isLead ? leadRoleOptions() : teammateRoleOptions(leadName);
    return (
        <label className={`block text-xs font-semibold text-slate-600 ${className}`} data-testid={testId}>
            Role in this group
            <select
                value={isLead ? "lead" : "teammate"}
                // Only one value is selectable; the control is informative.
                onChange={() => undefined}
                disabled={isLead}
                aria-describedby={testId ? `${testId}-hint` : undefined}
                className="mt-1 block h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800 disabled:bg-slate-50 disabled:text-slate-600"
            >
                {options.map((o) => (
                    <option key={o.value} value={o.value} disabled={o.disabled}>
                        {o.label}
                    </option>
                ))}
            </select>
            {!isLead ? (
                <span id={testId ? `${testId}-hint` : undefined} className="mt-1 block text-[10px] font-normal text-slate-500">
                    {teamRoleHint(leadName)}
                </span>
            ) : null}
        </label>
    );
}
