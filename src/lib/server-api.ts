import { NextResponse } from "next/server";
import { OptaReachClient, OptaReachError } from "@/src/lib/optareach";

export function getClient(): OptaReachClient | NextResponse {
  const key = process.env.OPTAREACH_API_KEY;
  if (!key) {
    return NextResponse.json(
      { error: { code: "CONFIGURATION_MISSING", message: "Server configuration is unavailable: set OPTAREACH_API_KEY." } },
      { status: 503 },
    );
  }
  return new OptaReachClient(key);
}

export function isUnavailableClient(value: OptaReachClient | NextResponse): value is NextResponse {
  return value instanceof NextResponse;
}

export function errorResponse(error: unknown): NextResponse {
  if (error instanceof OptaReachError) {
    // Preserve upstream status categories (permission, validation, rate limit, and other API errors).
    return NextResponse.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status },
    );
  }
  return NextResponse.json(
    { error: { code: "UPSTREAM_UNAVAILABLE", message: "Could not reach OptaReach. Check connectivity and try again." } },
    { status: 502 },
  );
}

export function requiredParam(value: string | null, label: string): string | NextResponse {
  const cleaned = value?.trim();
  if (!cleaned) {
    return NextResponse.json(
      { error: { code: "VALIDATION_ERROR", message: `${label} is required.` } },
      { status: 400 },
    );
  }
  return cleaned;
}
