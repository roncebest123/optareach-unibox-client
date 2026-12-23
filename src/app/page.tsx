"use client";

import { FormEvent, useState } from "react";

type ApiErrorBody = { error?: { message?: string; code?: string } };

type ViewState<T> = { status: "idle" | "loading" | "success" | "error"; data?: T; message?: string; statusCode?: number };

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, init);
  let payload: unknown;
  try { payload = await response.json(); } catch { payload = undefined; }
  if (!response.ok) {
    const error = payload && typeof payload === "object" ? (payload as ApiErrorBody).error : undefined;
    throw Object.assign(new Error(error?.message || `Request failed (${response.status}).`), { status: response.status });
  }
  if (payload === undefined) throw new Error("The server returned an unreadable response.");
  return payload as T;
}

function errorState(error: unknown): { message: string; statusCode?: number } {
  const status = error instanceof Error && "status" in error ? Number((error as Error & { status: number }).status) : undefined;
  let category = "Request failed";
  if (status === 401 || status === 403) category = "Permission or authentication error";
  else if (status === 422 || status === 400) category = "Validation error";
  else if (status === 429) category = "Rate limit reached";
  else if (status === 502 || status === 503) category = "Service unavailable";
  return { message: `${category}: ${error instanceof Error ? error.message : "Unknown error."}`, statusCode: status };
}

function extractItems(payload: unknown): unknown[] | null {
  if (!payload || typeof payload !== "object" || !("data" in payload)) return null;
  const data = (payload as { data: unknown }).data;
  if (!data || typeof data !== "object" || !("items" in data) || !Array.isArray((data as { items: unknown }).items)) return null;
  return (data as { items: unknown[] }).items;
}

function extractMessages(payload: unknown): unknown[] | null {
  if (!payload || typeof payload !== "object" || !("data" in payload)) return null;
  const data = (payload as { data: unknown }).data;
  return Array.isArray(data) ? data : null;
}

function JsonRecord({ value }: { value: unknown }) {
  return <pre className="record-json">{JSON.stringify(value, null, 2)}</pre>;
}

