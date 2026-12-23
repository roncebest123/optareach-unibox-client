---
title: "Building OptaReach Unibox API Client with the OptaReach API"
description: "A practical walkthrough of a small shared-inbox client, its server-side API boundary, state handling, and the edge cases that matter when message sends can be uncertain."
tags: api, typescript, nextjs, sales
published: false
---

# Building an OptaReach Unibox API Client: API Boundaries and Inbox Edge Cases

A shared inbox looks simple until the interface has to represent what the API actually guarantees. A conversation list, a thread view, and a composer are familiar UI patterns. But identity, message shape, delivery guarantees, and error semantics are not details a client should make up just to make the screen look finished.

This project is a small Next.js and TypeScript client for the conversation and message resources in the [OptaReach API](https://docs.optareach.com/). It is intentionally narrow: list conversations, load a thread, send a message after an explicit action, and mark a conversation as read. Its primary design choice is to preserve the line between documented behavior and assumptions.

The code lives in this repository as `optareach-unibox-client`. A GitHub URL was not supplied for this project, so this local article does not invent one. To learn about OptaReach, visit [optareach.com](https://optareach.com), and consult the [conversation-list API reference](https://docs.optareach.com/api-reference/inbox/list-conversations) for the upstream contract.

## First, use the response contract you have

The public reference documents these operations:

- `GET /api/v1/platforms/{platform}/conversations`
- `GET /api/v1/platforms/{platform}/conversations/{conversationId}/messages`
- `POST /api/v1/platforms/{platform}/conversations/{conversationId}/messages`
- `POST /api/v1/platforms/{platform}/conversations/{conversationId}/mark-read`

The list response is described as `data` containing an object with `items`, and optional cursor and total information. Message history is `data: array<Message>`. Sending accepts `{ "body": "..." }`; its result is `data: Message`. Mark-read returns `data: ActionResult`.

There is an important omission: the referenced schema describes `Conversation`, `Message`, and `ActionResult` as objects without enumerating their properties. It does not tell this client which property is the stable conversation identifier, how a sender should be represented, or which property contains a display-ready message body. A conventional UI might assume names such as `id`, `text`, or `createdAt`. That would be an undocumented guess, not an implementation detail.

The client therefore shows conversation and message records as JSON and asks a human to enter the exact conversation ID available from their authorized data. That is less polished than pretending to know the shape, but it keeps identity under the operator’s control and avoids losing or conflating threads based on a guessed key. If the upstream schema documents those fields in the future, the presentation layer can be upgraded with tests grounded in that contract.

## Put the credential behind a server boundary

The API reference documents an `x-api-key` header for server-to-server access. A browser application cannot keep a private key secret: any value delivered to browser JavaScript can be inspected by a user. For that reason, the browser does not call the upstream API directly.

The request path in this project is:

```text
Browser UI
  -> same-origin Next.js route handler
  -> OptaReachClient
  -> https://optareach.com/api/v1/...
```

`OPTAREACH_API_KEY` is read only in server-side code, in `src/lib/server-api.ts`. `src/lib/optareach.ts` attaches it at the HTTP boundary. The route handlers validate required local inputs, call the narrow client methods, and return the upstream response without reshaping its data. The variable is intentionally not prefixed with `NEXT_PUBLIC_`; `.env.example` is present without a secret.

This is an API-key-backed developer client, not an end-user authentication system. A real multi-user deployment would also need an authorization model that decides which signed-in user is allowed to invoke each workspace operation. The sample does not claim to provide that layer.

## Keep the client typed without pretending the schema is richer

The API boundary uses TypeScript, but an accurate type is sometimes `unknown`. Typing an undocumented response as a hand-made interface can make the application feel safer while actually encoding guesses. The client returns the raw parsed payload as `unknown`; the UI checks only the documented envelopes it needs to render the list and thread:

```ts
function extractItems(payload: unknown): unknown[] | null {
  if (!payload || typeof payload !== "object" || !("data" in payload)) return null;
  const data = (payload as { data: unknown }).data;
  if (!data || typeof data !== "object" || !("items" in data)) return null;
  return Array.isArray((data as { items: unknown[] }).items)
    ? (data as { items: unknown[] }).items
    : null;
}
```

The production implementation also confirms the `items` value is an array before displaying it. This makes a malformed or changed response visibly different from a valid empty page. The thread reader similarly expects the documented `data` array. It does not treat a missing or unexpected payload as an empty conversation.

The request methods encode each path segment and preserve the exact platform and conversation identifier supplied by the caller. Sending uses only the documented body field. The same conversation ID is used for loading, sending, and marking read; the client does not derive a second identity from a message record.

## Model the failures users can actually encounter

A reliable inbox client cannot show a spinner forever or interpret every failure as “no messages.” The UI has distinct initial, loading, success-empty, success-with-data, malformed-response, and error states. The server-side route layer preserves upstream HTTP statuses and the documented `{ error: { code, message, details? } }` information where available.

The interface calls out permission or authentication failures, validation problems, rate limiting, and unavailable-service conditions separately. Missing local configuration gets a 503 response with a clear explanation. Network errors that do not include an OptaReach error payload become a 502-style unavailable response. These distinctions give an operator a useful next step without fabricating a provider response.

The client does not currently implement cursor pagination. The list API documents optional cursor information, but the actual cursor representation is not defined in the supplied reference. The UI displays the returned page and does not invent a cursor request parameter or promise that the page is exhaustive. A future pagination feature should be added only after the request and cursor contract are established.

## The subtle problem with retries: a send can be uncertain

The send button is an explicit user action. No message is sent when a page loads, when a conversation is selected, or when the operator refreshes message history. During an in-flight request the UI disables the controls, and the client does not automatically retry.

That choice matters because the documented send request contains `body` and does not document an idempotency key. Suppose the upstream service accepts a message but the response is lost. From the browser’s point of view, the request failed; from the recipient’s point of view, the message may have arrived. Automatically retrying could create a duplicate. This application cannot guarantee exactly-once delivery, so it tells the operator that the outcome may be uncertain and recommends confirming the thread before manually sending again.

Likewise, marking a conversation read is an explicit button action. This avoids turning a passive thread inspection into an unannounced mutation. The API docs do not specify extra platform-specific state fields or account-health rules for these inbox operations, so the client does not invent them.

## Run and test locally

Use Node.js 18.17 or newer and npm:

```bash
npm install
cp .env.example .env.local
# Set OPTAREACH_API_KEY in .env.local for live API calls
npm run dev
```

Then open `http://localhost:3000`, enter a platform path value supported by your workspace, and load the conversation page. The UI does not hard-code an undocumented platform enum. To inspect a thread, provide a conversation ID from your authorized data.

The tests run without credentials or network access:

```bash
npm test
npm run build
```

The API client accepts a fetch implementation so tests can mock at the transport boundary. Tests verify the documented URL and method, API-key header placement, encoded path identity, the `{ body }` send request, mark-read path, a rate-limit response, and an unreadable successful response. This is deliberately a unit test suite; there is no hidden live integration test and no test payload is represented as live product data.

## What this sample is—and is not

The project is a small, inspectable starting point for a shared-inbox workflow using OptaReach’s public API. It demonstrates the server-side credential boundary, preserves unknown API data, includes common loading and failure states, and avoids automatic message mutations. It is not a full CRM, a background synchronization service, a multi-tenant authentication solution, or an exactly-once messaging system. It does not claim support for undocumented response fields, a real-time event stream, automatic account health checks, or all pagination behavior.

That restraint is a useful engineering feature. Build the visible experience around the API contract that exists, make unknowns visible, and expand the client when the documented contract provides enough evidence to do so. For more about the provider, see [OptaReach](https://optareach.com) and the [official documentation](https://docs.optareach.com/).
