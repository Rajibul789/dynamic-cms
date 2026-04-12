import { NextRequest, NextResponse } from "next/server";
import { verifyAccessToken } from "@/lib/auth/jwt";
import type { AdminUser, ApiResponse } from "@/types";

type MeResponseData = {
  user: AdminUser;
  sessionExpiresAt: number;
};

export async function GET(request: NextRequest): Promise<NextResponse> {
  const sessionToken = request.cookies.get("__session")?.value;

  if (!sessionToken) {
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "No active session.", code: "AUTH_ERROR" },
      { status: 401 }
    );
  }

  const payload = await verifyAccessToken(sessionToken);

  if (!payload) {
    return NextResponse.json<ApiResponse<never>>(
      { ok: false, error: "Session token is invalid or expired.", code: "AUTH_ERROR" },
      { status: 401 }
    );
  }

  const sessionExpiresAt = payload.exp * 1000;

  // Fetch fresh user data from the DB to include lastLogin + createdAt.
  const mode = process.env.NEXT_PUBLIC_BACKEND_MODE;

  if (mode === "server") {
    const { prisma } = await import("@/lib/prisma/client");
    const admin = await prisma.admin.findUnique({
      where: { id: payload.sub },
      select: { id: true, email: true, name: true, role: true, createdAt: true, lastLogin: true },
    });

    if (!admin) {
      return NextResponse.json<ApiResponse<never>>(
        { ok: false, error: "Admin account not found.", code: "AUTH_ERROR" },
        { status: 401 }
      );
    }

    const adminUser: AdminUser = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role as AdminUser["role"],
      createdAt: admin.createdAt.toISOString(),
      lastLogin: admin.lastLogin?.toISOString() ?? null,
    };

    return NextResponse.json<ApiResponse<MeResponseData>>({
      ok: true,
      data: { user: adminUser, sessionExpiresAt },
    });
  }

  // Firebase mode: fetch from Firestore using Admin SDK
  if (mode === "firebase") {
    const { getAdminFirestore, COLLECTIONS } = await import("@/lib/firebase/config");
    const db = await getAdminFirestore();
    const doc = await db.collection(COLLECTIONS.ADMINS).doc(payload.sub).get();

    if (!doc.exists) {
      return NextResponse.json<ApiResponse<never>>(
        { ok: false, error: "Admin account not found.", code: "AUTH_ERROR" },
        { status: 401 }
      );
    }

    const data = doc.data()!;
    const adminUser: AdminUser = {
      id: doc.id,
      email: data["email"] as string,
      name: data["name"] as string,
      role: data["role"] as AdminUser["role"],
      createdAt: data["createdAt"] as string,
      lastLogin: (data["lastLogin"] as string | undefined) ?? null,
    };

    return NextResponse.json<ApiResponse<MeResponseData>>({
      ok: true,
      data: { user: adminUser, sessionExpiresAt },
    });
  }

  // Unknown mode — return from JWT only (degraded)
  const adminUser: AdminUser = {
    id: payload.sub,
    email: payload.email,
    name: payload.name,
    role: payload.role,
    createdAt: new Date(payload.iat * 1000).toISOString(),
    lastLogin: null,
  };

  return NextResponse.json<ApiResponse<MeResponseData>>({
    ok: true,
    data: { user: adminUser, sessionExpiresAt },
  });
}