export default function Home() {
  const [platformInput, setPlatformInput] = useState("");
  const [platform, setPlatform] = useState("");
  const [conversations, setConversations] = useState<ViewState<unknown[]>>({ status: "idle" });
  const [conversationId, setConversationId] = useState("");
  const [messages, setMessages] = useState<ViewState<unknown[]>>({ status: "idle" });
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  async function loadConversations(event?: FormEvent) {
    event?.preventDefault();
    const selected = platformInput.trim();
    if (!selected) return;
    setPlatform(selected);
    setConversations({ status: "loading" });
    setMessages({ status: "idle" });
    setNotice("");
    try {
      const payload = await requestJson<unknown>(`/api/conversations?platform=${encodeURIComponent(selected)}`);
      const items = extractItems(payload);
      setConversations(items ? { status: "success", data: items } : { status: "error", message: "The conversation response did not contain the documented data.items page." });
    } catch (error) {
      const failure = errorState(error);
      setConversations({ status: "error", ...failure });
    }
  }

  async function loadMessages(event?: FormEvent) {
    event?.preventDefault();
    if (!platform || !conversationId.trim()) return;
    setMessages({ status: "loading" });
    setNotice("");
    try {
      const query = new URLSearchParams({ platform, conversationId: conversationId.trim() });
      const payload = await requestJson<unknown>(`/api/messages?${query.toString()}`);
      const items = extractMessages(payload);
      setMessages(items ? { status: "success", data: items } : { status: "error", message: "The message response did not contain the documented data array." });
    } catch (error) {
      setMessages({ status: "error", ...errorState(error) });
    }
  }

  async function sendMessage(event: FormEvent) {
    event.preventDefault();
    const text = draft.trim();
    if (!platform || !conversationId.trim() || !text || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const query = new URLSearchParams({ platform, conversationId: conversationId.trim() });
      await requestJson<unknown>(`/api/messages?${query.toString()}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ body: text }),
      });
      setDraft("");
      setNotice("Send request accepted. Reload the thread to inspect its current message history.");
    } catch (error) {
      const failure = errorState(error);
      // Do not retry sends automatically: if a connection drops after acceptance, delivery is uncertain.
      setNotice(`${failure.message} If the connection failed during sending, confirm the thread before trying again.`);
    } finally { setBusy(false); }
  }

  async function markRead() {
    if (!platform || !conversationId.trim() || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const query = new URLSearchParams({ platform, conversationId: conversationId.trim() });
      await requestJson<unknown>(`/api/mark-read?${query.toString()}`, { method: "POST" });
      setNotice("Mark-read request completed.");
    } catch (error) { setNotice(errorState(error).message); }
    finally { setBusy(false); }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <a className="brand" href="#top" aria-label="OptaReach Unibox home"><span className="brand-mark">O</span><span>optareach <b>unibox</b></span></a>
        <span className="powered">Built with the OptaReach API</span>
      </header>
      <section className="intro" id="top">
        <div className="eyebrow"><span className="pulse" /> SHARED INBOX CLIENT</div>
        <h1>Conversations, <em>in one place.</em></h1>
        <p>Inspect conversation records and message history, then take an explicit send or mark-read action through the OptaReach API.</p>
      </section>
      <section className="workspace">
        <aside className="inbox-panel">
          <div className="panel-heading"><div><span className="eyebrow">INBOX</span><h2>Conversations</h2></div><span className="count">{conversations.status === "success" ? conversations.data?.length ?? 0 : "—"}</span></div>
          <form className="platform-form" onSubmit={loadConversations}>
            <label htmlFor="platform">Platform filter</label>
            <div className="input-row"><input id="platform" value={platformInput} onChange={(event) => setPlatformInput(event.target.value)} placeholder="Enter a documented platform ID" required /><button type="submit" disabled={conversations.status === "loading"}>{conversations.status === "loading" ? "Loading…" : "Load"}</button></div>
            <small>Use the platform path value supported by your workspace. No platform list is assumed here.</small>
          </form>
          <div className="conversation-list" aria-live="polite">
            {conversations.status === "idle" && <div className="state-card"><span className="state-icon">⌕</span><h3>Choose a platform</h3><p>Load its conversations to inspect the returned records.</p></div>}
            {conversations.status === "loading" && <div className="state-card"><span className="spinner" /><h3>Loading conversations</h3><p>Contacting OptaReach…</p></div>}
            {conversations.status === "error" && <div className="state-card error"><span className="state-icon">!</span><h3>{conversations.statusCode === 429 ? "Slow down" : "Couldn’t load conversations"}</h3><p>{conversations.message}</p><button className="text-button" onClick={() => void loadConversations()}>Try again</button></div>}
            {conversations.status === "success" && conversations.data?.length === 0 && <div className="state-card"><span className="state-icon">○</span><h3>No conversations returned</h3><p>This platform has no items in the response page, or none are available to this workspace.</p></div>}
            {conversations.status === "success" && (conversations.data ?? []).map((conversation, index) => <article className="record-card" key={index}><div className="record-title"><span className="record-dot" />Conversation record {index + 1}</div><JsonRecord value={conversation} /></article>)}
          </div>
          <div className="panel-foot">Showing the API page as returned; no undocumented fields are inferred.</div>
        </aside>
        <section className="thread-panel">
          <div className="thread-header"><div className="thread-avatar">↔</div><div><span className="eyebrow">MESSAGE THREAD</span><h2>{conversationId.trim() || "Select a conversation"}</h2><p>{platform ? `Platform · ${platform}` : "Set a platform to begin"}</p></div><span className="thread-live">API</span></div>
          <form className="thread-id-form" onSubmit={loadMessages}>
            <label htmlFor="conversationId">Conversation ID</label>
            <div className="input-row"><input id="conversationId" value={conversationId} onChange={(event) => setConversationId(event.target.value)} placeholder="Enter the ID from your conversation data" required disabled={!platform} /><button type="submit" disabled={!platform || messages.status === "loading"}>{messages.status === "loading" ? "Loading…" : "Load thread"}</button></div>
            <small>Identity fields are not specified in the published response schema, so copy the exact ID from your authorized source.</small>
          </form>
          <div className="messages-area" aria-live="polite">
            {messages.status === "idle" && <div className="state-card"><span className="state-icon">↳</span><h3>Thread is not loaded</h3><p>Enter a conversation ID above to request its message history.</p></div>}
            {messages.status === "loading" && <div className="state-card"><span className="spinner" /><h3>Loading message history</h3><p>Fetching the thread from OptaReach…</p></div>}
            {messages.status === "error" && <div className="state-card error"><span className="state-icon">!</span><h3>{messages.statusCode === 429 ? "Rate limit reached" : "Couldn’t load this thread"}</h3><p>{messages.message}</p><button className="text-button" onClick={() => void loadMessages()}>Try again</button></div>}
            {messages.status === "success" && messages.data?.length === 0 && <div className="state-card"><span className="state-icon">○</span><h3>No messages returned</h3><p>The documented messages array is empty for this conversation.</p></div>}
            {messages.status === "success" && (messages.data ?? []).map((message, index) => <article className="message-record" key={index}><div className="message-meta">MESSAGE RECORD {index + 1}</div><JsonRecord value={message} /></article>)}
          </div>
          {notice && <div className="notice" role="status">{notice}</div>}
          <div className="composer-wrap">
            <div className="composer-actions"><span>Explicit actions only</span><button type="button" className="mark-button" onClick={() => void markRead()} disabled={!platform || !conversationId.trim() || busy}>Mark read</button></div>
            <form className="composer" onSubmit={sendMessage}><textarea aria-label="Message body" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Write a message…" disabled={!platform || !conversationId.trim() || busy} rows={3} /><div className="composer-bottom"><span>Sending makes a direct API request. No automatic retries.</span><button type="submit" disabled={!platform || !conversationId.trim() || !draft.trim() || busy}>{busy ? "Working…" : "Send message <"}</button></div></form>
          </div>
        </section>
      </section>
      <footer><span>OptaReach Unibox API Client</span><span>API key stays server-side · <a href="https://docs.optareach.com/api-reference/inbox/list-conversations" target="_blank" rel="noreferrer">API reference ↗</a></span></footer>
    </main>
  );
}
