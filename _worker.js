const US_NAMES = "AL Alabama|AK Alaska|AZ Arizona|AR Arkansas|CA California|CO Colorado|CT Connecticut|DE Delaware|DC Washington DC|FL Florida|GA Georgia|HI Hawaii|ID Idaho|IL Illinois|IN Indiana|IA Iowa|KS Kansas|KY Kentucky|LA Louisiana|ME Maine|MD Maryland|MA Massachusetts|MI Michigan|MN Minnesota|MS Mississippi|MO Missouri|MT Montana|NE Nebraska|NV Nevada|NH New Hampshire|NJ New Jersey|NM New Mexico|NY New York|NC North Carolina|ND North Dakota|OH Ohio|OK Oklahoma|OR Oregon|PA Pennsylvania|RI Rhode Island|SC South Carolina|SD South Dakota|TN Tennessee|TX Texas|UT Utah|VT Vermont|VA Virginia|WA Washington|WV West Virginia|WI Wisconsin|WY Wyoming".split("|");
const US_PATH = "/data/us/";
const US_DESCRIPTION = "Elecz provides official EIA residential electricity price data for all 50 US states and Washington DC through a free REST API and MCP. Monthly averages are updated automatically.";

const US_JSON = "/data/us/index.json";
const US_SOURCE = "https://www.eia.gov/electricity/monthly/epm_table_grapher.php?t=epmt_5_6_a";
const US_DATA_LICENSE = "https://www.eia.gov/about/copyrights_reuse.php";

// Fixed geographic layout, independent of price ranks and API row order.
const US_GRID = [
  "AK .. .. .. .. .. .. .. .. .. .. ME",
  ".. .. .. .. .. .. .. .. .. .. VT NH",
  ".. WA ID MT ND MN IL WI MI NY RI MA",
  ".. OR NV WY SD IA IN OH PA NJ CT ..",
  ".. CA UT CO NE MO KY WV VA MD DE ..",
  ".. .. AZ NM KS AR TN NC SC DC .. ..",
  ".. .. .. .. OK LA MS AL GA .. .. ..",
  "HI .. .. .. TX .. .. .. .. FL .. .."
].flatMap(row=>row.split(" "));
const US_MARKETS = [
  ["US-TX-HB_HUBAVG","Texas","ERCOT","Real-time · Hub average"],
  ["US-CA-NP15","California","CAISO","Day-ahead · NP15"],
  ["US-NY-NYC","New York","NYISO","Real-time · NYC"]
];

async function usWholesale(zone,origin,render,token) {
  const key = origin+"/__elecz-cache/us-map-v1/"+zone;
  try {
    const hit = await caches.default.match(key);
    if (hit) return await hit.json();
  } catch { /* Continue with a fresh request. */ }
  let price = null;
  try {
    const res = await fetch(render+"/signal/spot?zone="+zone,{
      headers:auDataHeaders(token),redirect:"manual",signal:AbortSignal.timeout(5000)
    });
    if (res.ok) {
      const row = await res.json();
      if (row.zone===zone && row.currency==="USD" && row.unit==="c/kWh" &&
          row.stale===false && Number.isFinite(row.price)) price = row.price;
    }
  } catch { /* Isolate market outages. */ }
  await caches.default.put(key,new Response(JSON.stringify(price),{
    headers:{"Cache-Control":"public, max-age="+(price===null?30:300)}
  })).catch(()=>{});
  return price;
}

const US_MAP_STYLE = `
*{box-sizing:border-box}
body{background:#f6f7f4;color:#14211b;font:16px/1.5 Inter,system-ui,sans-serif;margin:0}
main{width:min(1200px,96%);margin:auto;padding:20px 0}
h1,h2,.brand,.value,.tile b{font-family:"Space Grotesk",system-ui,sans-serif;letter-spacing:-.035em;line-height:1.12}
h1{font-size:clamp(32px,4vw,56px);margin:10px 0}
h2{font-size:22px;margin:0 0 14px}
p{margin:8px 0}a{color:#125d4a;text-underline-offset:3px}
nav,.line,.rank,.credit{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
nav{border-bottom:1px solid #d5ded6;padding-bottom:15px;margin-bottom:28px;font-size:14px}
.brand{font-size:26px;font-weight:700;text-decoration:none}
.tag{color:#196850;font-weight:700;letter-spacing:.1em;text-transform:uppercase;font-size:12px}
.lead{font-size:clamp(16px,1.6vw,20px);color:#44564d}
.layout,.cards{display:grid;grid-template-columns:minmax(0,2.65fr) minmax(255px,1fr);gap:16px;margin:20px 0}
.cards{grid-template-columns:repeat(3,minmax(0,1fr))}
section,aside,article{background:white;border:1px solid #e1e6df;border-radius:20px;padding:clamp(14px,2vw,26px);min-width:0}
figure{margin:0;container-type:inline-size}
.grid{display:grid;grid-template-columns:repeat(12,1fr);gap:.55cqw}
.tile{border-radius:1cqw;aspect-ratio:1;display:grid;place-content:center;text-align:center;position:relative;font-size:2cqw;line-height:1.22;font-variant-numeric:tabular-nums}
.tile b{font-size:2.55cqw}
.c0{background:#1d5f8a;color:white}.c1{background:#7fb3d5;color:#0b2233}.c2{background:#dfe6e2;color:#14211b}.c3{background:#f2a65e;color:#2a1606}.c4{background:#b8441a;color:white}
.dot{display:inline-block;width:10px;height:10px;border-radius:100%;background:white;box-shadow:0 0 0 1px #52655d}
.tile .dot{position:absolute;top:7%;right:7%;width:11%;height:11%}
.legend{display:flex;flex-wrap:wrap;gap:6px 15px;font-size:13px;margin:16px 0 0;align-items:center}
.legend i:not(.dot){display:inline-block;width:13px;height:13px;vertical-align:-2px;border-radius:3px}
aside{display:flex;flex-direction:column}
.market{flex:1;padding:18px 0;border-top:1px solid #e1e6df}
.value{font-size:clamp(28px,3vw,48px);font-weight:700;margin:8px 0}
small,.fine,.credit{color:#51645b;font-size:14px}
.rank{border-top:1px solid #edf0ec;padding:7px 0;font-variant-numeric:tabular-nums}
textarea{width:100%;border:1px solid #d6dfd8;border-radius:10px;padding:12px;background:#f6f7f4;font:13px/1.45 monospace;resize:vertical}
.agent{background:#143c33;color:white}.agent a{color:#c3f4dc}
.notice{background:#fff1cd;padding:10px}
.embed main{padding:0;width:100%}.embed section{border:0;border-radius:0;padding:10px}
.credit{margin-top:10px}
.display main{width:96%;padding:1vh 0}.display figure{max-width:105vh;margin:auto}
.display .value{font-size:clamp(32px,4vw,78px)}
.display h1{font-size:clamp(24px,4vh,60px)}
.display .layout{margin:1vh 0}
@media(max-width:850px){.display .market{display:grid;grid-template-columns:1fr auto;align-items:center;padding:5px 0}.display .line{justify-content:start;font-size:14px}.display .value{grid-column:2;grid-row:1/3;font-size:22px}.display .fine{font-size:11px;margin:2px 0}.display aside{padding:9px}.display h1,.display h2{margin:4px 0;font-size:19px}.display .tag{font-size:9px}}
@media(max-width:850px){.layout,.cards{grid-template-columns:1fr}.map{padding:8px}.tile{font-size:max(9px,2cqw)}.tile b{font-size:max(10px,2.55cqw)}.tile .dot{top:3%;right:3%}.legend{font-size:12px;gap:5px 10px}.market{padding:12px 0}.value{margin:4px 0}.credit{font-size:12px}}
`;

