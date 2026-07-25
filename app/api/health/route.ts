import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Endpoint público que usan Docker y nginx para saber si la app está viva. */
export function GET() {
  return NextResponse.json({ status: "ok", time: new Date().toISOString() });
}
