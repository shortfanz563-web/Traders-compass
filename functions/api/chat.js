// POST /api/chat  ->  streams the Compass Guide's reply as plain text.
// Runs on Cloudflare Pages Functions. The API key lives only in the
// ANTHROPIC_API_KEY secret and never reaches the browser.
import {
  InputError,
  MAX_BODY_CHARS,
  buildSystem,
  checkRate,
  cleanInput,
  textFromSSE,
} from "../../lib/guide.js";

const DEFAULT_MODEL = "claude-haiku-5-5";

// Anthropic's basic web search tool: at most 3 searches per answer.
const SEARCH_TOOL = {
  type: "web_search_20250305",
  name: "web_search",
  max_uses: 3,
  user_location: { type: "approximate", country: "AU", timezone: "Australia/Sydney" },
};

function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers },
  });
}

export async function onRequest({ request, env }) {
  if (request.method !== "POST") return json(405, { error: "Use POST." }, { allow: "POST" });

  // Only this site may call the endpoint from a browser.
  const origin = request.headers.get("origin");
  if (origin) {
    let same = false;
    try {
      same = new URL(origin).host === new URL(request.url).host;
    } catch {}
    const extra = (env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean);
    if (!same && !extra.includes(origin)) return json(403, { error: "Not allowed." });
  }

  if (!env.ANTHROPIC_API_KEY) {
    return json(503, { error: "The guide is not switched on yet.", code: "not_configured" });
  }

  const ip = request.headers.get("cf-connecting-ip") || "unknown";
  const wait = checkRate(ip);
  if (wait) {
    return json(
      429,
      { error: "That is a lot of questions in a short time. Please wait a few minutes and try again.", code: "rate_limited" },
      { "retry-after": String(wait) },
    );
  }

  let clean;
  try {
    const text = await request.text();
    if (text.length > MAX_BODY_CHARS) throw new InputError("That message is too long.", 413);
    let raw;
    try {
      raw = JSON.parse(text);
    } catch {
      throw new InputError("Invalid request.");
    }
    clean = cleanInput(raw);
  } catch (e) {
    if (e instanceof InputError) return json(e.status, { error: e.message });
    throw e;
  }

  // The preview prompt only ever applies behind the access code, so a missing or blank
  // ACCESS_CODE can never leave it switched on for the public.
  const preview = env.FRIENDS_PREVIEW === "1" && Boolean((env.ACCESS_CODE || "").trim());
  // Web search is on unless WEB_SEARCH is set to 0. Each visitor gets a small daily
  // allowance of search-enabled answers, then the guide answers without searching.
  const useSearch = env.WEB_SEARCH !== "0" && checkRate("search:" + ip, Date.now(), 6, 20) === 0;

  const call = (search) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: env.ANTHROPIC_MODEL || DEFAULT_MODEL,
        max_tokens: search ? 800 : 600,
        stream: true,
        system: buildSystem(clean, { preview, search }),
        messages: clean.messages,
        ...(search ? { tools: [SEARCH_TOOL] } : {}),
      }),
    });

  let upstream;
  try {
    upstream = await call(useSearch);
    // If web search is switched off on the Anthropic account, ask again without it.
    if (useSearch && upstream.status === 400) upstream = await call(false);
  } catch {
    return json(502, { error: "The guide could not be reached. Please try again.", code: "upstream_unreachable" });
  }

  if (!upstream.ok || !upstream.body) {
    // Log the status only. Never log what people typed.
    console.log("anthropic status", upstream.status);
    const busy = upstream.status === 429 || upstream.status === 529 || upstream.status >= 500;
    return json(busy ? 503 : 502, {
      error: busy ? "The guide is busy right now. Please try again in a minute." : "The guide is unavailable right now.",
      code: "upstream_error",
    });
  }

  return new Response(textFromSSE(upstream.body), {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
