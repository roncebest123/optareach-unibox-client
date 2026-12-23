import { NextRequest, NextResponse } from "next/server";
import { errorResponse, getClient, isUnavailableClient, requiredParam } from "@/src/lib/server-api";

export async function GET(request: NextRequest) {
  const platform = requiredParam(request.nextUrl.searchParams.get("platform"), "Platform");
  if (platform instanceof NextResponse) return platform;
  const conversationId = requiredParam(request.nextUrl.searchParams.get("conversationId"), "Conversation ID");
  if (conversationId instanceof NextResponse) return conversationId;
  const client = getClient();
  if (isUnavailableClient(client)) return client;
  try {
    return NextResponse.json(await client.getMessages(platform, conversationId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: NextRequest) {
  const platform = requiredParam(request.nextUrl.searchParams.get("platform"), "Platform");
  if (platform instanceof NextResponse) return platform;
  const conversationId = requiredParam(request.nextUrl.searchParams.get("conversationId"), "Conversation ID");
  if (conversationId instanceof NextResponse) return conversationId;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "A valid JSON body is required." } }, { status: 400 });
  }
  const text = body && typeof body === "object" && "body" in body ? (body as { body?: unknown }).body : undefined;
  if (typeof text !== "string" || !text.trim()) {
    return NextResponse.json({ error: { code: "VALIDATION_ERROR", message: "Message body must not be empty." } }, { status: 400 });
  }
  const client = getClient();
  if (isUnavailableClient(client)) return client;
  try {
    return NextResponse.json(await client.sendMessage(platform, conversationId, text));
  } catch (error) {
    return errorResponse(error);
  }
}
