"use client";

import FacultyImpactWall from "@/components/ciel/community-service/FacultyImpactWall";
import { CourseworkCrumb, HubBackButton } from "@/components/ciel/coursework/CourseworkHubChrome";

/** Faculty · My Impact Wall: the university wall's design over every pathway the faculty member supervises (see FacultyImpactWall). */
export default function FacultyImpactWallPage() {
    return (
        <div className="mx-auto max-w-[1240px]">
            <CourseworkCrumb role="Faculty" pathLabel="My Impact Wall" />
            <HubBackButton href="/dashboard/faculty/community-service" label="← Back to Community Service" />
            <FacultyImpactWall />
        </div>
    );
}
