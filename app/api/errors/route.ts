import { NextResponse } from "next/server";

/**
 * The collector seam: logs one JSON line per report and returns 204.
 * A real collector can replace this route without touching the client.
 */
export async function POST(request: Request): Promise<Response> {
  try {
    const body: unknown = await request.json();
    if (body && typeof body === "object") {
      console.log(JSON.stringify(body));
    }
  } catch {
    // A malformed report is dropped; the endpoint still answers 204.
  }
  return new NextResponse(null, { status: 204 });
}
