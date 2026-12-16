'use strict';
const assert=require('node:assert/strict');
const {TrafficWorld,TYPES,LANES,trafficProfile,crossBand,pointOf,signalPhase}=require('./docs/traffic.js');
function seeded(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
let cases=0,totalYield=0,pedCycles=0;
const seen=new Set(),results={};
function run(settings,seed,seconds=180){
 const w=new TrafficWorld(settings,seeded(seed));
 for(let step=0;step<seconds*30;step++){
  w.step(1/30);
  for(const car of w.cars){seen.add(car.type);assert(TYPES[car.type]);assert(Number.isFinite(car.s)&&Number.isFinite(car.v)&&car.v>=0);assert(w.lanes.includes(car.lane));const p=pointOf(car);assert(Number.isFinite(p.x)&&Number.isFinite(p.y))}
  for(const lane of w.lanes){
   const queue=w.cars.filter(c=>c.lane===lane).sort((a,b)=>a.s-b.s);
   for(let i=1;i<queue.length;i++)assert(queue[i].s-queue[i].length/2>=queue[i-1].s+queue[i-1].length/2-1e-4,'overlap in '+lane);
  }
  if(settings.has_junction){
   const crossing=w.cars.filter(c=>c.s+c.length/2>142+1e-4&&c.s-c.length/2<278-1e-4);
   assert(new Set(crossing.map(c=>LANES[c.lane].axis)).size<=1,'cross-axis overlap');
  }
  if(w.ped?.state==='walking'){
   for(const c of w.cars){
    const band=crossBand(w.ped.crossing,c.lane);
    if(band)assert(c.s+c.length/2<=band.start+1e-4||c.s-c.length/2>=band.end-1e-4,'vehicle on active pedestrian crossing');
   }
  }
  assert(w.cars.length<=22);
 }
 assert(w.completed>0,'traffic stopped');
 if(settings.has_crossing)assert(w.pedestrianCycles>0,'pedestrians never crossed');
 totalYield+=w.yieldEvents;pedCycles+=w.pedestrianCycles;cases++;
 return w.completed;
}
for(const junction of [false,true])for(const crossing of [false,true])for(const signal of [false,true]){
 for(const conditions of [{precip_mm:0,visibility_km:10,temp_c:20,wind_kmh:0},{precip_mm:15,visibility_km:5,temp_c:12,wind_kmh:15},{precip_mm:20,visibility_km:1,temp_c:-7,wind_kmh:45,is_night:true}]){
  for(const seed of [17,93,123])run({...conditions,has_junction:junction,has_crossing:crossing,has_signal:signal,has_bump:true},seed);
 }
}
assert.equal(seen.size,Object.keys(TYPES).length);
assert(totalYield>0);assert(pedCycles>0);
const clear=trafficProfile({precip_mm:0,visibility_km:10,temp_c:20,wind_kmh:0}),snow=trafficProfile({precip_mm:20,visibility_km:1,temp_c:-5,wind_kmh:15});
assert(snow.speed<clear.speed&&snow.density<clear.density&&snow.gap>clear.gap&&snow.spawnInterval>clear.spawnInterval);
const a=run({precip_mm:0,visibility_km:10,temp_c:20,wind_kmh:0},111),b=run({precip_mm:15,visibility_km:1,temp_c:-8,wind_kmh:40},111);
assert(a>b,'bad weather should reduce throughput');
const w=new TrafficWorld({},seeded(12));
w.setConditions({has_junction:true,has_crossing:true});assert.equal(w.lanes.length,4);w.step(.03);w.setConditions({has_junction:false});assert.equal(w.lanes.length,2);assert(w.cars.every(c=>LANES[c.lane].axis==='vertical'));
assert(signalPhase(0,true).axis==='vertical');assert(signalPhase(15,true).axis==='horizontal');
console.log(`${cases} traffic simulations passed. All ${seen.size} vehicle types; no lane or crossing conflicts; weather throughput ${a} vs ${b}; pedestrian cycles ${pedCycles}.`);
