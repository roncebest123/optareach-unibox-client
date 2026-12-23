import { NextRequest, NextResponse } from "next/server";
import { errorResponse, getClient, isUnavailableClient, requiredParam } from "@/src/lib/server-api";

export async function GET(request: NextRequest) {
  const platform = requiredParam(request.nextUrl.searchParams.get("platform"), "Platform");
  if (platform instanceof NextResponse) return platform;
  const client = getClient();
  if (isUnavailableClient(client)) return client;
  try {
    return NextResponse.json(await client.listConversations(platform));
  } catch (error) {
    return errorResponse(error);
  }
}
