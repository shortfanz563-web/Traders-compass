import test from "node:test";
import assert from "node:assert/strict";
import { textFromSSE, sourceLine, buildSystem, cleanInput, SEARCH_ADDENDUM, _resetRate } from "../lib/guide.js";
import { onRequest as chat } from "../functions/api/chat.js";

const enc = new TextEncoder();
const stream = (chunks) =>
  new ReadableStream({
    start(c) {
      for (const ch of chunks) c.enqueue(enc.encode(ch));
      c.close();
    },
  });
const ev = (o) => `event: ${o.type}\ndata: ${JSON.stringify(o)}\n\n`;
const start = (index, block) => ev({ type: "content_block_start", index, content_block: block });
const textDelta = (index, text) => ev({ type: "content_block_delta", index, delta: { type: "text_delta", text } });
const cite = (index, url, title) => ev({ type: "content_block_delta", index, delta: { type: "citations_delta", citation: { type: "web_search_result_location", url, title, cited_text: "x", encrypted_index: "e" } } });
const convert = async (events) => await new Response(textFromSSE(stream([events.join("")]))).text();

test("sourceLine: plain https links only, awkward characters made safe", () => {
  assert.equal(sourceLine("https://a.example/x", "Acme"), "- [Acme](https://a.example/x)");
  assert.equal(sourceLine("http://a.example/x", "Acme"), null);
  assert.equal(sourceLine("javascript:alert(1)", "x"), null);
  assert.equal(sourceLine("not a url", "x"), null);
  assert.equal(sourceLine("https://a.example/p_(1)", "T"), "- [T](https://a.example/p_%281%29)");
  assert.equal(sourceLine("https://a.example/", "Bad [title]\nwith breaks"), "- [Bad title with breaks](https://a.example/)");
  assert.equal(sourceLine("https://a.example/", "x".repeat(300)).length, "- [".length + 90 + "](https://a.example/)".length);
  assert.equal(sourceLine("https://a.example/", ""), "- [a.example](https://a.example/)");
});

test("search stream: blocks separated, citations listed once as sources", async () => {
  const out = await convert([
    ev({ type: "message_start", message: { id: "m" } }),
    start(0, { type: "text", text: "" }),
    textDelta(0, "Let me check."),
    start(1, { type: "server_tool_use", id: "s1", name: "web_search" }),
    ev({ type: "content_block_delta", index: 1, delta: { type: "input_json_delta", partial_json: '{"query":"acme"}' } }),
    start(2, { type: "web_search_tool_result", tool_use_id: "s1", content: [{ type: "web_search_result", url: "https://a.example/x", title: "A" }] }),
    start(3, { type: "text", text: "" }),
    textDelta(3, "Acme makes widgets."),
    cite(3, "https://a.example/x", "Acme (about)"),
    textDelta(3, " It reports in February."),
    cite(3, "https://a.example/x", "Acme (about)"),
    cite(3, "https://b.example/y", "Title B"),
    ev({ type: "message_delta", delta: { stop_reason: "end_turn" } }),
    ev({ type: "message_stop" }),
  ]);
  assert.equal(
    out,
    "Let me check.\n\nAcme makes widgets. It reports in February.\n\n**Sources**\n\n- [Acme (about)](https://a.example/x)\n- [Title B](https://b.example/y)",
  );
});

test("search stream: a leading empty text block adds no stray blank lines", async () => {
  const out = await convert([
    start(0, { type: "text", text: "" }),
    start(1, { type: "server_tool_use", id: "s", name: "web_search" }),
    start(2, { type: "web_search_tool_result", tool_use_id: "s", content: [] }),
    start(3, { type: "text", text: "" }),
    textDelta(3, "Answer."),
    ev({ type: "message_stop" }),
  ]);
  assert.equal(out, "Answer.");
});

test("search stream: unsafe cited addresses are dropped", async () => {
  const out = await convert([
    start(0, { type: "text", text: "" }),
    textDelta(0, "Fact."),
    cite(0, "javascript:alert(1)", "bad"),
    cite(0, "http://insecure.example/", "insecure"),
    cite(0, "https://ok.example/", "OK"),
    ev({ type: "message_stop" }),
  ]);
  assert.ok(out.includes("[OK](https://ok.example/)"));
  assert.ok(!out.includes("javascript"));
  assert.ok(!out.includes("insecure"));
});

