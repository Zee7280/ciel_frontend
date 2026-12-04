import { NextRequest } from "next/server";
import { proxyToNest } from "@/lib/bff-nest-proxy";

type RouteCtx = { params: Promise<{ id: string }> };

/**
 * POST /api/v1/admin/opportunities/:id/approve-for-partner  body: { note }
 * The partner confirmed off-platform but never clicked their link: CIEL PK approves the partner
 * step for them. The opportunity then waits for CIEL final approval as usual.
 */
export async function POST(req: NextRequest, ctx: RouteCtx) {
    const { id } = await ctx.params;
    const oppId = String(id || "").trim();
    if (!oppId) {
        return Response.json(
            { success: false, message: "Opportunity ID is required" },
            { status: 400 },
        );
    }
    return proxyToNest(req, `admin/opportunities/${encodeURIComponent(oppId)}/approve-for-partner`);
}
