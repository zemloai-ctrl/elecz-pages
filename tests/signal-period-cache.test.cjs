const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const workerSource = readFileSync(path.join(__dirname, "../_worker.js"), "utf8");
const worker = import("data:text/javascript;base64," + Buffer.from(workerSource).toString("base64"));

const EDGE = "Cloudflare-CDN-Cache-Control";
const CORE = "X-Elecz-Cache-Control";
const EXPIRY = "X-Elecz-Cache-Expires-At";
const START = Date.parse("2026-12-04T00:00:00Z");
const CLIENT_CACHE = "public, max-age=900";
const ROOT = "https://elecz.example";

function origin(body, { status = 200, maxAge, edge, expiry, extra } = {}) {
  const headers = new Headers({ "Content-Type": "application/json", "Cache-Control": CLIENT_CACHE });
  if (maxAge !== undefined) headers.set(CORE, maxAge);
  if (edge !== undefined) headers.set(EDGE, edge);
  if (expiry !== undefined) headers.set(EXPIRY, expiry);
  for (const [name, value] of Object.entries(extra ?? {})) headers.set(name, value);
  return new Response(body == null ? null : JSON.stringify(body), { status, headers });
}

function install(t, reply) {
  let now = START;
  const stored = new Map(), writes = [], reads = [], upstream = [];
  const cache = {
    async match(key) {
      reads.push(key.url);
      // Intentionally keep expired entries; Worker itself must reject at boundary.
      return stored.get(key.url)?.clone();
    },
    async put(key, response) {
      writes.push({ key: key.url, control: response.headers.get("Cache-Control") });
      stored.set(key.url, response);
    },
  };
  t.mock.method(Date, "now", () => now);
  const oldFetch = globalThis.fetch, oldCaches = globalThis.caches;
  globalThis.fetch = async request => {
    upstream.push(request);
    return reply(request, now, upstream.length);
  };
  globalThis.caches = { default: cache };
  t.after(() => {
    globalThis.fetch = oldFetch;
    if (oldCaches === undefined) delete globalThis.caches;
    else globalThis.caches = oldCaches;
  });
  return {
    at(value) { now = value; }, stored, writes, reads, upstream, cache,
    async request(path, init) {
      const tasks = [];
      const response = await (await worker).default.fetch(new Request(ROOT + path, init), {
        ASSETS: { fetch: () => { throw new Error("signal went to assets"); } },
      }, { waitUntil: promise => tasks.push(promise) });
      await Promise.all(tasks);
      return response;
    },
  };
}

for (const minutes of [5, 15, 30, 60]) test(`ends at the ${minutes}-minute price rollover`, async t => {
  const period = minutes * 60 * 1000;
  const boundary = START + period;
  const mock = install(t, (_, now, fetchCount) => {
    const expiry = now < boundary ? boundary : boundary + 300_000;
    const maxAge = Math.floor((expiry - now) / 1000);
    return origin({ period: now < boundary ? 1 : 2, fetchCount }, maxAge < 5
      ? { maxAge: "no-store" } : { maxAge: `max-age=${maxAge}`, expiry: expiry / 1000 });
  });
  const url = "/signal/spot?zone=FI";
  mock.at(boundary - 105_000);
  const first = await mock.request(url);
  assert.deepEqual(await first.json(), { period: 1, fetchCount: 1 });
  assert.equal(first.headers.get(EDGE), "max-age=105, must-revalidate");
  assert.equal(first.headers.get(EXPIRY), String(boundary / 1000));
  assert.equal(first.headers.get("Cache-Control"), CLIENT_CACHE);
  assert.equal(mock.writes[0].control, "public, max-age=105, must-revalidate");
  assert.equal(mock.upstream[0].cache, "no-store");

  mock.at(boundary - 39_450);
  const hit = await mock.request(url);
  assert.deepEqual(await hit.json(), { period: 1, fetchCount: 1 });
  assert.equal(hit.headers.get(EXPIRY), first.headers.get(EXPIRY));
  assert.equal(hit.headers.get(EDGE), "max-age=39, must-revalidate");
  assert.equal(hit.headers.get("Cache-Control"), CLIENT_CACHE);
  assert.equal(hit.headers.get("X-Elecz-Cache-Browser-Control"), null);
  assert.equal(mock.writes.length, 1, "hit must not refresh stored expiry");

  mock.at(boundary - 1);
  const last = await mock.request(url);
  assert.equal(last.headers.get(EDGE), "no-store");
  assert.equal(mock.writes.length, 1);
  mock.at(boundary);
  const next = await mock.request(url);
  assert.deepEqual(await next.json(), { period: 2, fetchCount: 3 });
  assert.equal(next.headers.get(EXPIRY), String(boundary / 1000 + 300));
  assert.equal(next.headers.get(EDGE), "max-age=300, must-revalidate");
  assert.equal(mock.writes.length, 2);
});

