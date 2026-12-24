import { NextResponse } from "next/server";
import { listFutureGlassTaskAssignees } from "@/app/actions/manual-tasks";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const transactionId = new URL(request.url).searchParams.get("transactionId");
  try {
    const people = await listFutureGlassTaskAssignees(transactionId, new URL(request.url).searchParams.get("request")==="1");
    return NextResponse.json(people, { headers });
  } catch (error) {
    const forbidden = error instanceof Error && error.message === "Unauthorised";
    return NextResponse.json({ error: "Could not load team members" }, {
      status: forbidden ? 403 : 500,
      headers,
    });
  }
}
