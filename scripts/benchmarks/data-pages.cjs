// Offline measurement only. All Core traffic below is simulated in memory.
const fs=require('node:fs');const path=require('node:path');const zlib=require('node:zlib');
const {performance}=require('node:perf_hooks');const {setTimeout:delay}=require('node:timers/promises');
(async()=>{
  const source=fs.readFileSync(path.join(__dirname,'../../_worker.js'),'utf8');
  const mod=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {dataSeries};').toString('base64'));
  const worker=mod.default,fixtures=Object.fromEntries(['SE1','SE2','SE3','SE4'].map(z=>[z,JSON.parse(fs.readFileSync(path.join(__dirname,'../../tests/fixtures/core-series',z+'.json'),'utf8'))]));
  const base=Date.parse('2026-12-06T13:00:00Z');let now=base,calls=0,matches=0,hits=0,latency=20,maxAge=300;
  let stored=new Map();const oldFetch=globalThis.fetch,oldCaches=globalThis.caches,oldNow=Date.now;
  Date.now=()=>now;
  globalThis.caches={default:{async match(key){matches++;const r=stored.get(key.url);if(r)hits++;return r?.clone()},async put(key,r){stored.set(key.url,r)}}};
  globalThis.fetch=async req=>{calls++;if(latency)await delay(latency);const zone=new URL(req.url).searchParams.get('zone');
    const remaining=Math.ceil((900000-(now-base)%900000)/1000);
    return new Response(JSON.stringify(fixtures[zone]),{headers:{'Content-Type':'application/json','Cache-Control':`public, max-age=${Math.min(maxAge,remaining)}, must-revalidate`,Age:'1'}});
  };
  async function request(url){const tasks=[];const response=await worker.fetch(new Request('https://elecz.example'+url),{}, {waitUntil:p=>tasks.push(p)});const text=await response.text();await Promise.all(tasks);return text;}
  const quantile=(a,q)=>a.toSorted((x,y)=>x-y)[Math.max(0,Math.ceil(a.length*q)-1)];
  try{
    const sizes=[],cold=[],warm=[];
    for(const zone of Object.keys(fixtures)){
      stored=new Map();let start=performance.now();const html=await request('/data/se/'+zone.toLowerCase()+'/');cold.push(performance.now()-start);
      const json=await request('/data/se/'+zone.toLowerCase()+'.json');
      sizes.push({zone,html_bytes:Buffer.byteLength(html),html_gzip_bytes:zlib.gzipSync(html).length,html_brotli_bytes:zlib.brotliCompressSync(html).length,json_bytes:Buffer.byteLength(json),json_gzip_bytes:zlib.gzipSync(json).length,json_brotli_bytes:zlib.brotliCompressSync(json).length});
      for(let i=0;i<50;i++){start=performance.now();await request('/data/se/'+zone.toLowerCase()+'/');warm.push(performance.now()-start);}
    }
    const sample={requests:matches,core_calls:calls,cache_hits:hits,hit_percent:100*hits/matches};
    latency=0;const daily=[];
    for(const ttl of [300,60,15]){
      maxAge=ttl;stored=new Map();calls=0;now=base;
      for(let seconds=0;seconds<86400;seconds+=30){now=base+seconds*1000;const tasks=[];
        await mod.dataSeries('SE3','https://elecz.example','https://elecz-api.onrender.com',{waitUntil:p=>tasks.push(p)});await Promise.all(tasks);}
      daily.push({core_max_age:ttl,core_age:1,poll_seconds:30,requests:2880,core_calls_per_area_per_colo:calls});
    }
    const result={environment:'Node '+process.version+'; in-memory Cache API; mock Core latency 20ms; not Cloudflare production timings',sizes,
      cold_ms:{p50:quantile(cold,.5),p95:quantile(cold,.95),samples:cold.length},warm_ms:{p50:quantile(warm,.5),p95:quantile(warm,.95),samples:warm.length},sample,daily};
    const target=process.argv[2];if(target)fs.writeFileSync(target,JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
  }finally{Date.now=oldNow;globalThis.fetch=oldFetch;if(oldCaches===undefined)delete globalThis.caches;else globalThis.caches=oldCaches;}
})().catch(err=>{console.error(err);process.exitCode=1});
