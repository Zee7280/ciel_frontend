import { redirect } from "next/navigation";

/**
 * Link inside the live check-in QR (`/qci/check/<join code>?c=<live code>`): the phone's camera opens
 * it and the student's event page records the scan. The live code changes every 30 seconds.
 */
export default async function QciCheckRedirect({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ c?: string }> }) {
    const { code } = await params;
    const { c } = await searchParams;
    const clean = String(code || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12);
    const live = String(c || "").replace(/\D/g, "").slice(0, 6);
    redirect(`/dashboard/student/paths/community-service/quick-work?join=${encodeURIComponent(clean)}${live ? `&c=${live}` : ""}`);
}