function usMapHtml(data,prices,mode) {
  const embed=mode==="embed", display=mode==="display";
  const month=new Date(data.valid_month+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
  const lookup=new Map(data.rows.map(r=>[r.zone.slice(3),r]));
  const states=data.rows.filter(r=>r.zone!=="US-DC").sort((a,b)=>a.price-b.price);
  const end=price=>price.toFixed(2)+"¢/kWh in "+states.filter(r=>r.price===price).map(r=>r.name).join(" and ");
  const tiles=US_GRID.map((code,i)=>{
    if (code==="..") return "";
    const r=lookup.get(code), p=r.price;
    const label=r.name+" · "+p.toFixed(2)+"¢/kWh";
    const dot=US_MARKETS.some(([z])=>z.startsWith(r.zone+"-"));
    return `<div role="listitem" class="tile c${p<15?0:p<18?1:p<22?2:p<28?3:4}" style="grid-area:${1+Math.floor(i/12)}/${1+i%12}" title="${label}" aria-label="${label}"><b>${code}</b>${p.toFixed(1)}${dot?'<i class="dot"></i>':""}</div>`;
  }).join("");
  const map=`<section class="map"><figure><figcaption class="line"><strong>Residential · ¢/kWh</strong><small>${month}</small></figcaption>
    <div class="grid" role="list" aria-label="State electricity prices">${tiles}</div>
    <div class="legend">${["Under 15¢","15–&lt;18¢","18–&lt;22¢","22–&lt;28¢","28¢+"].map((s,i)=>`<span><i class="c${i}"></i> ${s}</span>`).join("")}
    <span><i class="dot"></i> Live wholesale prices available</span></div></figure>
    ${embed?'<div class="credit"><a href="https://elecz.com/us/" target="_blank" rel="noopener">Source: Elecz</a></div>':""}</section>`;
  const live=embed?"":`<aside><h2>Live wholesale now</h2>${US_MARKETS.map(([,state,iso,detail],i)=>
    `<div class="market"><div class="line"><strong>${state}</strong><span class="tag">${iso}</span></div>
    <div class="value">${prices[i]===null?"unavailable":prices[i].toFixed(2)+'<small> ¢/kWh</small>'}</div><small>${detail}</small></div>`).join("")}
    <p class="fine">Grid market prices differ from household rates. California shows the day-ahead price for the current period.</p></aside>`;
  const rank=(title,list)=>`<article><h2>${title}</h2>${list.map(r=>`<div class="rank"><span>${r.name}</span><strong>${r.price.toFixed(2)}¢</strong></div>`).join("")}</article>`;
  const home=!embed&&!display;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
    <title>US Electricity Prices by State – Map | Elecz</title>
    <meta name="description" content="Compare monthly residential electricity prices on a map of all 50 US states and DC. See the five lowest and highest rates and three wholesale markets.">
    <link rel="canonical" href="https://elecz.com/us/">
    ${home?"":'<meta name="robots" content="noindex">'}${display?'<meta http-equiv="refresh" content="300">':""}
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700&amp;family=Space+Grotesk:wght@500;700&amp;display=swap">
    <style>${US_MAP_STYLE}</style></head><body class="${mode}"><main>
    ${home?'<nav><a class="brand" href="/">Elecz</a><a href="/eu/">Europe price map</a><a href="/us/display">Full-screen display ↗</a></nav>':""}
    ${embed?"":`<div class="tag">United States · ${month}</div><h1>US electricity prices by state</h1>`}
    ${home?`<p class="lead">In ${month}, prices ranged from ${end(states[0].price)} to ${end(states.at(-1).price)}.</p>`:""}
    ${data.stale?'<p class="notice">Data may be out of date. More than 100 days have passed since the end of the data month.</p>':""}
    ${embed?map:`<div class="layout">${map}${live}</div>`}
    ${home?`<div class="cards">${rank("5 cheapest states",states.slice(0,5))}${rank("5 most expensive states",states.slice(-5).reverse())}
    <article><h2>Embed this map</h2><p>Copy this HTML into your site. The map updates automatically.</p>
    <textarea readonly aria-label="Map embed code" rows="5">&lt;iframe src="https://elecz.com/us/embed" title="US electricity prices by state" style="width:100%;max-width:960px;height:clamp(415px,calc(67vw + 150px),810px);border:0"&gt;&lt;/iframe&gt;</textarea>
    <a href="/us/embed">Preview embed</a></article></div>
    <section class="agent"><h2>Building an AI agent or app?</h2><a href="/data/us/">Explore the data table and REST API</a> · <a href="/electricity-price-mcp/">Connect via MCP</a></section>
    <p class="fine">Source: <a href="${US_SOURCE}">U.S. Energy Information Administration</a>. Monthly residential averages typically lag by about three months. Each figure represents a state or district average, not a supplier quote. Wholesale sources: ERCOT and NYISO (real-time), CAISO (day-ahead).</p>`:""}
    </main></body></html>`;
}

async function usMapRoute(request,url,render,token) {
  const mode=url.pathname==="/us/embed"?"embed":url.pathname==="/us/display"?"display":"home";
  const headers={"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
    "Content-Security-Policy":"frame-ancestors "+(mode==="embed"?"*":"'self'")};
  if (mode!=="home") headers["X-Robots-Tag"]="noindex";
  if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers});
  try {
    const [data,prices]=await Promise.all([
      usSnapshot(url.origin,render,token),
      mode==="embed"?[]:Promise.all(US_MARKETS.map(([z])=>usWholesale(z,url.origin,render,token).catch(()=>null)))
    ]);
    return new Response(request.method==="HEAD"?null:usMapHtml(data,prices,mode),{headers});
  } catch {
    return new Response("US data temporarily unavailable",{status:503,headers});
  }
}

function usHtml(rows, updated, stale) {
  const month = rows[0].month;
  if (rows.length!==51 || rows.some((r,i)=>r.month!==month || r.zone!=="US-"+US_NAMES[i].slice(0,2)))
    throw Error("Incomplete EIA month");
  const title = "US Electricity Prices by State – EIA Data, API & MCP | Elecz";
  const source = US_SOURCE;
  const period = new Date(month+"-01T00:00:00Z").toLocaleDateString("en-US",{month:"long",year:"numeric",timeZone:"UTC"});
  const states = rows.filter(r=>r.zone!=="US-DC");
  function extreme(list, fn) {
    const price = fn(...list.map(r=>r.price));
    return price.toFixed(2)+"¢/kWh in "+list.filter(r=>r.price===price).map(r=>r.name).join(" and ");
  }
  const faq = [
    ["What is the average electricity price in each US state?", `The table lists EIA household averages for every state and Washington DC in ${period}. Ohio averaged ${rows.find(r=>r.zone==="US-OH").price.toFixed(2)}¢/kWh.`],
    ["Which US state has the cheapest electricity?",`The lowest state residential average in ${period} was ${extreme(states,Math.min)}.`],
    ["Which US state has the most expensive electricity?",`The highest state residential average in ${period} was ${extreme(states,Math.max)}.`],
    ["Is there a free US electricity price API?","Yes. Request https://elecz.com/signal/spot?zone=US-OH for Ohio. No API key is required."],
    ["How can AI agents access US electricity prices?","Read /data/us/index.json for all 51 areas or call spot_price with a US-XX code. Cite valid_month and US cents per kWh."],
    ["Is there an electricity price MCP server for ChatGPT?","Yes. Elecz exposes spot_price at https://elecz.com/mcp. Ask for the residential average for a named state."],
    ["How often are US electricity prices updated?","EIA publishes monthly statistics with a delay. Elecz checks daily and refreshes this page on demand after four hours."],
    ["What is the difference between residential and wholesale electricity prices?","Residential averages describe household electricity sales. Wholesale prices reflect grid market trades for specific periods and locations."],
    ["Is this real-time data?","No. The data month identifies the period measured, not the publication date."],
    ["Where do the figures come from?","The US Energy Information Administration (EIA) electricity retail sales dataset, residential sector."]
  ];
  const body = `<nav><a href="/data/">Electricity data</a><a href="/us/">US price map</a><a href="/docs/#markets">API coverage</a><a href="${US_JSON}">All 51 prices (JSON)</a></nav>
    <h1>Average Residential Electricity Price by State (US) – Monthly EIA Data</h1>
    ${stale ? `<p class="notice" role="status"><strong>Data may be out of date.</strong> More than 100 days have passed since the end of ${period}. These prices are historical.</p>` : ""}
    <p class="summary">In ${period}, residential electricity prices ranged from ${extreme(rows,Math.min)} to ${extreme(rows,Math.max)}.
    The <a href="${source}">US Energy Information Administration (EIA)</a> reports monthly household averages for all 50 states and Washington DC.</p>
    <p>Data month <strong>${month}</strong> · Data last updated <time datetime="${updated}">${updated}</time> (UTC)</p>
    <p>These figures describe a past month. They are not live wholesale prices or individual electricity offers.
    Taxes and fees on your bill may differ.</p>
    <div class="scroll"><table><caption>Average residential electricity prices · ${month}</caption>
    <thead><tr><th scope="col">State or district</th><th scope="col">Zone</th><th scope="col">US cents/kWh</th><th scope="col">Data month</th></tr></thead>
    <tbody>${rows.map(r=>`<tr><th scope="row">${r.name}</th><td><a href="/signal/spot?zone=${r.zone}">${r.zone}</a></td><td style="font-variant-numeric:tabular-nums">${r.price.toFixed(2)}</td><td>${month}</td></tr>`).join("")}</tbody></table></div>
    <h2>How can I get electricity prices by state through an API?</h2><p>Use the two-letter state code after US-. Read valid_month before quoting a price. No API key required.</p>
    <p>REST · <a href="/signal/spot?zone=US-OH">GET https://elecz.com/signal/spot?zone=US-OH</a></p>
    <p><a href="/electricity-price-mcp/">MCP</a> · https://elecz.com/mcp</p>
    <pre class="scroll">{"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":"spot_price","arguments":{"zone":"US-OH"}}}</pre>
    <h2>Where can I find US wholesale electricity prices?</h2><p>Use longer zone codes for grid prices. Examples include
    <a href="/signal/spot?zone=US-TX-HB_HUBAVG">Texas · ERCOT real-time hub average</a>,
    <a href="/signal/spot?zone=US-CA-NP15">California · CAISO day-ahead NP15</a> and
    <a href="/signal/spot?zone=US-NY-NYC">New York · NYISO real-time NYC</a>.
    <a href="/docs/#cities">Find more wholesale zones</a>.</p>
    <h2>Frequently asked questions</h2>
    ${faq.map(([q,a])=>`<h3>${escapeHtml(q)}</h3><p>${escapeHtml(a)}</p>`).join("")}`;
  return dataShell(title,"US electricity prices by state: official EIA monthly residential averages for all 50 states and DC, with a free REST API and MCP for AI agents.",US_PATH,body,[{
    "@context":"https://schema.org","@type":"Dataset",name:title,description:US_DESCRIPTION,
    license:US_DATA_LICENSE,
    url:"https://elecz.com/data/us/",temporalCoverage:month,spatialCoverage:"United States",
    dateModified:updated,distribution:[
      {"@type":"DataDownload",encodingFormat:"application/json",contentUrl:"https://elecz.com"+US_JSON},
      {"@type":"DataDownload",name:"Ohio REST example",encodingFormat:"application/json",contentUrl:"https://elecz.com/signal/spot?zone=US-OH"}
    ],
    variableMeasured:"Residential electricity price (US cents/kWh)",isBasedOn:source,
    creator:{"@type":"Organization",name:"U.S. Energy Information Administration",url:"https://www.eia.gov/"}
  },{"@context":"https://schema.org","@type":"FAQPage",mainEntity:faq.map(([name,text])=>({
    "@type":"Question",name,acceptedAnswer:{"@type":"Answer",text}
  }))}], "Source: U.S. Energy Information Administration · Monthly residential averages.");
}

async function usSnapshot(origin,render,token) {
  const cache = caches.default;
  const key = origin+"/__elecz-cache/us-eia-v3";
  const hit = await cache.match(key);
  if (hit) {
    if (!hit.ok) throw Error("EIA retry pending");
    return hit.json();
  }
  try {
    const response = await fetch(render+"/signal/us-states", {
      headers:auDataHeaders(token), redirect:"manual", signal:AbortSignal.timeout(6000)
    });
    if (!response.ok) throw Error("EIA unavailable");
    const d = await response.json();
    if (typeof d.stale!=="boolean" || d.currency!=="USD" || d.unit!=="c/kWh" || d.price_type!=="retail_average" ||
        !/^\d{4}-(0[1-9]|1[012])$/.test(d.valid_month) || !Array.isArray(d.rows) ||
        d.rows.length!==51 || typeof d.updated_at!=="string" || !Number.isFinite(Date.parse(d.updated_at)))
      throw Error("Invalid EIA response");
    const byZone = new Map(d.rows.map(row=>[row.zone,row]));
    const rows = US_NAMES.map(state=>{
      const zone = "US-"+state.slice(0,2);
      const row = byZone.get(zone);
      const name = state.slice(3);
      if (!row || row.valid_month!==d.valid_month || !Number.isFinite(row.price) ||
          row.price<5 || row.price>60 || row.state_name!==(zone==="US-DC"?"District of Columbia":name))
        throw Error("Invalid EIA state");
      return {zone,name,price:row.price,month:d.valid_month};
    });
    const data = {source:US_SOURCE,valid_month:d.valid_month,
      dateModified:new Date(d.updated_at).toISOString().slice(0,10),
      currency:"USD",unit:"US cents/kWh",price_type:"retail_average",sector:"residential",stale:d.stale,rows};
    // A fresh cache entry must expire by the start of day 101 UTC.
    const [year, month] = d.valid_month.split("-").map(Number);
    const staleAt = Date.UTC(year, month, 101);
    const ttl = d.stale ? 14400 : Math.min(14400, Math.floor((staleAt-Date.now())/1000));
    if (ttl > 0) await cache.put(key,new Response(JSON.stringify(data),{headers:{"Cache-Control":"public, max-age="+ttl}}));
    return data;
  } catch (error) {
    await cache.put(key,new Response("retry",{status:503,headers:{"Cache-Control":"public, max-age=300"}})).catch(()=>{});
    throw error;
  }
}

async function usRoute(request,url,render,token) {
  if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405});
  try {
    const data = await usSnapshot(url.origin,render,token);
    const json = url.pathname===US_JSON;
    const body = json ? JSON.stringify(data) : usHtml(data.rows,data.dateModified,data.stale);
    return new Response(request.method==="HEAD"?null:body,{headers:{
      "Content-Type":json?"application/json":"text/html; charset=utf-8",
      "Cache-Control":"no-store"
    }});
  } catch {
    return new Response("US data temporarily unavailable",{
      status:503,headers:{"Cache-Control":"no-store","Retry-After":"300"}});
  }
}

const IT_OFFER_CONSUMPTIONS = [1500, 2700, 4000];
const IT_NUMBER = new Intl.NumberFormat("it-IT", { useGrouping: "always" });
const IT_EUROS = new Intl.NumberFormat("it-IT", { style: "currency", currency: "EUR" });
const IT_MONTH = new Intl.DateTimeFormat("it-IT", {
  month: "long", year: "numeric", timeZone: "Europe/Rome",
});
const IT_DAY = new Intl.DateTimeFormat("it-IT", {
  dateStyle: "long", timeZone: "Europe/Rome",
});
const IT_LINK_LABELS = {
  offer_page: "Pagina dell’offerta",
  supplier_offers_page: "Offerte del venditore",
  supplier_homepage: "Sito del venditore",
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character]);
}

function italianOfferLink(link) {
  if (!link || !Object.hasOwn(IT_LINK_LABELS, link.kind) ||
      typeof link.url !== "string" || !link.url.startsWith("https://")) return null;
  try {
    const url = new URL(link.url);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return { url: url.href, label: IT_LINK_LABELS[link.kind] };
  } catch {
    return null;
  }
}

function italianOffer(offer, type) {
  if (offer?.contract_type !== type ||
      typeof offer.name !== "string" || !offer.name.trim() ||
      typeof offer.provider !== "string" || !offer.provider.trim()) return null;
  const cost = offer.annual_supply_cost_eur;
  const indexed = type === "pun_indexed";
  const prices = indexed ? [cost?.min, cost?.max] : [cost];
  if (!prices.every(price => Number.isFinite(price) && price >= 0) ||
      (indexed && prices[0] > prices[1])) return null;
  const yearly = prices.map(price => IT_EUROS.format(price)).join(" – ");
  const monthly = prices.map(price => IT_EUROS.format(Math.round(price / 12))).join(" – ");
  const label = indexed ? "Prezzo variabile (indicizzato al PUN)" : "Prezzo fisso";
  const link = italianOfferLink(offer.link);
  return {
    name: offer.name,
    description: `${offer.provider} · ${label} · ${yearly} / anno · spesa annua stimata (solo vendita)${indexed ? " · scenari storici PUN" : ""} · Circa ${monthly} / mese (media annua)`,
    link,
  };
}

function italianCoverage(coverage) {
  if (coverage?.scope !== "household_offers_in_snapshot" ||
      !Number.isInteger(coverage.compared_offers) || coverage.compared_offers < 0 ||
      !Number.isInteger(coverage.household_offers) ||
      coverage.household_offers < coverage.compared_offers) return "";
  return `Copertura: ${IT_NUMBER.format(coverage.compared_offers)} di ${IT_NUMBER.format(coverage.household_offers)} offerte domestiche nel dataset.`;
}

async function renderItalianOffers(render) {
  const results = await Promise.allSettled(IT_OFFER_CONSUMPTIONS.map(async consumption => {
    const url = new URL("/signal/contract", render);
    url.search = new URLSearchParams({ zone: "IT", consumption });
    const response = await fetch(url, { signal: AbortSignal.timeout(25000), redirect: "manual" });
    if (!response.ok) throw new Error("Italian contract API unavailable");
    const data = await response.json();
    if (data?.contract_comparison !== "available" || data.market !== "IT" ||
        data.cost_scope !== "electricity_sales_only") throw new Error("Italian comparison unavailable");
    return {
      consumption,
      coverage: italianCoverage(data.coverage),
      offers: [italianOffer(data.best_fixed, "fixed"), italianOffer(data.best_indexed, "pun_indexed")]
        .filter(Boolean),
    };
  }));
  const profiles = results.flatMap(result =>
    result.status === "fulfilled" && result.value.offers.length ? [result.value] : []);
  if (!profiles.length) return "";
  const now = new Date();
  const day = IT_DAY.format(now);

  const heading = `Le migliori offerte luce di ${IT_MONTH.format(now)}`;
  const items = [];
  const cards = profiles.map(({ consumption, coverage, offers }) => {
    const profile = `${IT_NUMBER.format(consumption)} kWh/anno`;
    const entries = offers.map(({ name, description, link }) => {
      items.push({
        "@type": "ListItem",
        position: items.length + 1,
        name,
        description: `${profile} · ${description}`,
        ...(link ? { url: link.url } : {}),
      });
      return `<li><strong>${escapeHtml(name)}</strong><br>${escapeHtml(description)}${link
        ? `<br><a href="${escapeHtml(link.url)}" rel="nofollow">${escapeHtml(link.label)}</a>`
        : ""}</li>`;
    }).join("");
    return `<section class="tool-card"><h3>${profile}</h3><ul>${entries}</ul>${coverage
      ? `<p><small>${escapeHtml(coverage)}</small></p>`
      : ""}</section>`;
  }).join("");
  const json = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: heading,
    itemListElement: items,
  }).replace(/</g, "\\u003c");
  const html = `<section class="section" aria-labelledby="offerte-luce-mese">
    <h2 id="offerte-luce-mese">${escapeHtml(heading)}</h2>
    <p>Aggiornato il ${escapeHtml(day)} · Tra le offerte confrontate</p>
    <div class="tools-grid">${cards}</div>
    <p>Stime della sola vendita di energia. La disponibilità locale e le condizioni legate alla residenza vanno verificate con il venditore. Fonte dei dati: <a href="https://www.ilportaleofferte.it/">Portale Offerte</a>.</p>
    <p><a href="/it/confronto/">Confronta le offerte con il tuo consumo</a></p>
    <script type="application/ld+json">${json}</script>
  </section>`;
  return html;
}

async function refreshItalianOffers(cache, freshKey, latestKey, render) {
  const html = await renderItalianOffers(render);
  if (html) {
    await cache.put(latestKey, new Response(html, {
      headers: { "Cache-Control": "public, max-age=86400" },
    }));
  }
  // An empty refresh delays the next retry while preserving the last
  // successful version with its original expiry.
  await cache.put(freshKey, new Response(html, {
    headers: { "Cache-Control": html ? "public, max-age=3600" : "public, max-age=60" },
  }));
}

async function cachedItalianOffers(origin, render, ctx) {
  const cache = caches.default;
  const freshKey = new URL("/__elecz-cache/it-offers-v2/fresh", origin).href;
  const latestKey = new URL("/__elecz-cache/it-offers-v2/latest", origin).href;
  const fresh = await cache.match(freshKey);
  if (fresh) {
    const html = await fresh.text();
    if (html) return html;
  }

  const latest = await cache.match(latestKey);
  if (!fresh) {
    ctx.waitUntil(refreshItalianOffers(cache, freshKey, latestKey, render).catch(() => {}));
  }
  return latest ? latest.text() : "";
}

async function italianHome(request, env, ctx, render) {
  const url = new URL(request.url);
  url.pathname = "/it/";
  const headers = new Headers(request.headers);
  headers.delete("If-None-Match");
  headers.delete("If-Modified-Since");
  const response = await env.ASSETS.fetch(new Request(url, { headers }));
  if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html")) return response;

  let html;
  try {
    html = await cachedItalianOffers(url.origin, render, ctx);
  } catch {
    return response;
  }
  if (!html) return response;
  const transformed = new HTMLRewriter().on("#italian-offers-slot", {
    element(element) { element.replace(html, { html: true }); },
  }).transform(response);
  transformed.headers.delete("ETag");
  transformed.headers.delete("Last-Modified");
  transformed.headers.delete("Content-Length");
  transformed.headers.set("Cache-Control", "no-store");
  return transformed;
}

// ─── Finland: best offers as server-rendered HTML ───────────────────────────
// Three fixed housing profiles, ranked by the existing Contracts engine via
// Core REST. Nothing is recalculated here: prices, periods, annual costs and
// /go/ links are displayed as returned. Cached at the edge (stale-while-
// revalidate) so Core sees at most three requests per hour per data centre.
const FI_PROFILES = [
  { id: "fi_apartment_district_v1", kwh: 2000, label: "Kerrostalo, kaukolämpö" },
  { id: "fi_small_house_non_electric_v1", kwh: 5500, label: "Pientalo ilman sähkölämmitystä" },
  { id: "fi_detached_electric_v1", kwh: 18000, label: "Sähkölämmitteinen omakotitalo" },
];
const FI_NUMBER = (value, digits = 2) => new Intl.NumberFormat("fi-FI", {
  minimumFractionDigits: digits, maximumFractionDigits: digits,
}).format(value);
const FI_KWH = new Intl.NumberFormat("fi-FI", { useGrouping: "always" });
const FI_CHECKED = new Intl.DateTimeFormat("fi-FI", {
  day: "numeric", month: "numeric", year: "numeric", hour: "numeric", minute: "2-digit",
  timeZone: "Europe/Helsinki",
});
const FI_MONTH = new Intl.DateTimeFormat("fi-FI", { month: "long", year: "numeric", timeZone: "Europe/Helsinki" });
const FI_DATE = new Intl.DateTimeFormat("fi-FI", { timeZone: "Europe/Helsinki" });
const FI_TOP = 3;

function fiNumeric(value) { return typeof value === "number" && Number.isFinite(value); }

// Only an Elecz /go/ link is ever shown; src=web marks website traffic.
function fiOfferLink(value) {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value);
    if (url.origin !== "https://elecz.com" || !url.pathname.startsWith("/go/") ||
        url.username || url.password) return null;
    url.searchParams.set("src", "web");
    return url.href;
  } catch {
    return null;
  }
}

function fiPeriodText(offer, component) {
  const rows = Array.isArray(offer.price_periods) ? offer.price_periods.filter(p =>
    p && p.component === component && fiNumeric(p.amount) && p.currency === "EUR" &&
    p.unit === (component === "fixed_fee" ? "PER_MONTH" : "PER_KWH")) : [];
  if (!rows.length) return null;
  const fmt = p => component === "fixed_fee"
    ? FI_NUMBER(p.amount) + " €/kk"
    : FI_NUMBER(p.amount * 100, 4).replace(/0+$/, "").replace(/,$/, "") + " snt/kWh";
  const [first, second] = rows;
  if (rows.length === 1 && !first.valid_until_contract_month && !first.valid_until) return fmt(first);
  if (rows.length === 2 && first.valid_from_contract_month === 1 && first.valid_until_contract_month &&
      second.valid_from_contract_month === first.valid_until_contract_month + 1) {
    const months = first.valid_until_contract_month;
    return fmt(first) + (months === 1 ? " ensimmäisen kuukauden" : ` ensimmäiset ${months} kk`) +
      ", sen jälkeen " + fmt(second);
  }
  if (rows.length === 2 && first.valid_until && second.valid_from &&
      Date.parse(second.valid_from) > Date.parse(first.valid_until)) {
    const until = new Date(first.valid_until);
    if (!Number.isNaN(until.getTime())) return `${fmt(first)} ${FI_DATE.format(until)} asti, sen jälkeen ${fmt(second)}`;
  }
  return null;
}

function fiDuration(offer) {
  if (offer.contract_terms_type === "ongoing") return "Toistaiseksi voimassa";
  if (offer.contract_terms_type === "fixed_term" && offer.duration_class === "Over24") return "Määräaikainen, yli 24 kk";
  if (fiNumeric(offer.contract_duration_months) && offer.contract_duration_months > 0) {
    return `${FI_KWH.format(offer.contract_duration_months)} kk`;
  }
  return offer.contract_terms_type === "fixed_term" ? "Määräaikainen" : null;
}

function fiOffer(offer) {
  if (!offer || typeof offer.provider !== "string" || !offer.provider.trim() ||
      typeof offer.product_name !== "string" || !offer.product_name.trim() ||
      !fiNumeric(offer.annual_cost_estimate) || offer.annual_cost_estimate < 0) return null;
  const link = fiOfferLink(offer.go_url);
  if (!link) return null;
  const details = [];
  const margin = fiPeriodText(offer, "margin") ?? (fiNumeric(offer.spot_margin_ckwh)
    ? FI_NUMBER(offer.spot_margin_ckwh, 4).replace(/0+$/, "").replace(/,$/, "") + " snt/kWh" : null);
  const energy = fiPeriodText(offer, "energy") ?? (fiNumeric(offer.fixed_price_ckwh)
    ? FI_NUMBER(offer.fixed_price_ckwh) + " snt/kWh" : null);
  const fee = fiPeriodText(offer, "fixed_fee") ?? (fiNumeric(offer.basic_fee_eur_month)
    ? FI_NUMBER(offer.basic_fee_eur_month) + " €/kk" : null);
  if (margin) details.push(["Pörssimarginaali", margin]);
  if (energy) details.push(["Energiahinta", energy]);
  if (fee) details.push(["Perusmaksu", fee]);
  const duration = fiDuration(offer);
  if (duration) details.push(["Sopimuksen kesto", duration]);
  return {
    provider: offer.provider, product: offer.product_name, cost: offer.annual_cost_estimate,
    newCustomers: offer.new_customers_only === true, details, link,
  };
}

function fiOfferHtml(offer) {
  return `<li class="offer"><h4>${escapeHtml(offer.provider)}</h4><p class="product">${escapeHtml(offer.product)}</p>` +
    (offer.newCustomers ? '<p class="badge">Vain uusille asiakkaille</p>' : "") +
    `<p class="price">${escapeHtml(FI_NUMBER(offer.cost))} €</p><p class="price-label">Arvio ensimmäisille 12 sopimuskuukaudelle, sis. alv</p>` +
    `<dl>${offer.details.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("")}</dl>` +
    `<a class="btn-primary" href="${escapeHtml(offer.link)}" rel="sponsored noopener">Katso tarjous →</a></li>`;
}

async function renderFinnishOffers(render) {
  const results = await Promise.allSettled(FI_PROFILES.map(async profile => {
    const url = new URL("/signal/contract", render);
    url.search = new URLSearchParams({ zone: "FI", housing_profile: profile.id });
    const response = await fetch(url, { signal: AbortSignal.timeout(25000), redirect: "manual" });
    if (!response.ok) throw new Error("Finnish contract API unavailable");
    const data = await response.json();
    if (data?.contract_comparison !== "available" || data.zone !== "FI" ||
        data.assumptions?.annual_consumption_kwh !== profile.kwh) throw new Error("Finnish comparison unavailable");
    const take = list => (Array.isArray(list) ? list : []).map(fiOffer).filter(Boolean).slice(0, FI_TOP);
    return { profile, checked: data.source_checked_at, spot: take(data.top_spot_offers), fixed: take(data.top_fixed_offers) };
  }));
  const profiles = results.flatMap(r =>
    r.status === "fulfilled" && (r.value.spot.length || r.value.fixed.length) ? [r.value] : []);
  if (!profiles.length) return "";
  const checkedTimes = profiles.map(p => Date.parse(p.checked)).filter(Number.isFinite);
  const checked = checkedTimes.length ? new Date(Math.min(...checkedTimes)) : null;
  const heading = `Parhaat sähkösopimukset ${FI_MONTH.format(checked ?? new Date())}`;
  const items = [];
  const cards = profiles.map(({ profile, spot, fixed }) => {
    const kwh = `${FI_KWH.format(profile.kwh)} kWh/vuosi`;
    const group = (title, offers) => {
      for (const o of offers) items.push({
        "@type": "ListItem", position: items.length + 1, name: `${o.provider} – ${o.product}`,
        description: `${profile.label}, ${kwh}: ${title.toLowerCase()}, arvio ${FI_NUMBER(o.cost)} € / ensimmäiset 12 kk`,
        url: o.link,
      });
      return `<section><h4 class="group-title">${escapeHtml(title)}</h4>${offers.length
        ? `<ol class="offers">${offers.map(fiOfferHtml).join("")}</ol>`
        : '<p class="note">Ei vertailukelpoisia tarjouksia.</p>'}</section>`;
    };
    return `<section class="profile" aria-labelledby="profile-${profile.kwh}"><h3 id="profile-${profile.kwh}">${escapeHtml(profile.label)} · ${escapeHtml(kwh)}</h3>` +
      `<div class="groups">${group("Pörssisähkö", spot)}${group("Kiinteä hinta", fixed)}</div></section>`;
  }).join("");
  const json = JSON.stringify({ "@context": "https://schema.org", "@type": "ItemList", name: heading, itemListElement: items })
    .replace(/</g, "\\u003c");
  return `<section id="fi-best-offers" aria-labelledby="fi-best-heading">
    <h2 id="fi-best-heading">${escapeHtml(heading)}</h2>
    <p class="note">${checked ? `Tarjoustiedot tarkistettu viimeksi <time datetime="${escapeHtml(checked.toISOString())}">${escapeHtml(FI_CHECKED.format(checked))}</time>. ` : ""}Järjestys perustuu arvioituun vuosikustannukseen ensimmäisille 12 sopimuskuukaudelle. Sähkönsiirto ei sisälly hintoihin.</p>
    <p class="notice">Osa linkeistä on kaupallisia yhteistyölinkkejä. Jos teet sopimuksen niiden kautta, Elecz voi saada palkkion. Palkkio ei vaikuta tarjousten järjestykseen.</p>
    ${cards}
    <script type="application/ld+json">${json}</script>
  </section>`;
}

async function refreshFinnishOffers(cache, freshKey, latestKey, render) {
  const html = await renderFinnishOffers(render);
  if (html) {
    await cache.put(latestKey, new Response(html, { headers: { "Cache-Control": "public, max-age=172800" } }));
  }
  await cache.put(freshKey, new Response(html, {
    headers: { "Cache-Control": html ? "public, max-age=3600" : "public, max-age=60" },
  }));
}

async function cachedFinnishOffers(origin, render, ctx) {
  const cache = caches.default;
  const freshKey = new URL("/__elecz-cache/fi-offers-v1/fresh", origin).href;
  const latestKey = new URL("/__elecz-cache/fi-offers-v1/latest", origin).href;
  const fresh = await cache.match(freshKey);
  if (fresh) {
    const html = await fresh.text();
    if (html) return html;
  }
  const latest = await cache.match(latestKey);
  if (!latest) {
    // First visit in this data centre: render now so the page is never empty.
    await refreshFinnishOffers(cache, freshKey, latestKey, render).catch(() => {});
    const now = await cache.match(latestKey);
    return now ? now.text() : "";
  }
  if (!fresh) ctx.waitUntil(refreshFinnishOffers(cache, freshKey, latestKey, render).catch(() => {}));
  return latest.text();
}

async function finnishContractsPage(request, env, ctx, render) {
  const url = new URL(request.url);
  url.pathname = url.pathname.replace(/\/?$/, "/");
  const headers = new Headers(request.headers);
  headers.delete("If-None-Match");
  headers.delete("If-Modified-Since");
  const response = await env.ASSETS.fetch(new Request(url, { headers }));
  if (!response.ok || !response.headers.get("Content-Type")?.includes("text/html")) return response;
  let html;
  try {
    html = await cachedFinnishOffers(url.origin, render, ctx);
  } catch {
    return response;
  }
  if (!html) return response;
  if (url.pathname === "/fi/muuttajalle/") html = html.replaceAll('src=web" rel=', 'src=web&amp;page=fi-muuttajalle" rel=');
  const transformed = new HTMLRewriter().on("#fi-offers-slot", {
    element(element) { element.replace(html, { html: true }); },
  }).transform(response);
  transformed.headers.delete("ETag");
  transformed.headers.delete("Last-Modified");
  transformed.headers.delete("Content-Length");
  transformed.headers.set("Cache-Control", "public, max-age=300");
  return transformed;
}

const PERIOD_SIGNAL_PATHS = new Set(["/signal/spot", "/signal/cheapest-hours", "/signal"]);
const EDGE_CACHE_CONTROL = "Cloudflare-CDN-Cache-Control";
const CORE_CACHE_CONTROL = "X-Elecz-Cache-Control";
const PERIOD_EXPIRY = "X-Elecz-Cache-Expires-At";
const ORIGINAL_BROWSER_CACHE = "X-Elecz-Cache-Browser-Control";
const MAX_PERIOD_TTL = 300;
const MIN_PERIOD_TTL = 5;

function remainingPeriodTtl(expiry, now) {
  if (!/^\d{1,11}$/.test(expiry ?? "")) return 0;
  return Math.floor((Number(expiry) * 1000 - now) / 1000);
}

function signalCacheAllowed(request) {
  // Do not mix CORS, conditional, range, or credentialed requests into a public GET key.
  return request.method === "GET" && ![
    "Origin", "Authorization", "Cookie", "Range", "If-Range", "If-Match", "If-None-Match",
    "If-Modified-Since", "If-Unmodified-Since",
  ].some(name => request.headers.has(name));
}

function originPeriodTtl(response, expiry, now) {
  if (response.status !== 200 || response.headers.has("Set-Cookie")) return 0;
  // No public key for headers that can change the representation. Cloudflare
  // handles the content-encoding negotiation itself.
  const vary = response.headers.get("Vary");
  if (vary && vary.toLowerCase() !== "accept-encoding") return 0;
  // Cloudflare can consume the edge directive before this subrequest returns.
  // Require Core's end-to-end handoff, and fail closed if a retained CDN copy disagrees.
  const policy = response.headers.get(CORE_CACHE_CONTROL);
  const match = /^max-age=([1-9]\d{0,2})$/.exec(policy ?? "");
  const edgePolicy = response.headers.get(EDGE_CACHE_CONTROL);
  if (!match || (edgePolicy !== null && edgePolicy !== policy)) return 0;
  const maxAge = Number(match[1]);
  const remaining = remainingPeriodTtl(expiry, now);
  if (maxAge > MAX_PERIOD_TTL || remaining > maxAge || remaining < MIN_PERIOD_TTL) return 0;
  return remaining;
}

function publicPeriodResponse(response, path, expiry, ttl, cached) {
  const result = new Response(response.body, response);
  if (cached) {
    const browserControl = result.headers.get(ORIGINAL_BROWSER_CACHE);
    if (browserControl === null) result.headers.delete("Cache-Control");
    else result.headers.set("Cache-Control", browserControl);
  }
  result.headers.delete(ORIGINAL_BROWSER_CACHE);
  result.headers.delete(CORE_CACHE_CONTROL);
  if (expiry !== null && ttl >= MIN_PERIOD_TTL) result.headers.set(PERIOD_EXPIRY, expiry);
  else result.headers.delete(PERIOD_EXPIRY);
  result.headers.set(EDGE_CACHE_CONTROL, path === "/signal/spot" && ttl >= MIN_PERIOD_TTL
    ? `max-age=${ttl}, must-revalidate` : "no-store");
  return result;
}

async function periodSignal(request, url, render, ctx, hasNoBody) {
  const cacheable = signalCacheAllowed(request);
  let cache, cacheKey;
  if (cacheable) {
    try {
      cache = caches.default;
      // Ignore legacy 300s entries on rollout; preserve origin, path and the
      // complete query string, including ordering and repeated parameters.
      const keyUrl = new URL(url);
      keyUrl.pathname = "/__elecz-cache/signal-period-v1" + url.pathname;
      cacheKey = new Request(keyUrl, { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached?.status === 200) {
        const expiry = cached.headers.get(PERIOD_EXPIRY);
        const ttl = remainingPeriodTtl(expiry, Date.now());
        if (ttl >= MIN_PERIOD_TTL && ttl <= MAX_PERIOD_TTL) {
          return publicPeriodResponse(cached, url.pathname, expiry, ttl, true);
        }
      }
    } catch {
      // The origin remains available if Worker cache storage is unavailable.
    }
  }

  const response = await fetch(new Request(render + url.pathname + url.search, {
    method: request.method,
    headers: request.headers,
    ...(!hasNoBody && request.body ? { body: request.body, duplex: "half" } : {}),
    cache: "no-store",
  }));
  const expiry = response.headers.get(PERIOD_EXPIRY);
  const ttl = cacheable ? originPeriodTtl(response, expiry, Date.now()) : 0;
  if (cache && cacheKey && ttl) {
    const toCache = new Response(response.clone().body, response);
    const browserControl = response.headers.get("Cache-Control");
    toCache.headers.delete(ORIGINAL_BROWSER_CACHE);
    if (browserControl !== null) toCache.headers.set(ORIGINAL_BROWSER_CACHE, browserControl);
    toCache.headers.delete(EDGE_CACHE_CONTROL);
    toCache.headers.delete(CORE_CACHE_CONTROL);
    toCache.headers.delete("CDN-Cache-Control");
    toCache.headers.set("Cache-Control", `public, max-age=${ttl}, must-revalidate`);
    // Cache API is best-effort; hard expiry is also checked after cache.match.
    ctx.waitUntil(cache.put(cacheKey, toCache).catch(() => {}));
  }
  return publicPeriodResponse(response, url.pathname, expiry,
    Math.min(ttl, remainingPeriodTtl(expiry, Date.now())), false);
}

// Only reviewed, published markets appear in either catalog or routes.
const DATA_MARKETS = Object.freeze([{code:"se",name:"Sweden",timezone:"Europe/Stockholm",areas:["SE1","SE2","SE3","SE4"]}]);
const SWEDISH_ZONE = "Europe/Stockholm";
const SWEDISH_DATE = new Intl.DateTimeFormat("sv-SE",{timeZone:SWEDISH_ZONE,day:"numeric",month:"short"});
const SWEDISH_CLOCK = new Intl.DateTimeFormat("sv-SE",{timeZone:SWEDISH_ZONE,hour:"2-digit",minute:"2-digit"});
const SWEDISH_DAY = new Intl.DateTimeFormat("sv-SE",{timeZone:SWEDISH_ZONE,dateStyle:"short"});
const SWEDISH_DECIMAL = new Intl.NumberFormat("sv-SE",{minimumFractionDigits:2,maximumFractionDigits:2});
const SWEDISH_INTEGER = new Intl.NumberFormat("sv-SE",{maximumFractionDigits:0});
const SWEDISH_SPOT_FOOTER = "Spotpriserna visas med 25 % moms och utan moms. Nätavgift och elhandlarens påslag ingår inte. Källa: ENTSO-E. Beräkningar: Elecz. Alla tider anges i svensk lokal tid (CET/CEST).";
const SERIES_DEADLINE = "X-Elecz-Series-Deadline";
// The HTML answer stays short; JSON keeps Core's full ranking unchanged.
const DATA_CHEAPEST_SHOWN = 12;
// Core says no-store for stale/unavailable. Hold that answer briefly at the
// edge so crawlers cannot turn a Core outage into a request storm. No prices
// are shown in these states, so a short hold cannot present an old price.
const DATA_NOT_OK_HOLD_MS = 60000;
function seriesDeadline(response, started) {
  const parts=(response.headers.get("Cache-Control")||"").toLowerCase().split(",").map(v=>v.trim());
  const ages=parts.filter(v=>/^max-age\s*=/.test(v)), ageText=response.headers.get("Age")??"0";
  if(response.status!==200||response.headers.has("Set-Cookie")||!parts.includes("public")||
     (response.headers.get("Vary") && response.headers.get("Vary").toLowerCase()!=="accept-encoding")||
     parts.some(v=>/^(no-store|no-cache|private)(=|$)/.test(v))||ages.length!==1||
     !/^max-age=\d+$/.test(ages[0])||!/^\d+$/.test(ageText))return 0;
  const max=Number(ages[0].slice(8)),age=Number(ageText);
  if(!Number.isSafeInteger(max)||!Number.isSafeInteger(age)||age>=max)return 0;
  let deadline=started+(max-age)*1000;
  const date=Date.parse(response.headers.get("Date")||"");
  if(Number.isFinite(date))deadline=Math.min(deadline,date+max*1000);
  return Number.isSafeInteger(deadline)?deadline:0;
}
async function seriesText(response) {
  const limit=1024*1024;
  if(Number(response.headers.get("Content-Length"))>limit)throw Error("Oversized series");
  const reader=response.body?.getReader();if(!reader)throw Error("Missing series");
  const chunks=[];let size=0;
  try {while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
    if(size>limit)throw Error("Oversized series");chunks.push(value);}}
  finally {await reader.cancel().catch(()=>{});}
  const all=new Uint8Array(size);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.byteLength;}
  return new TextDecoder("utf-8",{fatal:true}).decode(all);
}
function validSeries(data,zone) {
  const period=p=>p&&typeof p==="object"&&typeof p.start_utc==="string"&&typeof p.end_utc==="string"&&
    Number.isFinite(Date.parse(p.start_utc))&&Number.isFinite(Date.parse(p.end_utc))&&
    [5,15,30,60].includes(p.resolution_minutes)&&["string","number"].includes(typeof p.price)&&
    (p.price_ore_kwh==null||Number.isFinite(p.price_ore_kwh));
  return data?.zone===zone&&["ok","stale","unavailable"].includes(data.status)&&
    [data.today,data.tomorrow,data.cheapest_future_periods].every(rows=>Array.isArray(rows)&&rows.length<=600&&rows.every(period))&&
    (data.current_period==null||period(data.current_period))&&data.best_future_windows&&
    typeof data.best_future_windows==="object"&&Object.entries(data.best_future_windows).length<=4&&
    Object.entries(data.best_future_windows).every(([h,p])=>["1","2","3","4"].includes(h)&&(p==null||
      (typeof p.start_utc==="string"&&typeof p.end_utc==="string"&&["string","number"].includes(typeof p.avg_price))));
}
function seriesHeaders(deadline,json) {
  const ttl=Math.max(0,Math.floor((deadline-Date.now())/1000));
  return {"Content-Type":json?"application/json; charset=utf-8":"text/html; charset=utf-8",
    "Cache-Control":ttl?`public, max-age=${ttl}, must-revalidate`:"no-store",
    "Cloudflare-CDN-Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
}
async function dataSeries(zone,origin,render,ctx) {
  const key=new Request(origin+"/__elecz-cache/data-series-v1/"+zone);let cache;
  try {cache=caches.default;const hit=await cache.match(key),deadline=Number(hit?.headers.get(SERIES_DEADLINE));
    if(hit?.status===200&&Number.isSafeInteger(deadline)&&deadline>Date.now()){
      const text=await seriesText(hit),data=JSON.parse(text);
      if(validSeries(data,zone)&&deadline>Date.now())return {text,data,deadline:data.status==="ok"?deadline:0,status:data.reason==="core_unavailable"?503:200};
    }}catch{/* Core remains usable if edge storage fails. */}
  const started=Date.now();
  try {
    const response=await fetch(new Request(render+"/signal/series?zone="+zone,{headers:{Accept:"application/json"},
      cache:"no-store",redirect:"manual",signal:AbortSignal.timeout(10000)}));
    const text=await seriesText(response),data=JSON.parse(text);
    if(!validSeries(data,zone))throw Error("Invalid series");
    const deadline=data.status==="ok"?seriesDeadline(response,started):0;
    const edgeDeadline=data.status==="ok"?deadline:(response.status===200?Date.now()+DATA_NOT_OK_HOLD_MS:0),ttl=Math.floor((edgeDeadline-Date.now())/1000);
    if(cache&&ttl>0)ctx.waitUntil(cache.put(key,new Response(text,{headers:{"Content-Type":"application/json",
      "Cache-Control":`public, max-age=${ttl}, must-revalidate`,[SERIES_DEADLINE]:String(edgeDeadline)}})).catch(()=>{}));
    return {text,data,deadline,status:response.status};
  }catch{
    const data={zone,status:"unavailable",reason:"core_unavailable",source:null,timezone:"Europe/Stockholm",
      today:[],tomorrow:[],current_period:null,tomorrow_available:false,cheapest_future_periods:[],
      best_future_windows:{},last_successful_check_at:null};
    const text=JSON.stringify(data);
    // Core down or timing out: hold the no-price answer at the edge too.
    if(cache)ctx.waitUntil(cache.put(key,new Response(text,{headers:{"Content-Type":"application/json",
      "Cache-Control":`public, max-age=${DATA_NOT_OK_HOLD_MS/1000}, must-revalidate`,
      [SERIES_DEADLINE]:String(Date.now()+DATA_NOT_OK_HOLD_MS)}})).catch(()=>{}));
    return {text,data,deadline:0,status:503};
  }
}
function swedishTime(value,separator=" ") {
  const d=new Date(value);
  if(!value||!Number.isFinite(d.getTime()))return "Ej tillgänglig";
  const label=/^\d{4}-\d{2}-\d{2}$/.test(value)?SWEDISH_DATE.format(d):SWEDISH_DATE.format(d)+separator+SWEDISH_CLOCK.format(d);
  return `<time datetime="${escapeHtml(value)}">${escapeHtml(label)}</time>`;
}
function dataPeriod(p) {
  const start=new Date(p.start_utc),end=new Date(p.end_utc);
  if(!Number.isFinite(end.getTime()))return swedishTime(p.start_utc);
  const endLabel=SWEDISH_DAY.format(start)===SWEDISH_DAY.format(end)
    ?SWEDISH_CLOCK.format(end):SWEDISH_DATE.format(end)+" "+SWEDISH_CLOCK.format(end);
  return `${swedishTime(p.start_utc)}–<time datetime="${escapeHtml(p.end_utc)}">${escapeHtml(endLabel)}</time>`;
}
const SWEDISH_CITIES={
  SE1:["Luleå","Kiruna","Piteå"],
  SE2:["Sundsvall","Umeå","Östersund"],
  SE3:["Stockholm","Göteborg","Uppsala"],
  SE4:["Malmö","Helsingborg","Lund"],
};
const SWEDISH_AREA_NAMES={SE1:"elområde 1 i norra Sverige",SE2:"elområde 2 i norra Mellansverige",
  SE3:"elområde 3 i södra Mellansverige",SE4:"elområde 4 i södra Sverige, där hela Skåne ingår"};
const SWEDISH_CITY_LIST=new Intl.ListFormat("sv-SE");
// Svenska kraftnät's network areas overlaid with SCB RegSO 2025 municipal boundaries.
// The list excludes municipalities with significant overlap in more than one bidding area.
const SWEDISH_MUNICIPALITIES={
  SE1: [
    "Arvidsjaur","Boden","Gällivare","Haparanda","Jokkmokk","Kalix","Kiruna","Luleå",
    "Pajala","Piteå","Älvsbyn","Överkalix","Övertorneå",
  ],
  SE2: [
    "Berg","Bjurholm","Bräcke","Dorotea","Hudiksvall","Härnösand","Kramfors","Krokom",
    "Ljusdal","Nordanstig","Nordmaling","Ragunda","Sollefteå","Storuman","Strömsund","Sundsvall",
    "Söderhamn","Timrå","Vilhelmina","Vännäs","Ånge","Åre","Åsele","Örnsköldsvik",
    "Östersund",
  ],
  SE3: [
    "Ale","Alingsås","Aneby","Arboga","Arvika","Askersund","Avesta","Bengtsfors",
    "Bollebygd","Borlänge","Borås","Botkyrka","Boxholm","Dals-Ed","Danderyd","Degerfors",
    "Eda","Ekerö","Eksjö","Enköping","Eskilstuna","Essunga","Fagersta","Falköping",
    "Filipstad","Finspång","Flen","Forshaga","Färgelanda","Gagnef","Gnesta","Gotland",
    "Grums","Grästorp","Gullspång","Göteborg","Götene","Habo","Hagfors","Hallsberg",
    "Hallstahammar","Hammarö","Haninge","Heby","Hedemora","Herrljunga","Hjo","Hofors",
    "Huddinge","Håbo","Hällefors","Härryda","Järfälla","Jönköping","Karlsborg","Karlskoga",
    "Karlstad","Katrineholm","Kil","Kinda","Knivsta","Kristinehamn","Kumla","Kungsbacka",
    "Kungsör","Kungälv","Köping","Laxå","Lekeberg","Leksand","Lerum","Lidingö",
    "Lidköping","Lilla Edet","Lindesberg","Linköping","Ljusnarsberg","Ludvika","Lysekil","Malung-Sälen",
    "Mariestad","Mark","Mellerud","Mjölby","Motala","Mullsjö","Munkedal","Munkfors",
    "Mölndal","Nacka","Nora","Norberg","Norrköping","Norrtälje","Nykvarn","Nyköping",
    "Nynäshamn","Nässjö","Orust","Oxelösund","Partille","Sala","Salem","Sigtuna",
    "Skara","Skinnskatteberg","Skövde","Smedjebacken","Sollentuna","Solna","Sotenäs","Stenungsund",
    "Stockholm","Storfors","Strängnäs","Strömstad","Sundbyberg","Sunne","Surahammar","Säffle",
    "Säter","Söderköping","Södertälje","Tanum","Tibro","Tidaholm","Tierp","Tjörn",
    "Torsby","Tranemo","Tranås","Trollhättan","Trosa","Tyresö","Täby","Töreboda",
    "Uddevalla","Ulricehamn","Upplands-Bro","Upplands Väsby","Uppsala","Vadstena","Valdemarsvik","Vallentuna",
    "Vansbro","Vara","Vaxholm","Vimmerby","Vingåker","Vårgårda","Vänersborg","Värmdö",
    "Västervik","Västerås","Ydre","Åmål","Årjäng","Åtvidaberg","Älvkarleby","Öckerö",
    "Ödeshög","Örebro","Österåker","Östhammar",
  ],
  SE4: [
    "Alvesta","Bjuv","Borgholm","Bromölla","Burlöv","Båstad","Emmaboda","Eslöv",
    "Halmstad","Helsingborg","Hylte","Hässleholm","Höganäs","Högsby","Hörby","Höör",
    "Kalmar","Karlshamn","Karlskrona","Klippan","Kristianstad","Kävlinge","Laholm","Landskrona",
    "Lessebo","Ljungby","Lomma","Lund","Malmö","Markaryd","Mönsterås","Mörbylånga",
    "Nybro","Olofström","Osby","Perstorp","Ronneby","Simrishamn","Sjöbo","Skurup",
    "Staffanstorp","Svalöv","Svedala","Sölvesborg","Tingsryd","Tomelilla","Torsås","Trelleborg",
    "Uppvidinge","Vellinge","Ystad","Åstorp","Älmhult","Ängelholm","Örkelljunga","Östra Göinge",
  ],
};
const SWEDISH_VAT_FACTOR=1.25;

function dataPrice(p,window=false) {
  const ore=p[window?"avg_price_ore_kwh":"price_ore_kwh"],eur=Number(p[window?"avg_price":"price"]);
  const prices=[[ore,"öre/kWh"],[eur,p.unit||"EUR/MWh"]].filter(([price])=>Number.isFinite(price));
  const formatted=factor=>prices.map(([price,unit])=>`${SWEDISH_DECIMAL.format(price*factor)} ${escapeHtml(unit)}`).join(" · ");
  if(!prices.length)return "Pris saknas";
  return `${formatted(SWEDISH_VAT_FACTOR)} med moms <small>${formatted(1)} utan moms${ore==null?" · Växelkurs saknas":""}</small>`;
}

function currentSwedishPeriod(data,now) {
  const current=data?.current_period;
  return data?.status==="ok"&&current&&Date.parse(current.start_utc)<=now&&Date.parse(current.end_utc)>now?current:null;
}

function monthlyContractCost(offer) {
  return `${SWEDISH_INTEGER.format(offer.annual_cost_estimate/12)} kr/mån`;
}

function swedishSpotPrice(current) {
  return Number.isFinite(current?.price_ore_kwh)
    ?`${SWEDISH_DECIMAL.format(current.price_ore_kwh*SWEDISH_VAT_FACTOR)} öre/kWh med moms`
    :null;
}

function cheapestSwedishYear(comparison) {
  return comparison?.top_fixed_offers.find(o=>o.contract_duration_months===12);
}

function swedishMunicipalitySection(zone) {
  const border=zone==="SE2"?" Umeå tätort ligger i SE2. Kommunen berör även SE1.":"";
  return `<section><h2>Kommuner i elområde ${zone}</h2><p>${escapeHtml(SWEDISH_CITY_LIST.format(SWEDISH_MUNICIPALITIES[zone]))}.</p>
    <p>Listan bygger på <a href="https://www.svk.se/aktorsportalen/balansansvarig-part/balansavrakning/">Svenska kraftnäts nätområden</a>
    och <a href="https://www.scb.se/vara-tjanster/oppna-data/oppna-geodata/regso/">SCB:s kommungränser via RegSO</a>.
    Kommuner som berör flera elområden eller har osäker täckning i kartan har utelämnats.${border}
    Kontrollera din adress på <a href="https://www.natomraden.se/">Nätområden.se</a>.</p></section>`;
}

function swedishCityFaq(zone,data,comparison,now) {
  const [spotCity,contractCity]=SWEDISH_CITIES[zone];
  const price=swedishSpotPrice(currentSwedishPeriod(data,now));
  const offer=cheapestSwedishYear(comparison);
  const items=[
    [`Vad är elpriset i ${spotCity} just nu?`,price
      ?`Spotpriset i ${spotCity} (${zone}) är ${price}. Nätavgift och elhandlarens påslag ingår inte.`
      :`Aktuellt spotpris i ${spotCity} (${zone}) är inte tillgängligt.`],
    [`Vilket ettårigt fastprisavtal är billigast i ${contractCity}?`,offer
      ?`I jämförelsen för ${zone} vid 6 000 kWh per år är ${offer.product_name} från ${offer.provider} billigast bland ettåriga fastprisavtal, med en uppskattad kostnad på ${monthlyContractCost(offer)}. Nätavgift ingår inte.`
      :`Inget aktuellt ettårigt fastprisavtal visas för ${zone} vid 6 000 kWh per år.`],
  ];
  return {
    html:`<section><h2>Vanliga frågor om el i ${zone}</h2>${items.map(([question,answer])=>
      `<h3>${escapeHtml(question)}</h3><p>${escapeHtml(answer)}</p>`).join("")}</section>`,
    schema:{"@context":"https://schema.org","@type":"FAQPage",mainEntity:items.map(([name,text])=>
      ({"@type":"Question",name,acceptedAnswer:{"@type":"Answer",text}}))},
  };
}

function swedishAnswer(zone,data,comparison,now) {
  const current=currentSwedishPeriod(data,now);
  const localDay=SWEDISH_DAY.format(now);
  const cheapest=data?.status==="ok"?data.today.reduce((best,p)=>{
    if(SWEDISH_DAY.format(new Date(p.start_utc))!==localDay)return best;
    return !best||Number(p.price)<Number(best.price)?p:best;
  },null):null;
  const tomorrow=data?.status==="ok"&&data.tomorrow_available?data.tomorrow:[];
  let avg=null;
  if(tomorrow.length&&tomorrow.every(p=>Number.isFinite(p.price_ore_kwh))){
    const minutes=tomorrow.reduce((total,p)=>total+p.resolution_minutes,0);
    avg=tomorrow.reduce((total,p)=>total+p.price_ore_kwh*p.resolution_minutes,0)/minutes;
  }
  const offer=cheapestSwedishYear(comparison);
  const currentPrice=swedishSpotPrice(current)??"inte tillgängligt";
  const cheapestTime=cheapest
    ?`${SWEDISH_CLOCK.format(new Date(cheapest.start_utc))}–${SWEDISH_CLOCK.format(new Date(cheapest.end_utc))}`
    :"inte tillgänglig";
  const average=avg==null?"inte tillgängligt":`${SWEDISH_DECIMAL.format(avg*SWEDISH_VAT_FACTOR)} öre/kWh med moms`;
  return `I ${SWEDISH_CITY_LIST.format(SWEDISH_CITIES[zone])} (${zone}) är spotpriset just nu ${currentPrice}; billigaste tiden i dag är ${cheapestTime}, morgondagens snittpris är ${average} och billigaste ettåriga fastprisavtalet ${offer?"kostar "+monthlyContractCost(offer):"är inte tillgängligt"}. Avtalsjämförelsen gäller 6 000 kWh per år. Nätavgift ingår inte.`;
}

function updatedSwedishHtml(value) {
  return value?`<p>Uppdaterad ${swedishTime(value," kl ")}</p>`:"";
}
function dataDataset(area,market=DATA_MARKETS.find(m=>m.areas.includes(area))) {
  const url=`https://elecz.com/data/${market.code}/${area.toLowerCase()}`;
  return {"@type":"Dataset","@id":url+"/#dataset",name:`Elpris ${area} idag – electricity prices and cheapest periods`,
    description:`Native day-ahead periods and Core-calculated future windows for ${area}.`,url:url+"/",
    spatialCoverage:{"@type":"Place",name:`${market.name} ${area}`},creator:{"@type":"Organization",name:"Elecz",url:"https://elecz.com/"},
    isBasedOn:"https://transparency.entsoe.eu/",license:"https://elecz.com/terms/",distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:url+".json"}};
}
function dataCatalog(markets=DATA_MARKETS){return {"@context":"https://schema.org","@type":"DataCatalog",name:"Elecz electricity price data",
  url:"https://elecz.com/data/",dataset:markets.flatMap(m=>m.areas.flatMap(z=>m.code==="se"?[dataDataset(z,m),contractDataset(z)]:[dataDataset(z,m)]))};}
