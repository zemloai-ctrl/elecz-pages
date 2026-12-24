const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'../_worker.js'),'utf8');
const worker=import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const NOW=Date.parse('2026-12-08T10:00:00Z');
const levels=[2000,6000,20000];
const cityLabels={SE1:'Luleå, Kiruna och Piteå',SE2:'Sundsvall, Umeå och Östersund',
  SE3:'Stockholm, Göteborg och Uppsala',SE4:'Malmö, Helsingborg och Lund'};
const fixture=(z,n)=>JSON.parse(fs.readFileSync(path.join(__dirname,`fixtures/core-contracts/${z}-${n}.json`),'utf8'));
function install(t,{change=()=>{},cc=null,age='0',reply,delay=0,spot=null,asset=null}={}){
  let now=NOW;const calls=[],spotCalls=[],stored=new Map(),puts=[];
  const oldFetch=globalThis.fetch,oldCaches=globalThis.caches;
  t.mock.method(Date,'now',()=>now);
  globalThis.caches={default:{async match(key){return stored.get(key.url)?.clone()},async put(key,r){if(key.url.includes('/data-contract-v1/'))puts.push(key.url);stored.set(key.url,r)}}};
  globalThis.fetch=async req=>{const url=new URL(req.url);
    if(url.pathname==='/signal/series'){spotCalls.push(req);return spot?spot():new Response(null,{status:503});}
    calls.push(req);now+=delay;
    assert.equal(url.pathname,'/signal/contract');assert.equal(url.searchParams.size,2);
    assert.equal(req.headers.get('Cookie'),null);assert.equal(req.headers.get('Authorization'),null);
    assert.equal(req.redirect,'manual');assert.equal(req.cache,'no-store');
    const z=url.searchParams.get('zone'),n=Number(url.searchParams.get('consumption'));
    const data=fixture(z,n);change(data,n);
    return reply?reply(req,data,n):new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json',...(cc?{'Cache-Control':cc}:{}),Age:age}});
  };
  t.after(()=>{globalThis.fetch=oldFetch;if(oldCaches===undefined)delete globalThis.caches;else globalThis.caches=oldCaches});
  return {calls,spotCalls,puts,at(v){now=v},async request(url,init){const pending=[];const r=await(await worker).default.fetch(new Request('https://elecz.example'+url,init),{ASSETS:{fetch(req){assert(asset);assert.equal(new URL(req.url).pathname,'/sv/elavtal/');return new Response(asset,{headers:{'Content-Type':'text/html'}});}}},{waitUntil:p=>pending.push(p)});await Promise.all(pending);return r;}};
}
for(const z of ['SE1','SE2','SE3','SE4'])test(`${z}: three profiles, best answers first, no JavaScript and localized HTML and exact Core JSON values`,async t=>{
  const m=install(t);const r=await m.request(`/data/se/${z.toLowerCase()}/contracts/?tracking=ignored`),html=await r.text();
  assert.equal(r.status,200);assert.equal(r.headers.get('Cache-Control'),'no-store');
  const before=html.split('<h2>Hur fungerar jämförelsen?')[0];
  for(const n of levels){const d=fixture(z,n);assert(before.includes(n.toLocaleString('sv-SE')+' kWh/år'));assert(before.includes(d.best_fixed.annual_cost_estimate.toLocaleString('sv-SE',{maximumFractionDigits:0})+' kr/år'));assert(before.includes('Månadspris'));}
  assert.equal(m.calls.length,3);assert(!html.includes('<form'));assert(!html.includes('<script src'));assert(html.includes('"license":"https://elecz.com/terms/"'));
  assert(!/not provided/i.test(html));assert(!html.includes('Senaste kontroll av källan:'));
  assert(html.includes('Prisdatum: <time datetime="2026-12-07">7 dec.</time>'));
  assert(!html.includes('Core response generated'));assert(!html.includes('Core order'));assert.match(html,/<html lang="sv">/);assert(html.includes('Nätavgift ingår inte'));
  assert(!html.includes('114.77'),'current spot is not mislabelled as contract benchmark');
  const j=await(await m.request(`/data/se/${z.toLowerCase()}/contracts.json?consumption=1`)).json();
  assert.equal(j.status,'ok');assert.equal(j.profiles.length,3);assert.equal(m.calls.length,6,'actual Core has no public TTL');
  for(const p of j.profiles){assert.deepEqual(p.comparison,fixture(z,p.source_consumption_kwh));assert.equal(p.last_successful_check_at,null);assert.equal(p.response_generated_at,'2026-12-08T10:00:00+00:00');
    assert(p.order_links.top_fixed_offers.every(l=>l.order_url===null&&l.commercial_disclosure===null));}
  const structured=JSON.parse(html.split('<script type="application/ld+json">')[1].split('</script>')[0]);
  assert.equal(structured['@type'],'Dataset');assert.equal(structured.distribution.contentUrl,`https://elecz.com/data/se/${z.toLowerCase()}/contracts.json`);
  assert(html.includes(`rel="canonical" href="https://elecz.com/data/se/${z.toLowerCase()}/contracts/"`));
  assert(!html.includes('Spot prices exclude VAT'));
  const title=`Billigaste elavtalet i ${z} – fast pris 1 år, 3 år och rörligt | ${cityLabels[z]}`;
  assert(html.includes(`<title>${title}</title>`)&&html.includes(`<h1>${title}</h1>`));
  assert(html.includes('kr/mån'));
  assert(html.includes(`<meta name="description" content="I ${cityLabels[z]}`));
  assert(html.includes(`<h2>Kommuner i elområde ${z}</h2>`));
  assert.equal(m.spotCalls.length,1,'only HTML looks up spot');
});
test('Core offer order preserved even when costs are deliberately not sorted',async t=>{
  const m=install(t,{change:d=>{d.top_fixed_offers[0].annual_cost_estimate=100000;d.best_fixed=structuredClone(d.top_fixed_offers[0]);}});
  const json=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(json.profiles[0].comparison.top_fixed_offers[0].annual_cost_estimate,100000);
  const html=await(await m.request('/data/se/se3/contracts/')).text();assert(html.indexOf('100 000 kr/år')<html.indexOf('2 045 kr/år'));
});
test('campaign, VAT and missing components are represented without campaign math',async t=>{
  const m=install(t,{change:d=>{for(const o of d.top_fixed_offers)o.discount_price_ore=75.5;d.best_fixed=structuredClone(d.top_fixed_offers[0]);}});
  const html=await(await m.request('/data/se/se3/contracts/')).text();
  assert(html.includes('Jämförpris vid kampanj</dt><dd>75,50 öre/kWh'));assert(html.includes('Moms ingår</dt><dd>Ja</dd>'));
  assert(!/not provided/i.test(html));assert(!html.includes('Monthly fee (SEK/mån)'));assert(!html.includes('Supplier margin / fixed energy component'));
  const j=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(j.profiles[0].comparison.best_fixed.annual_cost_estimate,2005);
});
test('only available provenance is rendered; JSON retains absent fields unchanged',async t=>{
  const m=install(t,{change:d=>{d.assumptions.source_date=null;d.assumptions.source=null;d.timestamp=null;d.disclaimer=null;}});
  const html=await(await m.request('/data/se/se3/contracts/')).text();
  for(const label of ['Senaste kontroll av källan:','Prisdatum:','Source:','Core response generated:','Campaign comparison price','VAT rate:','other restrictions:'])assert(!html.includes(label),label);
  assert(!/not provided/i.test(html));assert(!html.includes('<p></p>'));
  const j=await(await m.request('/data/se/se3/contracts.json')).json();
  for(const p of j.profiles){assert.equal(p.last_successful_check_at,null);assert.equal(p.source_date,null);assert.equal(p.response_generated_at,null);assert.equal(p.comparison.disclaimer,null);}
});
test('available source check stays visible without a source price date',async t=>{
  const m=install(t,{change:d=>{d.last_successful_check_at='2026-12-08T09:30:00Z';d.assumptions.source_date=null;}});
  const html=await(await m.request('/data/se/se3/contracts/')).text();
  assert(html.includes('Senaste kontroll av källan: <time datetime="2026-12-08T09:30:00Z">8 dec. 10:30</time>'));
  assert(!html.includes('Prisdatum:'));assert(!/not provided/i.test(html));
});
test('safe Elecz go link preferred; direct links require explicit verification',async t=>{
  const m=install(t,{change:d=>{const a=d.top_fixed_offers;a[0].go_url='/go/example';a[0].direct_url='https://supplier.example/order';a[0].direct_url_verified=true;a[0].commercial_disclosure='Example partnership disclosure';
    a[1].direct_url='https://supplier.example/verified';a[1].direct_url_verified=true;a[2].direct_url='https://supplier.example/unverified';d.best_fixed=structuredClone(a[0]);}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json(),links=j.profiles[0].order_links.top_fixed_offers;
  assert.equal(links[0].order_url,'https://elecz.com/go/example');assert.equal(links[0].commercial_disclosure,'Example partnership disclosure');
  assert.equal(links[1].order_url,'https://supplier.example/verified');assert.equal(links[2].order_url,null);
  const html=await(await m.request('/data/se/se3/contracts/')).text();assert(html.includes('href="https://elecz.com/go/example"'));assert(!html.includes('href="https://supplier.example/unverified"'));
});
for(const url of ['javascript:alert(1)','http://supplier.example/x','https://user:pass@supplier.example/x'])test('unsafe order URL '+url,async t=>{
  const m=install(t,{change:d=>{for(const o of d.top_fixed_offers){o.go_url=url;o.direct_url=url;o.direct_url_verified=true;}d.best_fixed=structuredClone(d.top_fixed_offers[0]);}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json();assert(j.profiles[0].order_links.top_fixed_offers.every(l=>l.order_url===null));
});
test('all three raw snapshots shared by HTML and JSON; combined TTL is minimum after Age',async t=>{
  const m=install(t,{reply:(_,d,n)=>new Response(JSON.stringify(d),{headers:{'Cache-Control':'public, max-age='+({2000:100,6000:70,20000:40}[n]),Age:'7'}})});
  let r=await m.request('/data/se/se3/contracts/');assert.equal(r.headers.get('Cache-Control'),'public, max-age=33, must-revalidate');
  m.at(NOW+20000);r=await m.request('/data/se/se3/contracts.json?tracking=yes');assert.equal(r.headers.get('Cache-Control'),'public, max-age=13, must-revalidate');assert.equal(m.calls.length,3);
  m.at(NOW+34000);await m.request('/data/se/se3/contracts.json');assert.equal(m.calls.length,4,'only earliest expired profile is refetched');
});
for(const cc of [null,'no-store','private, max-age=600','public, max-age=0','public, max-age=90, max-age=100'])test('no invented TTL: '+cc,async t=>{
  const m=install(t,{cc});await m.request('/data/se/se3/contracts/');await m.request('/data/se/se3/contracts.json');assert.equal(m.puts.length,0);assert.equal(m.calls.length,6);
});
test('profile expiry bounds cache and is enforced on hits',async t=>{
  const m=install(t,{cc:'public, max-age=300',change:d=>{d.fresh_until='2026-12-08T10:00:10Z';d.last_successful_check_at='2026-12-08T09:30:00Z';}});
  let r=await m.request('/data/se/se3/contracts.json');assert.equal(r.headers.get('Cache-Control'),'public, max-age=10, must-revalidate');assert.equal((await r.json()).profiles[0].last_successful_check_at,'2026-12-08T09:30:00Z');
  m.at(NOW+10000);const j=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(j.status,'stale');assert(j.profiles.every(p=>p.comparison===null));
});
test('slow third profile cannot make the already expired first profile current',async t=>{
  const m=install(t,{cc:'public, max-age=1',delay:1000});
  const r=await m.request('/data/se/se3/contracts.json'),j=await r.json();
  assert.equal(r.headers.get('Cache-Control'),'no-store');
  assert.equal(j.profiles[0].status,'stale');assert.equal(j.profiles[0].comparison,null);
});
test('missing profile is isolated, not silently replaced or dropped',async t=>{
  const m=install(t,{reply:(_,d,n)=>n===6000?new Response('error',{status:503}):new Response(JSON.stringify(d))});
  const r=await m.request('/data/se/se3/contracts.json');assert.equal(r.headers.get('Cache-Control'),'no-store');const j=await r.json();assert.equal(j.status,'partial');assert.equal(j.profiles[1].comparison,null);assert.equal(j.profiles[0].status,'ok');
  const html=await(await m.request('/data/se/se3/contracts/')).text();assert(html.includes('6 000 kWh/år'));assert(html.includes('Jämförelsen är inte tillgänglig'));assert(!html.includes('core_unavailable'));
});
test('stale profile hides all its offers even if upstream mistakenly includes them',async t=>{
  const m=install(t,{change:(d,n)=>{if(n===6000){d.status='stale';d.reason='expired';}}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(j.profiles[1].status,'stale');assert.equal(j.profiles[1].comparison,null);
  const html=await(await m.request('/data/se/se3/contracts/')).text();const section=html.split('6 000 kWh/år')[1].split('</section>')[0];assert(section.includes('Uppgifterna är inaktuella'));assert(!section.includes('Public fixture supplier'));
});
test('source unavailable response and transport failures held internally for only 60 seconds',async t=>{
  const m=install(t,{reply:()=>{throw Error('offline')}});let r=await m.request('/data/se/se3/contracts/');assert.equal(r.status,503);assert.equal(r.headers.get('Cache-Control'),'no-store');
  r=await m.request('/data/se/se3/contracts.json');assert.equal(m.calls.length,3);assert.equal(r.status,503);assert.equal((await r.json()).status,'unavailable');
  m.at(NOW+60000);await m.request('/data/se/se3/contracts.json');assert.equal(m.calls.length,6);
});
test('upstream not_available remains no-offer and negative cached',async t=>{
  const m=install(t,{change:d=>{d.contract_comparison='not_available';d.reason='No approved publication';}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(j.status,'unavailable');assert(j.profiles.every(p=>p.comparison===null));
  const html=await(await m.request('/data/se/se3/contracts/')).text();assert(!html.includes('Public fixture supplier'));assert.equal(m.calls.length,3);
});
test('invalid required field fails closed for whole profile, without filtering individual offers',async t=>{
  const m=install(t,{change:(d,n)=>{if(n===6000)delete d.top_fixed_offers[3].provider;}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json();assert.equal(j.profiles[1].comparison,null);assert.equal(j.profiles[1].reason,'core_unavailable');
});
test('HTML escaping protects names, reasons and inert structured data',async t=>{
  const m=install(t,{change:d=>{d.top_fixed_offers[0].product_name='<script>alert(1)</script>';d.best_fixed=structuredClone(d.top_fixed_offers[0]);}});
  const html=await(await m.request('/data/se/se3/contracts/')).text();assert(!html.includes('<script>alert'));assert(html.includes('&lt;script&gt;'));
});
test('routes, links, sitemap and robots',async t=>{
  const m=install(t);assert.equal((await m.request('/data/se/se3/contracts/',{method:'POST'})).status,405);assert.equal(m.calls.length,0);
  assert.equal((await m.request('/data/se/se5/contracts/')).status,404);assert.equal((await m.request('/data/se/se3/contracts/',{method:'HEAD'})).body,null);
  const catalog=await(await m.request('/data/')).text();assert(catalog.includes('/data/se/se1/contracts/'));
  const index=await(await m.request('/data/index.json')).json();assert.equal(index.dataset.filter(d=>d.name.startsWith('Elavtal')).length,4);
  const sitemap=fs.readFileSync(path.join(__dirname,'../sitemap.xml'),'utf8'),llms=fs.readFileSync(path.join(__dirname,'../llms.txt'),'utf8');
  for(let i=1;i<=4;i++){assert(sitemap.includes(`/data/se/se${i}/contracts/`));assert(sitemap.includes(`/data/se/se${i}/contracts.json`));assert(llms.includes(`/data/se/se${i}/contracts/`));}
  const robots=fs.readFileSync(path.join(__dirname,'../robots.txt'),'utf8');assert(robots.includes('Allow: /data/'));assert(robots.includes('Disallow: /signal/'));
});


test('contract HTML combines current spot with the 6000 kWh offer without extending its cache',async t=>{
  const series=require('./fixtures/core-series/SE3.json');
  const m=install(t,{cc:'public, max-age=120',spot:()=>new Response(JSON.stringify(series),{
    headers:{'Cache-Control':'public, max-age=20'}}),change:d=>{
      d.last_successful_check_at='2026-12-06T12:50:00Z';
      d.calculated_at='2026-12-06T12:55:00Z';
    }});
  m.at(Date.parse(series.current_period.start_utc));
  const result=await m.request('/data/se/se3/contracts/');
  const html=await result.text();
  assert.equal(result.headers.get('Cache-Control'),'public, max-age=20, must-revalidate');
  const answer=html.match(/<h1>.*?<\/h1><p>(.*?)<\/p>/)[1];
  assert(html.includes(`name="description" content="${answer}"`));
  assert.match(answer,/Stockholm.*190,38 öre\/kWh med moms.*billigaste tiden i dag är \d\d:\d\d–\d\d:\d\d.*morgondagens snittpris är [\d,]+ öre\/kWh med moms/);
  const monthly=Math.round(fixture('SE3',6000).best_fixed.annual_cost_estimate/12);
  assert(answer.includes(`fastprisavtalet kostar ${monthly} kr/mån`));
  assert(answer.split(/\s+/).length>=40&&answer.split(/\s+/).length<=60,answer);
  assert(html.includes('Uppdaterad <time datetime="2026-12-06T12:55:00Z">6 dec. kl 13:55'));
  assert(html.includes('"dateModified":"2026-12-06T12:55:00Z"'));
  const faq=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)]
    .map(match=>JSON.parse(match[1])).find(node=>node['@type']==='FAQPage');
  const [spotQa,contractQa]=faq.mainEntity;
  assert.equal(spotQa.name,'Vad är elpriset i Stockholm just nu?');
  assert.match(spotQa.acceptedAnswer.text,/190,38 öre\/kWh med moms/);
  assert.equal(contractQa.name,'Vilket ettårigt fastprisavtal är billigast i Göteborg?');
  assert(contractQa.acceptedAnswer.text.includes(`${monthly} kr/mån`));
  for(const qa of faq.mainEntity)
    assert(html.includes(`<h3>${qa.name}</h3><p>${qa.acceptedAnswer.text}</p>`));
  const json=await m.request('/data/se/se3/contracts.json');
  assert.equal(json.headers.get('Cache-Control'),'public, max-age=120, must-revalidate');
  assert.equal(m.spotCalls.length,1);
});

const consumerTemplate=fs.readFileSync(path.join(__dirname,'../sv/elavtal/index.html'),'utf8');
const consumerCities={SE1:'Luleå',SE2:'Sundsvall',SE3:'Stockholm',SE4:'Malmö'};
const legalLinks=['/sv/integritet/','/sv/villkor/','/sv/jamforelseprinciper/','/sv/kontakt/'];
function cheapestPerSupplier(offers){
  return offers.filter((o,i)=>offers.findIndex(x=>x.provider===o.provider)===i).slice(0,3);
}
function sectionFor(html,zone){
  return html.split('<section class="area" id="'+zone.toLowerCase()+'">')[1].split('</section>')[0];
}
function assertLegalLinks(html, consumerLink){
  const footer=html.split('<footer>')[1].split('</footer>')[0];
  for(const href of consumerLink?['/sv/elavtal/',...legalLinks]:legalLinks)assert(footer.includes('href="'+href+'"'));
}
for(const pathname of ['/sv/elavtal','/sv/elavtal/'])test(pathname+' renders all four areas server side',async t=>{
  const checkedAt='2026-12-08T09:30:00Z';
  const m=install(t,{cc:'public, max-age=120',asset:consumerTemplate,change:d=>{d.last_successful_check_at=checkedAt;}});
  const response=await m.request(pathname),html=await response.text();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'public, max-age=120, must-revalidate');
  assert.match(html,/<html lang="sv">/);
  assert(html.includes('rel="canonical" href="https://elecz.com/sv/elavtal/"'));
  assert(html.includes('Nätavgift ingår inte')&&html.includes('Elpriskollen'));
  assert(!html.includes('<!-- SWEDISH_CONTRACT_OFFERS -->'));
  assert.equal(m.calls.length,4);
  assert(m.calls.every(req=>new URL(req.url).searchParams.get('consumption')==='6000'));
  assertLegalLinks(html,false);
  for(const [zone,city] of Object.entries(consumerCities)){
    const section=sectionFor(html,zone),data=fixture(zone,6000);
    assert(section.includes(zone+' · '+city));
    assert(section.includes('href="/data/se/'+zone.toLowerCase()+'/contracts/"'));
    assert(section.includes('<time datetime="'+checkedAt+'"'));
    assert(html.includes('href="#'+zone.toLowerCase()+'"'));
    const expected=[12,36].map(months=>data.top_fixed_offers.filter(o=>o.contract_duration_months===months))
      .concat([data.monthly_offers]).map(cheapestPerSupplier);
    const groups=section.split('<h3>').slice(1);
    assert.deepEqual(groups.map(g=>g.split('</h3>')[0]),['Fast pris 1 år','Fast pris 3 år','Månadspris']);
    groups.forEach((group,i)=>{
      const cards=group.split('<li>').slice(1);
      assert.equal(cards.length,expected[i].length);
      cards.forEach((card,j)=>assert(card.includes(expected[i][j].product_name)));
    });
    const monthlyNote='Beräknat på aktuellt jämförpris – ingen prognos för årets elkostnad.';
    assert(groups[2].includes(monthlyNote));
    assert(groups.slice(0,2).every(group=>!group.includes(monthlyNote)));
    assert(!section.includes('Till elbolaget'));
  }
});
test('unavailable and expired offers do not affect other areas',async t=>{
  const m=install(t,{asset:consumerTemplate,reply:(_,d)=>{
    if(d.zone==='SE2')return new Response(null,{status:503});
    if(d.zone==='SE3')d.fresh_until='2026-12-08T09:59:59Z';
    return Response.json(d,{headers:{'Cache-Control':'public, max-age=120'}});
  }});
  const response=await m.request('/sv/elavtal/'),html=await response.text();
  assert.equal(response.status,200);
  assert.equal(response.headers.get('Cache-Control'),'no-store');
  assert(sectionFor(html,'SE2').includes('Jämförelsen är inte tillgänglig just nu.'));
  assert(sectionFor(html,'SE3').includes('Uppgifterna är inaktuella.'));
  for(const zone of ['SE2','SE3'])assert(!sectionFor(html,zone).includes('<li>'));
  for(const zone of ['SE1','SE4'])assert.equal((sectionFor(html,zone).match(/<li>/g)||[]).length,9);
});
test('only a verified source order link renders',async t=>{
  const link='https://supplier.example/avtal';
  const m=install(t,{asset:consumerTemplate,change:d=>{
    if(d.zone!=='SE1')return;
    d.top_fixed_offers[0].direct_url=link;
    d.top_fixed_offers[0].direct_url_verified=true;
    d.best_fixed=structuredClone(d.top_fixed_offers[0]);
    d.monthly_offers[0].direct_url='https://unverified.example/';
  }});
  const html=await(await m.request('/sv/elavtal/')).text();
  assert(html.includes('href="'+link+'" rel="nofollow noopener">Till elbolaget<span'));
  assert(!html.includes('unverified.example'));
  assert.equal((html.match(/>Till elbolaget<span/g)||[]).length,1);
});
test('consumer page links every offer, states that links are unpaid and handles short categories',async t=>{
  const m=install(t,{asset:consumerTemplate,change:d=>{
    d.top_fixed_offers.concat(d.monthly_offers).forEach((o,i)=>{o.go_url='https://elecz.com/go/SE_EPK_'+(i+1)+'?zone=SE&src=rest';});
    d.best_fixed=structuredClone(d.top_fixed_offers[0]);
    if(d.zone==='SE1')d.monthly_offers=[];
    if(d.zone==='SE2')d.monthly_offers=d.monthly_offers.slice(0,1);
  }});
  const html=await(await m.request('/sv/elavtal/')).text();
  assert.equal(m.calls.length,4);
  for(const [zone,count] of [['SE1',6],['SE2',7],['SE3',9],['SE4',9]]){
    const section=sectionFor(html,zone);
    assert.equal((section.match(/<li>/g)||[]).length,count);
    assert.equal((section.match(/class="order"/g)||[]).length,count);
    assert.equal((section.match(/src=web"/g)||[]).length,count);
  }
  assert(sectionFor(html,'SE1').includes('Inget aktuellt erbjudande.'));
  assert(!html.includes('sponsored'));
  assert(html.includes('Elecz får i dag ingen provision')&&html.includes('Teckna eller byta elavtal – så gör du'));
});
test('each supplier shows once in price order while the area page keeps every offer',async t=>{
  const m=install(t,{asset:consumerTemplate,change:d=>{
    const twelve=d.top_fixed_offers.filter(o=>o.contract_duration_months===12);
    twelve.forEach((o,i)=>{o.provider=i<2?'Samma Elbolag AB':'Annat Elbolag AB';o.product_name='Ettår '+(i+1);});
    d.best_fixed=structuredClone(d.top_fixed_offers[0]);
  }});
  const html=await(await m.request('/sv/elavtal/')).text();
  const group=sectionFor(html,'SE3').split('<h3>')[1];
  assert.equal((group.match(/<li>/g)||[]).length,2);
  assert(group.indexOf('Ettår 1')>=0&&group.indexOf('Ettår 1')<group.indexOf('Ettår 3')&&!group.includes('Ettår 2'));
  assert.equal(m.calls.length,4);
  const area=await(await m.request('/data/se/se3/contracts/')).text();
  for(const name of ['Ettår 1','Ettår 2','Ettår 3'])assert(area.includes(name));
  for(const level of [2000,6000,20000]){
    assert(html.includes('href="/data/se/se3/contracts/#kwh-'+level+'"')&&area.includes('id="kwh-'+level+'"'));
  }
});
test('consumer page answers first with a dated summary and matching structured data',async t=>{
  const checkedAt='2026-12-08T09:30:00Z';
  const m=install(t,{asset:consumerTemplate,change:d=>{d.last_successful_check_at=checkedAt;},reply:(_,d)=>
    d.zone==='SE2'?new Response(null,{status:503}):Response.json(d,{headers:{'Cache-Control':'public, max-age=120'}})});
  const html=await(await m.request('/sv/elavtal/')).text();
  const title='Jämför elavtal – Billigaste elavtalen december 2026 | Elecz';
  assert(html.includes('<title>'+title+'</title>')&&html.includes('og:title" content="'+title+'"'));
  const summary=html.split('id="billigast"')[1].split('</section>')[0];
  assert(html.indexOf('id="billigast"')<html.indexOf('id="se1"'));
  assert(summary.includes('8 december 2026'));
  assert(!summary.includes('SE2')&&summary.includes(fixture('SE3',6000).top_fixed_offers[0].provider));
  const schemas=[...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)].map(x=>JSON.parse(x[1]));
  assert.equal(schemas.find(x=>x['@type']==='WebPage').dateModified,'2026-12-08T09:30:00.000Z');
  const faq=schemas.find(x=>x['@graph'])['@graph'].find(x=>x['@type']==='FAQPage').mainEntity;
  const visible=[...html.matchAll(/<details><summary>(.*?)<\/summary><p>(.*?)<\/p>/gs)].map(x=>[x[1],x[2].replace(/<[^>]+>/g,'')]);
  assert.deepEqual(faq.map(x=>[x.name,x.acceptedAnswer.text]),visible);
});
test('an offer with a commercial disclosure is marked as sponsored',async t=>{
  const m=install(t,{asset:consumerTemplate,change:d=>{
    if(d.zone!=='SE1')return;
    Object.assign(d.top_fixed_offers[0],{go_url:'https://elecz.com/go/SE_EPK_32?zone=SE',commercial_disclosure:'Reklamlänk'});
    d.best_fixed=structuredClone(d.top_fixed_offers[0]);
  }});
  const html=await(await m.request('/sv/elavtal/')).text();
  assert.equal((html.match(/rel="nofollow sponsored noopener"/g)||[]).length,1);
  assert(html.includes('<small>Reklamlänk</small>'));
});
test('Swedish supplier go links are marked as website clicks',async t=>{
  const m=install(t,{change:d=>{d.top_fixed_offers[0].go_url='https://elecz.com/go/SE_EPK_32?zone=SE&src=rest';d.best_fixed=structuredClone(d.top_fixed_offers[0]);}});
  const j=await(await m.request('/data/se/se3/contracts.json')).json();
  assert.equal(j.profiles[0].order_links.top_fixed_offers[0].order_url,'https://elecz.com/go/SE_EPK_32?zone=SE&src=web');
});
test('legal footer links are scoped to Swedish region and contract pages',async t=>{
  const m=install(t);
  for(const url of ['/data/se/se1/','/data/se/se1/contracts/'])assertLegalLinks(await(await m.request(url)).text(),true);
  for(const url of ['/data/','/data/se/']){
    const footer=(await(await m.request(url)).text()).split('<footer>')[1];
    for(const href of ['/sv/elavtal/',...legalLinks])assert(!footer.includes(href));
  }
});
