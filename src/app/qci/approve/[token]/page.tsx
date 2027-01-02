import QciV6ApproveLink from "@/components/ciel/community-service/quick-work/qci-v6/faculty/QciV6ApproveLink";

/** Public: the faculty member approves a QCI Open Event (v6) before the event, or reviews its record afterwards, from the email link (no sign-in). */
export default async function QciApprovePage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <QciV6ApproveLink token={String(token || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 48)} />;
}

export const metadata = { title: "Approve an event · CIEL PK", robots: { index: false, follow: false } };
