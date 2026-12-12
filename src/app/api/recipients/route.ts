import { NextResponse } from "next/server";
import { addRecipient } from "@/recipients/store";
import { errorResponse } from "@/lib/http";

export async function POST(req: Request) {
  try {
    return NextResponse.json(addRecipient(await req.json()), { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
