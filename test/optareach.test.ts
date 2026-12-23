import test from "node:test";
import assert from "node:assert/strict";
import { OptaReachClient, OptaReachError } from "../src/lib/optareach";

function response(status: number, payload: unknown): Response {
  return new Response(JSON.stringify(payload), { status, headers: { "content-type": "application/json" } });
}

test("lists conversations on the documented platform path and keeps the key in the server request", async () => {
  let seenUrl = "";
  let seenInit: RequestInit | undefined;
  const client = new OptaReachClient("test-key-not-a-real-credential", async (input, init) => {
    seenUrl = String(input);
    seenInit = init;
    return response(200, { data: { items: [] } });
  });

  const result = await client.listConversations("my platform");
  assert.deepEqual(result, { data: { items: [] } });
  assert.equal(seenUrl, "https://optareach.com/api/v1/platforms/my%20platform/conversations");
  assert.equal((seenInit?.headers as Record<string, string>)["x-api-key"], "test-key-not-a-real-credential");
  assert.equal(seenInit?.method, "GET");
});

test("sends the documented message body without changing conversation identity", async () => {
  const calls: Array<{ url: string; init?: RequestInit }> = [];
  const client = new OptaReachClient("test-key", async (input, init) => {
    calls.push({ url: String(input), init });
    return response(200, { data: { accepted: true } });
  });

  await client.sendMessage("platform-x", "conversation/7", "Hello");
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://optareach.com/api/v1/platforms/platform-x/conversations/conversation%2F7/messages");
  assert.equal(calls[0].init?.method, "POST");
  assert.equal(calls[0].init?.body, JSON.stringify({ body: "Hello" }));
  assert.equal((calls[0].init?.headers as Record<string, string>)["content-type"], "application/json");
});

test("loads message history and marks the same conversation read", async () => {
  const calls: string[] = [];
  const client = new OptaReachClient("test-key", async (input) => {
    calls.push(String(input));
    return response(200, { data: [] });
  });
  assert.deepEqual(await client.getMessages("platform", "thread-1"), { data: [] });
  await client.markRead("platform", "thread-1");
  assert.match(calls[0], /\/conversations\/thread-1\/messages$/);
  assert.match(calls[1], /\/conversations\/thread-1\/mark-read$/);
});

test("surfaces documented upstream error messages and rate-limit status", async () => {
  const client = new OptaReachClient("test-key", async () => response(429, {
    error: { code: "RATE_LIMITED", message: "Too many requests", details: { retryAfter: 3 } },
  }));

  await assert.rejects(client.listConversations("platform"), (error: unknown) => {
    assert.ok(error instanceof OptaReachError);
    assert.equal(error.status, 429);
    assert.equal(error.code, "RATE_LIMITED");
    assert.equal(error.message, "Too many requests");
    assert.deepEqual(error.details, { retryAfter: 3 });
    return true;
  });
});

test("handles an unreadable successful response explicitly", async () => {
  const client = new OptaReachClient("test-key", async () => new Response("not json", { status: 200 }));
  await assert.rejects(client.listConversations("platform"), /unreadable response/);
});
