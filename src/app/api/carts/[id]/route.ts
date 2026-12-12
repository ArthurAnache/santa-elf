import { NextResponse } from "next/server";
import { getCart } from "@/cart/service";
import { errorResponse } from "@/lib/http";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    return NextResponse.json(getCart((await params).id));
  } catch (e) {
    return errorResponse(e);
  }
}
