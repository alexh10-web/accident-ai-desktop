'use strict';
const assert=require('node:assert/strict');
const traffic=require('./docs/traffic.js');
const {createScenario,sample}=require('./docs/crash.js');
function seeded(seed){return()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
let cases=0;
for(const crossing of [false,true])for(const junction of [false,true])for(let seed=1;seed<=25;seed++){
  const world=new traffic.TrafficWorld({has_crossing:crossing,has_junction:junction},seeded(seed));
  for(let i=0;i<seed*25;i++)world.step(.05);
  const old=JSON.stringify(world.cars);
  const s=createScenario(world.cars,world.conditions,seeded(seed+200));
  assert.equal(JSON.stringify(world.cars),old,'does not change live traffic');
  assert.equal(s.actors.length,crossing?2:1);
  assert.equal(s.kind,crossing?'collision':'rollover');
  const start=sample(s,0),impact=sample(s,s.impact),after=sample(s,s.impact+.35),settled=sample(s,s.duration-.9);
  assert.equal(start.fire,0);assert(after.burst>0);assert(after.fire>0);
  assert.equal(sample(s,s.duration).finished,true);assert.equal(sample(s,s.duration).fire,0);
  if(crossing){
    const [a,b]=s.actors;
    assert(Math.abs(impact.poses[0].s+a.length/2-(impact.poses[1].s-b.length/2))<1e-8);
    assert(Math.abs(impact.poses[1].s+b.length/2-(s.zebra-11))<1e-8);
    assert(settled.poses[0].s>impact.poses[0].s&&settled.poses[1].s>impact.poses[1].s);
    assert.equal(start.poses[0].pitch,0);
  }else{
    assert.equal(impact.poses[0].pitch,1080);
    assert(sample(s,1.8).poses[0].z>50);
  }
  for(let t=0;t<=s.duration;t+=.025){
    const frame=sample(s,t);
    for(const p of frame.poses){
      for(const key of ['x','y','z','angle','pitch','roll'])assert(Number.isFinite(p[key]));
      assert(p.x>=140&&p.x<=280&&p.y>=0&&p.y<=420&&p.z>=0&&p.z<=70);
    }
    for(const v of [frame.burst,frame.fire,frame.smoke])assert(v>=0&&v<=1);
  }
  cases++;
}
console.log(cases+' scripted accident trajectories passed: contact, 3 flips, effects, bounds, no live model mutation.');
