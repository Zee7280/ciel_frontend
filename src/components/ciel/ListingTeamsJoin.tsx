"use client";

import { useEffect, useState } from "react";
import { Loader2, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/app/dashboard/student/report/components/ui/button";
import { Label } from "@/app/dashboard/student/report/components/ui/label";
import { fetchListingTeams, requestToJoinTeam, type ListingTeams } from "@/utils/listingTeams";

/**
 * "Teams already on this opportunity" + "Ask the lead to add me". Used inside the Apply dialog and
 * on a listing nobody applies to (a private team), where it is the only way to reach the lead.
 * Asking only notifies the lead; the lead still adds the student in Section 1 with an email code.
 */
export default function ListingTeamsJoin({
    opportunityId,
    active = true,
    noSeatsLeft = false,
    intro = "Is your group already here? Pick it and ask the lead to add you. You do not need to apply.",
    fullHint = "Pick another team or apply below.",
}: {
    opportunityId: string | null;
    /** Load the teams only while shown (the dialog is open / the page has the listing). */
    active?: boolean;
    /** The listing has no free seat, so no lead can add anyone right now. */
    noSeatsLeft?: boolean;
    intro?: string;
    /** Said after "This team is full, so the lead cannot add anyone else." */
    fullHint?: string;
}) {
    const [listingTeams, setListingTeams] = useState<ListingTeams | null>(null);
    const [selectedTeamKey, setSelectedTeamKey] = useState("");
    const [joinRequests, setJoinRequests] = useState<Record<string, "sending" | "sent">>({});

    useEffect(() => {
        // A late answer for a listing that is no longer open must not land here.
        let current = true;
        if (active && opportunityId) {
            void fetchListingTeams(opportunityId).then((teams) => {
                if (!current) return;
                setListingTeams(teams);
                // Teams this student already asked today show "request sent" again.
                const asked: Record<string, "sent"> = {};
                for (const team of teams.teams) if (team.requested) asked[team.team_key] = "sent";
                setJoinRequests(asked);
            });
        } else {
            setListingTeams(null);
            setJoinRequests({});
        }
        setSelectedTeamKey("");
        return () => {
            current = false;
        };
    }, [active, opportunityId]);

    if (!listingTeams || listingTeams.teams.length === 0) return null;

    const selectedTeam = listingTeams.teams.find((t) => t.team_key === selectedTeamKey) ?? null;

    const askToJoin = async () => {
        if (!opportunityId || !selectedTeam || joinRequests[selectedTeam.team_key]) return;
        const key = selectedTeam.team_key;
        setJoinRequests((prev) => ({ ...prev, [key]: "sending" }));
        const result = await requestToJoinTeam(opportunityId, key);
        if (result.ok) {
            setJoinRequests((prev) => ({ ...prev, [key]: "sent" }));
            toast.success(
                result.alreadySent
                    ? `You already asked ${result.leadName} today. They will add you in Section 1 of their report.`
                    : `Request sent to ${result.leadName}. They will add you in Section 1 of their report.`,
            );
        } else {
            setJoinRequests((prev) => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
            toast.error(result.message);
        }
    };

    return (
        <div className="space-y-3 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5" data-testid="apply-existing-teams">
            <div className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 shrink-0 text-emerald-700" />
                <Label htmlFor="apply-existing-team-select" className="text-base font-bold text-slate-800">
                    Teams already on this opportunity
                </Label>
            </div>
            <p className="text-sm text-slate-600">{intro}</p>
            <select
                id="apply-existing-team-select"
                data-testid="apply-existing-team-select"
                value={selectedTeamKey}
                onChange={(e) => setSelectedTeamKey(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm text-slate-900 focus:border-emerald-600 focus:outline-none"
            >
                <option value="">Choose a team to join…</option>
                {listingTeams.teams.map((team) => (
                    <option key={team.team_key} value={team.team_key}>
                        {`${team.team_display_name} · Lead: ${team.lead_name} · ${team.member_count} ${team.member_count === 1 ? "member" : "members"}${team.is_full ? " · full" : ""}${joinRequests[team.team_key] === "sent" ? " · asked" : ""}`}
                    </option>
                ))}
            </select>
            {selectedTeam ? (
                <div className="space-y-3 rounded-xl border border-emerald-100 bg-white p-4" data-testid="apply-existing-team-detail">
                    <p className="break-words text-sm text-slate-700">
                        <span className="font-semibold">{selectedTeam.team_display_name}</span> is led by{" "}
                        <span className="font-semibold">{selectedTeam.lead_name}</span> and has {selectedTeam.member_count}{" "}
                        {selectedTeam.member_count === 1 ? "member" : "members"}.
                    </p>
                    {joinRequests[selectedTeam.team_key] === "sent" ? (
                        <p className="text-sm font-medium text-emerald-700" data-testid="apply-existing-team-sent">
                            Request sent. {selectedTeam.lead_name} will add you in Section 1 of their report. We then
                            email you a 6-digit code: give it to {selectedTeam.lead_name} within 10 minutes. You can
                            close this now.
                        </p>
                    ) : !listingTeams.can_request ? (
                        <p className="text-sm font-medium text-amber-700" data-testid="apply-existing-team-blocked">
                            {listingTeams.reason || "You cannot ask to join a team on this opportunity."}
                        </p>
                    ) : selectedTeam.is_full ? (
                        <p className="text-sm font-medium text-amber-700" data-testid="apply-existing-team-full">
                            This team is full, so the lead cannot add anyone else. {fullHint}
                        </p>
                    ) : noSeatsLeft ? (
                        <p className="text-sm font-medium text-amber-700">
                            All seats on this opportunity are taken, so the lead cannot add anyone right now.
                        </p>
                    ) : (
                        <>
                            <Button
                                type="button"
                                onClick={() => void askToJoin()}
                                disabled={joinRequests[selectedTeam.team_key] === "sending"}
                                data-testid="apply-existing-team-ask"
                                className="h-auto min-h-10 max-w-full whitespace-normal break-words bg-emerald-700 py-2 text-left text-white hover:bg-emerald-800"
                            >
                                {joinRequests[selectedTeam.team_key] === "sending" ? (
                                    <Loader2 className="mr-2 h-4 w-4 shrink-0 animate-spin" />
                                ) : null}
                                <span className="min-w-0">Ask {selectedTeam.lead_name} to add me</span>
                            </Button>
                            <p className="text-xs text-slate-500">
                                Your name, email and university go to the team lead. When they add you in Section 1
                                of their report, we email you a 6-digit code: give it to the lead within 10 minutes.
                            </p>
                        </>
                    )}
                </div>
            ) : null}
        </div>
    );
}
