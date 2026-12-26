const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const source=fs.readFileSync(path.join(__dirname,'../_worker.js'),'utf8');
const worker=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const START=Date.parse('2026-12-06T13:00:00Z');
const fixtures=Object.fromEntries(['SE1','SE2','SE3','SE4'].map(z=>[z,JSON.parse(fs.readFileSync(path.join(__dirname,'fixtures/core-series',z+'.json'),'utf8'))]));
function install(t,{body,cc='public, max-age=37, must-revalidate',age='4',latency=0,reply,contractReply=()=>new Response(null,{status:503}),cacheError=false,env={}}={}){
  let now=START;const stored=new Map(),calls=[],contractCalls=[],puts=[];
  const oldFetch=globalThis.fetch,oldCaches=globalThis.caches;
  t.mock.method(Date,'now',()=>now);
  globalThis.caches={default:{async match(key){if(cacheError)throw Error('cache');return stored.get(key.url)?.clone()},
    async put(key,value){if(new URL(key.url).pathname.startsWith("/__elecz-cache/data-series-"))puts.push(key.url);stored.set(key.url,value)}}};
  globalThis.fetch=async req=>{
    const url=new URL(req.url);
    if(url.pathname==='/signal/contract'){
      contractCalls.push(req);
      return contractReply(req);
    }
    calls.push(req);now+=latency;
    if(reply)return reply(req);
    const zone=new URL(req.url).searchParams.get('zone');
    return new Response(JSON.stringify(body??fixtures[zone]??fixtures.SE3),{headers:{'Content-Type':'application/json','Cache-Control':cc,...(age===null?{}:{Age:age})}});
  };
  t.after(()=>{globalThis.fetch=oldFetch;if(oldCaches===undefined)delete globalThis.caches;else globalThis.caches=oldCaches});
  return {calls,contractCalls,puts,stored,at(v){now=v},async request(url,init){const tasks=[];
    const response=await(await worker).default.fetch(new Request('https://elecz.example'+url,init),
      {ASSETS:{fetch:()=>{throw Error('Unexpected asset')}},...env},{waitUntil:p=>tasks.push(p)});
    await Promise.all(tasks);return response;}};
}
const geo={
  SE1:['Luleå, Kiruna och Piteå','Kiruna','Arjeplog'],
  SE2:['Sundsvall, Umeå och Östersund','Östersund','Umeå'],
  SE3:['Stockholm, Göteborg och Uppsala','Uppsala','Gävle'],
  SE4:['Malmö, Helsingborg och Lund','Lund','Värnamo'],
};
const decimal=new Intl.NumberFormat('sv-SE',{minimumFractionDigits:2,maximumFractionDigits:2});
test('Swedish HTML shows Stockholm time and rounds long decimals without changing JSON',async t=>{
  const body=structuredClone(fixtures.SE3);
  body.current_period.price='120.061666666666';
  const mock=install(t,{body});
  const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('150,08 EUR/MWh med moms'));
  assert(html.includes('120,06 EUR/MWh utan moms'));
  assert(!html.includes('120.061666666666'));
  assert.match(html,/<time datetime="2026-12-06T12:00:00Z">6 dec\. 13:00<\/time>/);
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body);
  assert.match(await(await mock.request('/data/se/')).text(),/<html lang="sv">/);
});
for(const zone of Object.keys(fixtures))test(`${zone}: one HTML fetch contains data before any script`,async t=>{
  const mock=install(t);const response=await mock.request(`/data/se/${zone.toLowerCase()}/?ignored=1`);
  const html=await response.text(),early=html.split(`<h2>Vad kostar elen i ${zone} i dag?</h2>`)[0];const core=fixtures[zone];
  assert.equal(response.status,200);assert(early.includes(zone));assert(early.includes(decimal.format(core.current_period.price_ore_kwh)+' öre/kWh'));
  assert(early.includes(decimal.format(core.current_period.price)+' EUR/MWh'));assert(early.includes(core.current_period.start_utc));
  assert(early.includes(core.current_period.end_utc));assert(early.includes(core.last_successful_check_at));
  assert(early.includes(core.cheapest_future_periods[0].start_utc));assert(early.includes('Vilka kommande prisperioder är billigast?'));
  assert(!html.includes('<form'));assert(!html.includes('<script src'));assert(html.includes('"license":"https://elecz.com/terms/"'));
  assert.match(html,/<html lang="sv">/);assert(html.includes('application/ld+json'));
  assert(html.includes(`<h2>Elpris imorgon i ${zone}</h2>`));
  assert(html.includes(`<title>Elpris idag och imorgon i ${zone}`));
  const answer=html.match(/<h1>.*?<\/h1><p>(.*?)<\/p>/)[1];
  assert(html.includes(`name="description" content="${answer}"`));
  assert(answer.includes('med moms'));
  const [cities,included,excluded]=geo[zone];
  const title=`Elpris idag och imorgon i ${zone} – ${zone==='SE4'?'Skåne, ':''}${cities}`;
  assert(html.includes(`<title>${title}</title>`)&&html.includes(`<h1>${title}</h1>`));
  assert(answer.startsWith(`I ${cities}`));
  const municipalities=html.split(`<h2>Kommuner i elområde ${zone}</h2><p>`)[1].split('</p>')[0];
  assert(municipalities.includes(included));
  assert(!municipalities.includes(excluded));
  const faq=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map(match=>JSON.parse(match[1])).find(node=>node['@type']==='FAQPage');
  assert.equal(faq.mainEntity.length,2);
  assert(faq.mainEntity[0].acceptedAnswer.text.includes(decimal.format(core.current_period.price_ore_kwh*1.25)));
  assert.match(faq.mainEntity[1].acceptedAnswer.text,/Inget aktuellt/);
  if(zone==='SE2')assert(html.includes('Umeå tätort ligger i SE2. Kommunen berör även SE1.'));
  assert(answer.split(/\s+/).length>=40&&answer.split(/\s+/).length<=60,answer);
  assert.equal(mock.calls.length,1);assert.equal(new URL(mock.calls[0].url).pathname,'/signal/series');
  const json=await(await mock.request(`/data/se/${zone.toLowerCase()}.json?bot=2`)).json();
  assert.deepEqual(json,core);assert.equal(mock.calls.length,1);
  assert.deepEqual(await(await mock.request('/signal/series?zone='+zone+'&tracking=3')).json(),core);
  assert.equal(mock.calls.length,1,'HTML, JSON and proxy share one snapshot');
});
test('contract fetch failure leaves current spot data and its cache intact',async t=>{
  const mock=install(t,{contractReply:()=>{throw new Error('contract connection failed')}});
  const response=await mock.request('/data/se/se3/'),html=await response.text();
  assert.equal(response.status,200);
  assert(html.includes(decimal.format(fixtures.SE3.current_period.price_ore_kwh)+' öre/kWh'));
  assert(html.includes('Vilka kommande prisperioder är billigast?'));
  assert(!html.includes('Vilka elavtal är billigast just nu'));
  assert.equal(response.headers.get('Cache-Control'),'public, max-age=33, must-revalidate');
  assert.equal(mock.contractCalls.length,1);
  assert.equal(new URL(mock.contractCalls[0].url).searchParams.get('consumption'),'6000');
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),fixtures.SE3);
  assert.equal(mock.calls.length,1);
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
  assert(html.includes(status==='stale'?'Prisuppgifterna är inaktuella':'Prisuppgifter saknas'));assert(!html.includes('source_check_failed'));assert(!html.includes(decimal.format(body.current_period.price)+' EUR/MWh'));
  assert(!html.includes('<table>'));assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body);
});
test('FX null preserves EUR and explains unavailable öre',async t=>{
  const body=structuredClone(fixtures.SE3);body.fx_rate=null;body.fx_reason='fx_rate_missing';
  for(const p of [...body.today,...body.tomorrow,...body.cheapest_future_periods])p.price_ore_kwh=null;
  body.current_period.price_ore_kwh=null;for(const w of Object.values(body.best_future_windows))if(w)w.avg_price_ore_kwh=null;
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('Växelkurs saknas'));assert(html.includes(decimal.format(body.current_period.price)+' EUR/MWh'));assert(!html.includes('fx_rate_missing'));
});
test('no tomorrow and negative prices are displayed with two decimals',async t=>{
  const body=structuredClone(fixtures.SE3);body.tomorrow=[];body.tomorrow_available=false;
  body.current_period.price='-19.876';body.current_period.price_ore_kwh=-22.6586;
  const mock=install(t,{body});const html=await(await mock.request('/data/se/se3/')).text();
  assert(html.includes('−22,66 öre/kWh'));assert(html.includes('−19,88 EUR/MWh'));assert(html.includes('Priserna har ännu inte publicerats'));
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
  assert(html.includes('Inga kommande sammanhängande perioder tillgängliga'));assert(!html.split('När är elen billigast under flera timmar i följd?')[1].split('</section>')[0].includes('12:45:00Z'));
  assert.deepEqual(await(await mock.request('/data/se/se3.json')).json(),body,'JSON is unchanged Core evidence');
});
test('catalog publishes Sweden and Australia, no placeholder countries or prices',async t=>{
  const mock=install(t);for(const url of ['/data/','/data/se/','/data/index.json']){
    const response=await mock.request(url);assert.equal(response.status,200);const text=await response.text();
    for(const z of ['SE1','SE2','SE3','SE4'])assert(text.includes(z));assert(!text.includes('/data/fi/'));assert(text.includes('"license":"https://elecz.com/terms/"')); assert.equal(text.includes('/data/au/'),url!=='/data/se/');
  }
  for(const url of ['/data/fi/','/data/se/se5/','/data/se/unknown.json'])assert.equal((await mock.request(url)).status,404);
  assert.equal(mock.calls.length,0);
});
test('cache errors and upstream failures do not expose old current prices',async t=>{
  const mock=install(t,{cacheError:true,reply:()=>{throw Error('offline')}});const response=await mock.request('/data/se/se3/');
  assert.equal(response.status,503);assert((await response.text()).includes('Prisuppgifter saknas'));assert.equal(response.headers.get('Cache-Control'),'no-store');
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
test('all original Worker code is byte-identical outside approved routes and EIA licence metadata',()=>{
  const start=source.indexOf('// Only reviewed, published markets');
  const end=source.indexOf('export default {',start);
  assert(start>=0&&end>start);
  let original=(source.slice(0,start)+source.slice(end)).replace(/\r\n/g,'\n');
  for(const hook of [
    '    const sellerResponse = hasNoBody && sellerRoute(request,url,RENDER,ctx);\n    if (sellerResponse) return sellerResponse;\n',
    // Only the two exact EIA metadata additions are exempt from the legacy hash.
    'const US_DATA_LICENSE = "https://www.eia.gov/about/copyrights_reuse.php";\n',
    '    license:US_DATA_LICENSE,\n',
    "    if ((request.method === \"GET\" || request.method === \"HEAD\") && (path === \"/sv/elavtal\" || path === SWEDISH_CONSUMER_PATH)) return swedishConsumerContracts(request,url,env,RENDER,ctx);\n",
    '    if (path === "/sv") return Response.redirect(url.origin+"/sv/"+url.search,301);\n',
    '    if (request.method === "GET" && path === "/sv/") return swedishHome(url,env,RENDER,ctx);\n',
    '    if (Object.hasOwn(PRICE_HOMES, path + "/")) return Response.redirect(url.origin+path+"/"+url.search,301);\n',
    '    if (request.method === "GET" && Object.hasOwn(PRICE_HOMES, path)) return priceHome(path,url,env,RENDER,ctx);\n',
    '    if (path === "/signal/series") return seriesProxy(request,url,RENDER,ctx,hasNoBody);\n',
    '    if (path === "/data" || path === "/data/se") return Response.redirect(url.origin+path+"/",301);\n',
    '    if (path.startsWith("/data/")) return dataRoute(request,url,RENDER,ctx);\n',
    "    if (path === \"/data/au\" || path.startsWith(\"/data/au/\")) return auDataRoute(request,url,RENDER,ctx,env.ELECZ_USAGE_INTERNAL_TOKEN);\n",
  ]){assert.equal(original.split(hook).length,2);original=original.replace(hook,'');}
  // The Finnish moving page reuses the existing offers handler; exactly these three lines may differ.
  for(const [now,before] of [
    [`  if (url.pathname === "/fi/muuttajalle/") html = html.replaceAll('src=web" rel=', 'src=web&amp;page=fi-muuttajalle" rel=');\n`,''],
    ['  url.pathname = url.pathname.replace(/\\/?$/, "/");\n','  url.pathname = "/fi/sahkosopimukset/";\n'],
    ['request.method === "GET" && /^\\/fi\\/(sahkosopimukset|muuttajalle)\\/?$/.test(path)','request.method === "GET" && (path === "/fi/sahkosopimukset/" || path === "/fi/sahkosopimukset")'],
  ]){assert.equal(original.split(now).length,2);original=original.replace(now,()=>before);}
  const expected=fs.readFileSync(path.join(__dirname,'fixtures/data-pages-legacy-worker.sha256'),'utf8').trim();
  assert.equal(crypto.createHash('sha256').update(original).digest('hex'),expected);
});
test('HTML puts best windows before a short cheapest list; JSON keeps full ranking',async t=>{
  const mock=install(t);const html=await(await mock.request('/data/se/se3/')).text();const core=fixtures.SE3;
  assert(html.indexOf('När är elen billigast under flera timmar i följd?')<html.indexOf('Vilka kommande prisperioder är billigast?'));
  const list=html.split('<h2>Vilka kommande prisperioder är billigast?</h2>')[1].split('</section>')[0];
  const shown=(list.match(/<li>/g)||[]).length,future=core.cheapest_future_periods.filter(p=>Date.parse(p.start_utc)>START).length;
  assert.equal(shown,Math.min(12,future));
  if(future>12)assert(list.includes(`12 av ${future} billigaste kommande prisperioder visas`));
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


const AU_SPOT = {zone:"AU-NSW",price:-1.25,unit:"c/kWh",currency:"AUD",stale:false,
  fallback:false,age_seconds:20,timestamp:"2026-12-06T13:00:00Z"};
const AU_FREE = {state:"available",offers:[{market:"AU_VIC",retailer:"Example Retailer",
  plan_name:"Free Midday <plan>",free_import_window:{start_local:"11:00",end_local_exclusive:"14:00",
    timezone:"Australia/Melbourne",days:["MON"],max_kwh_per_day:24,max_kwh_per_hour:8},
  eligibility:{smart_meter_required:true,conditions:["Residential customers only."]},
  order:{url:"https://retailer.example/order"},retailer_verified_on:"2026-12-06",
  availability:[{source_eligibility:[{information:"Meter <required>",metadata:"hide me"},{description:"New customers only"},{internal:"hide me"}],networks:["Powercor"],included_postcodes:["3220"],daily_supply_charge_aud_incl_gst:"1.10",
    data_checked_at:"2026-12-06T12:00:00Z",source_urls:["https://retailer.example/source"]}]}]};

function auFixture(req, spotOverrides={}) {
  const u=new URL(req.url),zone=u.searchParams.get("zone");
  if(u.pathname!=="/signal/au-data-offers") assert.equal(req.headers.get("X-Elecz-Source"),"data-page");
  let value;
  if(u.pathname==="/signal/spot") value={...AU_SPOT,zone,...spotOverrides};
  else if(u.pathname==="/signal/free-electricity-hours") value=AU_FREE;
  else if(u.pathname==="/signal/au-data-offers") {
    assert.equal(req.cache,"no-store");
    value={schema_version:1,state:"available",fresh_until:new Date(START+86400000).toISOString(),
      checked_at:new Date(START).toISOString(),annual_consumption_kwh:4500,
      profiles:[
        ["NSW","Ausgrid","2000"],["NSW","Endeavour","2150"],["NSW","Essential Energy","2650"],
        ["VIC","Citipower","3000"],["VIC","Powercor","3220"],["VIC","Jemena","3046"],
        ["VIC","AusNet Services (electricity)","3840"],["VIC","United Energy","3199"],
        ["QLD","Energex","4000"],["QLD","Ergon","4810"],["SA","SA Power Networks","5000"],
        ["TAS","TasNetworks","7000"],["ACT","Evoenergy","2600"],
      ].map(([market,network,postcode])=>({market:"AU_"+market,network,postcode,
        offers:[1300,1400,1500].map(cost=>({supplier:"Example",name:"Plan "+cost,annual_supply_cost_aud:cost,
          valid_until:new Date(START+3600000).toISOString(),go_url:"https://elecz.com/go/example?offer_id=one&src=rest"}))}))};
  } else throw Error("Unexpected route");
  return new Response(JSON.stringify(value),{headers:{"Cache-Control":"public, max-age=300"}});
}

test("Australian catalog and all six HTML and JSON routes are discoverable",async t=>{
  const mock=install(t,{reply:auFixture});
  const catalog=await(await mock.request("/data/au/index.json")).json();
  assert.equal(catalog["@type"],"DataCatalog");
  assert.equal(catalog.dataset.length,6);
  assert.match(await(await mock.request("/data/au/")).text(),/<html lang="en-AU">/);
  assert.equal((await mock.request("/data/au/vic")).status,301);
  assert.equal((await mock.request("/data/au/wa/")).status,404);
  assert.equal((await mock.request("/data/au/act/",{method:"POST"})).status,405);
  for(const z of ["nsw","vic","sa","qld","tas","act"]){
    const data=await(await mock.request("/data/au/"+z+".json")).json();
    assert.equal(data.region,z.toUpperCase());
    assert.equal(data.spot.zone,z==="act"?"AU-NSW":"AU-"+z.toUpperCase());
    assert(data.offers.networks.every(n=>n.offers.length===3&&n.offers[0].annual_supply_cost_aud===1300));
    const page=await(await mock.request("/data/au/"+z+"/")).text();
    assert(page.includes('"/'+["data","au",z+".json"].join("/")+'"'));
    assert(page.includes('"@type":"Dataset"'));
    assert(!page.includes("<script src"));
  }
  assert.equal(mock.calls.filter(req=>new URL(req.url).pathname==="/signal/au-data-offers").length,14);
  assert(!mock.calls.some(req=>new URL(req.url).pathname==="/signal/contract"));
  assert(!mock.calls.some(req=>new URL(req.url).pathname==="/signal/spot"&&new URL(req.url).searchParams.get("zone")==="AU-ACT"));
  assert.equal(mock.calls.filter(req=>new URL(req.url).pathname==="/signal/free-electricity-hours").length,1);
});

test("Victorian HTML preserves free-hour conditions, source and network offer links",async t=>{
  const mock=install(t,{reply:auFixture});
  const html=await(await mock.request("/data/au/vic/")).text();
  for(const text of ["-1.25 AUD c/kWh","wholesale spot price is negative","11:00–14:00","24 kWh/day","8 kWh/hour",
    "Smart meter required","Residential customers only","Free Midday &lt;plan&gt;","Plan source","src=data","Data checked","Meter &lt;required&gt;","New customers only"])
    assert(html.includes(text),text);
  assert.doesNotMatch(html,/hide me/);
  const data=await(await mock.request("/data/au/vic.json")).json();
  assert.deepEqual(data.free_hours.offers[0].availability[0].included_postcodes,["3220"]);
});

test("Australian stale spot and failed sources are shown without fabricated data",async t=>{
  const mock=install(t,{reply:req=>{
    if(new URL(req.url).pathname!=="/signal/spot")throw Error("upstream offline");
    return auFixture(req,{age_seconds:2701});
  }});
  const data=await(await mock.request("/data/au/act.json")).json();
  assert.equal(data.spot.price_c_kwh,null);
  assert.equal(data.free_hours.state,"unavailable");
  assert.equal(data.offers.networks[0].state,"unavailable");
  const html=await(await mock.request("/data/au/act/")).text();
  assert(html.includes("AEMO region NSW1"));
  assert(!html.includes("-1.25 AUD c/kWh"));
});


test("Australian spot timestamp is derived from source age and HTTP Age, with a 2700 second limit",async t=>{
  const mock=install(t,{reply:async req=>{
    if(new URL(req.url).pathname!=="/signal/spot") return auFixture(req);
    return new Response(JSON.stringify({...AU_SPOT,age_seconds:2695,timestamp:"2099-01-01T00:00:00Z"}),
      {headers:{"Cache-Control":"public, max-age=300","Age":"5"}});
  }});
  const data=await(await mock.request("/data/au/act.json")).json();
  assert.equal(data.spot.source_age_seconds,2700);
  assert.equal(data.spot.source_timestamp,new Date(START-2700000).toISOString());
  mock.at(START+1000);
  const old=await(await mock.request("/data/au/act.json")).json();
  assert.equal(old.spot.price_c_kwh,null);
  assert.equal(old.spot.source_timestamp,null);
});


test("Tasmania and ACT titles describe prices and plans, while HTML explains missing free offers",async t=>{
  const mock=install(t,{reply:auFixture});
  for(const [slug,label,city,spot] of [
    ["tas","Tasmania","Hobart","TAS1"],["act","ACT","Canberra","NSW1"],
  ]){
    const html=await(await mock.request("/data/au/"+slug+"/")).text();
    const title=label+" Electricity Prices Today &amp; Plans";
    assert(html.includes("<title>"+title+"</title>"));
    assert(html.includes("<h1>"+title+"</h1>"));
    assert.match(html,/<meta name="description" content="[^"]+wholesale electricity price[^"]+">/);
    assert.doesNotMatch(html,/<meta name="description" content="[^"]*free electricity/i);
    assert(html.includes(city+" Electricity Spot Price Now – AEMO "+spot));
    assert(html.includes("No verified free electricity hours are listed for this area."));
  }
});


test("Australian HTML and JSON use the same public sample plans and recheck expiry",async t=>{
  const mock=install(t,{reply:auFixture});
  const html=await(await mock.request("/data/au/vic/")).text();
  const data=await(await mock.request("/data/au/vic.json")).json();
  assert.equal(data.offers.networks.length,5);
  for(const network of data.offers.networks) {
    assert(html.includes(network.postcode));
    for(const offer of network.offers) assert(html.includes(offer.name));
  }
  mock.at(START+3600001);
  const expired=await(await mock.request("/data/au/vic.json")).json();
  assert(expired.offers.networks.every(n=>n.state==="no_offers"));
  mock.at(START+86400001);
  const stale=await(await mock.request("/data/au/vic.json")).json();
  assert(stale.offers.networks.every(n=>n.state==="unavailable"));
  assert(!mock.calls.some(req=>new URL(req.url).pathname==="/signal/contract"));
});

test("Australia FAQ chooses the lowest sampled offer and mirrors visible answers",async t=>{
  const mock=install(t,{reply:async req=>{
    const response=auFixture(req);
    if(new URL(req.url).pathname!=="/signal/au-data-offers") return response;
    const value=await response.json();
    value.profiles.find(p=>p.network==="Powercor").offers[1].annual_supply_cost_aud=999;
    return Response.json(value);
  }});
  const html=await(await mock.request("/data/au/vic/")).text();
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  const answer=schema.find(s=>s["@type"]==="FAQPage").mainEntity.at(-1).acceptedAnswer.text;
  assert.match(answer,/Plan 1400 by Example, about AUD 990\/year \(Powercor network, 4,500 kWh\/year\)/);
  assert(html.includes(answer));
  assert(html.includes("postcode 3220"));
});

test("Australian national free-hours routes use only the verified free-hours feed",async t=>{
  const mock=install(t,{reply:auFixture});
  const html=await(await mock.request("/data/au/free-electricity-hours/")).text();
  assert(html.includes("Free Electricity in Australia – 3 Free Hours"));
  assert(html.includes("Free Midday &lt;plan&gt;"));
  const data=await(await mock.request("/data/au/free-electricity-hours.json")).json();
  assert.equal(data.regions.length,6);
  assert.equal(data.regions.find(r=>r.slug==="vic").offers.length,1);
  assert(mock.calls.every(req=>new URL(req.url).pathname==="/signal/free-electricity-hours"));
});

test("Australian data reads authenticate upstream with the server binding only",async t=>{
  const mock=install(t,{env:{ELECZ_USAGE_INTERNAL_TOKEN:"worker-only"},reply:auFixture});
  const response=await mock.request("/data/au/nsw.json",{headers:{"X-Elecz-Internal":"client-value"}});
  assert.equal(response.status,200);
  assert.equal(mock.calls.length,3);
  assert(mock.calls.every(req=>req.headers.get("X-Elecz-Internal")==="worker-only"));
  assert(!(await response.text()).includes("worker-only"));
});

test("National free-hours FAQ mirrors visible answers and uses verified plan data",async t=>{
  const mock=install(t,{reply:async req=>{
    const response=auFixture(req);
    const data=await response.json();
    data.offers=["NSW","VIC","QLD","SA"].map((state,i)=>({
      ...data.offers[0],market:"AU_"+state,retailer:"Retailer "+i,
      plan_name:state==="VIC"?"Midday Power Saver":"Solar Sharer Offer",
      free_import_window:{...data.offers[0].free_import_window,
        start_local:state==="SA"?"12:00":"11:00",end_local_exclusive:state==="SA"?"15:00":"14:00"},
    }));
    return Response.json(data);
  }});
  const html=await(await mock.request("/data/au/free-electricity-hours/")).text();
  const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  const faq=schema.find(s=>s["@type"]==="FAQPage").mainEntity;
  assert.equal(faq.length,4);
  for(const entry of faq) {
    assert(html.includes("<h2>"+entry.name+"</h2>"));
    assert(html.includes(entry.acceptedAnswer.text));
  }
  assert.match(faq[0].acceptedAnswer.text,/South Australia: 12:00–15:00 local time/);
  assert.match(faq[1].acceptedAnswer.text,/Retailer 0, Retailer 2, Retailer 3/);
  assert.doesNotMatch(faq[1].acceptedAnswer.text,/Retailer 1/);
  assert.equal(mock.calls.length,1);
});

test("Australian dataset markup includes description, licence and creator",async t=>{
  const mock=install(t,{reply:auFixture});
  for (const route of ["/data/au/","/data/au/free-electricity-hours/","/data/au/nsw/","/data/au/vic/","/data/au/qld/","/data/au/sa/","/data/au/tas/","/data/au/act/"]) {
    const response=await mock.request(route);
    assert.equal(response.status,200,route);
    const html=await response.text();
    const schema=JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
    const nodes=Array.isArray(schema)?schema:[schema];
    const dataset=nodes.find(node=>["Dataset","DataCatalog"].includes(node["@type"]));
    assert(dataset,route);
    for(const node of [dataset,...(dataset.dataset??[])]) {
      assert.equal(node.license,"https://elecz.com/terms/");
      assert.deepEqual(node.creator,{"@type":"Organization",name:"Elecz",url:"https://elecz.com/"});
      if(node["@type"]==="Dataset") assert(node.description.trim().length>=50);
    }
  }
});

const homeTemplate=fs.readFileSync(path.join(__dirname,'../sv/index.html'),'utf8');
const homeEnv={ASSETS:{fetch:()=>new Response(homeTemplate,{headers:{'Content-Type':'text/html'}})}};
test('Swedish home page shows current prices for all four areas and leads to contracts',async t=>{
  const m=install(t,{env:homeEnv});const r=await m.request('/sv/'),html=await r.text();
  assert.equal(r.status,200);assert.equal(m.calls.length,4);assert(!html.includes('SWEDISH_PRICES'));
  assert.match(r.headers.get('Cache-Control'),/^public, max-age=\d+, must-revalidate$/);
  const format=ore=>(ore*1.25).toLocaleString('sv-SE',{minimumFractionDigits:2,maximumFractionDigits:2})+' öre/kWh';
  for(const zone of ['SE1','SE2','SE3','SE4']){
    const current=(fixtures[zone]??fixtures.SE3).current_period;
    if(fixtures[zone])assert(html.includes(format(current.price_ore_kwh)+' i '+zone));
    assert(html.includes('href="/data/se/'+zone.toLowerCase()+'/contracts/">Jämför elavtal i '+zone));
  }
  await m.request('/sv/');assert.equal(m.calls.length,4);
  const now=html.split('<ul class="now">')[1].split('</ul>')[0];
  assert.equal((now.match(/<li>/g)||[]).length,4);assert(html.indexOf('<ul class="now">')<html.indexOf('class="hero-ctas"'));
  const short=await m.request('/sv?utm_source=x');
  assert.equal(short.status,301);assert.equal(short.headers.get('Location'),'https://elecz.example/sv/?utm_source=x');
});
test('Swedish home page stays usable and uncached without prices',async t=>{
  const m=install(t,{env:homeEnv,reply:()=>new Response(null,{status:503})});const r=await m.request('/sv/'),html=await r.text();
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert(html.includes('Aktuella priser är inte tillgängliga just nu.')&&html.includes('Pris saknas')&&html.includes('href="/sv/elavtal/"'));
  assert(!html.includes('NaN')&&!html.includes('undefined'));
});
test('Swedish pages keep separate search roles',async t=>{
  const m=install(t);const data=await(await m.request('/data/se/')).text(),area=await(await m.request('/data/se/se3/')).text();
  assert.match(homeTemplate,/<title>Elpriser idag[^<]*elpriser just nu/);
  assert(area.includes('SE3 är elområde 3'));
  assert((await(await m.request('/data/se/se4/')).text()).includes('hela Skåne ingår'));
  assert.match(data,/<title>Svenska elprisdata/);assert(!/<title>[^<]*idag/i.test(data));
  assert(data.includes('href="/sv/"')&&data.includes('href="/sv/elavtal/"'));
  assert(area.indexOf('class="order" href="/data/se/se3/contracts/"')<area.indexOf('När är elen billigast'));
});


test('US residential Dataset declares EIA reuse terms in both page and catalogue',async t=>{
  const mock=install(t);
  const zones='AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' ');
  const match=globalThis.caches.default.match;
  globalThis.caches.default.match=async key=>typeof key==='string'?mock.stored.get(key)?.clone():match(key);
  mock.stored.set('https://elecz.example/__elecz-cache/us-eia-v3',new Response(JSON.stringify({
    rows:zones.map(z=>({zone:'US-'+z,name:z,price:15,month:'2026-09'})),dateModified:'2026-12-01',stale:false
  })));
  const license='https://www.eia.gov/about/copyrights_reuse.php';
  const schema=async route=>{
    const response=await mock.request(route);assert.equal(response.status,200,route);
    const html=await response.text();
    return JSON.parse(html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1]);
  };
  const us=(await schema('/data/us/')).find(node=>node['@type']==='Dataset');
  assert.equal(us.license,license);
  assert.equal(us.creator.name,'U.S. Energy Information Administration');
  const catalog=await schema('/data/');
  assert.equal(catalog.dataset.find(node=>node.url==='https://elecz.com/data/us/').license,license);
  const json=await(await mock.request('/data/index.json')).json();
  assert.equal(json.dataset.find(node=>node.url==='https://elecz.com/data/us/').license,license);
});


test('short Swedish HTML routes redirect to canonical URLs without losing the query',async t=>{
  const mock=install(t);
  for(const zone of ['se1','se2','se3','se4'])for(const tail of ['', '/contracts'])for(const method of ['GET','HEAD']){
    const path='/data/se/'+zone+tail;
    const query='?consumption=6000&utm_source=muse';
    const r=await mock.request(path+query,{method});
    assert.equal(r.status,301,path);
    assert.equal(r.headers.get('Location'),'https://elecz.example'+path+'/'+query);
  }
  for(const path of ['/data/se/se5','/data/se/se5/contracts','/data/se/se3/unknown'])assert.equal((await mock.request(path)).status,404);
  assert.equal((await mock.request('/data/se/se3',{method:'POST'})).status,405);
  assert.equal(mock.calls.length,0);assert.equal(mock.contractCalls.length,0);
  assert.equal((await mock.request('/data/se/se3.json')).status,200);
});
test('Swedish price pages label the displayed times as Swedish local time',async t=>{
  const mock=install(t,{env:homeEnv});
  for(const path of ['/sv/','/data/se/se1/','/data/se/se2/','/data/se/se3/','/data/se/se4/']){
    const response=await mock.request(path);assert.equal(response.status,200,path);
    assert((await response.text()).includes('Alla tider anges i svensk lokal tid (CET/CEST).'),path);
  }
});

const AU_WEEK=["MON","TUE","WED","THU","FRI","SAT","SUN"];
const AU_RATES={state:"available",above_free_allowance_c_per_kwh_incl_gst:"27.56",demand_charges_apply:false,
  rates_fixed:false,retailer_says_rates_not_fixed:false,seasons:[
    {date_ranges:[{start:"11-01",end:"03-31"},{start:"06-01",end:"08-31"}],rates:[
      {source_label:"SHOULDER",windows:[{days:AU_WEEK,start_local:"11:00",end_local_exclusive:"14:00"}],
        tiers:[{c_per_kwh_incl_gst:"0.00",up_to_kwh_per_day:24},{c_per_kwh_incl_gst:"27.56",above_kwh_per_day:24}]},
      {source_label:"PEAK",windows:[{days:AU_WEEK.slice(0,5),start_local:"15:00",end_local_exclusive:"21:00"}],
        tiers:[{c_per_kwh_incl_gst:"63.72"}]}]},
    {date_ranges:[{start:"04-01",end:"05-31"}],rates:[
      {source_label:"<b>",windows:[{days:AU_WEEK,start_local:"14:00",end_local_exclusive:"11:00"}],
        tiers:[{c_per_kwh_incl_gst:"27.56"}]}]}]};

function auRatesFixture(rates) {
  return async req=>{
    const response=auFixture(req);
    if(!req.url.includes("free-electricity-hours")) return response;
    const data=structuredClone(await response.json());
    data.offers[0].availability[0].usage_rates=rates;
    return Response.json(data);
  };
}

test("Australian free-hours pages and JSON carry every paid rate and the cost warning",async t=>{
  const mock=install(t,{reply:auRatesFixture(AU_RATES)});
  for(const route of ["/data/au/free-electricity-hours/","/data/au/vic/"]) {
    const html=await(await mock.request(route)).text();
    assert.match(html,/0\.00 c\/kWh up to 24 kWh\/day, then 27\.56 c\/kWh above 24 kWh\/day/);
    assert.match(html,/1 Nov to 31 Mar and 1 Jun to 31 Aug<\/td><td>Mon–Fri 15:00–21:00<\/td><td>63\.72 c\/kWh/);
    assert.match(html,/These rates are not fixed\. The retailer can change them/);
    assert.match(html,/Free hours do not make a plan the cheapest overall/);
  }
  const national=await(await mock.request("/data/au/free-electricity-hours.json")).json();
  assert.equal(national.overall_cost_assessed,false);
  assert.deepEqual(national.regions.find(r=>r.slug==="vic").offers[0].availability[0].usage_rates,AU_RATES);
  const vic=await(await mock.request("/data/au/vic.json")).json();
  assert.equal(vic.free_hours.overall_cost_assessed,false);
  assert.equal(vic.spot.price_type,"wholesale_spot");
  assert.deepEqual(vic.free_hours.offers[0].availability[0].usage_rates,AU_RATES);
});

test("Missing Australian paid rates are stated and never estimated",async t=>{
  for(const rates of [undefined,{state:"incomplete",seasons:[]}]) {
    const mock=install(t,{reply:auRatesFixture(rates)});
    const html=await(await mock.request("/data/au/free-electricity-hours/")).text();
    assert.match(html,/Paid usage rates are not available from Elecz/);
    assert.doesNotMatch(html,/Usage rate incl\. GST/);
  }
});

test("Australian pages show the hourly limit and hide the unfixed notice for fixed rates",async t=>{
  const rates=structuredClone(AU_RATES);rates.rates_fixed=true;
  const [free,above]=rates.seasons[0].rates[0].tiers;
  free.up_to_kwh_per_hour=above.above_kwh_per_hour=8;
  const mock=install(t,{reply:auRatesFixture(rates)});
  const html=await(await mock.request("/data/au/free-electricity-hours/")).text();
  assert.match(html,/up to 24 kWh\/day and 8 kWh in any hour, then 27\.56 c\/kWh above 24 kWh\/day or 8 kWh in any hour/);
  assert.doesNotMatch(html,/These rates are not fixed/);
});

test("Australian index and regional pages show the AEMO price interval",async t=>{
  const start=new Date(Math.floor((START-20000)/1000)*1000), end=new Date(+start+300000);
  const mock=install(t,{reply:req=>auFixture(req,{price_interval_start:start.toISOString(),price_interval_end:end.toISOString()})});
  const index=await(await mock.request("/data/au/")).text();
  assert.equal(index.split("AUD c/kWh<br><small><time datetime=\""+start.toISOString()).length-1,6);
  const nsw=await(await mock.request("/data/au/nsw.json")).json();
  assert.equal(nsw.spot.price_interval_start,start.toISOString());
  assert.equal(nsw.spot.price_interval_end,end.toISOString());
  assert.equal(nsw.spot.source_timestamp,start.toISOString());
  assert.match(await(await mock.request("/data/au/nsw/")).text(),/Wholesale price for the five minutes from: <time/);
});

test("Australian pages label same-named options, solar feed-in and separate discounts",async t=>{
  const base=auRatesFixture(AU_RATES);
  const mock=install(t,{reply:async req=>{
    const response=await base(req);
    if(!req.url.includes("free-electricity-hours")) return response;
    const data=await response.json(), area=data.offers[0].availability[0];
    data.offers[0].plan_name="4Free";data.offers[0].free_import_window.max_kwh_per_day=32;
    data.offers[0].availability=[{...area,
      variant:{number:1,of:2,differs_in:["daily_supply_charge_aud_incl_gst","usage_rates"],source_effective_from:"2026-09-17T00:00:00Z"},
      solar_feed_in:{state:"available",rates:[{c_per_kwh:"17.00",source_description:"Happy <Hour>",up_to_kwh_per_day:15,
        windows:[{days:AU_WEEK,start_local:"17:30",end_local_exclusive:"21:30"}]}]},
      discounts:[{name:"Pay-on-time",terms:"2% when paid on time",type:"CONDITIONAL",included_in_rates:false}]},
      {...area,solar_feed_in:{state:"not_stated",rates:[]},discounts:[]}];
    return Response.json(data);
  }});
  const html=await(await mock.request("/data/au/free-electricity-hours/")).text();
  assert.match(html,/Option 1 of 2 with the same name for the same area\. Differs in: daily supply charge, usage rates\. Source version from 2026-09-17\./);
  assert.match(html,/17\.00 c\/kWh every day 17:30–21:30 up to 15 kWh\/day \(Happy &lt;Hour&gt;\)/);
  assert.match(html,/Solar feed-in rate is not available in the source data/);
  assert.match(html,/not included in the rates above:<\/p><ul><li>Pay-on-time: 2% when paid on time/);
  assert.match(html,/are official schemes with three free hours/);
  assert.match(html,/Retailers’ own plans listed here allow 32 kWh per day/);
});

test("Australian pages list every official retailer grouped by price, escaped, with conditions",async t=>{
  const group={market:"AU_NSW",scheme:"Solar Sharer Offer",networks:["Ausgrid"],usage_rates:AU_RATES,
    free_import_window:{start_local:"11:00",end_local_exclusive:"14:00",timezone:"Australia/Sydney",days:AU_WEEK,max_kwh_per_day:24},
    retailers:[{retailer:"Sumo",daily_supply_charge_aud_incl_gst:"1.764070",conditions:["Smart <b>meter</b> needed"],website:"https://sumo.example/"},
      {retailer:"Dodo",daily_supply_charge_aud_incl_gst:"1.764106",conditions:[],website:"javascript:alert(1)"}]};
  const reply=req=>{
    const url=new URL(req.url);
    if(!url.pathname.endsWith("/signal/free-electricity-hours")) return auFixture(req);
    return Response.json({...AU_FREE,official_schemes:{state:"available",offers:[group]}});
  };
  const mock=install(t,{reply});
  const html=await (await mock.request("/data/au/free-electricity-hours/")).text();
  assert.match(html,/All official offers found: Solar Sharer Offer, New South Wales/);
  assert.match(html,/<a href="https:\/\/sumo\.example\/">Sumo<\/a>/);
  assert.match(html,/AUD 1\.764106/);
  assert.ok(html.includes("Smart &lt;b&gt;meter&lt;/b&gt; needed") && !html.includes("javascript:alert"));
  assert.match(html,/Which retailers offer the Solar Sharer Offer\?<\/h2><p>Dodo, Sumo\./);
  const nsw=await (await mock.request("/data/au/nsw.json")).json();
  assert.deepEqual(nsw.free_hours.official_offers,[group]);
  assert.match(await (await mock.request("/data/au/nsw/")).text(),/2 retailers\. Offers in one table have the same usage rates/);
  assert.doesNotMatch(await (await mock.request("/data/au/vic/")).text(),/All official offers found/);
});

test("Pages work with a Core answer that has no official offers yet",async t=>{
  const mock=install(t,{reply:auFixture});
  assert.doesNotMatch(await (await mock.request("/data/au/free-electricity-hours/")).text(),/All official offers found/);
});

test("Australian pages state the conditions of the cheapest ordinary plan",async t=>{
  const mock=install(t,{reply:async req=>{
    const response=await auFixture(req);
    if(!req.url.includes("au-data-offers")) return response;
    const data=await response.json();
    for(const profile of data.profiles) profile.offers[0].conditions=["New <customers> only."];
    return Response.json(data);
  }});
  const nsw=await(await mock.request("/data/au/nsw/")).text();
  assert.match(nsw,/Plan 1300<br><small>Conditions: New &lt;customers&gt; only\.<\/small>/);
  assert.doesNotMatch(nsw,/Plan 1400<br>/);
  assert.match(nsw,/checked for postcode 2000\. Conditions: New &lt;customers&gt; only\./);
  assert.match(await(await mock.request("/data/au/")).text(),/<br><small>Conditions: New &lt;customers&gt; only\./);
});

test("NSW page leads with plan comparison while other states keep free hours first",async t=>{
  const mock=install(t,{reply:auFixture});
  const nsw=await(await mock.request("/data/au/nsw/")).text();
  assert.match(nsw,/<title>Compare Electricity Plans in Sydney &amp; NSW – Including Free Electricity \| Elecz<\/title>/);
  assert.match(nsw,/<h1>Compare Electricity Plans in Sydney and NSW<\/h1>/);
  const at=text=>{const i=nsw.indexOf(text);assert.ok(i>0,text);return i;};
  assert.ok(at("<h2>Electricity Providers and Plans in Sydney and NSW</h2>")<at("<h2>What is the cheapest electricity plan in Sydney?</h2>"));
  assert.ok(at("<h2>What is the cheapest electricity plan in Sydney?</h2>")<at("Free Electricity Hours in Sydney and NSW"));
  assert.doesNotMatch(nsw,/Current Electricity Deals in NSW/);
  assert.equal(nsw.split("the lowest single-rate estimate Elecz found").length,2);
  const vic=await(await mock.request("/data/au/vic/")).text();
  assert.match(vic,/<title>Free Electricity in Victoria \| Electricity Prices &amp; Plans<\/title>/);
  assert.match(vic,/Current Electricity Deals in Victoria/);
});

test("Australian pages show the cheapest ordinary and free-hours plan side by side",async t=>{
  const entry=(network,extra)=>({market:"AU_NSW",network,extra_kwh_per_day_needed:extra,
    ordinary:{supplier:"Sumo",name:"Summer <Saver>",annual_cost_aud:1579.3,conditions:["New customers only."],url:"https://sumo.example/"},
    free_hours:{supplier:"Powershop",name:"Solar Sharer",annual_cost_aud:2103.24,conditions:[],url:"javascript:alert(1)",
      free_hours_local:{start:"11:00",end:"14:00"}}});
  const reply=req=>new URL(req.url).pathname.endsWith("/signal/free-electricity-hours")?
    Response.json({...AU_FREE,ordinary_vs_free_hours:{state:"available",networks:[entry("Ausgrid",3.9),entry("Endeavour",null),entry("Essential Energy",0)]}}):auFixture(req);
  const mock=install(t,{reply});
  const html=await (await mock.request("/data/au/nsw/")).text();
  assert.match(html,/Ordinary plan or free-hours plan: which is cheaper\?/);
  assert.match(html,/about AUD 1,570\/year/);
  assert.match(html,/about AUD 2,100\/year/);
  assert.match(html,/move about 4 kWh more a day to 11:00–14:00/);
  assert.match(html,/does not make the free-hours plan cheaper/);
  assert.match(html,/even without changing habits/);
  assert.match(html,/Condition: New customers only\./);
  assert.ok(html.includes("Summer &lt;Saver&gt;") && !html.includes("javascript:alert"));
  assert.doesNotMatch(html,/has not compared the total yearly cost/);
  const json=await (await mock.request("/data/au/nsw.json")).json();
  assert.equal(json.ordinary_vs_free_hours[0].free_hours.annual_cost_aud,2103.24);
  assert.match(await (await mock.request("/data/au/free-electricity-hours/")).text(),/<h3>Ordinary plan or free-hours plan/);
  assert.doesNotMatch(await (await mock.request("/data/au/vic/")).text(),/Ordinary plan or free-hours plan/);
});

test("Without a comparison the pages say that costs are not compared",async t=>{
  const mock=install(t,{reply:auFixture});
  const html=await (await mock.request("/data/au/free-electricity-hours/")).text();
  assert.doesNotMatch(html,/Ordinary plan or free-hours plan/);
  assert.match(html,/has not compared the total yearly cost/);
});
