// Run from Pages root with Node 22+. Build only, never executed by the Worker.
// npm install --no-save d3-geo@3.1.2 topojson-client@3.1.0 topojson-server@3.0.1 topojson-simplify@3.0.3 world-atlas@2.0.2
// curl -fLO https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces.geojson
// node scripts/build_eu_map.js ne_10m_admin_1_states_provinces.geojson
const fs = require("node:fs");
const {feature,merge} = require("topojson-client");
const {topology} = require("topojson-server");
const {presimplify,simplify} = require("topojson-simplify");
const world = require("world-atlas/countries-50m.json");
const raw = fs.readFileSync(process.argv[2]);
if(require("node:crypto").createHash("sha256").update(raw).digest("hex") !==
   "22d0e3ad85eb3e27f17cabf8ba2d50e554fbc27a87796ff891d958185da62fb5") throw Error("Review admin-1 data changes");
const regions = {
  "IT-NO":["Piemonte","Valle d'Aosta","Lombardia","Trentino-Alto Adige","Liguria","Emilia-Romagna","Veneto","Friuli-Venezia Giulia"],
  "IT-CNO":["Toscana","Marche","Umbria"],"IT-CSO":["Lazio","Abruzzo","Campania"],
  "IT-SO":["Molise","Apulia","Basilicata","Calabria"],"IT-SIC":["Sicily"],"IT-SAR":["Sardegna"]
};
function area({iso_3166_2:id,region}){
  const [country,n] = id.split("-");
  if(country==="IT") return Object.keys(regions).find(k=>regions[k].includes(region));
  if(country==="SE") return n==="BD"?"SE1":["AC","Z","Y"].includes(n)?"SE2":["M","K","N","G","H"].includes(n)?"SE4":"SE3";
  if(country==="NO") return ["18","19","20"].includes(n)?"NO4":["17","16","15"].includes(n)?"NO3":
    ["12","14"].includes(n)?"NO5":["11","10","09","08"].includes(n)?"NO2":"NO1";
  if(country==="DK") return ["81","82","83"].includes(n)?"DK1":"DK2";
}
const selected = JSON.parse(raw).features.filter(f=>["SWE","NOR","DNK","ITA"].includes(f.properties.adm0_a3)
  && !["NO-21","NO-X01~"].includes(f.properties.iso_3166_2));
const t = topology({admin:{type:"FeatureCollection",features:selected}});
const groups = {};
for(const g of t.objects.admin.geometries){
  const zone=area(g.properties);
  if(!zone) throw Error(g.properties.name);
  (groups[zone]??=[]).push(g);
}
const shapes=Object.fromEntries(Object.entries(groups).map(([z,parts])=>[z,merge(t,parts)]));
const ids={246:"FI",233:"EE",428:"LV",440:"LT",616:"PL",276:"DE",442:"DE",528:"NL",56:"BE",250:"FR",
  40:"AT",756:"CH",203:"CZ",703:"SK",348:"HU",705:"SI",191:"HR",642:"RO",100:"BG",300:"GR",
  724:"ES",620:"PT",372:"IE",688:"RS",70:"BA",499:"ME",807:"MK",826:"GB"};
