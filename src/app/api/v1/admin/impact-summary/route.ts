import { NextRequest } from "next/server";
import { proxyToNest } from "@/lib/bff-nest-proxy";

export const dynamic = "force-dynamic";

/** GET /api/v1/admin/impact-summary: live community-impact summary for CIEL PK admins. */
export async function GET(req: NextRequest) {
    return proxyToNest(req, "admin/impact-summary");
}
