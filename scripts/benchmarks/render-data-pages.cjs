// Generate complete SSR documents from recorded Core responses, no network.
const fs=require('node:fs');const path=require('node:path');
(async()=>{
  const root=path.join(__dirname,'../..'),out=process.argv[2];if(!out)throw Error('Output directory required');
  fs.mkdirSync(out,{recursive:true});Date.now=()=>Date.parse('2026-12-06T13:00:00Z');
  globalThis.caches={default:{match:async()=>undefined,put:async()=>{}}};
  globalThis.fetch=async req=>new Response(fs.readFileSync(path.join(root,'tests/fixtures/core-series',new URL(req.url).searchParams.get('zone')+'.json')),
    {headers:{'Cache-Control':'public, max-age=300',Age:'1'}});
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(root,'_worker.js'))).toString('base64'))).default;
  for(const z of ['se1','se2','se3','se4']){const tasks=[];const response=await worker.fetch(new Request('https://elecz.example/data/se/'+z+'/'),{}, {waitUntil:p=>tasks.push(p)});
    if(response.status!==200)throw Error('SSR failed');fs.writeFileSync(path.join(out,z+'.html'),await response.text());await Promise.all(tasks);}
})().catch(err=>{console.error(err);process.exitCode=1});
