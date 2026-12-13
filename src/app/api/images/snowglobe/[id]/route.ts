// Not in contracts.ts yet: GET /api/images/snowglobe/:id serves a generated snow globe image.
// The id is random and the image never changes, so the browser may keep it.
import { NextResponse } from "next/server";
import { snowGlobes } from "@/images/snowglobe";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const image = snowGlobes().get(id);
  if (!image) return NextResponse.json({ erreur: "Image introuvable" }, { status: 404 });
  return new NextResponse(Buffer.from(image.bytes), {
    headers: { "Content-Type": image.mime, "Cache-Control": "private, max-age=3600, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
