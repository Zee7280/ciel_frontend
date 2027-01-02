import QciV6MarshalDesk from "@/components/ciel/community-service/quick-work/qci-v6/student/QciV6MarshalDesk";

/** QCI v6 marshal desk (signed-in marshal or the lead): the changing QR, roster, manual marks, early leavers. */
export default async function QciDeskPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = await params;
    return (
        <QciV6MarshalDesk
            id={String(id || "")
                .toLowerCase()
                .replace(/[^0-9a-f-]/g, "")
                .slice(0, 36)}
        />
    );
}
