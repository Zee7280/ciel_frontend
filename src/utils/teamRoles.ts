/**
 * Team roles: every group has exactly ONE Team Lead — the student who applied for (or created)
 * the project — and everyone else joins as a Teammate. The lead owns the team report, logs
 * teammates' hours and is the one the backend treats as lead, so the role is never picked for
 * another person here; the drop-downs only make it visible.
 * Pure and import-free, so node:test can load it.
 */

export type TeamRole = "lead" | "teammate";

export const TEAM_ROLE_LABEL: Record<TeamRole, string> = { lead: "Team Lead", teammate: "Teammate" };

export type TeamRoleOption = { value: TeamRole; label: string; disabled: boolean };

/** The choices offered for a person being added: Teammate only — the group already has its lead. */
export function teammateRoleOptions(leadName: string): TeamRoleOption[] {
    const lead = leadName.trim();
    return [
        { value: "teammate", label: TEAM_ROLE_LABEL.teammate, disabled: false },
        {
            value: "lead",
            label: lead ? `Team Lead (already: ${lead})` : "Team Lead (this group already has one)",
            disabled: true,
        },
    ];
}

/** The lead's own row: fixed. */
export function leadRoleOptions(): TeamRoleOption[] {
    return [{ value: "lead", label: `${TEAM_ROLE_LABEL.lead} (you)`, disabled: false }];
}

export function teamRoleHint(leadName: string): string {
    const lead = leadName.trim();
    return `Each group has one Team Lead${lead ? `: ${lead}` : ""}. Everyone you add joins as a Teammate.`;
}

const key = (v: unknown) => String(v ?? "").trim().toLowerCase();

export function isSameEmail(a: unknown, b: unknown): boolean {
    const x = key(a);
    return Boolean(x) && x === key(b);
}

/** Same wording as the backend (EngagementService.ownEmailAsTeammateMessage). */
export function ownEmailAsTeammateMessage(email: string): string {
    return `${key(email)} is the email of the account you are signed in with, so it cannot be added as a teammate. As the team lead, add each teammate with their own email address. If this email belongs to a teammate, sign out and sign in with your own account.`;
}