test("accepts the custom handoff when CDN strips the standard header without exposing it", async t => {
  const mock = install(t, () => origin({ price: 42 }, { maxAge: "max-age=90", expiry: START / 1000 + 90 }));
  const first = await mock.request("/signal/spot");
  assert.equal(first.headers.get(CORE), null);
  assert.equal(first.headers.get(EDGE), "max-age=90, must-revalidate");
  assert.equal([...mock.stored.values()][0].headers.get(CORE), null);
  mock.at(START + 31_000);
  const hit = await mock.request("/signal/spot");
  assert.equal(hit.headers.get(CORE), null);
  assert.equal(hit.headers.get(EDGE), "max-age=59, must-revalidate");
  assert.equal(hit.headers.get(EXPIRY), first.headers.get(EXPIRY));
  assert.equal(mock.upstream.length, 1);
  assert.equal(mock.writes.length, 1);
});

test("accepts matching standard and custom directives", async t => {
  const mock = install(t, () => origin({ price: 42 }, {
    maxAge: "max-age=90", edge: "max-age=90", expiry: START / 1000 + 90,
  }));
  const response = await mock.request("/signal/spot");
  assert.equal(response.headers.get(EDGE), "max-age=90, must-revalidate");
  assert.equal(response.headers.get(CORE), null);
  assert.equal(mock.writes.length, 1);
});

test("complete query string is cache-keyed; pre-rollout entries are not reused", async t => {
  const mock = install(t, (request, _now, id) => origin({ id, query: new URL(request.url).search }, {
    maxAge: "max-age=90", expiry: START / 1000 + 90,
  }));
  mock.stored.set(ROOT + "/signal/spot?zone=FI", origin({ id: "legacy" }));
  const urls = [
    "/signal/spot?zone=FI", "/signal/spot?zone=AU-NSW", "/signal/spot?zone=FI&window=4",
    "/signal/spot?zone=FI&zone=SE1", "/signal/spot?zone=SE1&zone=FI",
    "/signal/spot?zone=FI&tag=a%2Bb", "/signal/spot?zone=FI&tag=a+b",
  ];
  for (const [index, url] of urls.entries()) {
    const expected = { id: index + 1, query: new URL(ROOT + url).search };
    assert.deepEqual(await (await mock.request(url)).json(), expected);
    assert.deepEqual(await (await mock.request(url)).json(), expected);
  }
  assert.equal(mock.upstream.length, urls.length);
  assert.equal(new Set(mock.writes.map(write => write.key)).size, urls.length);
});

for (const [description, options, body] of [
  ["missing", { expiry: START / 1000 + 90 }, {}],
  ["standard without custom", { edge: "max-age=90", expiry: START / 1000 + 90 }, {}],
  ["explicit custom no-store overriding standard", { maxAge: "no-store", edge: "max-age=90", expiry: START / 1000 + 90 }, {}],
  ["standard no-store conflicting with custom", { maxAge: "max-age=90", edge: "no-store", expiry: START / 1000 + 90 }, {}],
  ["standard max-age conflicting with custom", { maxAge: "max-age=90", edge: "max-age=120", expiry: START / 1000 + 90 }, {}],
  ["malformed", { maxAge: "max-age=abc", expiry: START / 1000 + 90 }, {}],
  ["duplicate", { maxAge: "max-age=90, max-age=300", expiry: START / 1000 + 90 }, {}],
  ["conflicting", { maxAge: "max-age=90, no-store", expiry: START / 1000 + 90 }, {}],
  ["over limit", { maxAge: "max-age=301", expiry: START / 1000 + 301 }, {}],
  ["stale", { maxAge: "no-store" }, { stale: true }],
  ["fallback", { maxAge: "no-store" }, { fallback: true }],
  ["missing deadline", { maxAge: "max-age=90" }, {}],
  ["malformed deadline", { maxAge: "max-age=90", expiry: "123.4" }, {}],
  ["past deadline", { maxAge: "max-age=90", expiry: START / 1000 - 1 }, {}],
  ["near deadline", { maxAge: "max-age=5", expiry: START / 1000 + 4 }, {}],
  ["inconsistent deadline", { maxAge: "max-age=90", expiry: START / 1000 + 91 }, {}],
  ["partial response", { status: 206, maxAge: "max-age=90", expiry: START / 1000 + 90 }, {}],
  ["error response", { status: 503, maxAge: "max-age=90", expiry: START / 1000 + 90 }, {}],
  ["cookie response", { maxAge: "max-age=90", expiry: START / 1000 + 90, extra: { "Set-Cookie": "synthetic=test" } }, {}],
  ["variant response", { maxAge: "max-age=90", expiry: START / 1000 + 90, extra: { Vary: "Origin" } }, {}],
]) test(`does not cache ${description}`, async t => {
  const mock = install(t, () => origin(body, options));
  for (let i = 0; i < 2; i++) {
    const response = await mock.request("/signal/spot?zone=FI");
    assert.equal(response.status, options.status ?? 200);
    assert.deepEqual(await response.json(), body);
    assert.equal(response.headers.get(EDGE), "no-store");
    assert.equal(response.headers.get(CORE), null);
    assert.equal(response.headers.get(EXPIRY), null);
    assert.equal(response.headers.get("Cache-Control"), CLIENT_CACHE);
  }
  assert.equal(mock.upstream.length, 2);
  assert.equal(mock.writes.length, 0);
});

