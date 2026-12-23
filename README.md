# OptaReach Unibox API Client

A small, open-source shared-inbox style client built with Next.js, React, and TypeScript. It uses the documented OptaReach conversation and message resources to list conversations, inspect message history, send a message on explicit action, and mark a thread read.

**Built with the OptaReach API.** Learn about [OptaReach](https://optareach.com), browse the [OptaReach documentation](https://docs.optareach.com/), and see the [conversation-list API reference](https://docs.optareach.com/api-reference/inbox/list-conversations).

> This client intentionally does not assume undocumented properties on `Conversation` or `Message`. The published reference describes these response values as objects without listing their fields. Consequently, this UI displays returned records as JSON and asks the operator to enter a conversation ID exactly as available in their authorized data. It does not guess an ID, sender, body, timestamp, read status, or platform enum.

## Project overview

OptaReach offers a public API for multi-platform outreach operations. This project focuses narrowly on the documented inbox endpoints and makes their API boundary inspectable. It is a developer client, not a full production inbox: authentication is a server-configured workspace API key, and the UI does not implement workspace user sign-in, pagination controls, background syncing, message deduplication, or platform health/account guidance beyond passing the selected platform to the documented route.

### Features

- List the conversation page for a platform.
- Filter by platform using the required platform path value.
- Request message history for an explicitly entered conversation ID.
- Send a message after an explicit button action.
- Mark a conversation read after an explicit button action.
- Loading, empty, invalid-response, permission, validation, rate-limit, configuration, and upstream failure states.
- Keep the OptaReach API key on the server; browser requests go through local Next.js route handlers.

## Screenshot

No screenshot is included. The interface is rendered by the application, and this repository does not include a fabricated product screenshot or sample live data.

## Architecture

```text
Browser UI (src/app/page.tsx)
    | same-origin requests; no API key
    v
Next.js route handlers (src/app/api/*)
    | validates inputs and forwards documented methods
    v
OptaReachClient (src/lib/optareach.ts)
    | x-api-key, server-only environment variable
    v
https://optareach.com/api/v1/platforms/{platform}/conversations...
```

`OptaReachClient` contains only the four documented inbox operations used here: list conversations, get messages, send a message, and mark read. Route handlers do not invent upstream query parameters or alter upstream response data. Errors include the documented `{ error: { code, message, details? } }` shape when supplied by OptaReach; unknown connectivity failures are surfaced as unavailable. HTTP status categories are preserved so the UI can distinguish permission/authentication (401/403), validation (400/422), rate limiting (429), and unavailable-service conditions (502/503).

### Message sending and retries

Sending is never automatic. The UI disables actions during a request and does not automatically retry a send. The documented send request has only a `body` field and documents no idempotency token. If a connection fails after the upstream service may have accepted a request, the result can be uncertain; confirm the conversation before manually trying again to reduce accidental duplicates. This client cannot guarantee exactly-once delivery.

## Requirements

- Node.js 18.17 or newer (Next.js 14 runtime requirement)
- npm
- An OptaReach workspace API key for live API use. The tests do not require credentials or network access.

## Installation and run

```bash
git clone <your-fork-url>
cd optareach-unibox-client
npm install
cp .env.example .env.local
```

Set the `OPTAREACH_API_KEY` value in `.env.local`, then run:

```bash
npm run dev
```

Open <http://localhost:3000>. Enter a platform path value supported by the workspace, load conversations, then provide a conversation ID from authorized conversation data to inspect its messages. A missing key is reported as a configuration-unavailable state. Do not commit `.env.local`.

### Environment variables

| Variable | Required for live requests | Description |
| --- | --- | --- |
| `OPTAREACH_API_KEY` | Yes | Workspace API key sent server-side using the documented `x-api-key` header. |

The key is deliberately not named `NEXT_PUBLIC_*`, is not embedded in browser code, and must not be placed in the UI. `.env.example` contains no secret.

## API usage

The client uses these documented resources with base URL `https://optareach.com/api/v1`:

| Operation | Method and path |
| --- | --- |
| List conversations | `GET /platforms/{platform}/conversations` |
| Get messages | `GET /platforms/{platform}/conversations/{conversationId}/messages` |
| Send message | `POST /platforms/{platform}/conversations/{conversationId}/messages`, JSON `{ "body": "..." }` |
| Mark read | `POST /platforms/{platform}/conversations/{conversationId}/mark-read` |

The documented list response is a `data` object with an `items` array and optional cursor/total. The messages response is `data: array<Message>`. The send and mark-read results are documented as `data: Message` and `data: ActionResult`, respectively, but their properties are unspecified. The client therefore preserves and displays raw response objects rather than asserting a richer schema.

### Server-side client example

```ts
import { OptaReachClient } from "./src/lib/optareach";

const key = process.env.OPTAREACH_API_KEY;
if (!key) throw new Error("Set OPTAREACH_API_KEY on the server");

const client = new OptaReachClient(key);
const page: unknown = await client.listConversations("platform-value-from-your-workspace");
// Inspect the documented data.items envelope without assuming Conversation fields.
```

Never instantiate this client with a secret in browser code. Application routes are an example of how to keep credentials at the server boundary. API values are passed through as `unknown` because the reference does not define their object properties.

## Validation

```bash
npm test
npm run build
```

Unit tests mock `fetch` at the transport boundary and cover successful requests, correct identity/path escaping, request body construction, rate-limit errors, and unreadable responses. They run offline. No optional live integration test is bundled.

## Project structure

```text
src/
  app/
    api/
      conversations/route.ts
      mark-read/route.ts
      messages/route.ts
    globals.css
    layout.tsx
    page.tsx
  lib/
    optareach.ts       # Typed server-side API boundary
    server-api.ts      # Server key and HTTP error handling
 test/
   optareach.test.ts   # Offline transport-mocked tests
```

## Contributing

Issues and pull requests are welcome. Keep changes grounded in the current OptaReach API reference, add offline tests for transport behavior, and do not commit credentials or fabricated response examples. If a response schema is expanded in the upstream documentation, update the client and tests against that source. Run `npm test` and `npm run build` before submitting.

## License

MIT. See [LICENSE](./LICENSE).

## Explore OptaReach

Explore OptaReach at <https://optareach.com> and review the [official documentation](https://docs.optareach.com/).
