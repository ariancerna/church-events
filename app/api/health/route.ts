import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/** Endpoint público para comprobar que la app está viva. */
export function GET() {
  return NextResponse.json({ status: "ok", time: new Date().toISOString() });
}
