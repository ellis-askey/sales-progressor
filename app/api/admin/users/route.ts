// app/api/admin/users/route.ts
// PATCH: update user clientType and legacyFee (admin only)

import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAccessScope } from "@/lib/security/access-scope";

export async function PATCH(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user || session.user.role !== "admin") {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  // This is an internal, cross-agency admin tool. Internal staff have
  // agencyId = null, so the old `agencyId: session.user.agencyId` guard matched
  // null and could never find the agency users it is meant to manage (Law 7).
  // Resolve the caller's access scope: admin ("all") / superadmin ("platform")
  // manage users across every agency. Anything narrower must not reach this
  // admin-only route — fail closed.
  const scope = getAccessScope(session);
  if (scope.kind !== "all" && scope.kind !== "platform") {
    return NextResponse.json({ error: "Admin only" }, { status: 403 });
  }

  const { userId, clientType, legacyFee } = await req.json();

  const user = await prisma.user.findFirst({
    where: { id: userId },
    select: { id: true },
  });
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });

  await prisma.user.update({
    where: { id: userId },
    data: {
      clientType,
      legacyFee: clientType === "legacy" ? Math.round(parseFloat(legacyFee) * 100) : null,
    },
  });

  console.log(`[AUDIT] user_updated userId=${userId} fieldsChanged=clientType,legacyFee updatedByUserId=${session.user.id} agencyId=${session.user.agencyId}`);
  return NextResponse.json({ success: true });
}