const SWEDISH_CONSUMER_PROFILE_KWH = 6000;
const SWEDISH_CONSUMER_PATH = "/sv/elavtal/";
const SWEDISH_CONSUMER_SLOT = "<!-- SWEDISH_CONTRACT_OFFERS -->";
const SWEDISH_CONSUMER_SUMMARY_SLOT = "<!-- SWEDISH_CONTRACT_SUMMARY -->";
const SWEDISH_CONSUMER_TITLE = "Billigaste elavtalen | Elecz";
const SWEDISH_MONTH = new Intl.DateTimeFormat("sv-SE",{month:"long",year:"numeric",timeZone:"Europe/Stockholm"});
const SWEDISH_LONG_DATE = new Intl.DateTimeFormat("sv-SE",{day:"numeric",month:"long",year:"numeric",timeZone:"Europe/Stockholm"});
const SWEDISH_COMPARISON_FOOTER =
  '<a href="/sv/elavtal/">Jämför elavtal</a><a href="/sv/integritet/">Integritetspolicy</a>' +
  '<a href="/sv/villkor/">Användarvillkor</a><a href="/sv/jamforelseprinciper/">Så jämför vi</a><a href="/sv/kontakt/">Kontakt</a>';

// Keep Core's price order and show each supplier once, by its cheapest offer.
// Every original offer stays on the area pages.
function swedishConsumerGroups({comparison, order_links}) {
  const pick = (key, matches) => {
    const seen = new Set();
    return comparison[key].map((offer, index) => [offer, order_links[key][index]]).filter(([offer]) => {
      const provider = offer.provider.trim().toLowerCase();
      if (!matches(offer) || seen.has(provider)) return false;
      seen.add(provider);
      return true;
    }).slice(0, 3);
  };
  return [
    ["Fast pris 1 år", pick("top_fixed_offers", offer => offer.contract_duration_months === 12), ""],
    ["Fast pris 3 år", pick("top_fixed_offers", offer => offer.contract_duration_months === 36), ""],
    ["Månadspris", pick("monthly_offers", () => true),
      '<p class="checked">Beräknat på aktuellt jämförpris – ingen prognos för årets elkostnad.</p>'],
  ];
}

function swedishConsumerSummary(zones, profiles, now) {
  const rows = zones.map((zone, index) => [zone, profiles[index]]).filter(([, profile]) => profile.status === "ok");
  const checks = rows.map(([, profile]) => Date.parse(profile.last_successful_check_at)).filter(Number.isFinite);
  // The oldest check is the one the whole table can truthfully claim.
  const checked = rows.length && checks.length === rows.length ? new Date(Math.min(...checks)) : null;
  const page = {"@context": "https://schema.org", "@type": "WebPage", "@id": "https://elecz.com/sv/elavtal/#webpage",
    url: "https://elecz.com/sv/elavtal/", name: `Jämför elavtal – Billigaste elavtalen ${SWEDISH_MONTH.format(now)}`, inLanguage: "sv",
    ...(checked ? {dateModified: checked.toISOString()} : {}),
    publisher: {"@type": "Organization", name: "Elecz", url: "https://elecz.com/"},
    isBasedOn: "https://elpriskollen.se/", significantLink: zones.map(zone => `https://elecz.com/data/se/${zone.toLowerCase()}/contracts/`)};
  const schema = `<script type="application/ld+json">${JSON.stringify(page).replace(/</g, "\\u003c")}</script>`;
  if (!rows.length) return schema;
  const labels = ["Fast pris 1 år", "Fast pris 3 år", "Månadspris"];
  const cell = ([label, offers]) => `<td data-label="${label}">${offers.length
    ? `${escapeHtml(offers[0][0].provider)}<br><strong>${monthlyContractCost(offers[0][0])}</strong>` : "–"}</td>`;
  return `<section class="information" id="billigast"><h2>Billigaste elavtalen i vår jämförelse</h2>
    <p>${checked ? `Priser kontrollerade <time datetime="${checked.toISOString()}">${SWEDISH_LONG_DATE.format(checked)}</time>. ` : ""}Uppskattad kostnad vid 6&nbsp;000 kWh per år, utan nätavgift. Månadspris bygger på aktuellt jämförpris och är ingen prognos.</p>
    <table class="cheapest"><thead><tr><th scope="col">Elområde</th>${labels.map(label => `<th scope="col">${label}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([zone, profile]) => `<tr><th scope="row"><a href="#${zone.toLowerCase()}">${zone} ${SWEDISH_CITIES[zone][0]}</a></th>${swedishConsumerGroups(profile).map(cell).join("")}</tr>`).join("")}</tbody></table></section>${schema}`;
}

function swedishConsumerArea(zone, profile) {
  const id = zone.toLowerCase();
  const city = SWEDISH_CITIES[zone][0];
  const check = `<p class="checked">Senaste kontroll hos källan: ${swedishTime(profile.last_successful_check_at)}</p>`;
  let offers;
  if (profile.status === "ok") {
    const groups = swedishConsumerGroups(profile);
    offers = `<div class="groups">${groups.map(([label, rows, note]) => `<div><h3>${label}</h3>${rows.length
      ? `<ol class="offers">${rows.map(([offer, link]) => `<li>${contractOfferHtml(offer, link)}</li>`).join("")}</ol>${note}`
      : "<p>Inget aktuellt erbjudande.</p>"}</div>`).join("")}</div>`;
  } else {
    const message = profile.status === "stale" ? "Uppgifterna är inaktuella." : "Jämförelsen är inte tillgänglig just nu.";
    offers = `<p class="notice">${message} Inga aktuella erbjudanden visas.</p>`;
  }
  const levels = CONTRACT_PROFILES.map(level =>
    `<a href="/data/se/${id}/contracts/#kwh-${level}">${level.toLocaleString("sv-SE")} kWh/år</a>`).join("");
  return `<section class="area" id="${id}"><h2>${zone} · ${city}</h2>${check}
    <nav class="levels" aria-label="Jämför elavtal i ${zone} efter årsförbrukning"><span>Din årsförbrukning:</span>${levels}</nav>${offers}
    <p><a href="/data/se/${id}/contracts/">Se alla avtal i jämförelsen för ${zone}</a></p></section>`;
}

const SWEDISH_HOME_SLOT = "<!-- SWEDISH_PRICES -->";
const SWEDISH_HOME_NOW_SLOT = "<!-- SWEDISH_PRICES_NOW -->";
const SWEDISH_HOME_WAIT_MS = 3000;
// Weighted by period length, like tomorrow's average on the area pages.
function swedishDaySummary(data, now) {
  const day = SWEDISH_DAY.format(now);
  const rows = data?.status === "ok" ? data.today.filter(p => SWEDISH_DAY.format(new Date(p.start_utc)) === day) : [];
  if (!rows.length || !rows.every(p => Number.isFinite(p.price_ore_kwh))) return null;
  const minutes = rows.reduce((total, p) => total + p.resolution_minutes, 0);
  return {average: rows.reduce((total, p) => total + p.price_ore_kwh * p.resolution_minutes, 0) / minutes,
    lowest: rows.reduce((best, p) => p.price_ore_kwh < best.price_ore_kwh ? p : best)};
}

function swedishHomePrices(zones, series, now) {
  const price = ore => `${SWEDISH_DECIMAL.format(ore * SWEDISH_VAT_FACTOR)} öre/kWh`;
  const areas = zones.map((zone, index) => {
    const current = currentSwedishPeriod(series[index], now);
    return {zone, id: zone.toLowerCase(), current: Number.isFinite(current?.price_ore_kwh) ? current : null,
      day: swedishDaySummary(series[index], now)};
  });
  const priced = areas.filter(area => area.current);
  const answer = priced.length
    ? `<p class="plain">Elpriset just nu (${dataPeriod(priced[0].current)}) är ${SWEDISH_CITY_LIST.format(priced.map(area =>
      `${price(area.current.price_ore_kwh)} i ${area.zone}`))}, inklusive moms.</p>`
    : '<p class="plain">Aktuella priser är inte tillgängliga just nu.</p>';
  return `${answer}<div class="zone-grid">${areas.map(({zone, id, current, day}) => `
    <div class="zone-card area-links"><h3><span class="zone-code">${zone}</span> ${SWEDISH_CITIES[zone][0]}</h3>
      ${current ? `<p class="zone-price">${price(current.price_ore_kwh)}</p>` : '<p class="zone-price">Pris saknas</p>'}
      ${day ? `<p class="zone-day">Snitt idag: ${price(day.average)}<br>Lägst idag: ${price(day.lowest.price_ore_kwh)}, kl ${SWEDISH_CLOCK.format(new Date(day.lowest.start_utc))}</p>` : ""}
      <a href="/data/se/${id}/">Elpris idag och imorgon i ${zone}</a><a href="/data/se/${id}/contracts/">Jämför elavtal i ${zone}</a></div>`).join("")}</div>`;
}

// The four current prices sit directly under the heading, visible without scrolling.
function swedishHomeNow(zones, series, now) {
  return `<ul class="now">${zones.map((zone, index) => {
    const ore = currentSwedishPeriod(series[index], now)?.price_ore_kwh;
    return `<li><a href="/data/se/${zone.toLowerCase()}/"><span>${zone} ${SWEDISH_CITIES[zone][0]}</span><strong>${
      Number.isFinite(ore) ? `${SWEDISH_DECIMAL.format(ore * SWEDISH_VAT_FACTOR)} öre/kWh` : "Pris saknas"}</strong></a></li>`;
  }).join("")}</ul>`;
}

async function swedishHome(url, env, render, ctx) {
  const asset = await env.ASSETS.fetch(new Request(url.origin + "/sv/"));
  if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) return asset;
  const template = await asset.text();
  const zones = DATA_MARKETS.find(market => market.code === "se").areas;
  // A slow price source must not hold up the page; the fetch still fills the cache.
  let timer;
  const late = new Promise(resolve => { timer = setTimeout(resolve, SWEDISH_HOME_WAIT_MS, null); });
  const snapshots = await Promise.all(zones.map(zone => {
    const pending = dataSeries(zone, url.origin, render, ctx);
    ctx.waitUntil(pending);
    return Promise.race([pending, late]);
  }));
  clearTimeout(timer);
  const now = Date.now();
  const series = snapshots.map(snapshot => snapshot?.data ?? null);
  const periods = series.map(data => currentSwedishPeriod(data, now));
  const deadline = periods.every(Boolean)
    ? Math.min(...snapshots.map(snapshot => snapshot.deadline), ...periods.map(period => Date.parse(period.end_utc))) : 0;
  const html = template.replace(SWEDISH_HOME_NOW_SLOT, () => swedishHomeNow(zones, series, now))
    .replace(SWEDISH_HOME_SLOT, () => swedishHomePrices(zones, series, now));
  return new Response(html, {headers: seriesHeaders(deadline, false)});
}

// Dutch and Belgian home pages: live prices are written into the HTML so search engines and AI services can read them.
const PRICE_NOW_SLOT = "<!-- PRICE_NOW -->";
const PRICE_HOURS_SLOT = "<!-- PRICE_HOURS -->";
const HOUR_MS = 3600000;
// Tax per kWh in cents excluding VAT for households. A year without a known rate shows no estimate.
const NL_PRICES = {zone: "NL", timeZone: "Europe/Amsterdam", vat: 1.21, tax: {2026: 9.161, 2027: 8.802}};
const BE_PRICES = {zone: "BE", timeZone: "Europe/Brussels", vat: 1.06, tax: {2026: 4.22, 2027: 3.92, 2028: 3.62, 2029: 3.42}};
const DUTCH_WORDS = {
  missing: "De actuele stroomprijs is nu even niet beschikbaar. Probeer het later opnieuw.", noHours: "De uurprijzen zijn nu even niet beschikbaar.",
  short: "Kort antwoord:", unit: () => "cent",
  now: (live, period, price) => `stroom kost ${live ? `nu (${period})` : `van ${period}`} <strong>${price} per kWh</strong> op de beurs`,
  best: (day, period, price) => ` Het goedkoopste uur is ${day} van ${period}: ${price} op de beurs.`,
  label: (live, period) => `Beursprijs ${live ? "nu" : period}`, bare: "per kWh, zonder belasting en btw",
  stamp: "Prijs van", caption: "Stroomprijs per uur in cent per kWh", hour: "Uur", exchange: "Beursprijs"};
const PRICE_HOMES = {
  "/nl/": {...NL_PRICES, locale: "nl-NL", words: {...DUTCH_WORDS,
    total: price => `. Met energiebelasting en btw is dat ongeveer <strong>${price}</strong>, zonder de opslag van je leverancier`,
    totalLabel: "Met belasting en btw", totalNote: "per kWh, zonder opslag van de leverancier", star: "Schatting zonder de opslag van je leverancier."}},
  "/be/nl/": {...BE_PRICES, locale: "nl-BE", words: {...DUTCH_WORDS,
    total: price => `. Met accijns en btw is dat ongeveer <strong>${price}</strong>, zonder nettarieven en de opslag van je leverancier`,
    bare: "per kWh, zonder accijns en btw", totalLabel: "Met accijns en btw", totalNote: "per kWh, zonder nettarieven en opslag van de leverancier",
    star: "Schatting zonder nettarieven, kleinere heffingen en de opslag van je leverancier."}},
  "/be/fr/": {...BE_PRICES, locale: "fr-BE", words: {
    missing: "Le prix actuel de l’électricité est momentanément indisponible. Réessayez plus tard.", noHours: "Les prix par heure sont momentanément indisponibles.",
    short: "En bref :", unit: shown => Math.abs(shown) < 2 ? "centime" : "centimes",
    now: (live, period, price) => `l’électricité coûte ${live ? `maintenant (${period})` : `de ${period}`} <strong>${price} par kWh</strong> à la bourse`,
    total: price => `. Avec l’accise et la TVA, cela fait environ <strong>${price}</strong>, hors réseau et marge du fournisseur`,
    best: (day, period, price) => ` L’heure la moins chère est ${day}, ${period} : ${price} à la bourse.`,
    label: (live, period) => `Prix de bourse ${live ? "maintenant" : period}`, bare: "par kWh, hors accise et TVA",
    totalLabel: "Avec accise et TVA", totalNote: "par kWh, hors réseau et marge du fournisseur",
    stamp: "Prix du", caption: "Prix de l’électricité par heure, en centimes par kWh", hour: "Heure", exchange: "Prix de bourse",
    star: "Estimation hors réseau, petites contributions et marge du fournisseur."}},
};

function priceTools({locale, timeZone, vat, tax, words}) {
  const clock = new Intl.DateTimeFormat(locale, {hour: "2-digit", minute: "2-digit", timeZone});
  const day = new Intl.DateTimeFormat(locale, {weekday: "long", day: "numeric", month: "long", timeZone});
  const year = new Intl.DateTimeFormat("en", {year: "numeric", timeZone});
  const number = new Intl.NumberFormat(locale, {minimumFractionDigits: 1, maximumFractionDigits: 1, signDisplay: "negative"});
  return {day: at => day.format(at), number: value => number.format(value), cents: value => `${number.format(value)} ${words.unit(Math.round(value * 10) / 10)}`,
    period: at => `${clock.format(at)}–${clock.format(at + HOUR_MS)}`,
    total: row => tax[year.format(row.at)] === undefined ? null : (row.price + tax[year.format(row.at)]) * vat};
}

// Accept only euro prices with a known unit; the current hour may come from the spot signal.
function homeHours(data, zone, now) {
  const {hours, spot} = data ?? {};
  const rows = hours?.available === true && hours.zone === zone && hours.currency === "EUR" && hours.timezone === "UTC" && Array.isArray(hours.cheapest_hours)
    ? hours.cheapest_hours.filter(h => h.unit === "c/kWh" && Number.isFinite(h.price)).map(h => ({at: Date.parse(h.hour + "Z"), price: h.price})) : [];
  const current = Math.floor(now / HOUR_MS) * HOUR_MS;
  if (!rows.some(row => row.at === current) && spot?.zone === zone && spot.currency === "EUR" && spot.unit === "c/kWh" && spot.stale === false &&
      Number.isFinite(spot.price) && Math.floor(Date.parse(spot.timestamp) / HOUR_MS) * HOUR_MS === current) rows.push({at: current, price: spot.price});
  return rows.filter(row => row.at >= current && row.at < current + 24 * HOUR_MS).sort((a, b) => a.at - b.at);
}

function homeNow(rows, now, {words}, tools) {
  // Right after the hour changes the current price can be missing; then name the next hour instead.
  const row = rows[0], live = row?.at <= now;
  if (!row || row.at > now + HOUR_MS) return `<div class="answer"><p>${words.missing}</p></div>`;
  const {cents, day, period} = tools, total = tools.total(row), best = rows.reduce((low, r) => r.price < low.price ? r : low);
  return `<div class="answer"><p><strong>${words.short}</strong> ${words.now(live, period(row.at), cents(row.price))}${total === null ? "" : words.total(cents(total))}.${
    rows.length > 1 ? words.best(day(best.at), period(best.at), cents(best.price)) : ""}</p></div>
