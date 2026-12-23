"use client";

import type { CommunityAwardCard } from "@/utils/communityAwardModel";
import { OrgImpactWall } from "@/components/ciel/community-service/UniversityImpactWall";

/**
 * NGO / Nonprofit (and HEC / Government) · Community Service · My Impact Wall: the same wall as the
 * university's, over the records linked to the organization — published SCI packages on its projects,
 * approved QCI activities that name it as host or partner, and the resources those reports deployed
 * (its own, the student teams' and outside contributors'), grouped by the students' university.
 */
export default function NgoImpactWall(props: { orgName: string; cards: CommunityAwardCard[]; cardsLoading: boolean }) {
    return <OrgImpactWall viewer="ngo" {...props} />;
}