// Clip in degrees before projecting. Ignore remote territories.
function clip(ring){
  let r=ring.slice(0,-1);
  for(const [axis,limit,sign] of [[0,-11,1],[0,31,-1],[1,35,1],[1,71.3,-1]]){
    const out=[];
    let a=r.at(-1);
    for(const b of r){
      const inside=p=>(p[axis]-limit)*sign>=0;
      if(inside(a)!==inside(b)){
        const k=(limit-a[axis])/(b[axis]-a[axis]);
        const p=a.map((v,i)=>v+k*(b[i]-v)); p[axis]=limit; out.push(p);
      }
      if(inside(b)) out.push(b);
      a=b;
    }
    r=out;
  }
  return r.length>=3?[...r,r[0]]:[];
}
for(const f of feature(world,world.objects.countries).features){
  if([752,578,208,380].includes(+f.id)) continue;
  const z=ids[+f.id]||"outside";
  if(z==="outside" && ![804,112,792,8,498,352,643,504,12,788,434,818,438,492,20,674,336,470,234].includes(+f.id) && f.properties.name!=="Kosovo") continue;
  const polys=f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates;
  for(const poly of polys){
    // Unwrap Russia at the date line before clipping. NI is outside GB retail coverage.
    if(+f.id===643) for(const ring of poly) for(const pt of ring) if(pt[0]<-100) pt[0]+=360;
    const target=z==="GB" && poly[0].some(([x,y])=>x<-7 && y<55.3)?"outside":z;
    (shapes[target]??={type:"MultiPolygon",coordinates:[]}).coordinates.push(poly);
  }
}
for(const s of Object.values(shapes)) {
  s.coordinates=s.coordinates.map(p=>p.map(clip)).filter(p=>p[0].length).map(p=>p.filter(r=>r.length));
  for(const p of s.coordinates) p.forEach((r,i)=>{
    const area=r.slice(1).reduce((a,[x,y],j)=>a+x*r[j][1]-y*r[j][0],0);
    if((area<0)===(i===0)) r.reverse();
  });
}
const coords={
 FI:[26,64],SE1:[20.8,66.8],SE2:[17,63.4],SE3:[15,59.4],SE4:[14.5,56.35],
 NO1:[10.4,60.9],NO2:[7.6,58.8],NO3:[9.6,63.1],NO4:[22,69.6],NO5:[6.5,61.2],
 DK1:[9,56.4],DK2:[11.8,55.4],EE:[25.6,58.65],LV:[25.5,56.9],LT:[24,55.3],
 PL:[19.5,52],DE:[10,51.2],NL:[5.35,52.4],BE:[4.5,50.6],FR:[2.3,46.6],AT:[14,47.55],
 CH:[8,46.85],CZ:[15.1,49.9],SK:[19.7,48.8],HU:[19.5,47.1],SI:[14.45,46.1],HR:[16.85,45.55],
 RO:[25,45.9],BG:[25.3,42.85],GR:[22,39],"IT-NO":[10,45.2],"IT-CNO":[11.75,43.55],
 "IT-CSO":[13.7,41.65],"IT-SO":[16.4,40.1],"IT-SIC":[14,37.55],"IT-SAR":[9,40],
 ES:[-3.5,40.2],PT:[-8,39.6],IE:[-8,53.35],RS:[20.9,44.1],BA:[17.8,44.1],
 ME:[19.2,42.75],MK:[21.7,41.55],GB:[-1.8,53.65]
};
(async()=>{
  const {geoConicConformal,geoPath}=await import("d3-geo");
  const simple=simplify(presimplify(topology(shapes,100000)),0.001);
  const boundary={type:"MultiPoint",coordinates:Array.from({length:43},(_,i)=>[[i-11,35],[i-11,71.3]]).flat()};
  const projection=geoConicConformal().parallels([40,65]).rotate([-10,0]).fitExtent([[12,12],[988,1108]],boundary);
  const path=geoPath(projection).digits(1);
  const labels={};
  const paths=["outside",...Object.keys(coords)].map(z=>{
    const d=path(feature(simple,simple.objects[z]));
    if(!d) throw Error(z);
    if(z!=="outside") labels[z]=projection(coords[z]).map(Math.round);
    return '<path id="'+(z==="outside"?"outside":"zone-"+z)+'" fill="'+(z==="outside"?"#eceeea":"white")+'" d="'+d+'"/>';
  });
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1120" role="img" aria-label="European electricity prices" stroke="#a4afa9" stroke-width="1" stroke-linejoin="round">\n'+paths.join("\n")+'\n</svg>';
  if(svg.length>249999||Object.keys(labels).length!==44) throw Error(svg.length);
  fs.writeFileSync("eu-map.svg",svg);
  fs.writeFileSync("eu-labels.json",JSON.stringify(labels,null,2)+"\n");
})();
