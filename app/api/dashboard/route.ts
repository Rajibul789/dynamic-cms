import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireServerMode, ok } from "@/lib/api-helpers";
import type { AuditLog, DashboardStats } from "@/types";

export async function GET(request: NextRequest): Promise<NextResponse> {
  const modeErr = requireServerMode();
  if (modeErr) return modeErr;

  const { error } = await requireAuth(request);
  if (error) return error;

  const { prisma } = await import("@/lib/prisma/client");

  const [totalPages, publishedPages, mediaCount, recentLogs] =
    await Promise.all([
      prisma.page.count({ where: { deletedAt: null } }),
      prisma.page.count({ where: { deletedAt: null, isPublished: true } }),
      prisma.media.count({ where: { deletedAt: null } }),
      prisma.auditLog.findMany({
        orderBy: { timestamp: "desc" },
        take: 5,
      }),
    ]);

  const recentActivity: AuditLog[] = recentLogs.map((l) => ({
    id: l.id,
    adminId: l.adminId,
    action: l.action as AuditLog["action"],
    collection: l.collection,
    documentId: l.documentId,
    before: (l.beforeJson as Record<string, unknown>) ?? null,
    after: (l.afterJson as Record<string, unknown>) ?? null,
    timestamp: l.timestamp.toISOString(),
  }));

  const stats: DashboardStats = {
    totalPages,
    publishedPages,
    mediaCount,
    recentActivity,
  };

  return ok(stats);
}