<div class="now"><div class="price-box"><p class="price-label">${words.label(live, period(row.at))}</p><p class="big">${cents(row.price)}</p><p class="price-note">${words.bare}</p></div>${
    total === null ? "" : `<div class="price-box"><p class="price-label">${words.totalLabel}</p><p class="big">± ${cents(total)}</p><p class="price-note">${words.totalNote}</p></div>`}</div>
<p class="updated">${words.stamp} <time datetime="${new Date(row.at).toISOString()}">${day(row.at)}, ${period(row.at)}</time></p>`;
}

function homeTable(rows, {words}, {day, number, period, total}) {
  if (rows.length < 2) return `<p class="notice">${words.noHours}</p>`;
  const cheap = new Set([...rows].sort((a, b) => a.price - b.price).slice(0, 5));
  let shown = "";
  return `<div class="table-wrap"><table class="price-hours"><caption>${words.caption}</caption>
<thead><tr><th scope="col">${words.hour}</th><th scope="col">${words.exchange}</th><th scope="col">${words.totalLabel}*</th></tr></thead><tbody>${rows.map(row => {
    const label = day(row.at), all = total(row);
    const head = label === shown ? "" : `<tr class="day"><th colspan="3" scope="colgroup">${label}</th></tr>`;
    shown = label;
    return `${head}<tr${cheap.has(row) ? ' class="cheap"' : ""}><th scope="row">${period(row.at)}</th><td>${number(row.price)}</td><td>${all === null ? "–" : number(all)}</td></tr>`;
  }).join("")}</tbody></table></div><p class="src">* ${words.star}</p>`;
}

async function homePrices(zone, origin, render, ctx) {
  const cache = caches.default, key = `${origin}/__elecz-cache/price-home-v1/${zone}`;
  const saved = await cache.match(key).then(hit => hit?.json()).catch(() => null);
  if (saved && Date.now() - saved.at < 300000) return saved;
  const get = path => fetch(new Request(render + path, {headers: {Accept: "application/json"}, signal: AbortSignal.timeout(3000)}))
    .then(response => response.ok ? response.json() : null).catch(() => null);
  const [hours, spot] = await Promise.all([get(`/signal/cheapest-hours?zone=${zone}&hours=24&window=24`), get(`/signal/spot?zone=${zone}`)]);
  // Published day-ahead prices do not change, so an older answer still serves its remaining hours.
  if (hours?.available !== true) return saved && {...saved, spot};
  // The source lists future hours only; keep the hour in progress from the previous answer.
  const known = new Set(hours.cheapest_hours.map(h => h.hour)), from = Math.floor(Date.now() / HOUR_MS) * HOUR_MS;
  const kept = (saved?.hours?.cheapest_hours ?? []).filter(h => !known.has(h.hour) && Date.parse(h.hour + "Z") >= from);
  const data = {at: Date.now(), hours: {...hours, cheapest_hours: [...hours.cheapest_hours, ...kept]}, spot};
  ctx.waitUntil(cache.put(key, new Response(JSON.stringify(data), {headers: {"Cache-Control": "public, max-age=86400"}})).catch(() => {}));
  return data;
}

async function priceHome(path, url, env, render, ctx) {
  const asset = await env.ASSETS.fetch(new Request(url.origin + path));
  if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) return asset;
  const template = await asset.text(), home = PRICE_HOMES[path], tools = priceTools(home);
  const data = await homePrices(home.zone, url.origin, render, ctx).catch(() => null);
  const now = Date.now(), rows = homeHours(data, home.zone, now);
  const seconds = rows.length > 1 ? Math.max(1, Math.min(300, Math.floor((HOUR_MS - now % HOUR_MS) / 1000))) : 30;
  const html = template.replace(PRICE_NOW_SLOT, () => homeNow(rows, now, home, tools)).replace(PRICE_HOURS_SLOT, () => homeTable(rows, home, tools));
  return new Response(html, {headers: {"Content-Type": "text/html; charset=utf-8", "Cache-Control": `public, max-age=${seconds}`, "X-Content-Type-Options": "nosniff"}});
}

async function swedishConsumerContracts(request, url, env, render, ctx) {
  const asset = await env.ASSETS.fetch(new Request(url.origin + SWEDISH_CONSUMER_PATH));
  if (!asset.ok || !asset.headers.get("Content-Type")?.includes("text/html")) return asset;
  if (request.method === "HEAD") return new Response(null, {headers: seriesHeaders(0, false)});
  const template = await asset.text();
  if (!template.includes(SWEDISH_CONSUMER_SLOT)) {
    return new Response("Jämförelsesidan är inte tillgänglig just nu.", {status: 503, headers: {"Cache-Control": "no-store"}});
  }
  const zones = DATA_MARKETS.find(market => market.code === "se").areas;
  const entries = await Promise.all(zones.map(zone => contractProfile(zone, SWEDISH_CONSUMER_PROFILE_KWH, url.origin, render, ctx)));
  const now = Date.now();
  const profiles = entries.map(entry => contractPublic(entry, now));
  const content = zones.map((zone, index) => swedishConsumerArea(zone, profiles[index])).join("");
  const html = template.replaceAll(SWEDISH_CONSUMER_TITLE, `Billigaste elavtalen ${SWEDISH_MONTH.format(now)} | Elecz`)
    .replace(SWEDISH_CONSUMER_SUMMARY_SLOT, () => swedishConsumerSummary(zones, profiles, now));
  const deadline = profiles.every(profile => profile.status === "ok") ? Math.min(...entries.map(entry => entry.deadline)) : 0;
  return new Response(html.replace(SWEDISH_CONSUMER_SLOT, () => content), {headers: seriesHeaders(deadline, false)});
}

function dataShell(title,description,canonical,content,structured,footer="Spot prices exclude VAT, network charges and supplier margin. Source: ENTSO-E; calculations: Elecz.",lang="en",faq=null,swedishComparison=false) {
  const jsonLd=value=>`<script type="application/ld+json">${JSON.stringify(value).replace(/</g,"\\u003c")}</script>`;
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}"><link rel="canonical" href="https://elecz.com${canonical}"><style>body{font:16px/1.5 system-ui,sans-serif;max-width:70rem;margin:auto;padding:1rem;color:#14251e;background:#fbfdfb}a{color:#145a3b}h1{font-size:1.6rem}h2{font-size:1.2rem}small{display:block;color:#43584d}table{border-collapse:collapse;width:100%}td,th{text-align:left;padding:.4rem;border-bottom:1px solid #dce5df}nav{display:flex;gap:1rem;flex-wrap:wrap}.notice{padding:1rem;background:#fff0ce}.summary{border-left:4px solid #20754d;padding-left:1rem}li{margin:.5rem 0}.scroll{overflow:auto}.order{display:inline-block;margin:.5rem 0;padding:.55rem 1rem;border-radius:.4rem;background:#145a3b;color:#fff;font-weight:600;text-decoration:none}.vh{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}</style></head><body><main>${content}</main><footer><p>${escapeHtml(footer)}</p><nav><a href="/data/">${lang==="sv"?"Elprisdata":"Data"}</a><a href="/sv/">Elecz på svenska</a><a href="/cheapest-hours/">${lang==="sv"?"Billigaste timmarna":"Cheapest hours"}</a><a href="/electricity-price-mcp/">MCP</a>${swedishComparison?SWEDISH_COMPARISON_FOOTER:""}</nav></footer>${jsonLd(structured)}${faq?jsonLd(faq):""}</body></html>`;
}
function dataAreaHtml(data,area,now,contracts=null) {
  const market=DATA_MARKETS.find(m=>m.areas.includes(area));
  const active=data.status==="ok";
  const current=currentSwedishPeriod(data,now);
  const future=active?data.cheapest_future_periods.filter(p=>Date.parse(p.start_utc)>now):[];
  const windows=active?Object.entries(data.best_future_windows).filter(([,p])=>p&&Date.parse(p.start_utc)>now):[];
  const title=`Elpris idag och imorgon i ${area} – ${area==="SE4"?"Skåne, ":""}${SWEDISH_CITY_LIST.format(SWEDISH_CITIES[area])}`;
  const answer=swedishAnswer(area,data,contracts,now);
  const updated=data.content_changed_at||data.last_successful_check_at;
  let html=`<h1>${title}</h1><p>${escapeHtml(answer)}</p><p>${area} är ${SWEDISH_AREA_NAMES[area]}.</p>${updatedSwedishHtml(updated)}<section class="summary" aria-label="Aktuellt spotpris och senaste kontroll">`;
  if(!active)html+=`<p class="notice"><strong>${data.status==="stale"?"Prisuppgifterna är inaktuella":"Prisuppgifter saknas"}.</strong> Aktuella priser och kommande perioder visas inte.</p>`;
  else html+=`<h2>Vad kostar elen i ${area} just nu?</h2>${current?`<p><strong>${dataPrice(current)}</strong></p><p>${dataPeriod(current)} · ${escapeHtml(current.resolution_minutes)} min</p>`:'<p>Pris saknas för den aktuella perioden.</p>'}`;
  html+=`<p>Senaste kontroll: ${swedishTime(data.last_successful_check_at)}<br>Källa: ${escapeHtml(data.source??"Ej tillgänglig")}. Beräkningar: Elecz</p></section>`;
  html+=`<p><a class="order" href="/data/se/${area.toLowerCase()}/contracts/">Jämför elavtal i ${area}</a></p>`;
  html+=`<section><h2>När är elen billigast under flera timmar i följd?</h2>${windows.length?'<ul>'+windows.map(([h,p])=>`<li><strong>${escapeHtml(h)} tim</strong> — ${dataPrice(p,true)}<br>${dataPeriod(p)}</li>`).join('')+'</ul>':'<p>Inga kommande sammanhängande perioder tillgängliga.</p>'}</section>`;
  const shown=future.slice(0,DATA_CHEAPEST_SHOWN);
  html+=`<section><h2>Vilka kommande prisperioder är billigast?</h2>${shown.length?'<ol>'+shown.map(p=>`<li>${dataPeriod(p)} · ${escapeHtml(p.resolution_minutes)} min — ${dataPrice(p)}</li>`).join('')+'</ol>'+(future.length>shown.length?`<p>${shown.length} av ${future.length} billigaste kommande prisperioder visas. Hela listan: <a href="/data/${market.code}/${area.toLowerCase()}.json">JSON</a>.</p>`:''):'<p>Inga kommande prisperioder tillgängliga.</p>'}</section>`;
  if(contracts)html+=areaContractSummary(area,contracts);
  if(active)for(const [label,rows]of[[`Vad kostar elen i ${area} i dag?`,data.today],[`Elpris imorgon i ${area}`,data.tomorrow]])html+=`<section><h2>${label}</h2>${rows.length?'<div class="scroll"><table><thead><tr><th>Leveransperiod (Stockholmstid)</th><th>Längd</th><th>Pris</th></tr></thead><tbody>'+rows.map(p=>`<tr><td>${dataPeriod(p)}</td><td>${escapeHtml(p.resolution_minutes)} min</td><td>${dataPrice(p)}</td></tr>`).join('')+'</tbody></table></div>':'<p>Priserna har ännu inte publicerats eller är inte tillgängliga.</p>'}</section>`;
  html+=`<p>Växelkurs: ${data.fx_rate==null?"Ej tillgänglig":escapeHtml(String(data.fx_rate).replace(".",","))}. Hämtad: ${swedishTime(data.fx_fetched_at)}. Kursdatum: ${swedishTime(data.fx_date)}. Källa: ${escapeHtml(data.fx_source??"Ej tillgänglig")}.</p>`;
  html+=`<nav>${market.areas.map(z=>`<a href="/data/${market.code}/${z.toLowerCase()}/">${z}</a>`).join('')}<a href="/data/${market.code}/${area.toLowerCase()}.json">JSON</a><a href="/signal/series?zone=${area}">REST API</a><a href="/data/se/${area.toLowerCase()}/contracts/">Jämför elavtal</a></nav>`;
  const dataset={"@context":"https://schema.org",...dataDataset(area),...(updated?{dateModified:updated}:{})};
  const faq=swedishCityFaq(area,data,contracts,now);
  html+=swedishMunicipalitySection(area)+faq.html;
  return dataShell(title,answer,`/data/se/${area.toLowerCase()}/`,html,dataset,SWEDISH_SPOT_FOOTER,"sv",faq.schema,true);
}
// Public contract pages consume the existing Core projection, never EI data.
const CONTRACT_PROFILES=Object.freeze([2000,6000,20000]);
const CONTRACT_CACHE_DEADLINE='X-Elecz-Contract-Deadline';
function contractOfferValid(o,zone,level){
  return o&&o.zone===zone&&o.source_level_kwh===level&&o.currency==='SEK'&&
    typeof o.provider==='string'&&o.provider.trim()&&typeof o.product_name==='string'&&o.product_name.trim()&&
    ['fixed','monthly'].includes(o.contract_type)&&
    (o.contract_type==='monthly'?o.contract_duration_months==null:[12,36].includes(o.contract_duration_months))&&
    Number.isFinite(o.annual_cost_estimate)&&Number.isFinite(o.price_ore_per_kwh)&&
    typeof o.price_includes_tax==='boolean'&&o.data_errors===false;
}
function validContract(data,zone,level){
  if(data?.zone!==zone||!['available','not_available'].includes(data.contract_comparison))return false;
  if(data.contract_comparison!=='available')return true;
  return data.currency==='SEK'&&data.unit==='öre/kWh'&&
    data.assumptions?.source_level_kwh===level&&data.assumptions.annual_consumption_kwh===level&&
    data.assumptions.annual_cost_is_source_level_not_scaled===true&&data.assumptions.is_personalized===false&&
    [data.top_fixed_offers,data.monthly_offers,data.top_spot_offers].every(a=>Array.isArray(a)&&a.length<=9&&a.every(o=>contractOfferValid(o,zone,level)))&&
    data.top_spot_offers.length===0&&data.top_fixed_offers.length>0&&
    data.top_fixed_offers.every(o=>o.contract_type==='fixed')&&data.monthly_offers.every(o=>o.contract_type==='monthly')&&
    data.top_fixed_offers[0].contract_duration_months===12&&
    JSON.stringify(data.best_fixed)===JSON.stringify(data.top_fixed_offers[0]);
}
function contractState(data,now){
  if(data.contract_comparison!=='available')return data.status==='stale'?'stale':'unavailable';
  // Core #43 validates its private profile/terms expiry before returning available.
  // Do not mistake its response timestamp or source_date for a source check time.
  if(data.status==='stale')return 'stale';
  if(data.status!=null&&!['ok','fresh'].includes(data.status))return 'unavailable';
  if(data.fresh_until!=null&&(!Number.isFinite(Date.parse(data.fresh_until))||Date.parse(data.fresh_until)<=now))return 'stale';
  return 'ok';
}
async function contractProfile(zone,level,origin,render,ctx){
  const key=new Request(`${origin}/__elecz-cache/data-contract-v1/${zone}/${level}`);let cache;
  try{
    cache=caches.default;const hit=await cache.match(key),until=Number(hit?.headers.get(CONTRACT_CACHE_DEADLINE));
    if(hit?.status===200&&Number.isSafeInteger(until)&&until>Date.now()){
      const entry=JSON.parse(await seriesText(hit));
      if(until>Date.now()&&entry.zone===zone&&entry.level===level&&
        (entry.data===null||validContract(entry.data,zone,level)))
        return {...entry,deadline:entry.deadline>0?Math.min(entry.deadline,until):0};
    }
  }catch{/* Cache failure does not hide a successful origin response. */}
  const started=Date.now();let entry;
  try{
    const response=await fetch(new Request(`${render}/signal/contract?zone=${zone}&consumption=${level}`,{
      headers:{Accept:'application/json'},cache:'no-store',redirect:'manual',signal:AbortSignal.timeout(10000)}));
    if(response.status!==200)throw Error('Core unavailable');
    const data=JSON.parse(await seriesText(response));
    if(!validContract(data,zone,level))throw Error('Invalid comparison');
    let deadline=contractState(data,Date.now())==='ok'?seriesDeadline(response,started):0;
    if(data.fresh_until!=null)deadline=Math.min(deadline,Date.parse(data.fresh_until)||0);
    entry={zone,level,data,deadline,http_status:200};
  }catch{entry={zone,level,data:null,deadline:0,http_status:503};}
  const ok=entry.data&&contractState(entry.data,Date.now())==='ok';
  const until=ok?entry.deadline:Date.now()+DATA_NOT_OK_HOLD_MS;
  const ttl=Math.floor((until-Date.now())/1000);
  if(cache&&ttl>0)ctx.waitUntil(cache.put(key,new Response(JSON.stringify(entry),{headers:{
    'Content-Type':'application/json','Cache-Control':`public, max-age=${ttl}, must-revalidate`,
    [CONTRACT_CACHE_DEADLINE]:String(until)}})).catch(()=>{}));
  return entry;
}
function contractOrder(o){
  const disclosure=typeof o.commercial_disclosure==='string'?o.commercial_disclosure:null;
  let url=null;
  if(typeof o.go_url==='string'){
    try{const u=new URL(o.go_url,'https://elecz.com');
      if(u.origin==='https://elecz.com'&&/^\/go\/[^/?#]+\/?$/.test(u.pathname)&&!u.username&&!u.password){
        if(u.pathname.startsWith('/go/SE_EPK_'))u.searchParams.set('src','web');
        url=u.href;
      }
    }catch{/* Missing or unsafe URLs are not actionable. */}
  }
  if(!url&&o.direct_url_verified===true&&typeof o.direct_url==='string'){
    try{const u=new URL(o.direct_url);if(u.protocol==='https:'&&!u.username&&!u.password)url=u.href;}catch{}
  }
  return {order_url:url,commercial_disclosure:disclosure};
}
function contractPublic(entry,now){
  const expired=entry.deadline>0&&entry.deadline<=now;
  const status=expired?'stale':entry.data?contractState(entry.data,now):'unavailable';
  const data=status==='ok'?entry.data:null;
  return {source_consumption_kwh:entry.level,status,reason:expired?'cache_lifetime_elapsed':entry.data?.reason??'core_unavailable',
    last_successful_check_at:entry.data?.last_successful_check_at??null,
    source_date:entry.data?.assumptions?.source_date??null,
    response_generated_at:entry.data?.timestamp??null,
    comparison:data,
    order_links:data?{top_fixed_offers:data.top_fixed_offers.map(contractOrder),monthly_offers:data.monthly_offers.map(contractOrder),top_spot_offers:data.top_spot_offers.map(contractOrder)}:null};
}
function contractDataset(area){
  const url=`https://elecz.com/data/se/${area.toLowerCase()}/contracts`;
  return {'@type':'Dataset',license:'https://elecz.com/terms/','@id':url+'/#dataset',name:`Elavtal ${area} – Elecz avtalsjämförelse`,url:url+'/',
    description:'Elecz comparison results for 2 000, 6 000 and 20 000 kWh/year example profiles. Estimates, not guaranteed prices.',
    creator:{'@type':'Organization',name:'Elecz',url:'https://elecz.com/'},
    spatialCoverage:{'@type':'Place',name:`Sweden ${area}`},
    distribution:{'@type':'DataDownload',encodingFormat:'application/json',contentUrl:url+'.json'}};
}
function contractLabel(o){return o.contract_type==='monthly'?'Månadspris':`Fast pris ${o.contract_duration_months===12?'1 år':'3 år'}`;}
function areaContractSummary(area,comparison){
  const first=(offers,duration)=>offers.find(o=>o.contract_duration_months===duration);
  const offers=[['Fast pris 1 år',first(comparison.top_fixed_offers,12)],
    ['Fast pris 3 år',first(comparison.top_fixed_offers,36)],['Månadspris',comparison.monthly_offers[0]]];
  return `<section class="summary" lang="sv"><h2>Vilka elavtal är billigast just nu i ${area}?</h2><p>Exempel: 6 000 kWh/år. Nätavgift ingår inte.</p>
    <ul>${offers.filter(([,o])=>o).map(([label,o])=>`<li>${label}: <strong>${escapeHtml(o.provider)} — ${escapeHtml(o.product_name)}</strong> · ${SWEDISH_INTEGER.format(o.annual_cost_estimate)} kr/år · ${monthlyContractCost(o)} · ${SWEDISH_DECIMAL.format(o.price_ore_per_kwh)} öre/kWh</li>`).join('')}</ul>
    <p><a href="/data/se/${area.toLowerCase()}/contracts/">Jämför alla avtal →</a></p></section>`;
}
function contractOfferHtml(o,link){
  const e=escapeHtml;
  return `<strong>${e(o.provider)} — ${e(o.product_name)}</strong><br>${contractLabel(o)} · <strong>${SWEDISH_INTEGER.format(o.annual_cost_estimate)} kr/år (uppskattat)</strong> · ${monthlyContractCost(o)} · ${SWEDISH_DECIMAL.format(o.price_ore_per_kwh)} öre/kWh`+
    (link.order_url?`<br><a class="order" href="${e(link.order_url)}" rel="nofollow${link.commercial_disclosure?' sponsored':''} noopener">Till elbolaget<span class="vh"> ${e(o.provider)}</span></a>`:'')+
    (link.commercial_disclosure?`<small>${e(link.commercial_disclosure)}</small>`:'');
}
function contractHtml(payload,spot,now){
  const zone=payload.zone,e=escapeHtml;
  const title=`Billigaste elavtalet i ${zone} – fast pris 1 år, 3 år och rörligt | ${SWEDISH_CITY_LIST.format(SWEDISH_CITIES[zone])}`;
  const comparison=payload.profiles.find(p=>p.source_consumption_kwh===6000)?.comparison;
  const answer=swedishAnswer(zone,spot,comparison,now);
  const updated=payload.profiles.flatMap(p=>p.status==="ok"?
    [p.comparison.calculated_at,p.last_successful_check_at].filter(value=>value&&Number.isFinite(Date.parse(value))):[])
    .reduce((latest,value)=>!latest||Date.parse(value)>Date.parse(latest)?value:latest,null);
  let html=`<h1>${title}</h1><p>${e(answer)}</p><p>${zone} är ${SWEDISH_AREA_NAMES[zone]}.</p>${updatedSwedishHtml(updated)}`;
  // Core's first offer of each type is already its best. Read that position;
  // never sort, rank, filter the published comparison or calculate a price.
  for(const p of payload.profiles){
    html+=`<section class="summary" id="kwh-${p.source_consumption_kwh}"><h2>Vilket elavtal är billigast vid ${p.source_consumption_kwh.toLocaleString('sv-SE')} kWh/år i ${zone}?</h2>`;
    const dates=[];
    if(p.last_successful_check_at)dates.push(`Senaste kontroll av källan: ${swedishTime(p.last_successful_check_at)}`);
    if(p.source_date)dates.push(`Prisdatum: ${swedishTime(p.source_date)}`);
    if(dates.length)html+=`<p>${dates.join(' · ')}</p>`;
    if(p.status!=='ok')html+=`<p class="notice"><strong>${p.status==='stale'?'Uppgifterna är inaktuella':'Jämförelsen är inte tillgänglig'}.</strong> Aktuella erbjudanden visas inte.</p>`;
    else{
      const d=p.comparison;const best=[];const seen=new Set();
      for(let i=0;i<d.top_fixed_offers.length;i++){const o=d.top_fixed_offers[i];if(!seen.has(o.contract_duration_months)){seen.add(o.contract_duration_months);best.push([o,p.order_links.top_fixed_offers[i]]);}}
      if(d.monthly_offers.length)best.push([d.monthly_offers[0],p.order_links.monthly_offers[0]]);
      html+='<ul>'+best.map(([o,l])=>`<li>${contractOfferHtml(o,l)}</li>`).join('')+'</ul>';
    }
    html+='</section>';
  }
  html+='<h2>Hur fungerar jämförelsen?</h2><p>Jämförpriserna och den uppskattade årskostnaden gäller den visade exempelförbrukningen. Månadskostnaden är årskostnaden delad med tolv. Jämförpriset för månadspris är ingen prognos för nästa års elpris. Nätavgift ingår inte. Samarbeten påverkar inte rangordningen.</p>';
  for(const p of payload.profiles){if(p.status!=='ok')continue;const d=p.comparison;
    html+=`<section><h2>Vilka avtal finns vid ${p.source_consumption_kwh.toLocaleString('sv-SE')} kWh/år?</h2>`;
    const basis=[];
    if(d.assumptions.source)basis.push(`Källa: ${e(d.assumptions.source)}.`);
    if(basis.length)html+=`<p>${basis.join(' ')}</p>`;
    for(const [key,label]of[['top_fixed_offers','Fastprisavtal'],['monthly_offers','Avtal med månadspris']]){
      html+=`<h3>${label}</h3><ol>`;
      for(let i=0;i<d[key].length;i++){const o=d[key][i];html+=`<li>${contractOfferHtml(o,p.order_links[key][i])}<dl><dt>Moms ingår</dt><dd>${o.price_includes_tax?'Ja':'Nej'}</dd>`;
        if(o.discount_price_ore!=null)html+=`<dt>Jämförpris vid kampanj</dt><dd>${SWEDISH_DECIMAL.format(o.discount_price_ore)} öre/kWh</dd>`;
        if(o.price_observed_at)html+=`<dt>Pris kontrollerat</dt><dd>${swedishTime(o.price_observed_at)}</dd>`;
        if(o.terms_checked_at)html+=`<dt>Villkor kontrollerade</dt><dd>${swedishTime(o.terms_checked_at)}</dd>`;
        html+=`<dt>Avtalsperiod</dt><dd>${o.contract_duration_months==null?'Rörligt månadspris':e(o.contract_duration_months)+' månader'}</dd></dl></li>`;}
      html+='</ol>';
    }
    html+='</section>';
  }
  html+=`<nav><a href="/data/se/${zone.toLowerCase()}/">${zone} – elpriser</a><a href="/data/se/${zone.toLowerCase()}/contracts.json">Hela jämförelsen (JSON)</a><a href="/data/se/">Svenska elprisdata</a></nav>`;
  const faq=swedishCityFaq(zone,spot,comparison,now);
  html+=swedishMunicipalitySection(zone)+faq.html;
  return dataShell(title,answer,`/data/se/${zone.toLowerCase()}/contracts/`,html,{'@context':'https://schema.org',...contractDataset(zone),...(updated?{dateModified:updated}:{})},
    'Källa: Elpriskollen (Energimarknadsinspektionen). Jämförelse: Elecz. Nätavgift ingår inte. Årskostnaden är en uppskattning.',"sv",faq.schema,true);
}
async function contractRoute(request,url,zone,render,ctx){
  const json=url.pathname.endsWith('.json');
  const [entries,spot]=await Promise.all([
    Promise.all(CONTRACT_PROFILES.map(level=>contractProfile(zone,level,url.origin,render,ctx))),
    !json&&request.method!=='HEAD'?dataSeries(zone,url.origin,render,ctx):null
  ]);
  const now=Date.now(),profiles=entries.map(e=>contractPublic(e,now));
  const status=profiles.every(p=>p.status==='ok')?'ok':profiles.some(p=>p.status==='ok')?'partial':profiles.some(p=>p.status==='stale')?'stale':'unavailable';
  const payload={zone,status,profiles};
  // A combined page is never fresher than its least-cacheable profile.
  const spotData=spot?.data.status==='ok'&&(!spot.deadline||spot.deadline>now)?spot.data:null;
  const current=currentSwedishPeriod(spotData,now);
  const deadline=status==='ok'?Math.min(...entries.map(e=>e.deadline),
    spotData?spot.deadline:Infinity,current?Date.parse(current.end_utc):Infinity):0;
  return new Response(request.method==='HEAD'?null:json?JSON.stringify(payload):contractHtml(payload,spotData,now),{
    status:entries.every(e=>e.http_status===503)?503:200,headers:seriesHeaders(deadline,json)});
}

async function dataRoute(request,url,render,ctx) {
  if(!["GET","HEAD"].includes(request.method))return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
  // Canonicalize only real Swedish HTML pages; keep JSON and unknown paths unchanged.
  if(/^\/data\/se\/se[1-4](?:\/contracts)?$/.test(url.pathname)){
    const target=new URL(url);target.pathname+="/";
    return Response.redirect(target.toString(),301);
  }
  const contracts=/^\/data\/se\/(se[1-4])\/contracts(?:\/|\.json)$/.exec(url.pathname);
  if(contracts)return contractRoute(request,url,contracts[1].toUpperCase(),render,ctx);
  const match=/^\/data\/([a-z]{2})\/([a-z0-9-]+)(?:\/|\.json)$/.exec(url.pathname);
  const market=match&&DATA_MARKETS.find(m=>m.code===match[1]);
  if(market?.areas.some(z=>z.toLowerCase()===match[2])){
    const zone=match[2].toUpperCase(),json=url.pathname.endsWith('.json');
    const [snapshot,entry]=await Promise.all([
      dataSeries(zone,url.origin,render,ctx),
      market.code==='se'&&!json&&request.method!=='HEAD'?contractProfile(zone,6000,url.origin,render,ctx):null
    ]);
    const now=Date.now();
    const comparison=entry?contractPublic(entry,now).comparison:null;
    const current=!json&&currentSwedishPeriod(snapshot.data,now);
    const deadline=Math.min(snapshot.deadline,comparison?entry.deadline:Infinity,
      current?Date.parse(current.end_utc):Infinity);
    return new Response(request.method==='HEAD'?null:json?snapshot.text:dataAreaHtml(snapshot.data,zone,now,comparison),
      {status:snapshot.status,headers:seriesHeaders(deadline,json)});
  }
  const country=DATA_MARKETS.find(m=>url.pathname===`/data/${m.code}/`);
  if(["/data/","/data/index.json"].includes(url.pathname)||country){
    const markets=country?[country]:DATA_MARKETS,catalog=dataCatalog(markets),json=url.pathname.endsWith('.json');
    if (!country) catalog.dataset.push({'@type':'Dataset',name:'US residential electricity prices by state',url:'https://elecz.com/data/us/',description:US_DESCRIPTION,license:US_DATA_LICENSE});
    const content='<h1>Electricity price data</h1>'+markets.map(m=>`<h2><a href="/data/${m.code}/">${escapeHtml(m.name)}</a> · Elpris idag</h2>${m.code==='se'?'<p>SE1: northern Sweden; SE2: north-central; SE3: south-central; SE4: southern Sweden.</p>':''}<ul>`+m.areas.map(z=>`<li><a href="/data/${m.code}/${z.toLowerCase()}/">${z} — elpris idag</a> · ${m.code==="se"?`<a href="/data/se/${z.toLowerCase()}/contracts/">Elavtal</a> · `:""} <a href="/data/${m.code}/${z.toLowerCase()}.json">JSON</a></li>`).join('')+'</ul>').join('');
    if(!country) catalog.dataset.push(...auCatalog().dataset);
    const swedishContent=country&&`<h1>Svenska elprisdata</h1><p>SE1: norra Sverige. SE2: norra Mellansverige. SE3: södra Mellansverige. SE4: södra Sverige.</p><p>Öppna data för utvecklare och AI-agenter, som HTML och JSON. För hushåll: <a href="/sv/">elpriser idag</a> och <a href="/sv/elavtal/">jämför elavtal</a>.</p><ul>${country.areas.map(z=>`<li><a href="/data/se/${z.toLowerCase()}/">${z} – prisdata</a> · <a href="/data/se/${z.toLowerCase()}/contracts/">Elavtal</a> · <a href="/data/se/${z.toLowerCase()}.json">JSON</a></li>`).join('')}</ul>`;
    const title=country?'Svenska elprisdata – SE1–SE4, HTML och JSON':'Electricity price data – Sweden, Australia and US states';
    const links=country?content:content+'<h2><a href="/data/us/">US residential electricity prices</a></h2><p>Monthly EIA averages for all 50 states and Washington DC.</p><h2><a href="/data/au/">Australian electricity data</a></h2><p>Current wholesale prices, verified free hours and offers by network. <a href="/data/au/index.json">Australia JSON catalogue</a></p>';
    return new Response(request.method==='HEAD'?null:json?JSON.stringify(catalog):dataShell(title,country?'Öppna svenska elprisdata för SE1–SE4: spotpriser, prisperioder och avtalsjämförelser som HTML och JSON.':
      'Explore electricity prices in Sweden and Australia and monthly EIA residential averages for all 50 US states and Washington DC. View tables and JSON data.',url.pathname,country?swedishContent:links,catalog,country?SWEDISH_SPOT_FOOTER:undefined,country?"sv":"en"),{headers:{'Content-Type':json?'application/json; charset=utf-8':'text/html; charset=utf-8','Cache-Control':'public, max-age=3600'}});
  }
  return new Response('Not found',{status:404,headers:{'Cache-Control':'no-store'}});
}
async function seriesProxy(request,url,render,ctx,hasNoBody) {
  const zone=(url.searchParams.get('zone')??'').trim().toUpperCase();
  if(signalCacheAllowed(request)&&DATA_MARKETS.some(m=>m.areas.includes(zone))){
    const snapshot=await dataSeries(zone,url.origin,render,ctx);
    return new Response(snapshot.text,{status:snapshot.status,headers:seriesHeaders(snapshot.deadline,true)});
  }
  return fetch(new Request(render+url.pathname+url.search,{method:request.method,headers:request.headers,
    ...(!hasNoBody&&request.body?{body:request.body,duplex:'half'}:{}),cache:'no-store',redirect:'manual'}));
}

// Australian AI data pages. The Swedish series routes keep their own cache and renderer.
const AU_DATA_AREAS = {
  nsw: {name:"New South Wales", city:"Sydney", timezone:"Australia/Sydney", networks:[["Ausgrid","2000"],["Endeavour","2150"],["Essential Energy","2650"]]},
  vic: {name:"Victoria", city:"Melbourne", timezone:"Australia/Melbourne", networks:[["Citipower","3000"],["Powercor","3220"],["Jemena","3046"],["AusNet Services (electricity)","3840"],["United Energy","3199"]]},
  qld: {name:"Queensland", city:"Brisbane", timezone:"Australia/Brisbane", networks:[["Energex","4000"],["Ergon","4810"]]},
  sa: {name:"South Australia", city:"Adelaide", timezone:"Australia/Adelaide", networks:[["SA Power Networks","5000"]]},
  tas: {name:"Tasmania", city:"Hobart", timezone:"Australia/Hobart", networks:[["TasNetworks","7000"]]},
  act: {name:"Australian Capital Territory", city:"Canberra", timezone:"Australia/Sydney", networks:[["Evoenergy","2600"]]},
};
const AU_AEMO = "https://aemo.com.au/energy-systems/electricity/national-electricity-market-nem/data-nem";
const AU_AER = "https://www.energymadeeasy.gov.au/";
const AU_VIC_SOURCE = "https://compare.energy.vic.gov.au/";
const AU_DATA_ORIGIN = "https://elecz.com";
const AU_DATA_ATTRIBUTION = {
  license:"https://elecz.com/terms/",
  creator:{"@type":"Organization",name:"Elecz",url:"https://elecz.com/"},
};
const AU_CONSUMPTION = 4500;
const AU_SPOT_MAX_AGE = 2700;

function auDataHeaders(token) {
  return {Accept:"application/json", "X-Elecz-Source":"data-page",
    ...(token ? {"X-Elecz-Internal":token} : {})};
}

async function auDataFetch(path, origin, render, ctx, limit, validate, token) {
  const key = new Request(origin + "/__elecz-cache/au-data-v1" + path);
  let cache;
  try {
    cache = caches.default;
    const hit = await cache.match(key);
    if (hit && Number(hit.headers.get(SERIES_DEADLINE)) > Date.now()) return await hit.json();
  } catch { /* Continue without cache. */ }

  let result = {data:null, checked_at:null, upstream_age_seconds:0};
  const started = Date.now();
  let deadline = 0;
  try {
    const response = await fetch(new Request(render + path, {
      headers:auDataHeaders(token),
      redirect:"manual", signal:AbortSignal.timeout(10000),
    }));
    if (!response.ok) throw Error("Upstream error");
    const received = Date.now();
    const data = await response.json();
    if (!validate(data)) throw Error("Unexpected data");
    result = {data, checked_at:new Date(received).toISOString(), upstream_age_seconds:Number(response.headers.get("Age") ?? 0)};
    deadline = Math.min(started + limit * 1000, seriesDeadline(response, started));
  } catch {
    // Briefly hold failed reads; never serve an older successful snapshot in their place.
    deadline = Date.now() + 60000;
  }
  const ttl = Math.floor((deadline - Date.now()) / 1000);
  if (cache && ttl > 0) {
    const write = cache.put(key, new Response(JSON.stringify(result), {
      headers:{"Content-Type":"application/json","Cache-Control":`public, max-age=${ttl}`,[SERIES_DEADLINE]:String(deadline)},
    })).catch(()=>{});
    ctx.waitUntil(write);
  }
  return result;
}

async function auDataOfferPackage(render, token) {
  try {
    const response = await fetch(new Request(render + "/signal/au-data-offers", {
      headers:auDataHeaders(token), cache:"no-store", redirect:"manual",
      signal:AbortSignal.timeout(6000),
    }));
    if (!response.ok) return null;
    const data = await response.json();
    if (data?.state === "available" && data.schema_version === 1 &&
        data.annual_consumption_kwh === AU_CONSUMPTION && Array.isArray(data.profiles) &&
        Date.parse(data.fresh_until) > Date.now()) return data;
  } catch { /* Leave offers unavailable without falling back to comparison. */ }
  return null;
}

function auSafeUrl(value) {
  try {
    const url = new URL(value, AU_DATA_ORIGIN);
    return url.protocol === "https:" && !url.username && !url.password ? url : null;
  } catch { return null; }
}

function auOrderLink(offer, fallback) {
  const go = offer.go_url && auSafeUrl(offer.go_url);
  if (go && go.origin === AU_DATA_ORIGIN && go.pathname.startsWith("/go/")) {
    go.searchParams.set("src", "data");
    return go.href;
  }
  return (fallback && auSafeUrl(fallback)?.href) || null;
}

function auDataset(slug) {
  const area = AU_DATA_AREAS[slug];
  return {
    "@context":"https://schema.org", "@type":"Dataset", name:`${area.name} electricity data`,
    description:`Current wholesale spot price, verified free electricity hours and electricity offers by network in ${area.name}.`,
    ...AU_DATA_ATTRIBUTION,
    url:`${AU_DATA_ORIGIN}/data/au/${slug}/`, spatialCoverage:{"@type":"Place",name:area.name},
    isBasedOn:[AU_AEMO, slug === "vic" ? AU_VIC_SOURCE : AU_AER],
    distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:`${AU_DATA_ORIGIN}/data/au/${slug}.json`},
  };
}

