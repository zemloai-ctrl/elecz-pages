// Render using saved projection fixtures. Never contacts Core or EI.
const fs=require('node:fs'),path=require('node:path');
(async()=>{
  const worker=(await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(path.join(__dirname,'../../_worker.js'),'utf8')).toString('base64'))).default;
  const dest=process.argv[2];fs.mkdirSync(dest,{recursive:true});Date.now=()=>Date.parse('2026-12-08T10:00:00Z');
  globalThis.caches={default:{async match(){},async put(){}}};
  globalThis.fetch=async req=>{const u=new URL(req.url);return new Response(fs.readFileSync(path.join(__dirname,`../../tests/fixtures/core-contracts/${u.searchParams.get('zone')}-${u.searchParams.get('consumption')}.json`),'utf8'));};
  for(const z of ['se1','se2','se3','se4']){const pending=[];const r=await worker.fetch(new Request(`https://elecz.com/data/se/${z}/contracts/`),{}, {waitUntil:p=>pending.push(p)});fs.writeFileSync(path.join(dest,z+'-contracts.html'),await r.text());await Promise.all(pending);}
})().catch(err=>{console.error(err);process.exitCode=1});

