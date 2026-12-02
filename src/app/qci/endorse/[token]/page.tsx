import QciEndorseLink from "@/components/ciel/community-service/quick-work/open-event/QciEndorseLink";

/** Public: the coordinating faculty member endorses, asks for changes on, or rejects an open event from the email link (no sign-in). */
export default async function QciEndorsePage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ do?: string | string[] }> }) {
    const { token } = await params;
    const sp = await searchParams;
    const want = Array.isArray(sp.do) ? sp.do[0] : sp.do;
    const mode = want === "reject" ? "reject" : want === "revise" ? "return" : "";
    return <QciEndorseLink token={String(token || "").toLowerCase().replace(/[^0-9a-f]/g, "").slice(0, 48)} initialMode={mode} />;
}

export const metadata = { title: "Endorse an open event · CIEL PK", robots: { index: false, follow: false } };