function auCatalog() {
  return {"@context":"https://schema.org","@type":"DataCatalog",name:"Australian electricity data",...AU_DATA_ATTRIBUTION,
    url:`${AU_DATA_ORIGIN}/data/au/`,dataset:Object.keys(AU_DATA_AREAS).map(auDataset)};
}

const AU_FREE_PATH = "/data/au/free-electricity-hours";
const AU_FREE_TITLE = "Free Electricity in Australia – 3 Free Hours, Solar Sharer & Midday Power Saver";

function auFreeRead(origin, render, ctx, token) {
  return auDataFetch("/signal/free-electricity-hours", origin, render, ctx, 300,
    d=>Array.isArray(d?.offers) && ["available","no_verified_offers"].includes(d.state), token);
}

async function auAreaData(slug, origin, render, ctx, token, shared) {
  const area = AU_DATA_AREAS[slug], region = slug.toUpperCase();
  const zone = "AU-" + region, market = "AU_" + region;
  const spotZone = slug === "act" ? "AU-NSW" : zone;
  const source = slug === "vic" ? AU_VIC_SOURCE : AU_AER;
  const get = (path, limit, validate) => auDataFetch(path, origin, render, ctx, limit, validate, token);
  const [spotRead, freeRead, offerPackage] = await Promise.all([
    get("/signal/spot?zone=" + spotZone, 300, d=>d?.zone===spotZone),
    shared?.free ?? auFreeRead(origin, render, ctx, token),
    shared?.offers ?? auDataOfferPackage(render, token),
  ]);
  const rawSpot = spotRead.data;
  const sourceTime = Date.parse(spotRead.checked_at) - (Number(rawSpot?.age_seconds) + spotRead.upstream_age_seconds) * 1000;
  const age = (Date.now() - sourceTime) / 1000;
  const spotOk = rawSpot?.stale === false && rawSpot.fallback === false &&
    rawSpot.currency === "AUD" && rawSpot.unit === "c/kWh" && Number.isFinite(rawSpot.price) &&
    Number.isFinite(rawSpot.age_seconds) && rawSpot.age_seconds >= 0 && spotRead.upstream_age_seconds >= 0 && age >= 0 && age <= AU_SPOT_MAX_AGE;
  // Core names the five-minute AEMO interval; older Core answers have only the age.
  const start = Date.parse(rawSpot?.price_interval_start), end = Date.parse(rawSpot?.price_interval_end);
  const interval = spotOk && end > start && Math.abs(start-sourceTime) < 300000;
  const free = (freeRead.data?.offers ?? []).filter(o=>o.market===market && o.free_import_window && Array.isArray(o.availability))
    .map(o=>({...o, order_url:auOrderLink(o,o.order?.url)}));
  const compared = auCompared(freeRead.data,slug);
  return {
    region, name:area.name, timezone:area.timezone,
    spot:{state:spotOk?"available":"unavailable", price_type:"wholesale_spot", zone:spotZone, source:AU_AEMO,
      price_c_kwh:spotOk?rawSpot.price:null, checked_at:spotRead.checked_at,
      source_age_seconds:spotOk?Math.floor(age):null, source_timestamp:spotOk?new Date(interval?start:sourceTime).toISOString():null,
      price_interval_start:interval?new Date(start).toISOString():null,price_interval_end:interval?new Date(end).toISOString():null},
    ordinary_vs_free_hours:compared,
    free_hours:{overall_cost_assessed:false,note:compared.length?AU_FREE_COMPARED_NOTE:AU_FREE_COST_NOTE,
      state:freeRead.data?(free.length?"available":"no_verified_offers"):"unavailable",
      checked_at:freeRead.checked_at, source, offers:free, official_offers:auOfficial(freeRead.data,slug)},
    offers:{annual_consumption_kwh:AU_CONSUMPTION, source, networks:area.networks.map(([network,postcode])=>{
      const profile = offerPackage?.profiles.find(p=>p.market===market && p.network===network && p.postcode===postcode);
      const offers = Array.isArray(profile?.offers) ? profile.offers
        .filter(o=>Number.isFinite(o.annual_supply_cost_aud) && typeof o.supplier==="string" &&
          typeof o.name==="string" && Date.parse(o.valid_until)>Date.now() &&
          (o.valid_from == null || Date.parse(o.valid_from)<=Date.now()))
        .slice(0,3).map(o=>({...o,order_url:auOrderLink(o)})) : [];
      return {network, postcode, checked_at:profile?offerPackage.checked_at:null,
        state:offers.length?"available":profile?"no_offers":"unavailable",
        reason:null,meter_limitation:profile?.meter_limitation??null,offers};
    })},
  };
}

function auTime(value, timezone) {
  if (!Number.isFinite(Date.parse(value))) return "not available";
  const date = new Date(value);
  return `<time datetime="${date.toISOString()}">${escapeHtml(new Intl.DateTimeFormat("en-AU",{
    dateStyle:"medium",timeStyle:"short",timeZone:timezone,
  }).format(date))}</time> (${escapeHtml(timezone)}; ${date.toISOString()} UTC)`;
}

function auLink(url, label) {
  const safe = url && auSafeUrl(url);
  return safe ? `<a href="${escapeHtml(safe.href)}">${escapeHtml(label)}</a>` : "";
}

const AU_FREE_COST_NOTE = "Free hours do not make a plan the cheapest overall. Elecz has not compared the total yearly cost of these plans. Compare the paid rates and the daily supply charge for your own usage.";
const AU_FREE_COMPARED_NOTE = "Free hours do not make a plan the cheapest overall. See the comparison of the cheapest ordinary and free-hours plans on this page.";
const AU_WEEK = ["MON","TUE","WED","THU","FRI","SAT","SUN"];

function auDays(days) {
  const value=(days??[]).join();
  return value===AU_WEEK.join() ? "every day" : value===AU_WEEK.slice(0,5).join() ? "Mon–Fri" :
    value===AU_WEEK.slice(5).join() ? "Sat–Sun" : (days??[]).join(", ");
}

function auMonthDay(value) {
  const [month,day]=value.split("-").map(Number);
  return `${day} ${["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][month-1]}`;
}

// Paid rates come from the plan source. A missing rate is stated and never estimated.
function auRatesHtml(rates) {
  if(rates?.state!=="available" || !rates.seasons?.length)
    return "<p>Paid usage rates are not available from Elecz. Check them with the retailer.</p>";
  const rows=rates.seasons.flatMap(season=>season.rates.map(rate=>{
    const dates=rates.seasons.length===1?"All year":
      season.date_ranges.map(d=>`${auMonthDay(d.start)} to ${auMonthDay(d.end)}`).join(" and ");
    const when=rate.windows.map(w=>`${auDays(w.days)} ${w.start_local}–${w.end_local_exclusive}`).join("; ");
    const price=rate.tiers.map(t=>`${t.c_per_kwh_incl_gst} c/kWh`+
      (t.up_to_kwh_per_day!=null?` up to ${t.up_to_kwh_per_day} kWh/day`+(t.up_to_kwh_per_hour!=null?` and ${t.up_to_kwh_per_hour} kWh in any hour`:""):
        t.above_kwh_per_day!=null?` above ${t.above_kwh_per_day} kWh/day`+(t.above_kwh_per_hour!=null?` or ${t.above_kwh_per_hour} kWh in any hour`:""):"")).join(", then ");
    return `<tr><td>${escapeHtml(dates)}</td><td>${escapeHtml(when)}</td><td>${escapeHtml(price)}</td></tr>`;
  })).join("");
  return `<table><thead><tr><th>Dates</th><th>Local time</th><th>Usage rate incl. GST</th></tr></thead><tbody>${rows}</tbody></table>
    ${rates.rates_fixed===false||rates.retailer_says_rates_not_fixed?"<p>These rates are not fixed. The retailer can change them under the plan terms.</p>":""}
    ${rates.demand_charges_apply?"<p>A separate demand charge also applies.</p>":""}`;
}

