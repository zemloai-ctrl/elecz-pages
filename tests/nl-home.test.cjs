// Dutch and Belgian home pages: hourly prices are rendered into the HTML by the Worker.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const source = readFileSync(path.join(__dirname, "../_worker.js"), "utf8");
const worker = import("data:text/javascript;base64," + Buffer.from(source).toString("base64"));
const page = p => readFileSync(path.join(__dirname, "..", p, "index.html"), "utf8");
const START = Date.parse("2026-12-31T20:35:00Z"), HOUR = 3600000;

const hoursReply = (from = START) => ({ available: true, zone: "NL", timezone: "UTC", currency: "EUR",
  cheapest_hours: Array.from({ length: 24 }, (_, i) => ({
    hour: new Date(Math.floor(from / HOUR) * HOUR + (i + 1) * HOUR).toISOString().slice(0, 16), price: i === 5 ? -1 : 10 + i / 10, unit: "c/kWh" })) });
const spotReply = { zone: "NL", currency: "EUR", unit: "c/kWh", price: 9.2, stale: false, timestamp: "2026-12-31T20:31:00Z" };

function install(t, reply) {
  const stored = new Map(), calls = [], old = { fetch: globalThis.fetch, now: Date.now };
  let now = START;
  Date.now = () => now;
  globalThis.caches = { default: { async match(k) { return stored.get(k)?.clone(); }, async put(k, r) { stored.set(k, r); } } };
  globalThis.fetch = async request => {
    calls.push(request.url);
    const body = reply(new URL(request.url));
    return body ? Response.json(body) : new Response("{}", { status: 503 });
  };
  t.after(() => { globalThis.fetch = old.fetch; Date.now = old.now; delete globalThis.caches; });
  return { calls, at(v) { now = v; }, async get(p = "/nl/") {
    const tasks = [];
    const response = await (await worker).default.fetch(new Request("https://elecz.com" + p),
      { ASSETS: { fetch: async r => new Response(page(new URL(r.url).pathname), { headers: { "Content-Type": "text/html; charset=utf-8" } }) } }, { waitUntil: x => tasks.push(x) });
    await Promise.all(tasks);
    return { response, html: await response.text() };
  } };
}
const ok = url => url.pathname === "/signal/spot" ? spotReply : hoursReply();

test("current price, estimate and 24 hourly prices are in the HTML", async t => {
  const { response, html } = await install(t, ok).get();
  assert.equal(response.status, 200);
  assert(html.includes("nu (21:00–22:00) <strong>9,2 cent per kWh</strong>"));
  assert(html.includes("ongeveer <strong>22,2 cent</strong>"), "(9.2 + 9.161) * 1.21");
  assert.equal((html.match(/<th scope="row">\d\d:\d\d–/g) || []).length, 24);
  assert.equal((html.match(/class="cheap"/g) || []).length, 5);
  assert(!html.includes("<!-- PRICE_"));
});
test("energy tax follows the Dutch calendar year of each hour", async t => {
  const { html } = await install(t, ok).get();
  assert.match(html, /23:00–00:00<\/th><td>10,1<\/td><td>23,3</, "2026 rate: (10.1 + 9.161) * 1.21");
  assert.match(html, /00:00–01:00<\/th><td>10,2<\/td><td>23,0</, "2027 rate: (10.2 + 8.802) * 1.21");
  assert.match(html, /<td>-1,0<\/td><td>9,4</, "negative price");
});
test("prices are reused for five minutes; an outage serves only remaining hours", async t => {
  let up = true;
  const mock = install(t, url => up ? ok(url) : null);
  await mock.get(); await mock.get();
  assert.equal(mock.calls.length, 2);
  up = false; mock.at(START + 3 * HOUR);
  const { html } = await mock.get();
  assert(html.includes("nu (00:00–01:00)"));
  assert(!html.includes("21:00–22:00</time>"));
});
test("no data: clear notice and no invented price", async t => {
  const { response, html } = await install(t, () => null).get();
  assert.equal(response.status, 200);
  assert(html.includes("nu even niet beschikbaar"));
  assert(!html.includes('class="big"') && !html.includes('class="price-hours"'));
  assert.equal(response.headers.get("Cache-Control"), "public, max-age=30");
});
test("wrong currency or unit is never shown", async t => {
  const { html } = await install(t, url => url.pathname === "/signal/spot" ? { ...spotReply, currency: "SEK" } : { ...hoursReply(), currency: "SEK" }).get();
  assert(!html.includes('class="big"'));
});
test("just after the hour: earlier answer supplies the current hour, otherwise the next hour is named", async t => {
  const next = START + 28 * 60000; // 21:03 UTC, spot still from the previous hour
  const reply = url => url.pathname === "/signal/spot" ? spotReply : hoursReply(Date.now());
  const mock = install(t, reply);
  await mock.get(); mock.at(next);
  assert((await mock.get()).html.includes("nu (22:00–23:00) <strong>10,0 cent"));
  const cold = install(t, reply); cold.at(next);
  const { html } = await cold.get();
  assert(html.includes("stroom kost van 23:00–00:00 <strong>") && !html.includes("Beursprijs nu"));
});
const belgian = url => url.pathname === "/signal/spot" ? { ...spotReply, zone: "BE" } : { ...hoursReply(), zone: "BE" };
for (const [p, now, total, next] of [
  ["/be/nl/", "nu (21:00–22:00) <strong>9,2 cent per kWh</strong>", "Met accijns en btw is dat ongeveer <strong>14,2 cent</strong>, zonder nettarieven", "vrijdag 1 januari"],
  ["/be/fr/", "maintenant (21:00–22:00) <strong>9,2 centimes par kWh</strong>", "environ <strong>14,2 centimes</strong>, hors réseau", "vendredi 1 janvier"],
]) test(`Belgian page ${p}: own zone, excise by year and language`, async t => {
  const mock = install(t, belgian);
  const { html } = await mock.get(p);
  assert(mock.calls.every(u => new URL(u).searchParams.get("zone") === "BE"));
  for (const text of [now, total, next]) assert(html.includes(text), text);
  assert(html.includes(p === "/be/fr/" ? ": -1,0 centime à la bourse" : ": -1,0 cent op de beurs"));
  assert.match(html, /23:00–00:00<\/th><td>10,1<\/td><td>15,2</, "(10.1 + 4.22) * 1.06");
  assert.match(html, /00:00–01:00<\/th><td>10,2<\/td><td>15,0</, "(10.2 + 3.92) * 1.06");
  assert(!html.includes("<!-- PRICE_"));
  for (const h of ["nl-NL", "nl-BE", "fr-BE"]) assert(html.includes(`hreflang="${h}"`), h);
});
test("addresses without the last slash redirect", async t => {
  for (const p of ["/nl", "/be/nl", "/be/fr"]) assert.equal((await install(t, ok).get(p)).response.headers.get("Location"), `https://elecz.com${p}/`);
});
test("a Dutch price is never shown on a Belgian page", async t => {
  assert(!(await install(t, ok).get("/be/nl/")).html.includes('class="big"'));
});
