// Offline only: actual Core #43 fixtures, mock Cache API and mock 20ms origin.
const fs=require('node:fs'),path=require('node:path'),zlib=require('node:zlib');
const {performance}=require('node:perf_hooks'),{setTimeout:delay}=require('node:timers/promises');
(async()=>{
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../../_worker.js'),'utf8')).toString('base64'))).default;
  const original={fetch:globalThis.fetch,caches:globalThis.caches,now:Date.now};
  const base=Date.parse('2026-12-08T10:00:00Z');let now=base,stored=new Map(),calls=0,hits=0,mode='no-store',latency=20;
  Date.now=()=>now;
  globalThis.caches={default:{async match(k){const r=stored.get(k.url);if(r&&Number(r.headers.get('X-Elecz-Contract-Deadline'))>now)hits++;return r?.clone()},async put(k,r){stored.set(k.url,r)}}};
  globalThis.fetch=async req=>{calls++;if(latency)await delay(latency);const u=new URL(req.url);
    const body=fs.readFileSync(path.join(__dirname,`../../tests/fixtures/core-contracts/${u.searchParams.get('zone')}-${u.searchParams.get('consumption')}.json`),'utf8');
    return new Response(body,{headers:mode==='no-store'?{}:{'Cache-Control':'public, max-age='+mode,Age:'1'}});
  };
  async function request(zone,json=false){const tasks=[];const r=await worker.fetch(new Request(`https://elecz.example/data/se/${zone.toLowerCase()}/contracts${json?'.json':'/'}`),{}, {waitUntil:p=>tasks.push(p)});const text=await r.text();await Promise.all(tasks);return text;}
  const quantile=(a,q)=>a.toSorted((x,y)=>x-y)[Math.ceil(a.length*q)-1];
  try{
    const sizes=[],noCache=[],cold=[],warm=[];
    for(const z of ['SE1','SE2','SE3','SE4']){
      let start=performance.now();const html=await request(z);noCache.push(performance.now()-start);const json=await request(z,true);
      sizes.push({zone:z,html_bytes:Buffer.byteLength(html),html_gzip_bytes:zlib.gzipSync(html).length,html_brotli_bytes:zlib.brotliCompressSync(html).length,json_bytes:Buffer.byteLength(json),json_gzip_bytes:zlib.gzipSync(json).length,json_brotli_bytes:zlib.brotliCompressSync(json).length});
    }
    const actual={page_requests:8,core_calls:calls,cache_hits:hits};
    mode=300;stored=new Map();calls=0;hits=0;
    for(const z of ['SE1','SE2','SE3','SE4']){let start=performance.now();await request(z);cold.push(performance.now()-start);
      for(let i=0;i<50;i++){start=performance.now();await request(z,i%2===0);warm.push(performance.now()-start);}}
    const cached={page_requests:204,profile_lookups:612,core_calls:calls,profile_cache_hits:hits,hit_percent:100*hits/612};
    latency=0;const daily=[];
    for(const value of ['no-store',300,60]){
      mode=value;stored=new Map();calls=0;hits=0;
      for(let sec=0;sec<86400;sec+=30){now=base+sec*1000;await request('SE3',sec%60===0);}
      daily.push({mode:value,poll_seconds:30,page_requests:2880,core_calls_per_area_per_colo:calls,profile_cache_hits:hits});
    }
    const result={environment:`Node ${process.version}; in-memory Cache API; mock 20ms Core latency; NOT production measurements`,sizes,
      actual_core43_no_ttl:actual,no_cache_ms:{p50:quantile(noCache,.5),p95:quantile(noCache,.95),samples:noCache.length},
      hypothetical_core_public_max_age_300:cached,cold_ms:{p50:quantile(cold,.5),p95:quantile(cold,.95),samples:cold.length},
      warm_ms:{p50:quantile(warm,.5),p95:quantile(warm,.95),samples:warm.length},daily};
    if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result,null,2));
  }finally{globalThis.fetch=original.fetch;if(original.caches===undefined)delete globalThis.caches;else globalThis.caches=original.caches;Date.now=original.now;}
})().catch(err=>{console.error(err);process.exitCode=1});

