import QciV6OrgPage from "@/components/ciel/community-service/quick-work/qci-v6/org/QciV6OrgPage";

/** Public: a host or partner organisation confirms its part in a QCI Open Event (v6) and later gives the headcount (no sign-in). */
export default async function QciOrgPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <QciV6OrgPage token={String(token || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 48)} />;
}

export const metadata = { title: "Confirm your part in an event · CIEL PK", robots: { index: false, follow: false } };
