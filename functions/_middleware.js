// Private friends mode. If the ACCESS_CODE setting exists, every page and API call
// needs the code first. Delete ACCESS_CODE and the site is public again.
import { checkRate } from "../lib/guide.js";

const COOKIE = "tc_access";
const MAX_AGE = 60 * 60 * 24 * 30;
const enc = new TextEncoder();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

async function tokenFor(code) {
  const key = await crypto.subtle.importKey("raw", enc.encode(code), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, enc.encode("traders-compass-access-v1")));
}
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}
function getCookie(request, name) {
  for (const part of (request.headers.get("cookie") || "").split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return "";
}
function withNoIndex(res) {
  const r = new Response(res.body, res);
  r.headers.set("x-robots-tag", "noindex, nofollow");
  return r;
}

function gatePage(message, status) {
  const note = message ? `<p class="e" role="alert">${message}</p>` : "";
  const html = `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Traders Compass</title>
<style>
:root{--bg:#F4F6FA;--s:#fff;--ink:#0E1A2F;--ink2:#3F4E69;--line:#D8DFEA;--ac:#1B4FD1;--aci:#fff;--bad:#A92B1F;color-scheme:light}
@media (prefers-color-scheme:dark){:root{--bg:#0A111F;--s:#111A2D;--ink:#E8EDF8;--ink2:#AEB9D0;--line:#243350;--ac:#7AA2FF;--aci:#0A111F;--bad:#FF9588;color-scheme:dark}}
*{box-sizing:border-box}body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:15px/1.55 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;padding:16px}
main{width:100%;max-width:380px;background:var(--s);border:1px solid var(--line);border-radius:12px;padding:26px}
h1{font-size:20px;margin:0 0 6px;letter-spacing:-.01em}p{margin:0 0 14px;color:var(--ink2)}
label{display:block;font-size:13px;font-weight:600;margin-bottom:4px}
input{width:100%;padding:10px 12px;border:1px solid var(--line);border-radius:8px;background:var(--bg);color:var(--ink);font:inherit}
button{margin-top:12px;width:100%;padding:10px;border-radius:8px;border:0;background:var(--ac);color:var(--aci);font:inherit;font-weight:600;cursor:pointer}
.e{color:var(--bad);margin:10px 0 0}input:focus-visible,button:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
</style></head><body><main>
<h1>Traders Compass</h1><p>This is a private preview. Enter the access code you were given.</p>
<form method="post" action="/__gate"><label for="c">Access code</label><input id="c" name="code" type="password" autocomplete="off" required autofocus><button type="submit">Continue</button></form>${note}
</main></body></html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" },
  });
}

export async function onRequest({ request, env, next }) {
  const code = (env.ACCESS_CODE || "").trim();
  if (!code) return next(); // public mode

  const url = new URL(request.url);
  const expected = await tokenFor(code);

  if (safeEqual(getCookie(request, COOKIE), expected)) return withNoIndex(await next());

  if (url.pathname === "/robots.txt") {
    return new Response("User-agent: *\nDisallow: /\n", { headers: { "content-type": "text/plain; charset=utf-8" } });
  }

  if (url.pathname === "/__gate" && request.method === "POST") {
    const ip = request.headers.get("cf-connecting-ip") || "unknown";
    if (checkRate("gate:" + ip, Date.now(), 8, 30)) {
      return gatePage("Too many tries. Please wait a few minutes.", 429);
    }
    let given = "";
    try {
      given = String((await request.formData()).get("code") || "").trim();
    } catch {}
    if (given && safeEqual(await tokenFor(given), expected)) {
      return new Response(null, {
        status: 303,
        headers: {
          location: "/",
          "cache-control": "no-store",
          "set-cookie": `${COOKIE}=${expected}; Path=/; Max-Age=${MAX_AGE}; HttpOnly; Secure; SameSite=Lax`,
        },
      });
    }
    return gatePage("That code isn't right. Check it and try again.", 401);
  }

  if (url.pathname.startsWith("/api/")) {
    return new Response(JSON.stringify({ error: "An access code is needed.", code: "gate" }), {
      status: 401,
      headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" },
    });
  }
  return gatePage("", 401);
}