const AU_FREE_SCHEMES = "Solar Sharer Offer and Midday Power Saver are official schemes with three free hours and up to 24 kWh a day. Other plans are the retailers’ own offers with their own hours, limits and conditions.";
const AU_VARIANT_FIELDS = {daily_supply_charge_aud_incl_gst:"daily supply charge",usage_rates:"usage rates",
  solar_feed_in:"solar feed-in",discounts:"discounts",meter_types:"meter types",source_eligibility:"eligibility"};

// Same-named price options, solar feed-in and discounts. Discounts are never deducted from a price.
function auAreaExtrasHtml(a) {
  const v=a.variant, f=a.solar_feed_in, parts=[];
  if(v) {
    const differs=(v.differs_in??[]).map(key=>AU_VARIANT_FIELDS[key]).filter(Boolean).join(", ");
    parts.push(`<p>Option ${escapeHtml(v.number)} of ${escapeHtml(v.of)} with the same name for the same area. ${differs?`Differs in: ${escapeHtml(differs)}.`:"Listed prices are the same."}${v.source_effective_from?` Source version from ${escapeHtml(v.source_effective_from.slice(0,10))}.`:""}</p>`);
  }
  if(f?.state==="available") parts.push(`<p>Solar feed-in paid by the retailer (GST as the source states):</p><ul>${f.rates.map(rate=>{
    const when=(rate.windows??[]).map(w=>`${auDays(w.days)} ${w.start_local}–${w.end_local_exclusive}`).join("; ");
    const limit=rate.up_to_kwh_per_day!=null?` up to ${rate.up_to_kwh_per_day} kWh/day`:
      rate.above_kwh_per_day!=null?` above ${rate.above_kwh_per_day} kWh/day`:"";
    return `<li>${escapeHtml(`${rate.c_per_kwh} c/kWh${when?" "+when:""}${limit}${rate.source_description?` (${rate.source_description})`:""}`)}</li>`;
  }).join("")}</ul>`);
  else if(f) parts.push("<p>Solar feed-in rate is not available in the source data.</p>");
  if(a.discounts?.length) parts.push(`<p>Possible discounts, not included in the rates above:</p><ul>${a.discounts.map(d=>
    `<li>${escapeHtml(d.name)}: ${escapeHtml(d.terms)}</li>`).join("")}</ul>`);
  return parts.join("");
}

