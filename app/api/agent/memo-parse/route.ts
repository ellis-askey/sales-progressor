import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Anthropic from "@anthropic-ai/sdk";
import { aiEnabled } from "@/lib/ai/enabled";
import { uploadToStorage, getSignedUrl } from "@/lib/supabase-storage";
import { randomUUID } from "crypto";

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const PROMPT = `You are reading a UK property memo of sale. Extract every detail you can find.
Return ONLY a valid JSON object — no markdown fences, no explanation, nothing else.
Use null for any field you cannot find or are not confident about.

{
  "streetAddress": string | null,
  "city": string | null,
  "postcode": string | null,
  "purchasePricePence": number | null,
  "tenure": "freehold" | "leasehold" | null,
  "vendors": [{ "name": string, "companyName": string | null, "phone": string | null, "email": string | null }],
  "purchasers": [{ "name": string, "companyName": string | null, "phone": string | null, "email": string | null }],
  "vendorSolicitor": { "firm": string | null, "name": string | null, "phone": string | null, "email": string | null } | null,
  "purchaserSolicitor": { "firm": string | null, "name": string | null, "phone": string | null, "email": string | null } | null
}

Notes:
- purchasePricePence: convert the sale price to pence. £325,000 → 32500000
- postcode: always include the space (e.g. "BS6 7TH")
- vendors/purchasers: include every named person, up to four per side. If more are listed, return a fifth so the reviewer can enter them manually. Never merge joint parties.
- If a vendor or purchaser is a company or organisation (the name contains Ltd, Limited, LLP, PLC, Developments, Properties, Homes, Estates, Holdings, Group, Partners, Investments, Trustees, Construction, and similar), put the company's full name in companyName and put the individual signatory or director named for that company in name if one is given, otherwise leave name as null. For a private individual, leave companyName null and put their full name in name.
- If a field contains only a role label (e.g. "Vendor") with no actual name, use null
- For solicitors: extract the firm name, the individual solicitor's name, their direct phone, and email if present`;

const ALLOWED_TYPES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  // Every `error` string here is shown to the user as-is on the upload screen,
  // so keep them plain and voice-passed (no codes, no jargon, no em-dashes).
  if (!session) return NextResponse.json({ error: "Your session has expired. Please sign in again and re-upload your memo." }, { status: 401 });
  // AI master switch (#291): this route builds its own Anthropic client, so the
  // proxied-client guard doesn't cover it — gate here.
  if (!(await aiEnabled())) return NextResponse.json({ error: "Automatic memo reading is currently unavailable. You can still enter the details manually." }, { status: 503 });

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "We couldn't process this file. Please try uploading it again or enter the details manually." }, { status: 400 });
  }

  let file = formData.get("file") as File | null;
  const stored = formData.get("stored");
  if (typeof stored === "string") {
    const prefix = "intake/" + session.user.id + "/";
    const key = stored.slice(prefix.length);
    if (session.user.role==="viewer" || !stored.startsWith(prefix) || !/^(?:[a-f0-9-]{36}|legacy-[a-z0-9]{15,40})\/[a-f0-9-]{36}\.(pdf|png|webp|jpeg)$/.test(key)) {
      return NextResponse.json({error:"Invalid memo."},{status:403});
    }
    const response = await fetch(await getSignedUrl(stored,120),{cache:"no-store"});
    if(!response.ok || Number(response.headers.get("content-length"))>10485760) return NextResponse.json({error:"Please choose a memo up to 10 MB."},{status:400});
    const blob=await response.blob();
    file = new File([blob],"Memorandum of Sale",{type:blob.type});
  }
  if (!file) return NextResponse.json({ error: "No file was attached. Please select your memo and try again." }, { status: 400 });

  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: "We can read PDFs and JPG, PNG or WEBP images. If you're uploading an iPhone photo, try taking a screenshot or saving the memo as a PDF." }, { status: 400 });
  }

  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "This file exceeds the 10 MB limit. Please upload a smaller image or PDF." }, { status: 400 });
  }

  const bytes = await file.arrayBuffer();
  const base64 = Buffer.from(bytes).toString("base64");
  const isPDF = file.type === "application/pdf";

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const fileBlock: any = isPDF
    ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: base64 } }
    : { type: "image",    source: { type: "base64", media_type: file.type, data: base64 } };

  try {
    const msg = await anthropic.messages.create(
      {
        model: "claude-sonnet-4-6",
        max_tokens: 2048,
        messages: [{ role: "user", content: [fileBlock, { type: "text", text: PROMPT }] }],
      },
      isPDF ? { headers: { "anthropic-beta": "pdfs-2024-09-25" } } : undefined,
    );

    const raw = msg.content[0].type === "text" ? msg.content[0].text : "";
    const match = raw.match(/\{[\s\S]*\}/);
    if (!match) {
      return NextResponse.json({ error: "We couldn't read the details from this memo. Try uploading a clearer photo or the original PDF, or enter the details manually." }, { status: 422 });
    }

    const data = JSON.parse(match[0]);

    // Store the original file in Supabase so it can be linked to the transaction after creation
    let mosStoragePath: string | null = null;
    try {
      const ext = file.type === "application/pdf" ? "pdf" : file.type.split("/")[1] ?? "bin";
      const path = `mos/${session.user.agencyId}/${randomUUID()}.${ext}`;
      mosStoragePath = typeof stored === "string" ? stored : await uploadToStorage(path, Buffer.from(bytes), file.type);
    } catch {
      // Storage upload is optional — continue without it
    }

    return NextResponse.json({ ...data, mosStoragePath, mosFileSize: file.size, mosMimeType: file.type, mosFilename: file.name });
  } catch (e) {
    console.error("memo-parse error:", e);
    return NextResponse.json({ error: "We couldn't read your memo this time. Please try again shortly or enter the details manually." }, { status: 500 });
  }
}