test("only ordinary GET can read or populate signal period cache", async t => {
  const mock = install(t, request => origin(request.method === "HEAD" ? null : { method: request.method }, {
    maxAge: "max-age=90", expiry: START / 1000 + 90,
  }));
  const url = "/signal/spot";
  await mock.request(url);
  const reads = mock.reads.length;
  for (const request of [
    { method: "HEAD" }, { method: "POST", body: "test" }, { headers: { Cookie: "synthetic=test" } },
    { headers: { Authorization: "synthetic" } }, { headers: { Range: "bytes=0-9" } },
    { headers: { "If-None-Match": '"test"' } }, { headers: { Origin: "https://fixture.example" } },
  ]) assert.equal((await mock.request(url, request)).headers.get(EDGE), "no-store");
  assert.equal(mock.reads.length, reads);
  assert.equal(mock.writes.length, 1);
  assert.deepEqual(mock.upstream.map(request => request.method), ["GET", "HEAD", "POST", "GET", "GET", "GET", "GET", "GET"]);
  assert.equal(await mock.upstream[2].text(), "test");
});

test("the other Core-opt-in paths do not opt into an outer CDN cache", async t => {
  const mock = install(t, (_request, _now, id) => origin({ id }, {
    maxAge: "max-age=90", expiry: START / 1000 + 90,
  }));
  for (const [index, url] of ["/signal?zone=FI", "/signal/cheapest-hours?zone=FI"].entries()) {
    const first = await mock.request(url);
    const second = await mock.request(url);
    for (const response of [first, second]) {
      assert.deepEqual(await response.json(), { id: index + 1 });
      assert.equal(response.headers.get(EDGE), "no-store");
      assert.equal(response.headers.get("Cache-Control"), CLIENT_CACHE);
    }
  }
  assert.equal(mock.upstream.length, 2);
  assert.equal(mock.writes.length, 2);
});

test("no change to unrelated existing signal, redirect and MCP branches", async t => {
  const mock = install(t, request => {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/go/")) return new Response(null, { status: 302, headers: { Location: "https://fixture.example/" } });
    return origin({ path });
  });
  for (const url of ["/go/provider", "/mcp"]) await mock.request(url);
  assert.equal(mock.reads.length, 0);
  assert.equal(mock.writes.length, 0);
  assert.equal(mock.upstream[0].redirect, "manual");

  await mock.request("/signal/contract?zone=FI");
  assert.deepEqual(mock.writes, [{ key: ROOT + "/signal/contract?zone=FI", control: "public, max-age=300" }]);
});

test("origin response succeeds when Cache API lookup or write is unavailable", async t => {
  const mock = install(t, () => origin({ price: 42 }, { maxAge: "max-age=90", expiry: START / 1000 + 90 }));
  mock.cache.match = async () => { throw new Error("synthetic read failure"); };
  mock.cache.put = async () => { throw new Error("synthetic write failure"); };
  assert.deepEqual(await (await mock.request("/signal/spot")).json(), { price: 42 });
});
