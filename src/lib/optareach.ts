export const OPTAREACH_API_BASE = "https://optareach.com/api/v1";

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;

export class OptaReachError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = "OptaReachError";
  }
}

type ApiErrorBody = {
  error?: { code?: unknown; message?: unknown; details?: unknown };
};

/** Server-side client for the documented inbox resources. Pass a mock fetch in tests. */
export class OptaReachClient {
  constructor(
    private readonly apiKey: string,
    private readonly fetcher: FetchLike = fetch,
    private readonly baseUrl = OPTAREACH_API_BASE,
  ) {}

  listConversations(platform: string): Promise<unknown> {
    return this.request(`/platforms/${encodeURIComponent(platform)}/conversations`);
  }

  getMessages(platform: string, conversationId: string): Promise<unknown> {
    return this.request(
      `/platforms/${encodeURIComponent(platform)}/conversations/${encodeURIComponent(conversationId)}/messages`,
    );
  }

  sendMessage(platform: string, conversationId: string, body: string): Promise<unknown> {
    return this.request(
      `/platforms/${encodeURIComponent(platform)}/conversations/${encodeURIComponent(conversationId)}/messages`,
      { method: "POST", body: JSON.stringify({ body }) },
    );
  }

  markRead(platform: string, conversationId: string): Promise<unknown> {
    return this.request(
      `/platforms/${encodeURIComponent(platform)}/conversations/${encodeURIComponent(conversationId)}/mark-read`,
      { method: "POST" },
    );
  }

  private async request(path: string, options: { method?: string; body?: string } = {}): Promise<unknown> {
    // The API key is attached only on this server-side boundary; it is never returned to browser code.
    const response = await this.fetcher(`${this.baseUrl}${path}`, {
      method: options.method ?? "GET",
      headers: {
        "x-api-key": this.apiKey,
        ...(options.body ? { "content-type": "application/json" } : {}),
      },
      ...(options.body ? { body: options.body } : {}),
      cache: "no-store",
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = undefined;
    }

    if (!response.ok) {
      const error = payload && typeof payload === "object" ? (payload as ApiErrorBody).error : undefined;
      const message = typeof error?.message === "string" ? error.message : `OptaReach request failed (${response.status}).`;
      const code = typeof error?.code === "string" ? error.code : undefined;
      throw new OptaReachError(message, response.status, code, error?.details);
    }
    if (payload === undefined) {
      throw new OptaReachError("OptaReach returned an unreadable response.", response.status);
    }
    return payload;
  }
}
