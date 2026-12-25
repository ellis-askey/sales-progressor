import { NextRequest, NextResponse } from "next/server";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  const start = `/portal/${encodeURIComponent(token)}`;

  const manifest = {
    name: "My Property Portal",
    short_name: "My Property",
    description: "Track your property transaction progress",
    id: start,
    start_url: start,
    scope: start,
    display: "standalone",
    orientation: "portrait",
    background_color: "#F8F9FB",
    theme_color: "#FF6B4A",
    icons: [
      { src: "/portal-icon?size=192", sizes: "192x192", type: "image/png", purpose: "any" },
      {
        src: "/portal-icon",
        sizes: "512x512",
        type: "image/png",
        purpose: "any maskable",
      },
    ],
  };

  return new NextResponse(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "private, max-age=86400",
    },
  });
}
