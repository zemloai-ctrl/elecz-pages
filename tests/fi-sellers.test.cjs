const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const crypto = require("node:crypto");
const read = (p) => fs.readFileSync(__dirname + "/../" + p, "utf8");
const mod = import("data:text/javascript;base64," + Buffer.from(read("_worker.js")).toString("base64"));
const root = "https://elecz.com/fi/sahkoyhtiot/";
const slugs = ["fortum", "vihrea-alyenergia"];

async function setup(t, slug) {
  const worker = (await mod).default;
  const data = JSON.parse(read("tests/fixtures/fi-suppliers/" + slug + ".json"));
  const store = new Map(),
    pending = [];
  const old = global.caches;
  t.after(() => {
    global.caches = old;
  });
  global.caches = {
    default: {
      match: async (key) => store.get(key)?.clone(),
      put: async (key, r) => store.set(key, r),
    },
  };
  t.mock.method(Date, "now", () => Date.parse(data.computed_at));
  const upstream = t.mock.method(global, "fetch", async (url) => {
    assert.equal(url, "https://elecz-api.onrender.com/signal/suppliers/fi/" + slug);
    return Response.json(data);
  });
  async function get(suffix = "/", headers = {}) {
    const response = await worker.fetch(
      new Request(root + slug + suffix, { headers }),
      {},
      { waitUntil: (p) => pending.push(p) },
    );
    await Promise.all(pending);
    return response;
  }
  async function render() {
    store.clear();
    const res = await get();
    assert.equal(res.status, 200);
    return (await res.text()).replaceAll("\u00a0", " ");
  }
  const lead = data.groups.find(
    (g) => g.annual_consumption_kwh === 5500 && g.group === (slug === "fortum" ? "fixed_24" : "spot"),
  );
  return { data, store, upstream, get, render, lead };
}

