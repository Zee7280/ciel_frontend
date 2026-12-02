import QciHostConfirm from "@/components/ciel/community-service/quick-work/open-event/QciHostConfirm";

/** Public: the named host organisation confirms an open event took place (link + one-time code, no account). */
export default async function QciHostPage({ params }: { params: Promise<{ token: string }> }) {
    const { token } = await params;
    return <QciHostConfirm token={String(token || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 48)} />;
}
