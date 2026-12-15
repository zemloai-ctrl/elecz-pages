// node --test tests/eu-map.mjs  (Node 22+)
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import worker from "../_worker.js";

const read=path=>fs.readFileSync(new URL("../"+path,import.meta.url),"utf8");
const labels=JSON.parse(read("eu-labels.json"));
const svg=read("eu-map.svg");
test("one map path and anchor per bidding zone",()=>{
  assert.equal(Object.keys(labels).length,44);
  assert.ok(svg.length<250000);
  assert.deepEqual([...svg.matchAll(/id="zone-([^"]+)"/g)].map(m=>m[1]).sort(),Object.keys(labels).sort());
});

test("Worker, cache and failure paths without network",async t=>{
  let now=Date.parse("2026-12-15T17:10:00Z");
  t.mock.method(Date,"now",()=>now);
  const data={as_of:new Date(now).toISOString(),zones:Object.keys(labels).map((zone,i)=>({
    zone,name:zone,price_type:zone==="GB"?"retail":"wholesale",unit:zone==="GB"?"GBP p/kWh":"EUR c/kWh",
    price:zone==="GB"?999:i===6?null:[-1,0,10,18,24,30][i]??15,stale:i===6,
    tomorrow_avg:zone==="FI"?31:null,tomorrow_date:"2026-12-16"
  }))};
  let calls=0,fail=false,cache;
  globalThis.caches={default:{match:async()=>cache?.clone(),put:async(k,v)=>{cache=v;}}};
  t.mock.method(globalThis,"fetch",async url=>{
    calls++;
    assert.equal(url,"https://elecz-api.onrender.com/signal/eu-zones");
    return fail?new Response(null,{status:503}):Response.json(data);
  });
  const get=(path,method="GET")=>worker.fetch(new Request("https://elecz.com/eu/"+path,{method}),
    {ASSETS:{fetch:async r=>new Response(read(new URL(r.url).pathname.slice(1)))}},{waitUntil(){}});
  const home=await get("");
  assert.equal(home.status,200);
  assert.match(home.headers.get("content-security-policy"),/'none'/);
  const html=await home.text();
  assert.equal(html.match(/<tr>/g).length,45);
  assert.match(html,/31¢\/kWh difference/);
  assert.doesNotMatch(html,/999¢/);
  for(const [zone,fill] of Object.entries({GB:"white",NO2:"white",FI:"#1d5f8a",SE1:"#1d5f8a",SE2:"#7fb3d5",SE3:"#e6dbb4",SE4:"#f2a65e",NO1:"#b8441a"})){
    assert.ok(html.includes('id="zone-'+zone+'" fill="'+fill+'"'));
  }
  assert.match(await (await get("?day=tomorrow")).text(),/zone-FI" fill="#b8441a"/);
  for(const mode of ["embed","display"]){
    const r=await get(mode);
    assert.equal(r.headers.get("x-robots-tag"),"noindex");
    assert.equal(r.headers.get("content-security-policy"),"frame-ancestors "+(mode==="embed"?"*":"'none'"));
    const body=await r.text();
    assert.match(body,/content="300"/);
    assert.match(body,/Source: Elecz/);
    assert.doesNotMatch(body,/<table>/);
  }
  assert.equal(calls,1);
  assert.equal((await get("","POST")).status,405);
  assert.equal(await (await get("","HEAD")).text(),"");
  now+=300001;
  fail=true;
  assert.match(await (await get("")).text(),/Last successful snapshot/);
  assert.equal(calls,2);
  cache=null;
  assert.equal((await get("")).status,503);
});
