import { NextRequest, NextResponse } from "next/server";
import { errorResponse, getClient, isUnavailableClient, requiredParam } from "@/src/lib/server-api";

export async function POST(request: NextRequest) {
  const platform = requiredParam(request.nextUrl.searchParams.get("platform"), "Platform");
  if (platform instanceof NextResponse) return platform;
  const conversationId = requiredParam(request.nextUrl.searchParams.get("conversationId"), "Conversation ID");
  if (conversationId instanceof NextResponse) return conversationId;
  const client = getClient();
  if (isUnavailableClient(client)) return client;
  try {
    return NextResponse.json(await client.markRead(platform, conversationId));
  } catch (error) {
    return errorResponse(error);
  }
}
