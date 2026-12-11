import { NextRequest } from "next/server";
import { proxyToNest } from "@/lib/bff-nest-proxy";

/**
 * Opportunity Control Centre list (admin approvals page): tabs, filters, sort, counts and
 * pagination are all worked out by Nest. A dedicated route, because `admin/opportunities/[id]`
 * would otherwise catch `control-centre` as an id (and it only handles DELETE).
 */
export async function GET(req: NextRequest) {
    return proxyToNest(req, "admin/opportunities/control-centre", { tryAlternatePaths: false });
}
