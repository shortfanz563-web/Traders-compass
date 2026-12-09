// Cloudflare Workers entry point. It runs the same code as the Pages Functions in
// /functions, so the site works on either a Workers or a Pages project.
import { onRequest as gate } from "./functions/_middleware.js";
import { onRequest as chat } from "./functions/api/chat.js";
import { onRequest as config } from "./functions/api/config.js";

export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const next = async () => {
      if (path === "/api/chat") return chat({ request, env });
      if (path === "/api/config") return config({ request, env });
      return env.ASSETS.fetch(request);
    };
    return gate({ request, env, next });
  },
};