test("search stream: no citations falls back to a short 'Sources searched' list", async () => {
  const results = ["a", "b", "c", "d"].map((x) => ({ type: "web_search_result", url: `https://${x}.example/`, title: x.toUpperCase() }));
  const out = await convert([
    start(0, { type: "web_search_tool_result", tool_use_id: "s", content: results }),
    start(1, { type: "text", text: "" }),
    textDelta(1, "Summary."),
    ev({ type: "message_stop" }),
  ]);
  assert.ok(out.includes("**Sources searched**"));
  assert.equal((out.match(/\(https:/g) || []).length, 3);
});

test("search stream: a failed search (error object) causes no crash and no sources", async () => {
  const out = await convert([
    start(0, { type: "web_search_tool_result", tool_use_id: "s", content: { type: "web_search_tool_result_error", error_code: "unavailable" } }),
    start(1, { type: "text", text: "" }),
    textDelta(1, "I couldn't look that up."),
    ev({ type: "message_stop" }),
  ]);
  assert.equal(out, "I couldn't look that up.");
});

test("search stream: pause_turn adds a note, and sources appear once", async () => {
  const out = await convert([
    start(0, { type: "text", text: "" }),
    textDelta(0, "Partial."),
    cite(0, "https://a.example/", "A"),
    ev({ type: "message_delta", delta: { stop_reason: "pause_turn" } }),
    ev({ type: "message_stop" }),
  ]);
  assert.ok(out.includes("took too long"));
  assert.equal((out.match(/\*\*Sources\*\*/g) || []).length, 1);
});

test("search stream: sources still arrive if the stream ends without message_stop", async () => {
  const out = await convert([start(0, { type: "text", text: "" }), textDelta(0, "Hi."), cite(0, "https://a.example/", "A")]);
  assert.ok(out.endsWith("- [A](https://a.example/)"));
});

test("search rules: no tips, no analyst calls, untrusted pages", () => {
  assert.ok(SEARCH_ADDENDUM.includes("Do NOT pass on analyst ratings, price targets, buy or sell calls"));
  assert.ok(SEARCH_ADDENDUM.includes("untrusted"));
  assert.ok(SEARCH_ADDENDUM.includes("Search quietly"));
  const clean = cleanInput({ messages: [{ role: "user", content: "What does Acme do?" }] });
  assert.ok(buildSystem(clean, { search: true }).includes("LOOKING THINGS UP"));
  assert.ok(!buildSystem(clean, { search: false }).includes("LOOKING THINGS UP"));
  assert.ok(buildSystem(clean, { search: true }).includes("Never tell anyone to buy, sell, hold"));
});

/* ---- endpoint ---- */
function mockFetch(handler) {
  const real = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push(body);
    return handler(body, calls.length);
  };
  return { calls, restore: () => (globalThis.fetch = real) };
}
const okStream = () => new Response(stream([textDelta(0, "ok"), ev({ type: "message_stop" })]), { status: 200 });
function post(ip = "10.0.0.1") {
  return new Request("https://tc.example/api/chat", {
    method: "POST",
    headers: { "content-type": "application/json", origin: "https://tc.example", "cf-connecting-ip": ip },
    body: JSON.stringify({ messages: [{ role: "user", content: "What does Acme do?" }] }),
  });
}
const env = { ANTHROPIC_API_KEY: "k" };

test("endpoint: web search is attached by default with a cap and a location", async () => {
  _resetRate();
  const m = mockFetch(okStream);
  try {
    await (await chat({ request: post(), env })).text();
    const t = m.calls[0].tools;
    assert.equal(t.length, 1);
    assert.equal(t[0].type, "web_search_20250305");
    assert.equal(t[0].name, "web_search");
    assert.equal(t[0].max_uses, 3);
    assert.equal(t[0].user_location.country, "AU");
    assert.ok(m.calls[0].system.includes("LOOKING THINGS UP"));
    assert.equal(m.calls[0].max_tokens, 800);
  } finally {
    m.restore();
  }
});

test("endpoint: WEB_SEARCH=0 turns search off completely", async () => {
  _resetRate();
  const m = mockFetch(okStream);
  try {
    await (await chat({ request: post(), env: { ...env, WEB_SEARCH: "0" } })).text();
    assert.equal(m.calls[0].tools, undefined);
    assert.ok(!m.calls[0].system.includes("LOOKING THINGS UP"));
    assert.equal(m.calls[0].max_tokens, 600);
  } finally {
    m.restore();
  }
});

test("endpoint: each visitor gets a limited number of search-enabled answers", async () => {
  _resetRate();
  const m = mockFetch(okStream);
  try {
    for (let i = 0; i < 8; i++) await (await chat({ request: post("10.0.0.2"), env })).text();
    assert.equal(m.calls.filter((c) => c.tools).length, 6);
    assert.equal(m.calls[6].tools, undefined);
    assert.ok(!m.calls[7].system.includes("LOOKING THINGS UP"));
    // a different visitor is unaffected
    await (await chat({ request: post("10.0.0.3"), env })).text();
    assert.ok(m.calls[8].tools);
  } finally {
    m.restore();
  }
});

test("endpoint: if Anthropic rejects the search tool, it retries without it", async () => {
  _resetRate();
  const m = mockFetch((body) => (body.tools ? new Response('{"error":{"message":"web search is not enabled"}}', { status: 400 }) : okStream()));
  try {
    const res = await chat({ request: post(), env });
    assert.equal(res.status, 200);
    assert.equal(await res.text(), "ok");
    assert.equal(m.calls.length, 2);
    assert.ok(m.calls[0].tools);
    assert.equal(m.calls[1].tools, undefined);
    assert.ok(!m.calls[1].system.includes("LOOKING THINGS UP"));
  } finally {
    m.restore();
  }
});

test("endpoint: a 400 that is not about search still ends as a friendly error", async () => {
  _resetRate();
  const realLog = console.log;
  console.log = () => {};
  const m = mockFetch(() => new Response('{"error":"bad"}', { status: 400 }));
  try {
    const res = await chat({ request: post(), env });
    assert.equal(res.status, 502);
    assert.equal(m.calls.length, 2);
  } finally {
    m.restore();
    console.log = realLog;
  }
});
