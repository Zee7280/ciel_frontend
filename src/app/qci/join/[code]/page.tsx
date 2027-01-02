import { redirect } from "next/navigation";
import QciV6JoinPage from "@/components/ciel/community-service/quick-work/qci-v6/student/QciV6JoinPage";

/**
 * Short join link shared by the lead (and encoded in the registration QR).
 * QCI v6 events open their public event page here (register, pass, check-in; no sign-in needed to view).
 * Older (V11) events keep opening in the student dashboard, as before.
 */
export default async function QciJoinRedirect({ params }: { params: Promise<{ code: string }> }) {
    const { code } = await params;
    const clean = String(code || "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "")
        .slice(0, 12);
    const v11 = `/dashboard/student/paths/community-service/quick-work?join=${encodeURIComponent(clean)}`;
    // v6 join codes use A-Z and 2-9 only (6 to 12 characters); anything else is a V11 code.
    if (!/^[A-Z2-9]{6,12}$/.test(clean)) redirect(v11);
    return <QciV6JoinPage code={clean} v11Href={v11} />;
}
