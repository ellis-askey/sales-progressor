import { saleSettings } from "@/lib/sale-intake/settings";
import { agencyOutsourcesToTsp } from "@/lib/agency/default-progressed-by";
import { outsourcedIntakeEnabled } from "@/lib/progression/flags";
import { NextResponse } from "next/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { getSession } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { getAccessScope, scopeTransactionWhere } from "@/lib/security/access-scope";
import { getClientAgenciesForBusiness, resolveBusinessMember } from "@/lib/services/progression-clients";
import { createDocumentUploadUrl, deleteFromStorage, getSignedUrl } from "@/lib/supabase-storage";
import { findPropertyAddresses } from "@/lib/services/property-intel";
import { attachment, IntakeError } from "@/lib/sale-intake/input";
import { ownsObject, savedResult, submitDraft } from "@/lib/sale-intake/create";

export const maxDuration = 120;
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const conflict = () =>
  reply({ error: "This draft changed elsewhere. Open the latest saved copy before continuing." }, 409);
const draftKey = z.string().regex(/^(?:[a-f0-9-]{36}|legacy-[a-z0-9]{15,40})$/);
const requestShape = z.object({
  op: z.enum(["list", "save", "discard", "create", "status", "upload", "addresses", "chain", "read"]),
  id: draftKey.optional(),
  agencyId: z.string().max(100).optional(),
  revision: z.number().int().nonnegative().default(0),
  payload: z.record(z.string(), z.unknown()).optional(),
  file: attachment.omit({ path: true }).optional(),
  path: z.string().max(360).optional(),
  q: z.string().max(120).optional(),
  reviewVersion: z.string().max(80).optional(),
  duplicateId: z.string().max(100).optional(),
});
const paths = (payload: unknown) => {
  const row = payload as { d?: { memo?: unknown; picture?: unknown; undoPaper?: unknown; papers?: unknown[] } };
  const d = row?.d;
  return [d?.memo, d?.picture, d?.undoPaper, ...(Array.isArray(d?.papers) ? d.papers : [])]
    .filter(Boolean)
    .map((o) => attachment.parse(o).path);
};
export async function POST(req: Request) {
  try {
    if (
      process.env.ADD_SALE_GLASS === "false" ||
      (process.env.VERCEL_ENV === "production" && process.env.ADD_SALE_GLASS !== "true")
    )
      return reply({ error: "Add Sale is unavailable." }, 404);
    const session = await getSession();
    if (!session?.user) return reply({ error: "Your session has expired. Sign in to continue." }, 401);
    const scope = getAccessScope(session);
    const business = await resolveBusinessMember(session);
    const agency =
      scope.kind === "agency" && ["director", "negotiator"].includes(session.user.role) ? scope.agencyIds[0] : null;
    if ((!agency && !business) || scope.kind === "demo") return reply({ error: "You can’t add sales here." }, 403);
    const body = await req.text();
    if (!body || !req.headers.get("content-type")?.includes("application/json"))
      return reply({ error: "Use JSON." }, 400);
    if (body.length > 600000) return reply({ error: "This draft is too large. Check the attachments." }, 413);
    const { op, id, agencyId, revision, payload, file, path, q, duplicateId, reviewVersion } = requestShape.parse(
      JSON.parse(body),
    );
    const agencyIds = business
      ? (await getClientAgenciesForBusiness(business.businessId)).map((a) => a.id)
      : [agency!];
    const owner = {
      authorId: session.user.id,
      workspace: business ? "business:" + business.businessId : "agency:" + agency,
    };
    const where = { ...owner, agencyId: { in: agencyIds } };
    if (op === "list") {
      const rows = await prisma.saleIntake.findMany({
        where: { ...where, saleId: null },
        orderBy: { updatedAt: "desc" },
        select: { payload: true, id: true, agencyId: true, revision: true, updatedAt: true },
      });
      return reply({
        rows: rows.map((r) => ({
          ...(r.payload as object),
          id: r.id,
          agencyId: r.agencyId,
          revision: r.revision,
          at: r.updatedAt.getTime(),
        })),
      });
    }
    if (op === "addresses") {
      const pc = (q || "").toUpperCase().replace(/\s/g, "");
      if (!/^[A-Z]{1,2}\d[A-Z0-9]?\d[A-Z]{2}$/.test(pc)) return reply({ addresses: [] });
      try {
        return reply({ addresses: await findPropertyAddresses(pc.slice(0, -3) + " " + pc.slice(-3)) });
      } catch {
        return reply({ error: "Address lookup is unavailable. Enter the address manually or try again." }, 503);
      }
    }
    if (op === "chain") {
      if (!agencyId || !agencyIds.includes(agencyId)) throw new IntakeError("Choose a client.", 403);
      const rows = await prisma.propertyTransaction.findMany({
        where: {
          AND: [
            scopeTransactionWhere(scope),
            {
              agencyId,
              isDemo: false,
              chainLinkId: null,
              status: "active",
              propertyAddress: { contains: q || "", mode: "insensitive" },
            },
          ],
        },
        orderBy: { createdAt: "desc" },
        take: 60,
        select: { id: true, propertyAddress: true, agentUser: { select: { name: true } } },
      });
      return reply({
        files: rows.map((r) => ({
          uid: r.id,
          street: r.propertyAddress,
          kind: "file",
          agent: r.agentUser?.name || "",
          stage: "Active",
        })),
      });
    }
    if (!id) throw new IntakeError("Choose a draft.");
    const key = { ...where, id };
    if (op === "upload" && file) {
      const ext = file.type.split("/")[1];
      const target = ["intake", owner.authorId, id, crypto.randomUUID() + "." + ext].join("/");
      return reply(await createDocumentUploadUrl(target));
    }
    if (op === "read" && !path && id.startsWith("legacy-") && agency) {
      const legacy = await prisma.propertyTransaction.findFirst({
        where: { id: id.slice(7), agencyId: agency, agentUserId: owner.authorId, status: "draft" as never },
        select: { documents: { where: { source: "mos" }, take: 1, select: { storagePath: true } } },
      });
      if (legacy?.documents[0]) return reply({ url: await getSignedUrl(legacy.documents[0].storagePath, 300) });
    }
    const row = await prisma.saleIntake.findFirst({ where: key });
    if (
      op === "read" &&
      path &&
      row &&
      !row.saleId &&
      paths(row.payload).includes(path) &&
      ownsObject(owner.authorId, id, path)
    ) {
      return reply({ url: await getSignedUrl(path, 1800) });
    }
    if (row?.saleId) return reply({ result: savedResult(row) });
    if (op === "status") return reply({ revision: row?.revision });
    if ((row?.revision ?? 0) !== revision) return conflict();
    if (op === "discard") {
      if (row) {
        const deleted = await prisma.saleIntake.deleteMany({ where: { ...key, saleId: null, revision } });
        if (!deleted.count) return conflict();
        await Promise.all(
          paths(row.payload)
            .filter((p) => ownsObject(owner.authorId, id, p))
            .map((p) => deleteFromStorage(p).catch(() => undefined)),
        );
      }
      return reply({ ok: true });
    }
    if (op === "save" && payload && agencyId && agencyIds.includes(agencyId)) {
      if (!payload.d || typeof payload.d !== "object" || Array.isArray(payload.d))
        throw new IntakeError("Choose a property before saving.");
      const blobs = paths(payload);
      if (blobs.length > 33 || blobs.some((p) => !ownsObject(owner.authorId, id, p)))
        throw new IntakeError("Please attach the document again.");
      const data = { agencyId, payload: payload as Prisma.InputJsonObject };
      if (row) {
        const updated = await prisma.saleIntake.updateMany({
          where: { ...key, revision, saleId: null },
          data: { ...data, revision: { increment: 1 } },
        });
        if (!updated.count) return conflict();
      } else {
        await prisma.saleIntake.create({ data: { ...owner, id, ...data } });
      }
      if (row)
        await Promise.all(
          paths(row.payload)
            .filter((p) => !blobs.includes(p) && ownsObject(owner.authorId, id, p))
            .map((p) => deleteFromStorage(p).catch(() => undefined)),
        );
      return reply({ revision: revision + 1 });
    }
    if (op === "create" && row) {
      const office = agency ? await prisma.agency.findUnique({where:{id:agency},select:{connectedToTsp:true}}) : null;
      const tsp = !!office && agencyOutsourcesToTsp(office) && outsourcedIntakeEnabled();
      const settings = await saleSettings(agency,business,tsp);
      if (settings.reviewVersion !== reviewVersion) {
        return reply({ result:{ reviewRequired:true, settings:{...settings,canDesign:business?business.isOwner:session.user.role==="director"} } });
      }
      return reply({ result: await submitDraft(session, row, duplicateId) });
    }
    throw new IntakeError("This file isn’t available. Check the client and try again.", 403);
  } catch (error) {
    if (error instanceof IntakeError) return reply({ error: error.message }, error.status);
    if (error instanceof z.ZodError)
      return reply(
        { error: "Please check the sale details.", fields: error.issues.map((i) => i.path.join(".")) },
        400,
      );
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return conflict();
    console.error("Sale intake failed", error instanceof Error ? error.name : "Unexpected error");
    return reply({ error: "We couldn’t confirm the save. Check your connection and retry." }, 500);
  }
}