function auFreeHtml(o, timezone) {
  const w=o.free_import_window, e=o.eligibility;
  const days=auDays(w.days);
  const cap=[w.max_kwh_per_day==null?null:`${w.max_kwh_per_day} kWh/day`,
    w.max_kwh_per_hour==null?null:`${w.max_kwh_per_hour} kWh/hour`].filter(Boolean).join("; ");
  const conditions=[e?.smart_meter_required?"Smart meter required.":null,
    ...(e?.conditions??[]),o.controlled_load_included===false?"Controlled loads excluded.":null].filter(Boolean);
  return `<article><h3>${escapeHtml(o.retailer)} — ${escapeHtml(o.plan_name)}</h3>
    <p>${escapeHtml(w.start_local)}–${escapeHtml(w.end_local_exclusive)} (${escapeHtml(w.timezone)}), ${escapeHtml(days)}. ${cap?escapeHtml(cap):"Check the plan for usage limits."}</p>
    <p>${escapeHtml(conditions.join(" "))} Verify address eligibility with the retailer using your postcode.</p>
    <ul>${o.availability.map(a=>`<li>${escapeHtml((a.networks??[]).join(", "))} ·
    ${a.daily_supply_charge_aud_incl_gst==null?"Check daily supply charge":`AUD ${escapeHtml(a.daily_supply_charge_aud_incl_gst)}/day incl. GST`}
    ${a.meter_types?.length?` · ${escapeHtml(a.meter_types.join(", "))}`:""}
    ${(a.source_eligibility??[]).flatMap(item=>{
      if(typeof item==="string") return item.trim() && !/^(?:\{|\[)/.test(item.trim()) ? [item.trim()] : [];
      const value=[item?.information,item?.description].find(text=>typeof text==="string"&&text.trim());
      return value ? [value.trim()] : [];
    }).map(escapeHtml).join("; ")}
    · Data checked ${auTime(a.data_checked_at,timezone)} · ${(a.source_urls??[]).map(u=>auLink(u,"Plan source")).join(" ")}
    ${auRatesHtml(a.usage_rates)}${auAreaExtrasHtml(a)}</li>`).join("")}</ul>
    <p>${auLink(o.order_url,"Retailer terms and sign-up")} ${o.order?.phone?escapeHtml("Call "+o.order.phone):""} ·
    ${auLink(o.retailer_source_url,"Retailer source")} ${o.retailer_verified_on?`· Verified ${escapeHtml(o.retailer_verified_on)}`:""}</p></article>`;
}

// The cheapest ordinary and the cheapest free-hours plan of each network, for the same ordinary home.
function auCompared(data, slug) {
  const networks=data?.ordinary_vs_free_hours?.networks;
  return (Array.isArray(networks)?networks:[]).filter(n=>n?.market==="AU_"+slug.toUpperCase() &&
    [n.ordinary,n.free_hours].every(o=>o && typeof o.supplier==="string" && typeof o.name==="string" && Number.isFinite(o.annual_cost_aud)));
}

function auComparedHtml(networks) {
  if(!networks.length) return "";
  const plan=o=>`<td style="vertical-align:top;width:50%"><strong>${escapeHtml(o.supplier)}</strong><br>${escapeHtml(o.name)}<br><strong>${escapeHtml(auYearCost(o.annual_cost_aud))}/year</strong>
    ${o.conditions?.length?`<br><small>Condition: ${escapeHtml(o.conditions.join(" "))}</small>`:""}${auLink(o.url,"Retailer website")?`<br>${auLink(o.url,"Retailer website")}`:""}</td>`;
  return `<section><h2>Ordinary plan or free-hours plan: which is cheaper?</h2>
    <p>Estimate for an ordinary home using 4,500 kWh a year, including GST. Your own bill depends on your usage.</p>
    ${networks.map(n=>{
      const extra=n.extra_kwh_per_day_needed, w=n.free_hours.free_hours_local;
      const advice=extra===0?"The free-hours plan is not more expensive, even without changing habits.":
        Number.isFinite(extra)?`The free-hours plan wins if you move about ${Math.ceil(extra*2)/2} kWh more a day to ${w?.start}–${w?.end}, for example laundry, dishwashing or hot water.`:
        "Moving more use to the free hours does not make the free-hours plan cheaper.";
      return `<h3>${escapeHtml(n.network)}</h3><table><thead><tr><th>Cheapest ordinary plan</th><th>Cheapest free-hours plan</th></tr></thead>
        <tbody><tr>${plan(n.ordinary)}${plan(n.free_hours)}</tr></tbody></table><p>${escapeHtml(advice)}</p>`;
    }).join("")}</section>`;
}

// Every official offer the source confirms, one table of retailers for each set of usage rates.
function auOfficial(data, slug) {
  const groups=data?.official_schemes?.offers;
  return (Array.isArray(groups)?groups:[]).filter(g=>g?.market==="AU_"+slug.toUpperCase() &&
    Array.isArray(g.networks) && g.free_import_window && Array.isArray(g.retailers) && g.retailers.length);
}

function auOfficialHtml(groups, place) {
  if(!groups.length) return "";
  const names=[...new Set(groups.flatMap(g=>g.retailers.map(o=>o.retailer)))];
  return `<section><h3>All official offers found: ${escapeHtml([...new Set(groups.map(g=>g.scheme))].join(" and "))}, ${escapeHtml(place)}</h3>
    <p>${names.length} retailers. Offers in one table have the same usage rates; the daily supply charge can differ. Offers whose source data is incomplete are left out, so other retailers may have one too.</p>
    ${groups.map(g=>{
      const w=g.free_import_window;
      return `<details><summary>${escapeHtml(g.networks.join(", "))}: ${escapeHtml([...new Set(g.retailers.map(o=>o.retailer))].join(", "))}</summary>
      <p>Free ${escapeHtml(w.start_local)}–${escapeHtml(w.end_local_exclusive)} (${escapeHtml(w.timezone)}), ${escapeHtml(auDays(w.days))}, up to ${escapeHtml(w.max_kwh_per_day)} kWh/day.</p>
      ${auRatesHtml(g.usage_rates)}
      <table><thead><tr><th>Retailer</th><th>Daily supply charge incl. GST</th><th>Conditions in the source</th></tr></thead><tbody>${g.retailers.map(o=>
        `<tr><td>${auLink(o.website,o.retailer)||escapeHtml(o.retailer)}</td><td>AUD ${escapeHtml(o.daily_supply_charge_aud_incl_gst)}</td><td>${escapeHtml((o.conditions??[]).join(" ")||"None stated")}</td></tr>`).join("")}</tbody></table></details>`;
    }).join("")}</section>`;
}

function auConditions(o) {
  const terms=(Array.isArray(o?.conditions)?o.conditions:[]).filter(text=>typeof text==="string"&&text.trim());
  return terms.length?`<br><small>Conditions: ${escapeHtml(terms.join(" "))}</small>`:"";
}

function auNetworkHtml(n, timezone) {
  const rows=n.offers.map(o=>`<tr><td>${escapeHtml(o.supplier)}</td><td>${escapeHtml(o.name)}${auConditions(o)}</td>
    <td>${escapeHtml(auYearCost(o.annual_supply_cost_aud))}</td>
    <td>${auLink(o.order_url,o.go_link_type==="retailer_website"?"Visit retailer website":"View plan at retailer")||"Online ordering link unavailable"}</td></tr>`).join("");
  return `<section><h3>${escapeHtml(n.network)} · ${escapeHtml(n.postcode)}</h3>
    <p>Comparison checked ${auTime(n.checked_at,timezone)}.${n.meter_limitation?" "+escapeHtml(n.meter_limitation):""}</p>
    ${rows?`<table><thead><tr><th>Retailer</th><th>Plan</th><th>AUD/year incl. GST</th><th>Order</th></tr></thead><tbody>${rows}</tbody></table>`:
      "<p>No current comparison offers available for this example postcode.</p>"}</section>`;
}

function auNav() {
  return `<nav><a href="/data/">Electricity data</a> · <a href="/data/au/">Australia</a> ·
    ${Object.entries(AU_DATA_AREAS).map(([z,a])=>`<a href="/data/au/${z}/">${escapeHtml(a.name)}</a>`).join(" · ")}</nav>`;
}

function auShell(title, description, canonical, body, schema) {
  return `<!doctype html><html lang="en-AU"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapeHtml(title)}</title><meta name="description" content="${escapeHtml(description)}">
  <link rel="canonical" href="${AU_DATA_ORIGIN}${canonical}">
  <style>body{font:16px/1.5 system-ui,sans-serif;max-width:70rem;margin:auto;padding:1rem;color:#14251e;background:#fbfdfb}a{color:#145a3b}td,th{text-align:left;padding:.4rem;border-bottom:1px solid #dce5df}table{border-collapse:collapse;width:100%}article,section{margin-block:1.5rem}</style>
  </head><body><main>${body}</main><footer>${auNav()}</footer><script type="application/ld+json">${JSON.stringify(schema).replace(/</g,"\\u003c")}</script></body></html>`;
}

function auCheapest(data) {
  return data.offers.networks.flatMap(n=>n.offers.map(offer=>({
    ...offer, network:n.network, postcode:n.postcode,
  }))).reduce((best, offer)=>!best || offer.annual_supply_cost_aud < best.annual_supply_cost_aud ? offer : best, null);
}

// A yearly cost is an estimate: shown as "about", rounded down to ten dollars. Order and JSON use the exact figure.
function auYearCost(price) {
  return "about AUD "+new Intl.NumberFormat("en-AU").format(Math.floor(price/10)*10);
}

function auQuestions(data, city, region) {
  const {spot,free_hours:free}=data;
  const cheapest=auCheapest(data);
  const windows=[...new Set(free.offers.map(o=>{
    const w=o.free_import_window;
    return `${w.start_local}–${w.end_local_exclusive} (${w.timezone}, ${(w.days??[]).join(", ")})`;
  }))];
  return [
    windows.length && [`When is electricity free in ${city}?`,
      `Verified plans in ${region} list these local windows: ${windows.join("; ")}. Check the plan caps and eligibility for your postcode.`],
    free.offers.length && [`Which retailers offer free electricity in ${region}?`,
      `${[...new Set([...free.offers,...free.official_offers.flatMap(g=>g.retailers)].map(o=>o.retailer))].join(", ")}. Availability varies by plan and address.`],
    spot.state==="available" && [`What is the electricity spot price in ${city} right now?`,
      `${spot.price_c_kwh} AUD c/kWh wholesale (AEMO ${spot.zone.slice(3)}1), recorded ${spot.source_timestamp}. Retail charges and GST are separate.`],
    cheapest && [`What is the cheapest electricity plan in ${city}?`,
      `Cheapest electricity plan in ${city}: ${cheapest.name} by ${cheapest.supplier}, ${auYearCost(cheapest.annual_supply_cost_aud)}/year (${cheapest.network} network, 4,500 kWh/year). Lowest single-rate estimate including GST across the listed example postcodes. This offer was checked for postcode ${cheapest.postcode}.${cheapest.conditions?.length?" Conditions: "+cheapest.conditions.join(" "):""}`],
  ].filter(Boolean);
}

function auAreaHtml(data, slug) {
  const {name,timezone,spot,free_hours:free,offers}=data;
  const price=spot.state==="available"?`${escapeHtml(spot.price_c_kwh)} AUD c/kWh`:"currently unavailable";
  const active=offers.networks.filter(n=>n.offers.length);
  const example=active[0], freeWindow=free.offers[0]?.free_import_window;
  const city = AU_DATA_AREAS[slug].city;
  const regionLabel = ["nsw","act"].includes(slug) ? slug.toUpperCase() : name;
  const spotRegion = spot.zone.slice(3) + "1";
  const priceLed = slug === "tas" || slug === "act";
  const plansFirst = slug === "nsw";
  const title = plansFirst ? "Compare Electricity Plans in Sydney & NSW – Including Free Electricity | Elecz" :
    priceLed ? `${regionLabel} Electricity Prices Today & Plans` :
    `Free Electricity in ${regionLabel} | Electricity Prices & Plans`;
  const description = plansFirst ?
    "Compare electricity plans from providers in Sydney and NSW. See yearly cost estimates including GST for Ausgrid, Endeavour and Essential Energy, plus free electricity hours." :
    priceLed ?
    `Check today's AEMO ${spotRegion} wholesale electricity price for ${city} and compare single-rate electricity plans by network in ${regionLabel}.` :
    `Find verified free electricity hours in ${city} and ${regionLabel}, check today's AEMO wholesale electricity prices per kWh and compare plans by network.`;
  const schemes = ["Solar Sharer","Midday Power Saver"].filter(scheme=>free.offers.some(o=>o.plan_name.toLowerCase().includes(scheme.toLowerCase())));
  const timestamps=[spot.checked_at,free.checked_at,...offers.networks.map(n=>n.checked_at)].filter(Boolean).sort();
  const schema=auDataset(slug);
  if(timestamps.length) schema.dateModified=timestamps.at(-1);
  const questions=auQuestions(data,city,regionLabel);
  // NSW answers plan-comparison searches: the cheapest plan and the plan list come before free hours and spot prices.
  const cheapestFirst=([question])=>Number(question.startsWith("What is the cheapest"));
  if (plansFirst) questions.sort((a,b)=>cheapestFirst(b)-cheapestFirst(a));
  const faq={"@context":"https://schema.org","@type":"FAQPage",mainEntity:questions.map(([name,text])=>({
    "@type":"Question",name,acceptedAnswer:{"@type":"Answer",text},
  }))};
  const deals=`<section><h2>${plansFirst?"Electricity Providers and Plans in Sydney and NSW":`Current Electricity Deals in ${escapeHtml(regionLabel)}`}</h2><p>Electricity deals below show up to three of the lowest estimated annual costs Elecz found for each example postcode, at 4,500 kWh/year. For an address in ${escapeHtml(AU_DATA_AREAS[slug].city)} or elsewhere in ${escapeHtml(name)}, check the retailer’s electricity rates, daily supply charge and eligibility using your own postcode. ${auLink(offers.source,"Plan data source")}</p>
    ${offers.networks.map(n=>auNetworkHtml(n,timezone)).join("")}</section>`;
  const exampleText=example?`For ${escapeHtml(example.network)} at postcode ${example.postcode}, the lowest single-rate estimate Elecz found is ${escapeHtml(auYearCost(example.offers[0].annual_supply_cost_aud))}/year including GST at 4,500 kWh/year.`:"Current single-rate offers are unavailable for the sampled networks.";
  return auShell(title,description,`/data/au/${slug}/`,`<h1>${plansFirst?"Compare Electricity Plans in Sydney and NSW":escapeHtml(title)}</h1>
    ${plansFirst?`<p>${exampleText} <a href="/au/compare/">Compare using your own postcode and usage</a>.</p>${deals}`:""}
    <p>${freeWindow?`${free.offers.length} verified plans offer free electricity during specified hours. One example is ${escapeHtml(freeWindow.start_local)}–${escapeHtml(freeWindow.end_local_exclusive)} (${escapeHtml(freeWindow.timezone)}), subject to the plan conditions below.`:
      free.state==="no_verified_offers"?"No verified free electricity hours are listed for this area.":"Verified free electricity hours are currently unavailable."}
    Wholesale spot price now: <strong>${price}</strong> (AEMO).
    ${plansFirst?"":exampleText}</p>
    ${questions.map(([question,answer])=>`<section><h2>${escapeHtml(question)}</h2><p>${escapeHtml(answer)}</p></section>`).join("")}
    <p><a href="/data/au/${slug}.json">JSON data</a> · <a href="/au/compare/">Compare using your own postcode and usage</a></p>
    ${auComparedHtml(data.ordinary_vs_free_hours)}
    <section><h2>${escapeHtml(city)} Electricity Spot Price Now – AEMO ${escapeHtml(spotRegion)}</h2><p>${price}. ${auLink(spot.source,"AEMO source")} · Retrieved ${auTime(spot.checked_at,timezone)}.</p>
    ${spot.source_timestamp?`<p>Wholesale price ${spot.price_interval_end?"for the five minutes from":"recorded"}: ${auTime(spot.source_timestamp,timezone)}.</p>`:""}
    ${slug==="act"?"<p>ACT is priced in the NSW region of the National Electricity Market (AEMO region NSW1).</p>":""}
    <p>${spot.price_c_kwh<0?"The wholesale spot price is negative. Your total price including network charges, GST and retailer margin may still be positive. Free electricity hours depend on your retail plan.":
      "This wholesale price excludes network charges, GST and retailer margin."}</p></section>
    <section><h2>Free Electricity Hours in ${escapeHtml(city)} and ${escapeHtml(regionLabel)}${schemes.length?` — ${schemes.join(" and ")}`:""}</h2><p>Free electricity hours differ from off-peak electricity times. Check your plan’s local hours, eligibility and usage caps. Free usage applies under the plan conditions. Daily supply charges and usage charges outside the free window still apply.</p>
    ${free.offers.length?`<p>${AU_FREE_SCHEMES}</p><p><strong>${free.note}</strong></p>`:""}
    <p>List retrieved ${auTime(free.checked_at,timezone)}. ${auLink(free.source,"Plan data source")}</p>
    ${free.offers.length?free.offers.map(o=>auFreeHtml(o,timezone)).join(""):`<p>${free.state==="no_verified_offers"?"No verified offers are listed.":"Offer data is currently unavailable."}</p>`}${auOfficialHtml(free.official_offers,regionLabel)}</section>
    ${plansFirst?"":deals}`,questions.length?[schema,faq]:schema);
}

async function auDataRoute(request, url, render, ctx, token) {
  if (!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers:{Allow:"GET, HEAD"}});
  const match=/^\/data\/au\/([a-z]+)(\/|\.json)?$/.exec(url.pathname);
  const slug=match?.[1], area=slug&&Object.hasOwn(AU_DATA_AREAS,slug);
  if (url.pathname===AU_FREE_PATH || url.pathname==="/data/au" || (area&&!match[2])) return Response.redirect(url.origin+url.pathname+"/",301);
  const index=["/data/au/","/data/au/index.json"].includes(url.pathname);
  const free=[AU_FREE_PATH+"/",AU_FREE_PATH+".json"].includes(url.pathname);
  if(!index&&!area&&!free) return new Response("Not found",{status:404,headers:{"Cache-Control":"no-store"}});
  const json=url.pathname.endsWith(".json");
  const headers={"Content-Type":json?"application/json; charset=utf-8":"text/html; charset=utf-8",
    "Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
  if(request.method==="HEAD") return new Response(null,{headers});
  if(free){
    const read=await auFreeRead(url.origin,render,ctx,token);
    const regions=Object.entries(AU_DATA_AREAS).map(([slug,area])=>({
      slug,name:area.name,timezone:area.timezone,
      ordinary_vs_free_hours:auCompared(read.data,slug),
      official_offers:auOfficial(read.data,slug),
      offers:(read.data?.offers??[]).filter(o=>o.market==="AU_"+slug.toUpperCase() && o.free_import_window && Array.isArray(o.availability))
        .map(o=>({...o,order_url:auOrderLink(o,o.order?.url)})),
    }));
    const schemeRegions = [
      ["nsw", "Solar Sharer", "NSW"], ["qld", "Solar Sharer", "South East Queensland"],
      ["sa", "Solar Sharer", "South Australia"], ["vic", "Midday Power Saver", "Victoria"],
    ].filter(([slug,scheme])=>regions.find(r=>r.slug===slug).offers.some(o=>{
      const w=o.free_import_window;
      const minutes=t=>Number(t.slice(0,2))*60+Number(t.slice(3,5));
      return o.plan_name.includes(scheme) && w.max_kwh_per_day===24 &&
        (minutes(w.end_local_exclusive)-minutes(w.start_local)+1440)%1440===180;
    }));
    const summary=schemeRegions.length
      ? schemeRegions.map(([,scheme,region])=>`${scheme} in ${region}`).join("; ") +
        ". These official schemes offer three free hours and up to 24 kWh per day. Some retailers also have their own free-hours plans with other hours and limits. Check local times and eligibility below."
      : read.data ? "See the current verified free electricity hours by region below."
        : "Verified free electricity hours are temporarily unavailable.";
    const windows = ["nsw","vic","qld","sa"].map(slug=>{
      const region=regions.find(r=>r.slug===slug);
      const scheme=slug==="vic"?"Midday Power Saver":"Solar Sharer";
      const times=[...new Set(region.offers.filter(o=>o.plan_name.includes(scheme)).map(o=>{
        const w=o.free_import_window;
        return `${w.start_local}–${w.end_local_exclusive}`;
      }))];
      return `${slug==="nsw"?"NSW":region.name}: ${times.length?times.join(", ")+" local time":"no verified "+scheme+" hours in the current data"}`;
    });
    const retailers=[...new Set([...regions.flatMap(r=>r.offers).filter(o=>o.plan_name.includes("Solar Sharer")),
      ...regions.flatMap(r=>r.official_offers).filter(g=>g.scheme==="Solar Sharer Offer").flatMap(g=>g.retailers)]
      .map(o=>o.retailer).filter(Boolean))].sort();
    const otherCaps=[...new Set(regions.flatMap(r=>r.offers)
      .filter(o=>!/Solar Sharer|Midday Power Saver/.test(o.plan_name)).map(o=>o.free_import_window.max_kwh_per_day)
      .filter(Number.isFinite))].sort((a,b)=>a-b);
    const questions=[
      ["What time is free electricity available in NSW, Victoria, Queensland and South Australia?",
        read.data ? windows.join("; ")+". Check your retailer’s plan and postcode for eligibility." : "Verified hours are temporarily unavailable."],
      ["Which retailers offer the Solar Sharer Offer?",
        retailers.length ? retailers.join(", ")+". Availability varies by plan and address." :
          read.data?"The current data lists no verified Solar Sharer retailers.":"Verified retailer data is temporarily unavailable."],
      ["Do I need solar panels to get free electricity hours?",
        "You can get free electricity hours on Solar Sharer and Midday Power Saver without solar panels. These offers require a smart meter."],
      ["What is the daily free electricity limit?",
        "The Solar Sharer and Midday Power Saver offers described here provide up to 24 kWh of free electricity per day during the free hours."+
        (otherCaps.length?` Retailers’ own plans listed here allow ${otherCaps.join(", ")} kWh per day.`:"")+" Check the rules of your plan."],
    ];
    const costNote=regions.some(r=>r.ordinary_vs_free_hours.length)?AU_FREE_COMPARED_NOTE:AU_FREE_COST_NOTE;
    const faq={"@context":"https://schema.org","@type":"FAQPage",mainEntity:questions.map(([name,text])=>({
      "@type":"Question",name,acceptedAnswer:{"@type":"Answer",text},
    }))};
    const body=`<h1>${escapeHtml(AU_FREE_TITLE)}</h1><p>${escapeHtml(summary)}</p>
      <p>${AU_FREE_SCHEMES}</p>
      <p><strong>${costNote}</strong></p>
      <p><a href="${AU_FREE_PATH}.json">JSON data</a></p>
      ${questions.map(([question,answer])=>`<section><h2>${escapeHtml(question)}</h2><p>${escapeHtml(answer)}</p></section>`).join("")}
      ${regions.map(r=>`<section><h2>${escapeHtml(r.name)}</h2><a href="/data/au/${r.slug}/">Local prices and plans</a>
      ${auComparedHtml(r.ordinary_vs_free_hours).replace(/<(\/?)h3>/g,"<$1h4>").replace(/<(\/?)h2>/g,"<$1h3>")}
      ${r.offers.length?r.offers.map(o=>auFreeHtml(o,r.timezone)).join(""):read.data?"<p>No verified offers in the current dataset.</p>":"<p>Offer data is unavailable.</p>"}${auOfficialHtml(r.official_offers,r.name)}</section>`).join("")}`;
    return new Response(json?JSON.stringify({state:read.data?.state??"unavailable",checked_at:read.checked_at,
      overall_cost_assessed:false,note:costNote,
      source:AU_DATA_ORIGIN+"/signal/free-electricity-hours",regions}):auShell(AU_FREE_TITLE,"Get 3 free hours daily: Solar Sharer in NSW, SE Queensland and SA, Midday Power Saver in Victoria. Free times, 24 kWh limit and retailers, updated daily.",AU_FREE_PATH+"/",body,
      [{"@context":"https://schema.org","@type":"Dataset",name:AU_FREE_TITLE,...AU_DATA_ATTRIBUTION,
        description:"Verified free electricity hours in Australia: Solar Sharer Offer in NSW, South East Queensland and South Australia, and Victoria’s Midday Power Saver, with local times, daily limits and retailers. Updated daily.",
        url:AU_DATA_ORIGIN+AU_FREE_PATH+"/",distribution:{"@type":"DataDownload",encodingFormat:"application/json",contentUrl:AU_DATA_ORIGIN+AU_FREE_PATH+".json"}},faq]),{headers});
  }
  if(index){
    const catalog=auCatalog();
    const shared={free:auFreeRead(url.origin,render,ctx,token),offers:auDataOfferPackage(render, token)};
    const regions=await Promise.all(Object.keys(AU_DATA_AREAS).map(async slug=>{
      const data=await auAreaData(slug,url.origin,render,ctx,token,shared);
      return {slug,name:data.name,timezone:data.timezone,spot:data.spot,free_offer_count:data.free_hours.state==="unavailable"?null:data.free_hours.offers.length,
        cheapest:auCheapest(data)};
    }));
    return new Response(json?JSON.stringify({...catalog,regions}):auShell("Australian electricity data: prices, free hours and plans",
      "Current AEMO prices, verified free electricity hours and single-rate offers by state and territory.",
      "/data/au/",`<h1>Australian electricity data</h1><p><a href="${AU_FREE_PATH}/">Free electricity hours in Australia</a></p>
      <table><thead><tr><th>Region</th><th>Wholesale spot now</th><th>Verified free-hour plans</th><th>Lowest sampled single-rate offer at 4,500 kWh/year</th></tr></thead><tbody>
      ${regions.map(r=>`<tr><th><a href="/data/au/${r.slug}/">${escapeHtml(r.name)}</a></th>
      <td>${r.spot.price_c_kwh===null?"Unavailable":escapeHtml(r.spot.price_c_kwh)+" AUD c/kWh<br><small>"+auTime(r.spot.source_timestamp,r.timezone)+"</small>"}</td>
      <td>${r.free_offer_count??"Unavailable"}</td>
      <td>${r.cheapest?escapeHtml(`${r.cheapest.name} by ${r.cheapest.supplier}, ${auYearCost(r.cheapest.annual_supply_cost_aud)}/year (${r.cheapest.network}, ${r.cheapest.postcode})`)+auConditions(r.cheapest):"Unavailable"}</td></tr>`).join("")}</tbody></table>
      <p><a href="/data/au/index.json">Australian dataset catalogue (JSON)</a></p>`,catalog),{headers});
  }
  const data=await auAreaData(slug,url.origin,render,ctx,token);
  return new Response(json?JSON.stringify(data):auAreaHtml(data,slug),{headers});
}

const EU_COLORS = [
  [10,"#1d5f8a","white","Under 10¢"],[18,"#7fb3d5","#0b2233","10–18¢"],
  [24,"#e6dbb4","#14211b","18–24¢"],[30,"#f2a65e","#2a1606","24–30¢"],
  [Infinity,"#b8441a","white","30¢ and over"],[null,"white","#485851","No data / GB retail"],
  [null,"#eceeea","#485851","Not covered"]
];

function euValid(data,labels) {
  const age=Date.now()-Date.parse(data?.as_of);
  const rows=data?.zones;
  return age>=-5000 && age<86400000 && Array.isArray(rows) && rows.length===44 &&
    new Set(rows.map(r=>r.zone)).size===44 && rows.every(r=>{
      const gb=r.zone==="GB";
      return Object.hasOwn(labels,r.zone) && typeof r.name==="string" &&
        r.unit===(gb?"GBP p/kWh":"EUR c/kWh") && r.price_type===(gb?"retail":"wholesale") &&
        r.stale===(r.price===null) && (r.stale||Number.isFinite(r.price)) &&
        (r.tomorrow_avg===null||(!gb&&Number.isFinite(r.tomorrow_avg))) &&
        /^\d{4}-\d{2}-\d{2}$/.test(r.tomorrow_date);
    });
}

async function euSnapshot(url,render,ctx,token,labels) {
  const key=url.origin+"/__elecz-cache/eu-map-v1";
  let last;
  try {
    const hit=await caches.default.match(key);
    if(hit) {
      const data=await hit.json();
      if(euValid(data,labels)) last=data;
    }
  } catch {}
  const fresh=d=>Date.now()-Date.parse(d.as_of)<300000 &&
    Math.floor(Date.now()/1800000)===Math.floor(Date.parse(d.as_of)/1800000);
  if(last&&fresh(last)) return {data:last};
  try {
    const response=await fetch(render+"/signal/eu-zones",{
      headers:auDataHeaders(token),redirect:"manual",signal:AbortSignal.timeout(6000)
    });
    if(!response.ok) throw Error();
    const data=await response.json();
    if(!euValid(data,labels)||!fresh(data)||!data.zones.some(r=>r.zone!=="GB"&&r.price!==null))
      throw Error();
    ctx.waitUntil(caches.default.put(key,new Response(JSON.stringify(data),{
      headers:{"Cache-Control":"public, max-age=86400","Content-Type":"application/json"}
    })).catch(()=>{}));
    return {data};
  } catch {
    return {data:last,archive:true};
  }
}

function euMapHtml({data,archive},svg,labels,mode,tomorrow) {
  const home=mode==="home", embed=mode==="embed", display=mode==="display";
  const stamp=data.as_of.slice(0,16).replace("T"," ")+" UTC";
  const rows=data.zones.map(r=>({...r,value:r.zone==="GB"?null:tomorrow?r.tomorrow_avg:r.price}));
  const sorted=rows.filter(r=>r.value!==null).sort((a,b)=>a.value-b.value||a.zone.localeCompare(b.zone));
  const low=sorted[0],high=sorted.at(-1);
  const fmt=v=>v===null?"—":String(Number(v.toFixed(4)));
  const short=v=>v===null?"—":Number(v.toFixed(1))===0 && v!==0 ? (v<0?"−<0.1":"<0.1") : v.toFixed(1);
  const name=r=>escapeHtml(r.name);
  const summary=sorted.length<2?"Not enough prices for a comparison.":
    low.value===high.value?`All available zones have the same price of ${fmt(low.value)}¢/kWh.`:
    `The cheapest is <b>${name(low)} at ${fmt(low.value)}¢/kWh</b> and the most expensive is <b>${name(high)} at ${fmt(high.value)}¢/kWh</b>.`;
  const compare=sorted.length<2?"":low.value>0?
    `${(high.value/low.value).toFixed(1)}× between the highest and lowest prices.`:
    `${fmt(high.value-low.value)}¢/kWh difference. A ratio is undefined or misleading at zero or below.`;
  const list=(title,items)=>`<h2>${title}</h2>${items.slice(0,5).map(r=>`<div class="row"><span>${name(r)}</span><b>${fmt(r.value)}¢</b></div>`).join("")}`;
  const indexed=new Map(rows.map(r=>[r.zone,r]));
  let text="";
  const map=svg.replace(/id="zone-([A-Z0-9-]+)" fill="white"/g,(_,zone)=>{
    const r=indexed.get(zone),[x,y]=labels[zone];
    const [,fill,ink]=r.value===null?EU_COLORS[5]:EU_COLORS.find(c=>r.value<c[0]);
    const price=zone==="GB"?"retail":short(r.value);
    const title=escapeHtml(r.name+" · "+(zone==="GB"?"Octopus Agile":r.value===null?"No data":fmt(r.value)+" EUR c/kWh"));
    text+=`<g transform="translate(${x} ${y})"><title>${title}</title><text fill="${ink}" stroke="${fill}" stroke-width="5" paint-order="stroke" font-size="${zone.length>4?14:16}" font-weight="750">${zone}</text><text y="17" fill="${ink}" stroke="${fill}" stroke-width="5" paint-order="stroke" font-size="${price.length>5?13:16}">${price}</text></g>`;
    return `id="zone-${zone}" fill="${fill}" stroke="${r.value===null?"#9ca8a4":"white"}"`;
  }).replace("</svg>",`<g text-anchor="middle" font-family="Arial,sans-serif">${text}</g></svg>`);
  const legend=EU_COLORS.map(([,fill,,label])=>`<span><i style="background:${fill}"></i>${label}</span>`).join("");
  const heading=archive?"Electricity prices across Europe, archived snapshot":
    tomorrow?"Electricity prices across Europe, tomorrow":"Electricity prices across Europe, right now";
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Electricity Prices in Europe – Live Map | Elecz</title>
<meta name="description" content="Compare hourly wholesale electricity prices across Europe on a live map. See the cheapest zones now and tomorrow’s daily averages in euro cents per kWh.">
<link rel="canonical" href="https://elecz.com/eu/">
${home?"":'<meta name="robots" content="noindex">'}
${home?"":'<meta http-equiv="refresh" content="300">'}
<style>
*{box-sizing:border-box}body{margin:0;color:#14211b;background:#f6f7f4;font:16px/1.48 system-ui,sans-serif;font-variant-numeric:tabular-nums}
a{color:#145575;text-underline-offset:3px}nav{background:white;border-bottom:1px solid #e1e6de}main,nav div{max-width:1280px;margin:auto;padding:20px 3%}
nav div,.bar,.row,.legend{display:flex;align-items:center;gap:18px;flex-wrap:wrap}nav strong{margin-right:auto;font-size:23px}nav strong a{text-decoration:none;color:inherit}
header{max-width:870px;margin:26px 0 34px}small,.bar,.legend,footer{font-size:13px;color:#42554c}header small{font-weight:700;letter-spacing:.08em;text-transform:uppercase}
h1{font-size:clamp(35px,4.2vw,56px);letter-spacing:-.035em;line-height:1.07;margin:12px 0}header p{font-size:19px;margin:14px 0}
.panel,article{background:white;border:1px solid #e4e9e3;border-radius:20px;padding:clamp(12px,2.4vw,32px)}
.grid,.cards{display:grid;grid-template-columns:minmax(0,2.55fr) minmax(250px,1fr);gap:30px}
.bar,.row{justify-content:space-between}.bar{margin-bottom:14px;gap:8px}.tabs{display:flex;background:#eef1eb;padding:4px;border-radius:10px}
.tabs a,.button{padding:10px 13px;border-radius:7px;text-decoration:none;color:inherit;font-weight:650}
.tabs .on,.button,.dark{background:#14211b;color:white}.button{display:block;text-align:center;margin-top:16px}
.map{background:#f7f9f6;border-radius:12px;overflow:auto}svg{display:block;width:100%;height:auto;max-height:88vh}
.legend{gap:8px 14px;padding-top:16px;font-size:12px}.legend i{display:inline-block;width:14px;height:14px;border:1px solid #0002;border-radius:3px;margin-right:5px;vertical-align:middle}
h2{font-size:21px;line-height:1.2;margin:0 0 12px}.row{padding:9px 0;border-bottom:1px solid #edf0ec;font-size:15px;gap:6px}.row+h2{margin-top:24px}
aside p,.warn{background:#edf4f6;padding:16px;border-radius:10px}.warn{background:#fff1cd;color:#653d00}
.cards{grid-template-columns:repeat(3,1fr);gap:16px;margin:24px 0}textarea{width:100%;background:#24362d;color:white;border:0;border-radius:8px;padding:10px}
.table{overflow:auto}table{width:100%;border-collapse:collapse;text-align:left}td,th{padding:10px;border-bottom:1px solid #e4e9e3}td:nth-last-child(-n+2){text-align:right}footer{padding:18px 0}
.embed,.display{background:white}.embed main,.display main{max-width:none;padding:8px;text-align:center}.embed .legend,.display .legend{justify-content:center;padding:6px}
.embed svg,.display svg{height:calc(100dvh - 100px);max-height:none}.display svg{height:calc(100dvh - 124px)}
@media(max-width:850px){.grid,.cards{grid-template-columns:1fr}.home svg{min-width:620px}.home .map{max-height:80vh}.home svg{max-height:none}nav div{gap:10px;font-size:13px}.embed svg{height:calc(100dvh - 145px)}}
</style></head><body class="${mode}">
${home?'<nav><div><strong><a href="/">elecz</a></strong><a href="/us/">US map</a><a href="/data/">Data</a><a href="/docs/">API</a><a href="/mcp">MCP</a></div></nav>':""}
<main>${archive?`<div class="warn" role="alert">Live prices unavailable. Last successful snapshot from ${stamp}. These prices are historical.</div>`:""}
${home?`<header><small>Europe · Day-ahead market · ${stamp}</small><h1>${heading}</h1>
<p>${tomorrow?"Daily averages for tomorrow in each zone’s local time.":"Wholesale prices for the hour starting "+data.as_of.slice(11,13)+":00 UTC."} ${summary}</p>
<small>${sorted.length} of 43 wholesale zones available · Great Britain excluded</small></header>
<div class="panel grid"><section><div class="bar"><div class="tabs"><a class="${tomorrow?"":"on"}" href="/eu/">Now</a><a class="${tomorrow?"on":""}" href="/eu/?day=tomorrow">Tomorrow (daily average)</a></div>
<span>€ cents per kWh · excl. taxes and network fees</span></div>`:display?`<h2>${heading} · ${stamp}</h2>`:""}
<div class="map">${map}</div><div class="legend">${home?"":"<b>EUR c/kWh</b>"}${legend}</div>
<small>Map data: Natural Earth · ${home?"Approximate zone boundaries":`<a href="https://elecz.com/eu/" target="_blank" rel="noopener">Source: Elecz</a> · ${stamp}`}</small>
${home?`</section><aside>${list("Cheapest",sorted)}${list("Most expensive",sorted.slice().reverse())}
<p><b>${compare}</b> ${sorted.length?"Prices can differ when transmission capacity between zones is limited.":"No complete data available for this period."}</p>
<a class="button" href="/eu/display">Open full-screen display ↗</a></aside></div>
<div class="cards"><article><h2>What you pay is more</h2>Wholesale prices exclude network fees, taxes and supplier margins. Your household tariff may also be fixed.</article>
<article><h2>When is it cheapest?</h2>Find the best time to run appliances or charge your car.<p><a href="/cheapest-hours/">Cheapest hours by zone →</a></p></article>
<article class="dark"><h2>Embed this map</h2>Free to use. Refreshes every five minutes.<textarea readonly rows="5" aria-label="Map embed code">&lt;iframe src="https://elecz.com/eu/embed" width="100%" height="760" title="Electricity prices across Europe – Source: Elecz"&gt;&lt;/iframe&gt;</textarea></article></div>
<article class="table"><h2>Electricity prices by zone</h2><table><thead><tr><th>Zone</th><th>Market</th><th>Unit</th><th>${archive?"At snapshot":"Now"}</th><th>Tomorrow (local daily average)</th></tr></thead>
<tbody>${rows.map(r=>`<tr><th>${r.zone}</th><td>${name(r)}${r.zone==="GB"?" · Octopus Agile retail (region C)":""}</td><td>${r.unit}</td><td>${fmt(r.price)}</td><td>${fmt(r.tomorrow_avg)}${r.tomorrow_avg===null?"":" · "+r.tomorrow_date}</td></tr>`).join("")}</tbody></table></article>
<footer>Source: ENTSO-E day-ahead hourly averages in euro cents per kWh. A dash indicates missing or incomplete data. Great Britain shows a half-hour retail rate in pence, excluded from rankings. Luxembourg shares Germany’s price. <a href="/signal/eu-zones">JSON data</a></footer>`:""}
</main></body></html>`;
}

async function euRoute(request,url,env,ctx,render) {
  const api=url.pathname==="/signal/eu-zones";
  const mode=url.pathname.endsWith("/embed")?"embed":url.pathname.endsWith("/display")?"display":"home";
  const headers=new Headers({"Content-Type":api?"application/json":"text/html; charset=utf-8",
    "Cache-Control":"no-store","Content-Security-Policy":"frame-ancestors "+(mode==="embed"?"*":"'none'")});
  if(mode!=="home") headers.set("X-Robots-Tag","noindex");
  if(!["GET","HEAD"].includes(request.method)) return new Response(null,{status:405,headers});
  const reply=(body,status=200)=>new Response(request.method==="HEAD"?null:body,{status,headers});
  try {
    if(api){
      const response=await fetch(render+"/signal/eu-zones",{redirect:"manual",signal:AbortSignal.timeout(6000)});
      if(!response.ok) throw Error();
      headers.set("Access-Control-Allow-Origin","*");
      headers.set("Cache-Control",response.headers.get("Cache-Control")||"no-store");
      return reply(await response.text());
    }
    const asset=async path=>{
      const response=await env.ASSETS.fetch(new Request(url.origin+path));
      if(!response.ok) throw Error();
      return response.text();
    };
    const [svg,json]=await Promise.all([asset("/eu-map.svg"),asset("/eu-labels.json")]);
    const labels=JSON.parse(json);
    if(!svg.startsWith("<svg")||Object.keys(labels).length!==44) throw Error();
    const snapshot=await euSnapshot(url,render,ctx,env.ELECZ_USAGE_INTERNAL_TOKEN,labels);
    if(!snapshot.data) throw Error();
    return reply(euMapHtml(snapshot,svg,labels,mode,mode==="home"&&url.searchParams.get("day")==="tomorrow"));
  } catch {
    return reply(api?'{"error":"eu_zones_unavailable"}':'<!doctype html><meta http-equiv="refresh" content="300"><p>European prices temporarily unavailable. Retrying in five minutes.</p>',503);
  }
}

// Finnish supplier pages. Cache only the anonymous Core payload, never visit labels.
const FI_SELLERS = {
  "aalto-energia": { name: "Aalto Energia", genitive: "Aalto Energian", lead: "spot" },
  oomi: { name: "Oomi", genitive: "Oomin", lead: "fixed_24" },
  fortum: { name: "Fortum", genitive: "Fortumin", lead: "fixed_24" },
  "vihrea-alyenergia": { name: "Vihreä Älyenergia", genitive: "Vihreän Älyenergian", lead: "spot" },
};
const FI_MODELS = { spot: "Pörssisähkö", fixed_24: "Kiinteä 24 kk" };
const FI_SOURCES = {
  google: ["google.fi", "google.com"],
  bing: ["bing.com"],
  duckduckgo: ["duckduckgo.com"],
  ecosia: ["ecosia.org"],
  yahoo: ["yahoo.com"],
  chatgpt: ["chatgpt.com", "chat.openai.com"],
  claude: ["claude.ai"],
  gemini: ["gemini.google.com"],
  copilot: ["copilot.microsoft.com"],
  perplexity: ["perplexity.ai"],
  grok: ["grok.com"],
  "meta-ai": ["meta.ai"],
  facebook: ["facebook.com", "fb.com"],
  instagram: ["instagram.com"],
  reddit: ["reddit.com"],
  x: ["x.com", "t.co", "twitter.com"],
  youtube: ["youtube.com", "youtu.be"],
  cheapesthours: ["cheapesthours.com"],
  botcentrum: ["botcentrum.com"],
  elecz: ["elecz.com"],
};

function sellerSource(request) {
  const tag = new URL(request.url).searchParams.get("utm_source")?.toLowerCase();
  if (Object.hasOwn(FI_SOURCES, tag)) return tag;
  try {
    const host = new URL(request.headers.get("Referer")).hostname;
    // Prefer specific subdomains such as Gemini over the parent search engine.
    for (const [source, domains] of Object.entries(FI_SOURCES).reverse()) {
      if (domains.some((domain) => host === domain || host.endsWith("." + domain))) return source;
    }
    return "other";
  } catch {
    return "unknown";
  }
}

function sellerLink(offer, slug, ref) {
  const name = escapeHtml(offer.product_name);
  const target = fiOfferLink(offer.go_url);
  if (!target) return name;
  const url = new URL(target);
  if (
    url.pathname !== "/go/" + offer.supplier_id ||
    url.searchParams.get("offer_id") !== offer.elecz_offer_id
  )
    return name;
  url.searchParams.set("page", "fi-" + slug);
  url.searchParams.set("ref", ref);
  const ad = offer.is_affiliate !== false;
  return `<a href="${escapeHtml(url.href)}" rel="${ad ? "sponsored noopener" : "noopener"}">${name}</a>${ad ? " <small>mainoslinkki</small>" : ""}`;
}

function sellerTable(caption, headers, rows) {
  if (!rows.length) return "";
  return `<div class="scroll" tabindex="0" role="region" aria-label="${escapeHtml(caption)}"><table>
    <caption>${escapeHtml(caption)}</caption><thead><tr>${headers.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([label, ...cells]) => `<tr><th scope="row">${label}</th>${cells.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody>
  </table></div>`;
}

function sellerRank(g) {
  const { rank } = g.seller;
  return rank && g.supplier_count ? `sijalla ${rank}/${g.supplier_count}` : "";
}

const sellerCompany = (offer) => escapeHtml(String(offer.supplier_name).replace(/\s+(Oy|Oyj|Ab|Oy Ab)$/i, ""));

function sellerCatalogue(data, link, genitive, stale) {
  const rows = [],
    restricted = [];
  let obligation = false;
  for (const o of data.offers) {
    if (o.product_name.startsWith("Toimitusvelvollinen")) {
      obligation = true;
      continue;
    }
    if (o.audience_restricted) {
      restricted.push(`<li>${link(o)}</li>`);
      continue;
    }
    const priced = (o.price_periods || []).filter(
      (p) => fiNumeric(p.amount) && ["PER_KWH", "PER_MONTH"].includes(p.unit),
    );
    const energy = priced.filter(p => p.type === "energy");
    const packaged = o.pricing_model === "fixed" && energy.some(p => p.amount === 0);
    // The null consumption-effect marker accompanies even a known hybrid base rate.
    const unresolved = o.pricing_model === "hybrid" &&
      (!energy.length || energy.some(p => p.condition_is_structured === false));
    const parts = packaged || unresolved ? priced.filter(p => p.type === "fixed_fee" && p.unit === "PER_MONTH") : priced;
    if (!parts.length && !packaged && !unresolved) continue;
    const starts = [...new Set(parts.map((p) => p.valid_from_contract_month || 1))].sort((a, b) => a - b);
    const periods = starts.map((month) => {
      const current = parts.filter(
        (p) =>
          (p.valid_from_contract_month || 1) <= month &&
          (!p.valid_until_contract_month || month <= p.valid_until_contract_month),
      );
      const end = Math.min(...current.map((p) => p.valid_until_contract_month || Infinity));
      const when = end === month ? `${month}. kuukausi` : end !== Infinity ? `${month}–${end} kk` : month > 1 ? `${month}. kuukaudesta` : "";
      const energy = current.filter((p) => p.unit === "PER_KWH");
      const rates = energy.map((p) => (p.type === "margin" ? "Pörssihinta + " : "") + FI_NUMBER(p.amount * 100) + " snt/kWh");
      if (energy.length > 1) rates.push("Hinta riippuu ajankohdasta");
      for (const p of current) if (p.unit === "PER_MONTH") rates.push((p.amount ? FI_NUMBER(p.amount) : "0") + " €/kk");
      return (when ? `<strong>${when}</strong><br>` : "") + rates.join("<br>");
    });
    let label = link(o);
    if (packaged) label += "<br><span>Kuukausihinta sisältää sähkön pakettiin kuuluvaan määrään asti.</span>";
    if (unresolved) label += "<br><span>Katso energiahinta myyjän sivulta.</span>";
    if (o.new_customers_only) label += "<br><span>Vain uusille asiakkaille</span>";
    if (o.pricing_model === "hybrid") label += "<br><span>Hybridisopimus. Kulutusvaikutus muuttaa hintaa.</span>";
    if (o.consumption_min_kwh) label += `<br><span>Vähintään ${FI_KWH.format(o.consumption_min_kwh)} kWh/v</span>`;
    if (o.consumption_max_kwh) label += `<br><span>Enintään ${FI_KWH.format(o.consumption_max_kwh)} kWh/v</span>`;
    // A price known to differ from the seller's own text is not shown as fact.
    if (o.evidence_status === "differs") rows.push([label, "Katso hinta myyjän sivulta", "—"]);
    else rows.push([label, periods[0] || "—", periods.slice(1).join("<br>") || "—"]);
  }
  let body = sellerTable("Hinnat sopimuskaudella", ["Sopimus", "Aluksi", "Sen jälkeen"], rows);
  if (restricted.length) body += `<h3>Vain rajatulle ryhmälle, esimerkiksi opiskelijoille</h3><ul>${restricted.join("")}</ul>`;
  if (obligation) body += `<p>Lisäksi yhtiöllä ${stale ? "oli" : "on"} toimitusvelvollisuuteen kuuluvia sopimuksia. Ne koskevat vain asiakkaita sen omalla vastuualueella.</p>`;
  return body ? `<section id="tarjoukset"><h2>${genitive} sopimusten hinnat</h2>${body}</section>` : "";
}

function sellerContent(data, ref, stale, date) {
  const { slug, groups } = data;
  const { name, genitive, lead } = FI_SELLERS[slug];
  const models = [lead, lead === "spot" ? "fixed_24" : "spot"];
  const group = (model, kwh = 5500) =>
    groups.find((g) => g.group === model && g.annual_consumption_kwh === kwh);
  const link = (o) => sellerLink(o, slug, ref);
  const priced = (o) => fiNumeric(o?.year_1_cost_eur);
  const both = (o) => priced(o) && fiNumeric(o.year_2_cost_eur);
  // Yearly costs are estimates: show whole tens and derive every difference and sum from the shown figures.
  const tens = (n) => Math.floor(n / 10) * 10;
  const euro = (n) => FI_KWH.format(tens(n)) + "\u00a0€";
  const diff = (g) => tens(g.seller.cheapest.year_1_cost_eur) - tens(g.cheapest.year_1_cost_eur);
  const comparable = (g) => priced(g?.seller?.cheapest) && priced(g.cheapest);
  const primary = group(lead);
  const catalogue = sellerCatalogue(data, link, genitive, stale);
  const verb = stale ? "oli" : "on";
  const contract = (model) => (model === "spot" ? "pörssisähkö" : "kiinteä 24 kuukauden sopimus");
  let html = stale
    ? `<aside>Tiedot ovat vanhentuneet. Hinnat tarkistettiin ${date} ja ovat voineet muuttua.</aside>`
    : "";
  html += `<h1>${genitive} sähkösopimukset: onko ${name} edullinen?</h1>`;
  let description = `${genitive} sähkösopimusten hinnat ja ehdot. Tiedot tarkistettiin ${date}.`;
  if (comparable(primary)) {
    const own = primary.seller.cheapest,
      rank = primary.seller.rank;
    const verdict =
      stale || !rank
        ? ""
        : rank === 1
          ? " on nyt halvin"
          : rank <= 3 || diff(primary) <= 10
            ? " on halvimpien joukossa"
            : " ei ole nyt halvin";
    const market = lead === "spot" ? "pörssisähkössä" : "kiinteissä 24 kuukauden sopimuksissa";
    const basis = `kun kulutus on ${FI_KWH.format(primary.annual_consumption_kwh)} kWh vuodessa`;
    const gap = diff(primary);
    const cost = euro(own.year_1_cost_eur);
    description = `${genitive} ${contract(lead)} ${verb} noin ${cost} ensimmäisenä vuonna, ${basis}. ${rank === 1 ? `Se ${verb} vertailun halvin` : `Vertailun halvin ${verb} noin ${euro(primary.cheapest.year_1_cost_eur)}`}.`;
    html += `<p class="lead">${verdict ? name + verdict + " " + market + ", " + basis + ". " : `Laskelman vuosikulutus ${verb} ${FI_KWH.format(primary.annual_consumption_kwh)} kWh. `}${escapeHtml(own.product_name).replace(/!$/, "")} ${stale ? "maksoi" : "maksaa"} ensimmäisenä vuonna noin ${cost}.`;
    if (data.offers.find((o) => o.elecz_offer_id === own.elecz_offer_id)?.new_customers_only)
      html += ` Tarjous ${stale ? "koski" : "koskee"} vain uusia asiakkaita.`;
    if (rank !== 1 && gap > 0)
      html += ` Halvin vastaava sopimus ${stale ? "maksoi" : "maksaa"} noin ${euro(primary.cheapest.year_1_cost_eur)}, eli noin ${euro(gap)} vähemmän.`;
    const other = group(models[1]);
    if (comparable(other))
      html += ` ${genitive} ${contract(models[1])} ${verb} noin ${euro(other.seller.cheapest.year_1_cost_eur)} ensimmäisenä vuonna, ja halvin vastaava sopimus noin ${euro(other.cheapest.year_1_cost_eur)}.`;
    html += "</p>";
    if (!stale && rank) {
      html += `<p>${name} on ${lead === "spot" ? "pörssisähkössä" : "kiinteissä 24 kuukauden sopimuksissa"} <strong>${sellerRank(primary)}</strong>.`;
      html += "</p>";
    }
  }
  html += `<p>Elecz on riippumaton vertailu, ei ${genitive} oma sivu.</p>
    <p>Tarkistettu ${date}. Hinnat sisältävät arvonlisäveron. Sähkönsiirto ja sähkövero eivät sisälly hintoihin.</p>`;
  const compare = '<a href="/fi/sahkosopimukset/">Katso halvimmat sopimukset</a>';
  const offers = catalogue ? `<a href="#tarjoukset">Katso ${genitive} tarjoukset</a>` : "";
  html += `<div class="actions">${!stale && primary?.seller?.rank > 0 && primary.seller.rank <= 3 ? offers + compare : compare + offers}</div>
    <p class="notice">Elecz voi saada palkkion, jos teet sopimuksen linkin kautta. Palkkio ei vaikuta järjestykseen.</p>`;

  let savings = "";
  for (const model of models) {
    const rows = [],
      limits = [];
    for (const { kwh } of FI_PROFILES) {
      const g = group(model, kwh);
      if (!g) continue;
      if (!comparable(g)) {
        const eligible = data.offers.filter(
          (o) =>
            !o.audience_restricted &&
            (model === "spot"
              ? o.pricing_model === "spot"
              : o.pricing_model === "fixed" && o.duration_months === 24),
        );
        if (
          !g.seller?.cheapest &&
          eligible.length &&
          eligible.every(
            (o) =>
              (o.consumption_max_kwh != null && kwh > o.consumption_max_kwh) || kwh < o.consumption_min_kwh,
          )
        ) {
          limits.push(
            `<p>${FI_KWH.format(kwh)} kWh:n vuosikulutus ${stale ? "jäi" : "jää"} ${genitive} ${model === "spot" ? "pörssisopimusten" : "kiinteiden 24 kuukauden sopimusten"} kulutusrajojen ulkopuolelle.</p>`,
          );
        }
        continue;
      }
      const cells = [
        FI_KWH.format(kwh) + " kWh",
        euro(g.seller.cheapest.year_1_cost_eur),
        euro(g.cheapest.year_1_cost_eur) +
          "<br>" +
          sellerCompany(g.cheapest) +
          "<br>" +
          link(g.cheapest),
        euro(diff(g)),
      ];
      if (!stale) {
        cells.push(g.seller.rank ? `${g.seller.rank}/${g.supplier_count}` : "—");
      }
      rows.push(cells);
    }
    const columns = ["Kulutus/v", name, "Halvin", "Ero"];
    if (!stale) columns.push("Sija");
    savings += sellerTable(FI_MODELS[model] + " · arvio ensimmäisestä vuodesta", columns, rows) + limits.join("");
  }
  if (savings)
    html += `<section><h2>${stale ? "Paljonko omalla kulutuksellasi saattoi säästää?" : "Paljonko voit säästää omalla kulutuksellasi?"}</h2>${savings}</section>`;

  const spot = group("spot");
  const years = (o) => [
    euro(o.year_1_cost_eur),
    euro(o.year_2_cost_eur),
    euro(tens(o.year_1_cost_eur) + tens(o.year_2_cost_eur)),
  ];
  const campaigns = [
    [name, spot?.seller?.cheapest],
    ["Ensimmäisen vuoden halvin", spot?.seller?.rank === 1 ? null : spot?.cheapest],
    ["Kahden vuoden halvin", spot?.cheapest_two_years],
  ].filter(([, o]) => both(o));
  if (campaigns.length) {
    const rows = campaigns.map(([label, o], i) => [label + "<br>" + (i ? sellerCompany(o) + "<br>" : "") + link(o), ...years(o)]);
    const o = campaigns[0][1];
    const two = spot?.cheapest_two_years;
    const change = tens(o.year_2_cost_eur) - tens(o.year_1_cost_eur);
    html +=
      `<section><h2>${stale ? "Mitä tarjouksen jälkeen tapahtui?" : "Mitä tapahtuu tarjouksen jälkeen?"}</h2>` +
      sellerTable("Pörssisähkö · 5 500 kWh/v", ["Sopimus", "Vuosi 1", "Vuosi 2", "Yhteensä"], rows) +
      `<p>${escapeHtml(o.product_name).replace(/!$/, "")} ${stale ? "maksoi" : "maksaa"} laskelmassa toisena vuonna ${change ? "noin " + euro(Math.abs(change)) + (change > 0 ? " enemmän" : " vähemmän") : "saman verran"} kuin ensimmäisenä.${both(two) ? ` Kahden vuoden aikana halvin ${verb} ${sellerCompany(two)}, yhteensä noin ${euro(tens(two.year_1_cost_eur) + tens(two.year_2_cost_eur))}.` : ""}</p></section>`;
  }
  html += catalogue;
  let rivalName;
  const rivals = [],
    verdicts = [];
  for (const model of models) {
    const g = group(model);
    // Older cached responses only have Oomi. It cannot be Oomi's own rival.
    const comparison = g?.rival ?? (slug === "oomi" ? null : g?.oomi);
    const own = g?.seller?.cheapest, rival = comparison?.cheapest;
    if (!priced(own) || !priced(rival) || own.supplier_id === rival.supplier_id) continue;
    const expected = slug === "oomi" ? "Helen" : "Oomi";
    if (g.rival && comparison.name !== expected) continue;
    rivalName = escapeHtml(comparison.name || expected);
    const less = tens(own.year_1_cost_eur) - tens(rival.year_1_cost_eur);
    const where = model === "spot" ? "Pörssisähkössä" : "Kiinteässä 24 kuukauden sopimuksessa";
    verdicts.push(less ? `${where} halvempi ${verb} ${less > 0 ? rivalName : name}, ero noin ${euro(Math.abs(less))} ensimmäisenä vuonna.` : `${where} hinta ${verb} ensimmäisenä vuonna samaa tasoa.`);
    for (const [label, o] of [
      [name, own],
      [rivalName, rival],
    ]) {
      rivals.push([
        FI_MODELS[model] + " · " + label + "<br>" + link(o),
        euro(o.year_1_cost_eur),
        both(o) ? euro(o.year_2_cost_eur) : "—",
      ]);
    }
  }
  if (rivals.length)
    html +=
      `<section><h2>${name} vai ${rivalName}?</h2><p>${verdicts.join(" ")}</p>` +
      sellerTable("5 500 kWh/v", ["Sopimus", "Vuosi 1", "Vuosi 2"], rivals) +
      "</section>";
  html += `<section><h2>Näin hinnat on laskettu</h2><p>Vuosihinnat ovat arvioita, joiden avulla on helppo löytää hyvä sopimus. Ne perustuvat Energiaviraston ja sähköyhtiöiden omiin hintatietoihin, ja ne on pyöristetty alaspäin kymmeneen euroon. Jokaiselta myyjältä mukana on halvin kaikille avoin sopimus. Toinen vuosi on laskettu nykyisellä hinnalla, jos myyjä ei ole ilmoittanut muutosta.</p>`;
  if (fiNumeric(data.spot_reference?.value))
    html += `<p>Pörssisähkön keskihintana on ${FI_NUMBER(data.spot_reference.value * 100)} snt/kWh. Sähkölämmitteisessä kodissa pörssisähkö on usein hieman kalliimpaa, koska kulutus painottuu talveen.</p>`;
  const others = Object.entries(FI_SELLERS)
    .filter(([key]) => key !== slug)
    .map(([key, seller]) => `<a href="/fi/sahkoyhtiot/${key}/">${seller.genitive} sähkösopimukset</a>`);
  html += `</section><footer>${others.join(" · ")} · <a href="/fi/sahkosopimukset/">Vertaa kaikkia sähkösopimuksia</a></footer>`;
  return { html, description };
}

function sellerDocument(data, ref) {
  const { name } = FI_SELLERS[data.slug];
  const checked = new Date(data.source_checked_at);
  // Age decides, not the cache layer: a copy from two hours ago is still current.
  const stale = data.data_status === "stale" || Date.now() - checked.getTime() > 36 * 3600000;
  const { html, description } = sellerContent(data, ref, stale, FI_DATE.format(checked));
  const title = name + " sähkösopimus: hinnat ja vertailu | Elecz";
  const canonical = `https://elecz.com/fi/sahkoyhtiot/${data.slug}/`;
  const crumbs = [
    ["Elecz", "https://elecz.com/fi/"],
    ["Sähkösopimukset", "https://elecz.com/fi/sahkosopimukset/"],
    [name, canonical],
  ];
  const schema = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: title,
        url: canonical,
        dateModified: new Date(data.computed_at).toISOString(),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: crumbs.map(([name, item], i) => ({
          "@type": "ListItem",
          position: i + 1,
          name,
          item,
        })),
      },
    ],
  };
  return `<!doctype html><html lang="fi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title><link rel="canonical" href="${canonical}"><meta name="description" content="${escapeHtml(description)}">
<meta property="og:title" content="${title}"><meta property="og:description" content="${escapeHtml(description)}">
<meta property="og:image" content="https://elecz.com/og-image.png"><meta property="og:url" content="${canonical}"><meta property="og:type" content="website"><meta property="og:locale" content="fi_FI">
<script type="application/ld+json">${JSON.stringify(schema)}</script>
<style>
*{box-sizing:border-box}body{margin:0;background:#f5f5f0;color:#1a1a1a;font:16px/1.6 'DM Sans',system-ui,sans-serif}
nav{border-bottom:2px solid #deded6;padding:14px 5%;font-size:19px;font-weight:800}a{color:inherit;text-underline-offset:3px}
nav a,.actions a{text-decoration:none}main{max-width:980px;margin:auto;padding:36px 5%;overflow-wrap:anywhere}
h1,h2,caption{line-height:1.16;letter-spacing:-.03em}h1{font-size:clamp(2rem,5vw,3.3rem);margin:.35em 0}
h2{font-size:clamp(1.45rem,3vw,2rem)}.lead{font-size:1.16rem}p{max-width:74ch}section,footer{margin-top:42px;border-top:1px solid #ccc;padding-top:12px}
.actions{display:flex;flex-wrap:wrap;gap:12px}.actions a,aside{background:white;border:1px solid #ccc;padding:12px 18px;font-weight:700;border-radius:7px}
.actions a:first-child,aside{background:#f0a020;border-color:#f0a020}.notice,small{font-size:.875rem;color:#555550}
.scroll{overflow-x:auto;max-width:100%;margin:16px 0;border-radius:9px;border:1px solid #d6d6cc;background:white}
table{width:100%;border-collapse:collapse;text-align:left;font-variant-numeric:tabular-nums;overflow-wrap:normal}
caption{text-align:left;font-size:1.14rem;font-weight:750;padding:16px}thead{background:#eeeee8}
th,td{min-width:7rem;max-width:21rem;vertical-align:top;padding:12px;border-top:1px solid #deded6}tbody th{min-width:10rem}td a,th a{overflow-wrap:break-word}tbody th small,tbody th span{font-weight:400}
@media(max-width:600px){main{padding:24px 4%}th,td,tbody th{min-width:0;padding:9px 6px;font-size:.84rem;line-height:1.4;hyphens:auto}td a,th a{overflow-wrap:anywhere}caption{padding:12px 8px}small{font-size:.75rem}}
</style></head><body><nav><a href="/fi/">⚡ Elecz.com</a></nav><main>${html}</main></body></html>`;
}

async function sellerPage(request, slug, render, ctx) {
  const base = new URL("/__elecz-cache/fi-seller-v1/" + slug + "/", request.url).href;
  const cache = globalThis.caches?.default;
  const read = async (key) => (await cache?.match(base + key))?.json();
  const respond = (data) => {
    if (
      data?.slug !== slug ||
      !["fresh", "stale"].includes(data.data_status) ||
      !Array.isArray(data.groups) ||
      !Array.isArray(data.offers) ||
      !(data.offers.length || data.groups.some((g) => g.seller?.cheapest))
    )
      throw Error("No seller data");
    return new Response(sellerDocument(data, sellerSource(request)), {
      headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  };
  try {
    const fresh = await read("fresh").catch(() => null);
    if (fresh) return respond(fresh);
    const res = await fetch(render + "/signal/suppliers/fi/" + slug, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) throw Error("Core unavailable");
    const data = await res.json();
    const response = respond(data);
    if (cache) {
      for (const [key, seconds] of [
        ["fresh", 3600],
        ["latest", 172800],
      ]) {
        ctx.waitUntil(
          cache
            .put(
              base + key,
              Response.json(data, { headers: { "Cache-Control": "public, max-age=" + seconds } }),
            )
            .catch(() => {}),
        );
      }
    }
    return response;
  } catch {
    try {
      return respond(await read("latest"));
    } catch {
      return new Response("Hintatiedot eivät ole saatavilla. Yritä myöhemmin uudelleen.", {
        status: 503,
        headers: { "Retry-After": "300", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" },
      });
    }
  }
}

function sellerRoute(request, url, render, ctx) {
  const match = /^\/fi\/sahkoyhtiot\/([^/]+)\/?$/.exec(url.pathname);
  if (!match || !Object.hasOwn(FI_SELLERS, match[1])) return null;
  if (!url.pathname.endsWith("/"))
    return Response.redirect(url.origin + url.pathname + "/" + url.search, 301);
  return sellerPage(request, match[1], render, ctx);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    if (path === "/.well-known/mcp.json") return env.ASSETS.fetch(request);
    const RENDER = "https://elecz-api.onrender.com";
    const CACHE_TTL = 300;
    // GET/HEAD requests must never carry a body when constructing a new
    // Request — some clients (bots/scanners) send an empty-but-present body
    // stream alongside GET, which otherwise throws:
    // "TypeError: Request with a GET/HEAD method cannot have a body."
    const hasNoBody = request.method === "GET" || request.method === "HEAD";
    const sellerResponse = hasNoBody && sellerRoute(request,url,RENDER,ctx);
    if (sellerResponse) return sellerResponse;
    if (path === "/signal/series") return seriesProxy(request,url,RENDER,ctx,hasNoBody);
    if (path === "/data" || path === "/data/se") return Response.redirect(url.origin+path+"/",301);
    if (path === "/eu") return Response.redirect(url.origin+"/eu/"+url.search,301);
    if (["/eu/","/eu/embed","/eu/display","/signal/eu-zones"].includes(path)) return euRoute(request,url,env,ctx,RENDER);
    if (path === "/us") return Response.redirect(url.origin+"/us/"+url.search,301);
    if (["/us/","/us/embed","/us/display"].includes(path)) return usMapRoute(request,url,RENDER,env.ELECZ_USAGE_INTERNAL_TOKEN);
    if (path === "/data/us") return Response.redirect(url.origin+US_PATH,301);
    if (path === "/sitemap.xml" && request.method==="GET") {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status!==200) return asset;
      const snapshot = await usSnapshot(url.origin,RENDER,env.ELECZ_USAGE_INTERNAL_TOKEN).catch(()=>null);
      if (!snapshot) return asset;
      const updated = snapshot.dateModified;
      const xml = (await asset.text()).replace("https://elecz.com/data/us/</loc>",
        "https://elecz.com/data/us/</loc><lastmod>"+updated+"</lastmod>");
      return new Response(xml,{headers:{"Content-Type":"application/xml","Cache-Control":"public, max-age=300"}});
    }
    if (path === US_PATH || path === US_JSON) return usRoute(request,url,RENDER,env.ELECZ_USAGE_INTERNAL_TOKEN);
    if (path === "/data/au" || path.startsWith("/data/au/")) return auDataRoute(request,url,RENDER,ctx,env.ELECZ_USAGE_INTERNAL_TOKEN);
    if ((request.method === "GET" || request.method === "HEAD") && (path === "/sv/elavtal" || path === SWEDISH_CONSUMER_PATH)) return swedishConsumerContracts(request,url,env,RENDER,ctx);
    if (path === "/sv") return Response.redirect(url.origin+"/sv/"+url.search,301);
    if (request.method === "GET" && path === "/sv/") return swedishHome(url,env,RENDER,ctx);
    if (Object.hasOwn(PRICE_HOMES, path + "/")) return Response.redirect(url.origin+path+"/"+url.search,301);
    if (request.method === "GET" && Object.hasOwn(PRICE_HOMES, path)) return priceHome(path,url,env,RENDER,ctx);
    if (path.startsWith("/data/")) return dataRoute(request,url,RENDER,ctx);
    // Public rolling 24h request counter. Cloudflare credentials stay server-side.
    if (path === "/usage") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
      }

      const cache = caches.default;
      const cacheKey = new Request(url.origin + "/usage", { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      if (!env.CF_API_TOKEN || !env.CF_ZONE_ID) {
        return Response.json({ error: "Usage analytics unavailable" }, { status: 503 });
      }

      const end = new Date();
      const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
      const query = `query($zoneTag: string, $start: Time, $end: Time) {
        viewer {
          zones(filter: { zoneTag: $zoneTag }) {
            httpRequestsAdaptiveGroups(
              limit: 1
              filter: { datetime_geq: $start, datetime_lt: $end }
            ) {
              count
            }
          }
        }
      }`;

      try {
        const cf = await fetch("https://api.cloudflare.com/client/v4/graphql", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${env.CF_API_TOKEN}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            query,
            variables: {
              zoneTag: env.CF_ZONE_ID,
              start: start.toISOString(),
              end: end.toISOString(),
            },
          }),
        });
        const payload = await cf.json();
        if (!cf.ok || payload.errors) throw new Error("Cloudflare analytics query failed");

        const groups = payload?.data?.viewer?.zones?.[0]?.httpRequestsAdaptiveGroups || [];
        const requests = groups.reduce((total, group) => total + Number(group?.count || 0), 0);
        const body = JSON.stringify({
          requests_served_24h: requests,
          window: "rolling_24h",
          updated_at: end.toISOString(),
          source: "Cloudflare Analytics",
        });
        const response = new Response(body, {
          headers: {
            "Content-Type": "application/json; charset=utf-8",
            "Cache-Control": "public, max-age=3600",
          },
        });
        ctx.waitUntil(cache.put(cacheKey, response.clone()));
        return request.method === "HEAD" ? new Response(null, response) : response;
      } catch {
        return Response.json({ error: "Usage analytics unavailable" }, { status: 502 });
      }
    }

    if (PERIOD_SIGNAL_PATHS.has(path)) {
      return periodSignal(request, url, RENDER, ctx, hasNoBody);
    }

    const cacheable =
      path.startsWith("/signal") ||
      path.startsWith("/spot");
    if (cacheable) {
      const cache = caches.default;
      const cacheKey = new Request(url.toString(), { method: "GET" });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;
      const target = RENDER + path + url.search;
      const response = await fetch(new Request(target, {
        method: request.method,
        headers: request.headers,
        body: hasNoBody ? undefined : request.body,
      }));
      if (response.ok) {
        const toCache = new Response(response.clone().body, response);
        toCache.headers.set("Cache-Control", `public, max-age=${CACHE_TTL}`);
        ctx.waitUntil(cache.put(cacheKey, toCache));
      }
      return response;
    }
    // Redirects must reach the browser; never follow supplier/affiliate links here.
    if (path.startsWith("/go/")) {
      const target = RENDER + path + url.search;
      const upstream = await fetch(new Request(target, {
        method: request.method,
        headers: request.headers,
        body: hasNoBody ? undefined : request.body,
        redirect: "manual",
        cache: "no-store",
      }));
      const response = new Response(upstream.body, upstream);
      response.headers.set("Cache-Control", "no-store");
      response.headers.set("CDN-Cache-Control", "no-store");
      return response;
    }
    if (
      path.startsWith("/mcp") ||
      path === "/health" ||
      path.startsWith("/.well-known/")
    ) {
      const target = RENDER + path + url.search;
      return fetch(new Request(target, {
        method: request.method,
        headers: request.headers,
        body: hasNoBody ? undefined : request.body,
      }));
    }
    if (path === "/openapi.json") {
      return fetch(
        "https://raw.githubusercontent.com/zemloai-ctrl/elecz-api/main/openapi.json"
      );
    }
    // ─── API-shaped paths that don't match any known route get a hard 404 ──
    // env.ASSETS.fetch() falls back to index.html (200) for anything that
    // doesn't match a static file — standard Cloudflare Pages SPA behavior.
    // That silently turned every guessed /api/*, /v1/*, etc. path into a
    // "successful" 200 response carrying the full homepage HTML, which gave
    // scanning bots/agents no negative signal to stop hitting those paths.
    // Anything that looks like an API call but isn't one of our real routes
    // should fail loudly instead of resolving to the homepage.
    const looksLikeApiPath =
      path.startsWith("/api/") ||
      path.startsWith("/v1/") ||
      path.startsWith("/v2/") ||
      path.startsWith("/rest/");
    if (looksLikeApiPath) {
      return new Response(
        JSON.stringify({ error: "Not found", path }),
        {
          status: 404,
          headers: { "content-type": "application/json" },
        }
      );
    }
    // ─── Language paths are lowercase; send /FI, /Fi/... to the real URL ───
    // Without this, an uppercase path misses every asset and falls back to
    // the English homepage with a 200 instead of the language page.
    if (/^\/(fi|sv|de|fr|es|it|ja)(\/.*)?$/i.test(path) && path !== path.toLowerCase()) {
      const target = new URL(url);
      target.pathname = path.toLowerCase();
      if (target.pathname.length === 3) target.pathname += "/";
      return Response.redirect(target.toString(), 301);
    }
    // ─── Avoid 301 trailing-slash redirects for these known content pages ──
    // Cloudflare Pages' default asset handling issues a 301 from
    // "/docs" -> "/docs/" (etc.) whenever the matching static file is
    // "docs/index.html". External backlinks (MCP directories, GitHub READMEs)
    // point at the no-slash form, so every crawl of these pages was hitting
    // a redirect hop, which Google Search Console reported as
    // "Page with redirect" (not indexed). Instead of redirecting, fetch the
    // slash-form asset directly and serve it at the requested (no-slash)
    // path with a 200 — no redirect, no duplicate-URL indexing issue, as
    // long as the page itself sets a canonical tag pointing at the
    // slash-form URL.
    const NO_SLASH_REDIRECT = [
      "/docs",
      "/privacy",
      "/terms",
      "/support",
      "/electricity-price-api",
      "/electricity-price-mcp",
      "/chatgpt",
      "/compare-electricity-contracts",
      "/cheapest-hours",
      "/best-time-to-charge-ev",
      "/for-agents",
      "/fi",
      "/ja",
      "/de",
      "/fr",
      "/es",
      "/it",
      "/sv",
    ];
    if (request.method === "GET" && (path === "/it/" || path === "/it")) {
      return italianHome(request, env, ctx, RENDER);
    }
    if (request.method === "GET" && /^\/fi\/(sahkosopimukset|muuttajalle)\/?$/.test(path)) {
      return finnishContractsPage(request, env, ctx, RENDER);
    }
    if (NO_SLASH_REDIRECT.includes(path)) {
      const assetUrl = new URL(url);
      assetUrl.pathname = path + "/";
      const assetRequest = new Request(assetUrl.toString(), request);
      return env.ASSETS.fetch(assetRequest);
    }
    // Everything else (actual site pages, assets) goes through normal
    // Pages asset serving, including legitimate SPA fallback if needed.
    return env.ASSETS.fetch(request);
  },
};

