import { redirect } from "next/navigation";

/** Short join link shared by the lead (and encoded in the QR): opens the event in the student dashboard. */
export default async function QciJoinRedirect({ params }: { params: Promise<{ code: string }> }) {
    const { code } = await params;
    const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    redirect(`/dashboard/student/paths/community-service/quick-work?join=${encodeURIComponent(clean)}`);
}
