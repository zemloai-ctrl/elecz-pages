// Finnish best offers: server-rendered from Core REST, no client script.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const source = readFileSync(path.join(__dirname, "../_worker.js"), "utf8");
const worker = import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const page = readFileSync(path.join(__dirname, "../fi/sahkosopimukset/index.html"), "utf8");
const ROOT = "https://elecz.com";
const KWH = { fi_apartment_district_v1: 2000, fi_small_house_non_electric_v1: 5500, fi_detached_electric_v1: 18000 };

function offer(provider, product, cost, extra = {}) {
  return {
    provider, product_name: product, annual_cost_estimate: cost, new_customers_only: false,
    go_url: `https://elecz.com/go/FI_EV_1?zone=FI&offer_id=${encodeURIComponent(product)}`,
    direct_url: "https://supplier.example/order", spot_margin_ckwh: null, fixed_price_ckwh: null,
    basic_fee_eur_month: null, contract_terms_type: "ongoing", price_periods: null, ...extra,
  };
}
const VERRATON = offer("Vihreä Älyenergia Oy", "Verraton", 153.2, {
  new_customers_only: true,
  price_periods: [
    { component: "fixed_fee", amount: 0, unit: "PER_MONTH", currency: "EUR", valid_from_contract_month: 1, valid_until_contract_month: 12 },
    { component: "fixed_fee", amount: 4.99, unit: "PER_MONTH", currency: "EUR", valid_from_contract_month: 13, valid_until_contract_month: null },
    { component: "margin", amount: 0.0042, unit: "PER_KWH", currency: "EUR", valid_from_contract_month: 1, valid_until_contract_month: 12 },
    { component: "margin", amount: 0.0059, unit: "PER_KWH", currency: "EUR", valid_from_contract_month: 13, valid_until_contract_month: null },
  ],
});
const KORPELA = offer("Korpelan Energia Oy", "Korpela Kesto Kiinteä 24 kk", 1827, {
  contract_terms_type: "fixed_term", contract_duration_months: 24, fixed_price_ckwh: 9.85, basic_fee_eur_month: 4.5,
});

function core(profile, overrides = {}) {
  return {
    zone: "FI", contract_comparison: "available", source_checked_at: "2026-12-08T04:02:43Z",
    assumptions: { annual_consumption_kwh: KWH[profile] },
    top_spot_offers: [VERRATON, offer("Herrfors Oy Ab", "Spot+", 160, { spot_margin_ckwh: 0.24, basic_fee_eur_month: 3.04 }),
      offer("Eletra", "EletraSPOT", 161), offer("Fourth", "Not shown", 170)],
    top_fixed_offers: [KORPELA],
    ...overrides,
  };
}

function install(t, reply) {
  const stored = new Map(), upstream = [];
  const keyOf = key => typeof key === "string" ? key : key.url;
  globalThis.caches = { default: {
    async match(key) { return stored.get(keyOf(key))?.clone(); },
    async put(key, response) { stored.set(keyOf(key), response); },
  } };
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async request => {
    const url = new URL(request instanceof Request ? request.url : request);
    upstream.push(url);
    return reply(url);
  };
  globalThis.HTMLRewriter = class {
    on(selector, handler) { this.selector = selector; this.handler = handler; return this; }
    transform(response) {
      const id = this.selector.slice(1);
      const body = response.text().then(html => {
        let replacement = null;
        this.handler.element({ replace(content) { replacement = content; } });
        return html.replace(new RegExp(`<div id="${id}">[\\s\\S]*?</div>`), replacement);
      });
      const headers = new Headers(response.headers);
      return { headers, body };
    }
  };
  t.after(() => { globalThis.fetch = oldFetch; delete globalThis.caches; delete globalThis.HTMLRewriter; });
  return {
    stored, upstream,
    async request(pathname) {
      const tasks = [];
      const env = { ASSETS: { fetch: async () => new Response(page, { headers: { "Content-Type": "text/html; charset=utf-8" } }) } };
      const response = await (await worker).default.fetch(new Request(ROOT + pathname), env,
        { waitUntil: p => tasks.push(p) });
      await Promise.all(tasks);
      const raw = response.body && typeof response.body.then === "function" ? await response.body : await response.text();
      return { headers: response.headers, html: raw.replace(/[\u00a0\u202f]/g, " ") };
    },
  };
}

