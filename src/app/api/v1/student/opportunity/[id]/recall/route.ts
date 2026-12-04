import { NextRequest } from "next/server";
import { proxyToNest } from "@/lib/bff-nest-proxy";

type RouteCtx = { params: Promise<{ id: string }> };

/**
 * POST /api/v1/student/opportunity/:id/recall
 * "Recall & Edit": the student takes a submitted opportunity back from the reviewer holding it.
 * Review pauses and that reviewer's emailed link stops working; saving the edit resubmits it.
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
    return proxyToNest(req, `student/opportunity/${encodeURIComponent(oppId)}/recall`);
}
