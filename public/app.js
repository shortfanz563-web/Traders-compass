(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;
  const LISTS = window.TC_LISTS || { tiers: [] };
  const state = { symbol: null, label: null, tier: null, tab: "chart", preview: false };

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  const money = (n) => "$" + Number(n).toLocaleString("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const num = (id) => {
    const v = $(id).value.trim();
    if (v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };

  /* ---------- Theme ---------- */
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : mq.matches);
  const theme = () => (isDark() ? "dark" : "light");
  function syncThemeButton() {
    $("themeBtn").setAttribute("aria-pressed", String(isDark()));
    $("themeBtn").textContent = isDark() ? "Light mode" : "Dark mode";
  }
  $("themeBtn").addEventListener("click", () => {
    root.dataset.theme = isDark() ? "light" : "dark";
    syncThemeButton();
    mountTape();
    mountResearch();
  });
  if (mq.addEventListener) {
    mq.addEventListener("change", () => {
      if (!root.dataset.theme) {
        syncThemeButton();
        mountTape();
        mountResearch();
      }
    });
  }

  /* ---------- TradingView widgets (free, made for public sites) ---------- */
  const TV_BASE = "https://s3.tradingview.com/external-embedding/embed-widget-";
  function mountWidget(host, name, config) {
    host.replaceChildren();
    const box = el("div", "tradingview-widget-container tv-box");
    const slot = el("div", "tradingview-widget-container__widget tv-slot");
    const credit = el("div", "tradingview-widget-copyright tv-credit");
    const a = el("a", null, "Track all markets on TradingView");
    a.href = "https://www.tradingview.com/";
    a.target = "_blank";
    a.rel = "noopener nofollow";
    credit.append(a);
    const s = document.createElement("script");
    s.async = true;
    s.src = TV_BASE + name + ".js";
    s.text = JSON.stringify(config);
    box.append(slot, credit, s);
    host.append(box);
  }

  const WIDGETS = {
    info: (sym) => ["symbol-info", { symbol: sym, width: "100%", locale: "en", colorTheme: theme(), isTransparent: true }],
    chart: (sym) => ["advanced-chart", { autosize: true, symbol: sym, interval: "D", timezone: "Etc/UTC", theme: theme(), style: "1", locale: "en", allow_symbol_change: false, calendar: false, support_host: "https://www.tradingview.com" }],
    technicals: (sym) => ["technical-analysis", { interval: "1D", width: "100%", height: "100%", isTransparent: true, symbol: sym, showIntervalTabs: true, displayMode: "single", locale: "en", colorTheme: theme() }],
    company: (sym) => ["symbol-profile", { width: "100%", height: "100%", isTransparent: true, symbol: sym, colorTheme: theme(), locale: "en" }],
    financials: (sym) => ["financials", { isTransparent: true, largeChartUrl: "", displayMode: "adaptive", width: "100%", height: "100%", colorTheme: theme(), symbol: sym, locale: "en" }],
    news: (sym) => ["timeline", { feedMode: "symbol", symbol: sym, isTransparent: true, displayMode: "regular", width: "100%", height: "100%", colorTheme: theme(), locale: "en" }],
  };

  function mountTape() {
    mountWidget($("tape"), "ticker-tape", {
      symbols: [
        { proName: "FOREXCOM:SPXUSD", title: "S&P 500" },
        { proName: "FOREXCOM:NSXUSD", title: "Nasdaq 100" },
        { proName: "FX_IDC:AUDUSD", title: "AUD/USD" },
        { proName: "BITSTAMP:BTCUSD", title: "Bitcoin" },
        { proName: "OANDA:XAUUSD", title: "Gold" },
      ],
      showSymbolLogo: false,
      isTransparent: true,
      displayMode: "adaptive",
      colorTheme: theme(),
      locale: "en",
    });
  }

  function mountMain() {
    if (!state.symbol) return;
    const [name, cfg] = WIDGETS[state.tab](state.symbol);
    mountWidget($("tvMain"), name, cfg);
  }
  function mountResearch() {
    if (!state.symbol) return;
    const [name, cfg] = WIDGETS.info(state.symbol);
    mountWidget($("tvInfo"), name, cfg);
    mountMain();
  }

  /* ---------- Symbols and size groups ---------- */
  function tierOf(sym) {
    for (const t of LISTS.tiers) if (t.symbols.some(([s]) => s.toUpperCase() === sym)) return t.id;
    return null;
  }
  function renderTiers() {
    const host = $("tiers");
    host.replaceChildren();
    LISTS.tiers.forEach((t) => {
      const card = el("article", "tier");
      const top = el("div", "tier-top");
      top.append(el("h3", null, t.name));
      const dots = el("span", "dots");
      dots.setAttribute("role", "img");
      dots.setAttribute("aria-label", "Size " + t.dots + " of 3");
      for (let i = 1; i <= 3; i++) dots.append(el("i", i <= t.dots ? "on" : ""));
      top.append(dots);
      const ul = el("ul");
      t.expect.forEach((x) => ul.append(el("li", null, x)));
      const chips = el("div", "chips");
      t.symbols.forEach(([sym, name]) => {
        const b = el("button", "sym");
        b.type = "button";
        b.dataset.sym = sym.toUpperCase();
        b.dataset.tier = t.id;
        b.setAttribute("aria-pressed", "false");
        b.append(el("b", null, sym.includes(":") ? sym.split(":")[1] : sym), el("span", null, name));
        chips.append(b);
      });
      card.append(top, el("p", "tag", t.tagline), ul, el("div", "lab", "Example symbols"), chips);
      host.append(card);
    });
  }
  $("tiers").addEventListener("click", (e) => {
    const b = e.target.closest(".sym");
    if (b) selectSymbol(b.dataset.sym, { tier: b.dataset.tier, scroll: true });
  });

  function selectSymbol(raw, opts = {}) {
    const sym = String(raw || "").replace(/\s+/g, "").toUpperCase();
    const err = $("symErr");
    if (!/^[A-Z0-9._:!-]{1,30}$/.test(sym)) {
      err.textContent = "Enter a symbol using letters and numbers, for example AAPL, or ASX:BHP for an Australian share.";
      err.hidden = false;
      return;
    }
    err.hidden = true;
    state.symbol = sym;
    state.tier = opts.tier || tierOf(sym);
    const short = sym.includes(":") ? sym.split(":")[1] : sym;
    $("symTitle").textContent = short;
    $("symSub").textContent = state.tier ? "From the " + state.tier + " group. Switch views with the tabs." : "Switch views with the tabs.";
    $("symIn").value = "";
    $("tvLink").href = "https://www.tradingview.com/chart/?symbol=" + encodeURIComponent(sym);
    document.querySelectorAll(".sym").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.sym === sym)));
    try { history.replaceState(null, "", "#" + encodeURIComponent(sym)); } catch (_) {}
    updateStarters();
    mountResearch();
    if (opts.scroll) $("research").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }
  $("symForm").addEventListener("submit", (e) => {
    e.preventDefault();
    selectSymbol($("symIn").value, { scroll: false });
  });

  /* Tabs */
  const tabButtons = Array.from(document.querySelectorAll("#tabs [role=tab]"));
  function setTab(name, focus) {
    state.tab = name;
    tabButtons.forEach((b) => {
      const on = b.dataset.tab === name;
      b.setAttribute("aria-selected", String(on));
      b.tabIndex = on ? 0 : -1;
      if (on) {
        $("tvMain").setAttribute("aria-labelledby", b.id);
        if (focus) b.focus();
      }
    });
    $("tabNote").hidden = name !== "technicals";
    mountMain();
  }
  tabButtons.forEach((b, i) => {
    b.addEventListener("click", () => setTab(b.dataset.tab));
    b.addEventListener("keydown", (e) => {
      let j = null;
      if (e.key === "ArrowRight") j = (i + 1) % tabButtons.length;
      if (e.key === "ArrowLeft") j = (i - 1 + tabButtons.length) % tabButtons.length;
      if (e.key === "Home") j = 0;
      if (e.key === "End") j = tabButtons.length - 1;
      if (j != null) {
        e.preventDefault();
        setTab(tabButtons[j].dataset.tab, true);
      }
    });
  });

  /* ---------- Position size ---------- */
  function calcState() {
    return { account: num("acct"), riskPct: num("riskPct"), entry: num("entry"), stop: num("stop"), target: num("target") };
  }
  function calcResult(k) {
    if (!(k.account > 0 && k.riskPct > 0 && k.entry > 0 && k.stop > 0)) return { kind: "empty" };
    if (k.stop >= k.entry) return { kind: "badstop" };
    const riskBudget = (k.account * k.riskPct) / 100;
    const perShare = k.entry - k.stop;
    const byRisk = Math.floor(riskBudget / perShare);
    const byCash = Math.floor(k.account / k.entry);
    const shares = Math.min(byRisk, byCash);
    return { kind: shares < 1 ? "toosmall" : "ok", riskBudget, perShare, byRisk, byCash, shares };
  }
  function renderCalc() {
    const k = calcState();
    const r = calcResult(k);
    const out = $("calcOut");
    out.replaceChildren();
    const p = (html) => {
      const n = el("p");
      n.innerHTML = html;
      out.append(n);
      return n;
    };
    if (r.kind === "empty") return p("Enter your trading money, entry price and stop price to see a position size.");
    if (r.kind === "badstop") return p("For a buy, the stop price must be below the entry price.");
    if (r.kind === "toosmall" && r.byCash < 1) {
      return p("One share costs <b>" + money(k.entry) + "</b>, which is more than your trading money of <b>" + money(k.account) + "</b>. Some brokers sell fractions of a share.");
    }
    if (r.kind === "toosmall") {
      return p("One share risks <b>" + money(r.perShare) + "</b> to your stop, which is more than your risk limit of <b>" + money(r.riskBudget) + "</b>. A tighter stop, a lower-priced share, or a smaller risk limit changes this. Some brokers sell fractions of a share.");
    }
    const cost = r.shares * k.entry;
    const loss = r.shares * r.perShare;
    p("About <b>" + r.shares + " share" + (r.shares === 1 ? "" : "s") + "</b> costing <b>" + money(cost) + "</b> (" + ((cost / k.account) * 100).toFixed(0) + "% of your trading money).");
    p("If the price falls to your stop you lose about <b>" + money(loss) + "</b> (" + ((loss / k.account) * 100).toFixed(2) + "% of your trading money), before fees.");
    if (k.target != null && k.target > k.entry) {
      const rr = (k.target - k.entry) / r.perShare;
      p("At your target the gain is about <b>" + money(r.shares * (k.target - k.entry)) + "</b>, a reward of <b>" + rr.toFixed(1) + "</b> for every 1 you risk.");
    }
    if (r.byCash < r.byRisk) p('<span class="warn">Your cash, not your risk limit, caps this size.</span>');
    if (cost / k.account > 0.25) p('<span class="warn">This puts more than a quarter of your trading money in one share.</span>');
    p("Real prices can jump past a stop, so a real loss can be bigger.");
  }
  ["acct", "riskPct", "entry", "stop", "target"].forEach((id) => $(id).addEventListener("input", renderCalc));

  /* ---------- Guide ---------- */
  const log = $("log");
  let chat = [];
  let busy = false;

  const profile = () => {
    const p = { experience: $("pExp").value, money: num("pMoney") ?? num("acct") };
    if (state.preview) {
      p.horizon = $("pHor").value;
      p.comfort = $("pCom").value;
    }
    return p;
  };

  /* Friends preview: only switched on by the server (FRIENDS_PREVIEW=1). */
  function updateSuggest() {
    const box = $("suggest");
    if (!state.preview) {
      box.hidden = true;
      return;
    }
    const exp = { new: 0, some: 1, experienced: 2 }[$("pExp").value] ?? 0;
    const com = { low: 0, medium: 1, high: 2 }[$("pCom").value] ?? 0;
    const score = exp + com;
    const id = score <= 1 ? "large" : score <= 3 ? "medium" : "small";
    const t = LISTS.tiers.find((x) => x.id === id);
    box.replaceChildren();
    const how = { large: "tends to swing the least of the three", medium: "sits in the middle for day-to-day swings", small: "tends to swing the most of the three" }[id];
    box.append("Friends preview: for answers like yours, the ", el("b", null, (t ? t.name : id) + " group"), " " + how + ". Use that as a starting point for your own reading. General information only; not advice, and not a statement that it suits you.");
    box.append(el("small", null, "Friends preview feature. Not part of the public version."));
    box.hidden = false;
  }
  function applyConfig(cfg) {
    state.preview = !!cfg.preview;
    document.querySelectorAll("[data-preview]").forEach((n) => (n.hidden = !state.preview));
    $("friendsBar").hidden = !(cfg.gated || cfg.preview);
    updateSuggest();
    updateStarters();
  }
  ["pExp", "pHor", "pCom"].forEach((id) => $(id).addEventListener("change", updateSuggest));
  const short = () => (state.symbol ? (state.symbol.includes(":") ? state.symbol.split(":")[1] : state.symbol) : null);

  function updateStarters() {
    const s = short();
    const items = ["How much should I risk on one trade?", "Walk me through my position size", s ? "What should I look at when researching " + s + "?" : "What should I check before I buy a share?", "What does volatility mean?"];
    if (s) items.splice(2, 0, "What does " + s + " do, and what is the latest news?");
    if (state.preview) items.splice(1, 0, "Which size group should I start researching?");
    const host = $("starters");
    host.replaceChildren();
    items.forEach((t) => {
      const b = el("button", null, t);
      b.type = "button";
      host.append(b);
    });
  }
  $("starters").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (b) ask(b.textContent);
  });

  const LINK = /^\[([^\]]+)\]\((https:\/\/[^)\s]+)\)$/;
  function inline(parent, s) {
    s.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(https:\/\/[^)\s]+\))/g).forEach((part) => {
      const m = part.match(LINK);
      if (/^\*\*[^*]+\*\*$/.test(part)) {
        parent.append(el("strong", null, part.slice(2, -2)));
      } else if (m) {
        let ok = false;
        try {
          ok = new URL(m[2]).protocol === "https:";
        } catch (_) {}
        if (ok) {
          let host = "";
          try { host = new URL(m[2]).hostname.replace(/^www\./, ""); } catch (_) {}
          const a = el("a", null, m[1] + (host && !m[1].toLowerCase().includes(host) ? " (" + host + ")" : ""));
          a.href = m[2];
          a.target = "_blank";
          a.rel = "noopener noreferrer nofollow";
          parent.append(a);
        } else {
          parent.append(document.createTextNode(part));
        }
      } else if (part) {
        parent.append(document.createTextNode(part));
      }
    });
  }
  function renderRich(node, text) {
    node.replaceChildren();
    text.replace(/\r/g, "").split(/\n{2,}/).forEach((block) => {
      const lines = block.split("\n").filter((l) => l.trim() !== "");
      if (!lines.length) return;
      if (lines.every((l) => /^\s*[-•*]\s+/.test(l))) {
        const ul = el("ul");
        lines.forEach((l) => {
          const li = el("li");
          inline(li, l.replace(/^\s*[-•*]\s+/, ""));
          ul.append(li);
        });
        node.append(ul);
      } else {
        const p = el("p");
        lines.forEach((l, i) => {
          if (i) p.append(document.createElement("br"));
          inline(p, l);
        });
        node.append(p);
      }
    });
  }
  function addMsg(role) {
    const m = el("div", "msg " + role);
    const t = el("div", "txt");
    m.append(t);
    let meta = null;
    if (role === "bot") {
      meta = el("div", "meta");
      m.append(meta);
    }
    log.append(m);
    log.scrollTop = log.scrollHeight;
    return { t, meta };
  }

  const SELF_HARM = /(suicid|kill myself|end my life|end it all|want to die|hurt myself|self[- ]?harm)/i;
  const SAFETY_REPLY =
    "I'm really sorry you're going through this. Please put trading aside for now and talk to someone who can help.\n\nIf you're in Australia, Lifeline is available any time on 13 11 14, and in an emergency you can call 000. If you're somewhere else, please contact your local emergency number or crisis line.\n\nYou don't have to handle this alone.";

  async function askServer(bot) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 45000);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: ctl.signal,
        body: JSON.stringify({
          messages: chat.slice(-10),
          profile: profile(),
          context: { symbol: state.symbol, tier: state.tier, calc: calcState() },
        }),
      });
      if (!res.ok) {
        let info = {};
        try { info = await res.json(); } catch (_) {}
        const e = new Error(info.error || "Request failed");
        e.code = info.code || "http_" + res.status;
        throw e;
      }
      let acc = "";
      if (res.body && res.body.getReader) {
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += dec.decode(value, { stream: true });
          bot.t.classList.remove("typing");
          renderRich(bot.t, acc);
          log.scrollTop = log.scrollHeight;
        }
        acc += dec.decode();
      } else {
        acc = await res.text();
      }
      if (!acc.trim()) {
        const e = new Error("empty");
        e.code = "empty";
        throw e;
      }
      return acc.trim();
    } finally {
      clearTimeout(timer);
    }
  }

  async function ask(text) {
    text = String(text || "").trim().slice(0, 1200);
    if (!text || busy) return;
    busy = true;
    $("askBtn").disabled = true;
    log.setAttribute("aria-busy", "true");
    addMsg("user").t.textContent = text;
    chat.push({ role: "user", content: text });
    const bot = addMsg("bot");
    bot.t.classList.add("typing");
    let reply;
    let meta;
    try {
      if (SELF_HARM.test(text)) {
        reply = SAFETY_REPLY;
        meta = "Support information";
      } else {
        try {
          reply = await askServer(bot);
          meta = "Compass Guide (AI). General information, not personal advice. It can make mistakes.";
        } catch (err) {
          if (err && err.code === "rate_limited") {
            reply = err.message;
            meta = "";
          } else {
            reply = localReply(text);
            meta = "Basic guide: the AI guide isn't reachable right now. General information, not personal advice.";
          }
        }
      }
      bot.t.classList.remove("typing");
      renderRich(bot.t, reply);
      bot.meta.textContent = meta;
      chat.push({ role: "assistant", content: reply });
      chat = chat.slice(-12);
    } finally {
      bot.t.classList.remove("typing");
      busy = false;
      $("askBtn").disabled = false;
      log.removeAttribute("aria-busy");
      log.scrollTop = log.scrollHeight;
    }
  }
  $("askForm").addEventListener("submit", (e) => {
    e.preventDefault();
    if (busy) return;
    const v = $("askIn").value;
    $("askIn").value = "";
    ask(v);
  });

  /* Basic guide, used when the AI guide can't be reached. It teaches concepts and
     does the maths. It never suggests a product. */
  function localReply(q) {
    const t = q.toLowerCase();
    const has = (re) => re.test(t);
    const m = profile().money;
    const onePct = m ? money(m * 0.01) : null;

    if (has(/(should i (buy|sell|hold|invest|short|get into)|is .* a good (buy|stock|share|investment)|best (stock|share|etf|investment)|recommend|which (stock|share|etf)|what (stock|share|etf)s?\b.*\b(buy|pick|invest)|hot tip|tip for)/)) {
      return "I can't tell you what to buy, sell or hold, and I can't say what suits you. What I can do is help you test an idea yourself.\n\n- Write down why you want the trade and what would prove you wrong.\n- Pick a stop price and use the position size tool so a loss is survivable.\n- Check earnings dates, volume and fees on the tabs above.\n\nA licensed financial adviser can give advice about your own situation.";
    }
    if (has(/(what does .* do|what is .* company|who is|latest news|recent news|what happened|earnings date|when (does|is) .* report)/)) {
      return "I can't look that up right now. The tabs above can: **Company** shows what the business does, **News** shows recent headlines, and **Financials** covers its results. Check the earnings date before you trade.";
    }
    if (has(/(borrow|loan|credit card|rent money|all my savings|everything i have|can'?t afford to lose|desperate|win (it )?back|recover (my )?loss|double down)/)) {
      return "That is a risky place to trade from. Only trade money you can afford to lose, and never money for rent, bills or emergencies. Trying to win losses back usually leads to bigger ones.\n\nIt may help to pause. In Australia you can talk to the National Debt Helpline on 1800 007 007 or Gambling Help on 1800 858 858. Both are free.";
    }
    if (has(/(scam|guarantee|signals? (group|service|channel|alert)|\btelegram\b|\bwhatsapp\b|too good to be true|double my money|recovery service)/)) {
      return "Guaranteed returns, paid \"signals\" groups, pressure to act fast, and requests for remote access or a fee to withdraw are all common scam patterns. Stop sending money and don't share your details.\n\nIn Australia you can report scams at scamwatch.gov.au, and you can check whether a firm is licensed on ASIC's registers.";
    }
    if (has(/(margin|leverage|\bcfds?\b|\boptions? (trad|contract|call|put)|\bcalls? and puts?\b|futures (contract|trad)|short sell|gearing)/)) {
      return "Leverage means you can lose more than you put in. Margin loans, CFDs, futures and options magnify losses as well as gains, and regulators and brokers publish figures showing that most retail clients lose money on leveraged products such as CFDs. They are complex, so make sure you understand exactly how one works and what the worst case is before you use one.\n\nThe product disclosure statement and ASIC's MoneySmart site explain the risks in detail.";
    }
    if (has(/(\brisk\b|position siz|how many shares|how much (should|can|do) i (risk|buy|put))/)) {
      const r = calcResult(calcState());
      if (r.kind === "ok") {
        return "With your numbers, risking " + calcState().riskPct + "% of " + money(calcState().account) + " means a maximum loss of about " + money(r.riskBudget) + ". Dividing by the " + money(r.perShare) + " loss per share gives about **" + r.shares + " shares**. Check this against the position size tool.";
      }
      return "Position sizing starts with the most you are willing to lose on one trade, as a percentage of your trading money. Many educators use figures of around 1 to 2%, but the number is your choice." + (onePct ? " As an example of the maths, 1% of " + money(m) + " is **" + onePct + "**." : "") + "\n\nEnter your entry and stop prices in the position size tool and it works out how many shares keep a loss near the amount you choose. The stop price comes first, then the size.";
    }
    if (has(/(stop[- ]?loss|stop price|\bexit\b|cut (my )?loss)/)) {
      return "A stop price is the level where you decide the trade isn't working and you sell. Choose it before you buy, ideally somewhere that would show your idea was wrong, not just a random percentage. Then size the position so hitting it costs an amount you accept.\n\nPrices can gap past a stop, so a real loss can be larger.";
    }
    if (has(/(volatil|swing|beta|how risky)/)) {
      return "Volatility is how much a price moves around. A volatile share can rise or fall a lot in a day, which means bigger possible gains and bigger possible losses. Smaller companies are usually more volatile than large ones.\n\nThe chart tab shows recent swings. Ask yourself whether you could watch a drop of that size without panic selling, and size your trade so the answer is yes.";
    }
    if (has(/(check|before (i )?(buy|trade)|research|due diligence|what to look at|analy)/)) {
      const s = short();
      return "Things to look at" + (s ? " for " + s : "") + ":\n\n- **Earnings date:** big moves often follow reports.\n- **Volume:** can you exit quickly without moving the price?\n- **Company tab and financials:** how does it make money, and is it growing or shrinking?\n- **News tab:** what has changed recently?\n- **Your exit:** the stop price where you admit you were wrong.\n\nThe checklist below the chart covers the rest.";
    }
    if (has(/(diversif|eggs|how many (stocks|shares)|portfolio|spread (my|the) risk)/)) {
      return "Diversification means not letting one holding decide your outcome. If a single share can sink your account, you are exposed to one company's bad day. Spreading money across different companies and industries reduces that, but it doesn't remove market-wide falls.\n\nFunds that hold many companies are one way people do this. Whether that suits you is a question for a licensed adviser.";
    }
    if (has(/(fee|brokerage|spread|commission|cost)/)) {
      return "Fees come in two parts: brokerage (what your broker charges to trade) and the spread (the gap between the buy and sell price). On small trades, fees can eat a large share of any gain. Add both to your position size maths. Thinly traded shares usually have wider spreads.";
    }
    if (has(/(etf|index fund|single (stock|share))/)) {
      return "A single share is one company, so its fortunes decide your result. An ETF is a basket that holds many companies or assets, so one company matters less. ETFs still carry market risk and have their own fees. Which is right depends on your goals and situation, which a licensed adviser can help with.";
    }
    if (has(/(tax|cgt|capital gains|\bato\b)/)) {
      return "Tax on trading depends on your country and your situation, and whether you are treated as an investor or a trader can change the result. I can't give tax advice. A registered tax agent can, and keeping a record of every trade makes their job easier.";
    }
    if (has(/(earnings|results season|reporting)/)) {
      return "Earnings are a company's regular results. Prices often move sharply when they are released, up or down, even when the results look good, because the market compares them with what it expected. Some traders choose to close or shrink a position before earnings because of that gap risk; others hold through it. Either way, the risk is worth sizing for.";
    }
    if (has(/(start|begin|new to|first trade|where do i)/)) {
      return "Common starting points for learners are understanding how a stop price and position size work, practising on paper or with very small amounts, keeping fees in mind, and never trading money you need. The position size tool and the checklist below the chart walk through these.\n\nAsk me about any step.";
    }
    return "I can explain risk, position size, stop prices, volatility, fees, earnings and what to check before a trade, and I can do the maths with your numbers. I can't tell you what to buy or sell. Try one of the suggestions below, or ask in your own words.";
  }

  /* ---------- Start ---------- */
  syncThemeButton();
  {
    const fb = (window.TC_CONFIG || {}).feedbackUrl;
    if (typeof fb === "string" && /^https:\/\//.test(fb)) {
      $("feedbackLink").href = fb;
      $("feedbackLink").hidden = false;
    }
  }
  renderTiers();
  renderCalc();
  updateStarters();
  mountTape();
  fetch("/api/config", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : null))
    .then((c) => {
      if (c && typeof c === "object") applyConfig(c);
    })
    .catch(() => {});
  let first = "";
  try { first = decodeURIComponent((location.hash || "").slice(1)); } catch (_) {}
  selectSymbol(/^[A-Za-z0-9._:!-]{1,30}$/.test(first) ? first : "AAPL", {});
  {
    const b = addMsg("bot");
    renderRich(b.t, "Hello. I explain trading ideas in plain language and do the maths with your numbers. I can't tell you what to buy or sell.\n\nWhat would you like to work through?");
    b.meta.textContent = "General information, not personal advice.";
  }
})();