const okReply = url => new Response(JSON.stringify(core(url.searchParams.get("housing_profile"))),
  { headers: { "Content-Type": "application/json" } });

test("page has no form, no client comparison script and a server-side slot", () => {
  assert(!page.includes("<form"));
  assert(!page.includes("comparison.js"));
  assert(page.includes('<div id="fi-offers-slot">'));
});

test("three profiles rendered into HTML with Elecz links only", async t => {
  const mock = install(t, okReply);
  const { html } = await mock.request("/fi/sahkosopimukset/");
  assert.equal(mock.upstream.length, 3);
  for (const url of mock.upstream) {
    assert.equal(url.pathname, "/signal/contract");
    assert.equal(url.searchParams.get("zone"), "FI");
    assert(KWH[url.searchParams.get("housing_profile")]);
  }
  for (const label of ["2 000 kWh/vuosi", "5 500 kWh/vuosi", "18 000 kWh/vuosi"]) assert(html.includes(label), label);
  assert(html.includes("Verraton") && html.includes("Korpela Kesto Kiinteä 24 kk"));
  assert(html.includes("0,42 snt/kWh ensimmäiset 12 kk, sen jälkeen 0,59 snt/kWh"));
  assert(html.includes("0,00 €/kk ensimmäiset 12 kk, sen jälkeen 4,99 €/kk"));
  assert(html.includes("153,20 €") && html.includes("1 827,00 €"));
  assert(html.includes("Vain uusille asiakkaille") && html.includes("24 kk"));
  assert(!html.includes("Not shown"), "only the top three are shown");
  assert(!html.includes("supplier.example"), "no supplier direct link");
  const links = [...html.matchAll(/href="([^"]+)" rel="sponsored noopener"/g)].map(m => m[1].replace(/&amp;/g, "&"));
  assert(links.length > 0 && links.every(l => l.startsWith("https://elecz.com/go/") && l.includes("src=web")));
  assert(html.includes('datetime="2026-12-08T04:02:43.000Z"') && html.includes("8.12.2026 klo 6.02"));
  assert(html.includes("Palkkio ei vaikuta tarjousten järjestykseen"));
  assert(html.includes('"@type":"ItemList"'));
  assert(!html.includes("fi-offers-slot"));
});

test("moving page shows the same offers with its own page tag", async t => {
  const mock = install(t, okReply);
  const offers = html => [...html.matchAll(/<a class="btn-primary" href="([^"]+)" rel="sponsored noopener"/g)].map(m => new URL(m[1].replace(/&amp;/g, "&")));
  const compare = offers((await mock.request("/fi/sahkosopimukset/")).html);
  const moving = offers((await mock.request("/fi/muuttajalle/")).html);
  assert(moving.length > 0);
  assert(compare.every(u => !u.searchParams.has("page")));
  assert(moving.every(u => u.searchParams.get("page") === "fi-muuttajalle" && u.searchParams.get("src") === "web"));
  moving.forEach(u => u.searchParams.delete("page"));
  assert.deepEqual(moving.map(String), compare.map(String));
});

test("cache: second request does not call Core", async t => {
  const mock = install(t, okReply);
  await mock.request("/fi/sahkosopimukset/");
  await mock.request("/fi/sahkosopimukset");
  assert.equal(mock.upstream.length, 3);
});

test("Core unavailable: static page with notice, never stale numbers invented", async t => {
  const mock = install(t, () => new Response("{}", { status: 503 }));
  const { html } = await mock.request("/fi/sahkosopimukset/");
  assert(html.includes("Ajantasaiset tarjoukset eivät ole juuri nyt saatavilla"));
  assert(!html.includes("Verraton"));
});

test("wrong consumption or non-Elecz links are rejected", async t => {
  const mock = install(t, url => new Response(JSON.stringify(core(url.searchParams.get("housing_profile"), {
    top_spot_offers: [offer("X", "Bad link", 1, { go_url: "https://evil.example/go/x" })],
    top_fixed_offers: [],
    assumptions: { annual_consumption_kwh: 1 },
  })), { headers: { "Content-Type": "application/json" } }));
  const { html } = await mock.request("/fi/sahkosopimukset/");
  assert(!html.includes("Bad link"));
  assert(html.includes("Ajantasaiset tarjoukset eivät ole juuri nyt saatavilla"));
});
