const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../_worker.js'),'utf8');
const worker=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const START=Date.parse('2026-12-06T13:00:00Z');
const fixtures=Object.fromEntries(['SE1','SE2','SE3','SE4'].map(z=>[z,JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/core-series',z+'.json'),'utf8'))]));
function install(t,{body,cc='public, max-age=37, must-revalidate',age='4',latency=0,reply,cacheError=false}={}){
  let now=START;const stored=new Map(),calls=[],puts=[];
  const oldFetch=globalThis.fetch,oldCaches=globalThis.caches;
  t.mock.method(Date,'now',()=>now);
  globalThis.caches={default:{async match(key){if(cacheError)throw Error('cache');return stored.get(key.url)?.clone()},
    async put(key,value){puts.push(key.url);stored.set(key.url,value)}}};
  globalThis.fetch=async req=>{calls.push(req);now+=latency;
    if(reply)return reply(req);
    const zone=new URL(req.url).searchParams.get('zone');
    return new Response(JSON.stringify(body??fixtures[zone]??fixtures.SE3),{headers:{'Content-Type':'application/json','Cache-Control':cc,...(age===null?{}:{Age:age})}});
  };
  t.after(()=>{globalThis.fetch=oldFetch;if(oldCaches===undefined)delete globalThis.caches;else globalThis.caches=oldCaches});
  return {calls,puts,stored,at(v){now=v},async request(url,init){const tasks=[];
    const response=await(await worker).default.fetch(new Request('https://elecz.example'+url,init),
      {ASSETS:{fetch:()=>{throw Error('Unexpected asset')}}},{waitUntil:p=>tasks.push(p)});
    await Promise.all(tasks);return response;}};
}
for(const zone of Object.keys(fixtures))test(`${zone}: one HTML fetch contains data before any script`,async t=>{
  const mock=install(t);const response=await mock.request(`/data/se/${zone.toLowerCase()}/?ignored=1`);
  const html=await response.text(),early=html.split('<h2>Today</h2>')[0];const core=fixtures[zone];
  assert.equal(response.status,200);assert(early.includes(zone));assert(early.includes(String(core.current_period.price_ore_kwh)+' öre/kWh'));
  assert(early.includes(core.current_period.price+' EUR/MWh'));assert(early.includes(core.current_period.start_utc));
  assert(early.includes(core.current_period.end_utc));assert(early.includes(core.last_successful_check_at));
  assert(early.includes(core.cheapest_future_periods[0].start_utc));assert(early.includes('Cheapest future periods'));
  assert(!html.includes('<form'));assert(!html.includes('<script src'));assert(html.includes('"license":"https://elecz.com/terms/"'));
  assert.match(html,/<html lang="en">/);assert(html.includes('application/ld+json'));
  assert.equal(mock.calls.length,1);assert.equal(new URL(mock.calls[0].url).pathname,'/signal/series');
  const json=await(await mock.request(`/data/se/${zone.toLowerCase()}.json?bot=2`)).json();
  assert.deepEqual(json,core);assert.equal(mock.calls.length,1);
  assert.deepEqual(await(await mock.request('/signal/series?zone='+zone+'&tracking=3')).json(),core);
  assert.equal(mock.calls.length,1,'HTML, JSON and proxy share one snapshot');
});
test('Core max-age minus Age and latency, hard expiry even if cache retains entry',async t=>{
  const mock=install(t,{cc:'public, max-age=19',age:'7',latency:1000});
  let response=await mock.request('/data/se/se3.json');assert.equal(response.headers.get('Cache-Control'),'public, max-age=11, must-revalidate');
  mock.at(START+8000);response=await mock.request('/data/se/se3/');assert.equal(response.headers.get('Cache-Control'),'public, max-age=4, must-revalidate');
  assert.equal(mock.calls.length,1);mock.at(START+12000);await mock.request('/data/se/se3.json');assert.equal(mock.calls.length,2);
});
for(const cc of ['no-store','public, max-age=0','private, max-age=90','public, max-age=10, no-cache','public, max-age=10, max-age=20','public, max-age=oops'])test(cc+' never stores a snapshot',async t=>{
  const mock=install(t,{cc});await mock.request('/data/se/se3/');await mock.request('/data/se/se3.json');assert.equal(mock.puts.length,0);assert.equal(mock.calls.length,2);
});
for(const status of ['stale','unavailable'])test(status+' keeps Core status/reason and hides all price recommendations',async t=>{
  const body=structuredClone(fixtures.SE3);body.status=status;body.reason='source_check_failed';
  const mock=install(t,{body});const response=await mock.request('/data/se/se3/'),html=await response.text();
  assert(html.includes('source_check_failed'));assert(!html.includes(body.current_period.price+' EUR/MWh'));
  assert(!html.includes('<table>'));assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body);
});
test('FX null preserves EUR and explains unavailable öre',async t=>{
  const body=structuredClone(fixtures.SE3);body.fx_rate=null;body.fx_reason='fx_rate_missing';
  for(const p of [...body.today,...body.tomorrow,...body.cheapest_future_periods])p.price_ore_kwh=null;
  body.current_period.price_ore_kwh=null;for(const w of Object.values(body.best_future_windows))if(w)w.avg_price_ore_kwh=null;
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('FX missing'));assert(html.includes(body.current_period.price+' EUR/MWh'));assert(html.includes('fx_rate_missing'));
});
test('no tomorrow and negative source prices are displayed verbatim',async t=>{
  const body=structuredClone(fixtures.SE3);body.tomorrow=[];body.tomorrow_available=false;
  body.current_period.price='-19.876';body.current_period.price_ore_kwh=-22.6586;
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('-22.6586 öre/kWh'));assert(html.includes('-19.876 EUR/MWh'));assert(html.includes('Prices have not been published'));
});
for(const minutes of [5,15,30,60])test(`native ${minutes}-minute fields are not resampled`,async t=>{
  const body=structuredClone(fixtures.SE3);const period={...body.current_period,resolution_minutes:minutes,start_utc:new Date(START).toISOString(),end_utc:new Date(START+minutes*60000).toISOString()};
  body.current_period=period;body.today=[period];const mock=install(t,{body});
  const html=await(await mock.request('/data/se/se3/')).text();assert(html.includes(period.end_utc));assert(html.includes(`${minutes} min`));
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body);
});
for(const n of [92,100])test(`DST ${n} native quarters keep distinct UTC bounds`,async t=>{
  const body=structuredClone(fixtures.SE3),start=Date.parse(n===92?'2026-03-28T23:00:00Z':'2026-10-24T22:00:00Z');
  body.today=Array.from({length:n},(_,i)=>({...body.today[0],start_utc:new Date(start+i*900000).toISOString(),end_utc:new Date(start+(i+1)*900000).toISOString()}));
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  for(const p of body.today){assert(html.includes(p.start_utc));assert(html.includes(p.end_utc));}
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body);
});
test('already begun/expired Core windows are hidden, never replaced or trimmed',async t=>{
  const body=structuredClone(fixtures.SE3);body.best_future_windows={1:{...body.best_future_windows['1'],start_utc:'2026-12-06T11:45:00Z',end_utc:'2026-12-06T12:45:00Z'}};
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('No future windows available'));assert(!html.includes('12:45:00Z</time></li>'));
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body,'JSON is unchanged Core evidence');
});
test('catalog publishes only Sweden, no placeholder countries or prices',async t=>{
  const mock=install(t);for(const url of ['/data/','/data/se/','/data/index.json']){
    const response=await mock.request(url);assert.equal(response.status,200);const text=await response.text();
    for(const z of ['SE1','SE2','SE3','SE4'])assert(text.includes(z));assert(!text.includes('/data/fi/'));assert(text.includes('"license":"https://elecz.com/terms/"'));
  }
  for(const url of ['/data/fi/','/data/se/se5/','/data/se/unknown.json'])assert.equal((await mock.request(url)).status,404);
  assert.equal(mock.calls.length,0);
});
test('cache errors and upstream failures do not expose old current prices',async t=>{
  const mock=install(t,{cacheError:true,reply:()=>{throw Error('offline')}});const response=await mock.request('/data/se/se3/');
  assert.equal(response.status,503);assert((await response.text()).includes('Data unavailable'));assert.equal(response.headers.get('Cache-Control'),'no-store');
});
test('unsupported or credentialed proxy forwards unchanged and never uses 300s cache',async t=>{
  const mock=install(t,{reply:()=>new Response('origin',{headers:{'Cache-Control':'no-store'}})});
  assert.equal(await(await mock.request('/signal/series?zone=DE')).text(),'origin');
  assert.equal(await(await mock.request('/signal/series?zone=SE3',{headers:{Origin:'https://example.org'}})).text(),'origin');
  assert.equal(mock.puts.length,0);assert.equal(mock.calls.length,2);assert.equal(mock.calls[1].headers.get('Origin'),'https://example.org');
});
test('raw Core JSON whitespace and additive fields survive both JSON views',async t=>{
  const body={...fixtures.SE3,additional_source_evidence:{checked:true}};
  const raw=JSON.stringify(body,null,2)+'\n';
  const mock=install(t,{reply:()=>new Response(raw,{headers:{'Cache-Control':'public, max-age=61',Age:'1'}})});
  assert.equal(await(await mock.request('/data/se/se3.json?nonce=a')).text(),raw);
  assert.equal(await(await mock.request('/signal/series?zone=SE3&nonce=b')).text(),raw);
  assert.equal(mock.calls.length,1);
});
test('HEAD and unsupported methods are safe, invalid Core bodies fail closed',async t=>{
  const mock=install(t,{reply:()=>new Response('not json')});
  assert.equal((await mock.request('/data/se/se3/',{method:'POST'})).status,405);
  assert.equal((await mock.request('/data/se/se3/',{method:'HEAD'})).status,503);
  const response=await mock.request('/data/se/se3.json');
  assert.equal((await response.json()).status,'unavailable');assert.equal(mock.puts.length,1,'only the no-price outage answer is held');assert.equal(mock.calls.length,1);
});
test('discoverability lists all published HTML/JSON pages and keeps signal robots exclusion',()=>{
  const root=path.join(__dirname,'..'),robots=fs.readFileSync(path.join(root,'robots.txt'),'utf8');
  assert(robots.includes('Allow: /data/'));assert(robots.includes('Disallow: /signal/'));
  for(const z of ['se1','se2','se3','se4'])for(const file of ['sitemap.xml','llms.txt']){
    const text=fs.readFileSync(path.join(root,file),'utf8');assert(text.includes('/data/se/'+z+'/'));assert(text.includes('/data/se/'+z+'.json'));
  }
  for(const file of ['sv/index.html','cheapest-hours/index.html']){
    const text=fs.readFileSync(path.join(root,file),'utf8');for(const z of ['se1','se2','se3','se4'])assert(text.includes('/data/se/'+z+'/'));
  }
});
test('all original Worker code is byte-identical outside the approved new route block',()=>{
  const start=source.indexOf('// Only reviewed, published markets');
  const end=source.indexOf('export default {',start);
  assert(start>=0&&end>start);
  let original=source.slice(0,start)+source.slice(end);
  for(const hook of [
    '    if (path === "/signal/series") return seriesProxy(request,url,RENDER,ctx,hasNoBody);\n',
    '    if (path === "/data" || path === "/data/se") return Response.redirect(url.origin+path+"/",301);\n',
    '    if (path.startsWith("/data/")) return dataRoute(request,url,RENDER,ctx);\n',
  ]){assert.equal(original.split(hook).length,2);original=original.replace(hook,'');}
  const expected=fs.readFileSync(path.join(__dirname,'fixtures/data-pages-legacy-worker.sha256'),'utf8').trim();
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),expected);
});
test('HTML puts best windows before a short cheapest list; JSON keeps full ranking',async t=>{
  const mock=install(t);const html=await(await mock.request('/data/se/se3/')).text();const core=fixtures.SE3;
  assert(html.indexOf('Best future continuous windows')<html.indexOf('Cheapest future periods'));
  const list=html.split('<h2>Cheapest future periods</h2>')[1].split('</section>')[0];
  const shown=(list.match(/<li>/g)||[]).length,future=core.cheapest_future_periods.filter(p=>Date.parse(p.start_utc)>START).length;
  assert.equal(shown,Math.min(12,future));
  if(future>12)assert(list.includes(`12 cheapest of ${future} future periods shown`));
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),core);
});
test('stale/unavailable Core answer is held 60 s at the edge but never for clients',async t=>{
  const body={...structuredClone(fixtures.SE3),status:'unavailable',reason:'disabled'};
  const mock=install(t,{body,cc:'no-store',age:null});
  const first=await mock.request('/data/se/se3/');
  assert.equal(first.headers.get('Cache-Control'),'no-store');
  await mock.request('/data/se/se3.json');assert.equal(mock.calls.length,1,'second request uses edge hold');
  const again=await mock.request('/data/se/se3/');assert.equal(again.headers.get('Cache-Control'),'no-store');
  mock.at(START+61000);await mock.request('/data/se/se3/');assert.equal(mock.calls.length,2,'hold expires after 60 s');
});
test('Core down or timing out: 503 no-price answer is held 60 s at the edge',async t=>{
  const mock=install(t,{reply:()=>{throw Error('timeout')}});
  const first=await mock.request('/data/se/se3/');assert.equal(first.status,503);
  assert.equal(first.headers.get('Cache-Control'),'no-store');
  const second=await mock.request('/data/se/se3.json');assert.equal(second.status,503);
  assert.equal(mock.calls.length,1,'outage answer reused');
  mock.at(START+61000);await mock.request('/data/se/se3/');assert.equal(mock.calls.length,2);
});
