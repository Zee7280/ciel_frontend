import { authenticatedFetch } from "@/utils/api";

/** One team already on a listing, as the apply dialog shows it (the API sends no emails). */
export type ListingTeam = {
    team_key: string;
    team_display_name: string;
    lead_name: string;
    member_count: number;
    is_full: boolean;
    /** The student already asked this team's lead today. */
    requested?: boolean;
};

export type ListingTeams = {
    teams: ListingTeam[];
    can_request: boolean;
    reason: string | null;
};

const EMPTY: ListingTeams = { teams: [], can_request: false, reason: null };

/** Teams on this listing; an empty list when the call fails (the dialog then works as before). */
export async function fetchListingTeams(opportunityId: string): Promise<ListingTeams> {
    const res = await authenticatedFetch(
        `/api/v1/student/opportunities/${encodeURIComponent(opportunityId)}/teams`,
    ).catch(() => null);
    if (!res?.ok) return EMPTY;
    const body = await res.json().catch(() => null);
    const data = body?.data ?? body;
    if (!data || !Array.isArray(data.teams)) return EMPTY;
    return {
        teams: data.teams as ListingTeam[],
        can_request: data.can_request === true,
        reason: typeof data.reason === "string" ? data.reason : null,
    };
}

export type JoinRequestResult =
    | { ok: true; alreadySent: boolean; leadName: string }
    | { ok: false; message: string };

/** "Ask the lead to add me": the lead gets an in-app notice and an email. */
export async function requestToJoinTeam(opportunityId: string, teamKey: string): Promise<JoinRequestResult> {
    const res = await authenticatedFetch(
        `/api/v1/student/opportunities/${encodeURIComponent(opportunityId)}/teams/${encodeURIComponent(teamKey)}/join-request`,
        { method: "POST" },
    ).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (!res?.ok) {
        const raw = body?.message;
        const message = Array.isArray(raw) ? raw.join(" ") : typeof raw === "string" ? raw : "";
        return { ok: false, message: message || "Could not send the request. Please try again." };
    }
    const data = body?.data ?? {};
    return { ok: true, alreadySent: data.already_sent === true, leadName: String(data.lead_name || "the team lead") };
}