for (const slug of slugs) {
  test(slug + " fixture, SEO, campaign and prices", async (t) => {
    const { get, render } = await setup(t, slug);
    assert.equal((await get("?utm_source=bing")).headers.get("location"), root + slug + "/?utm_source=bing");
    const html = await render();
    assert(html.includes('lang="fi"'));
    assert(html.includes('rel="canonical" href="' + root + slug + '/"'));
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.deepEqual(
      schema["@graph"].map((x) => x["@type"]),
      ["WebPage", "BreadcrumbList"],
    );
    assert(schema["@graph"][0].dateModified);
    assert.equal(html.match(/<script/g).length, 1);
    assert(html.includes("7,24 snt/kWh") && html.includes("Oomi Aktiivinen"));
    assert(html.includes("873 €") && html.includes("524 €"));
    assert(html.indexOf("Katso halvimmat") < html.indexOf("tarjoukset</a>"));
    const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
    if (slug === "fortum") {
      assert(desc.includes("621 €"));
      assert.match(html, /621 €.*580 €.*41 €/);
      assert(html.includes("Kiinteässä 24 kuukauden sopimuksessa halvempi on Oomi, ero 13 €"));
      assert(html.includes("Hinta riippuu ajankohdasta"));
      assert(html.includes("sijalla 11 niiden 20 myyjän") && html.includes("<td>11/20</td>") && html.includes("pois yksi myyjä"));
      assert(html.includes("Kulutusvaikutus muuttaa hintaa"));
    } else {
      assert(desc.includes("453 €"));
      assert.match(html, /453 €.*421 €.*32 €/);
      assert(html.includes("sijalla 7 niiden 31 myyjän") && html.includes("<td>7/31</td>") && html.includes("Osaa hinnoista tarkistetaan"));
      assert(html.includes("18 000 kWh:n vuosikulutus jää"));
      assert(html.includes("Vire Tuuli – pörssisähkö") && html.includes("hintatiedoissa on ristiriita"));
      assert(html.indexOf("Vain rajatulle ryhmälle") < html.indexOf("Opiskelijan Verraton"));
      assert.match(html, /Vain uusille asiakkaille.*0,34 snt.*2,99 €.*0,59 snt.*4,99 €/);
    }
  });

  test(slug + " rank, coverage, ordering and CTA", async (t) => {
    const { lead, render } = await setup(t, slug);
    Object.assign(lead, {
      supplier_count: 31,
      rank_status: "complete",
      unranked_supplier_count: 0,
      ranked_offers_differ: [],
    });
    for (const [rank, phrase] of [
      [1, "on nyt halvin"],
      [3, "on halvimpien joukossa"],
      [7, "ei ole nyt halvin"],
    ]) {
      lead.seller.rank = rank;
      const html = await render();
      assert(html.includes(phrase) && html.includes("sijalla " + rank + "/31"));
      assert.equal(html.indexOf("Katso halvimmat") < html.indexOf("tarjoukset</a>"), rank > 3);
    }
    lead.rank_status = "partial";
    lead.ranked_offers_differ = ["other"];
    lead.seller.differs_above = false;
    assert((await render()).includes("sijalla 7/31"));
    lead.seller.differs_above = true;
    assert((await render()).includes("sijalla 7 niiden 31 myyjän"));
    lead.seller.differs_above = false;
    lead.unranked_supplier_count = 2;
    assert((await render()).includes("pois 2 myyjää"));
  });

  test(slug + " cached source isolation and per-link disclosure", async (t) => {
    const { get, upstream } = await setup(t, slug);
    const a = await (await get("/?utm_source=claude")).text();
    const b = await (
      await get("/?utm_source=bad-value", { referer: "https://www.google.fi/private?secret" })
    ).text();
    assert.equal(upstream.mock.callCount(), 1);
    assert(a.includes("page=fi-" + slug + "&amp;ref=claude"));
    assert(b.includes("ref=google") && !/secret|bad-value|ref=claude/.test(b));
    const links = [
      ...a.matchAll(
        /<a href="https:\/\/elecz.com\/go\/[^"]+" rel="([^"]+)">[^<]*<\/a>( <small>mainoslinkki<\/small>)?/g,
      ),
    ];
    assert(links.some((m) => m[1] === "sponsored noopener") && links.some((m) => m[1] === "noopener"));
    for (const [, rel, label] of links) assert.equal(Boolean(label), rel === "sponsored noopener");
  });

  test(slug + " fallback, stale and unavailable", async (t) => {
    const { data, store, get, render, upstream } = await setup(t, slug);
    data.data_status = "stale";
    const stale = await render();
    assert(!/\bnyt\b|\bsijalla\b|Sijoitu|>Sija<|sijoitus voi/.test(stale));
    assert(stale.includes("26.12.2026") && stale.includes("maksoi"));
    data.data_status = "fresh";
    await render();
    for (const [key, r] of store) {
      assert(r.headers.get("Cache-Control").includes(key.endsWith("fresh") ? "=3600" : "=172800"));
      if (key.endsWith("fresh")) store.delete(key);
    }
    upstream.mock.mockImplementation(async () => new Response(null, { status: 503 }));
    // A recent last-good copy is current. Only its age makes it outdated.
    assert(!(await (await get()).text()).includes("vanhentuneet"));
    Date.now.mock.mockImplementation(() => Date.parse(data.source_checked_at) + 37 * 3600000);
    assert((await (await get()).text()).includes("vanhentuneet"));
    store.clear();
    const res = await get();
    assert.equal(res.status, 503);
    assert(res.headers.has("Retry-After"));
    assert.equal(res.headers.get("X-Robots-Tag"), "noindex");
  });

  test(slug + " escaping, missing sections, null year two", async (t) => {
    const { data, render } = await setup(t, slug);
    data.offers[0].product_name = '<img src=x onerror="bad">';
    data.seller_excluded = ["<script>"];
    for (const g of data.groups) {
      g.oomi = null;
      g.cheapest_two_years = null;
      g.cheapest.year_2_cost_eur = null;
      if (g.seller.cheapest) g.seller.cheapest.year_2_cost_eur = null;
    }
    const html = await render();
    assert(html.includes("&lt;img") && html.includes("&lt;script&gt;"));
    assert(!/vai Oomi|Mitä tapahtuu|<img|NaN|undefined/.test(html));
    data.groups = [];
    assert(!/Paljonko voit|sijalla |NaN|undefined/.test(await render()));
  });
}

test("discovery links and unchanged Finnish comparison outside a single block", () => {
  const html = read("fi/sahkosopimukset/index.html");
  for (const slug of slugs) {
    for (const path of ["llms.txt", "sitemap.xml"]) assert(read(path).includes(root + slug + "/"));
    assert(html.includes("/fi/sahkoyhtiot/" + slug + "/"));
  }
  const original = html.replace(/<p id="fi-sellers">.*?<\/p>\n/, "");
  assert.equal(
    crypto.createHash("sha256").update(original).digest("hex"),
    "b0095454508ea0a78a363ba261672b34d2fbc2f2882ea8d30e18a054fb636c13",
  );
});
