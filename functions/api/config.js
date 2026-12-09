// GET /api/config -> tells the page which mode this copy of the site is in.
// The mode comes only from server settings, never from the browser.
export async function onRequest({ request, env }) {
  if (request.method !== "GET") {
    return new Response(JSON.stringify({ error: "Use GET." }), { status: 405, headers: { allow: "GET", "content-type": "application/json" } });
  }
  return new Response(
    JSON.stringify({
      preview: env.FRIENDS_PREVIEW === "1" && Boolean((env.ACCESS_CODE || "").trim()),
      gated: Boolean((env.ACCESS_CODE || "").trim()),
    }),
    { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } },
  );
}
