'use strict';
// Smoke test for layout and model-switching integration; simulated DOM and requestAnimationFrame.
const fs=require('node:fs');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const html=fs.readFileSync('docs/index.html','utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
assert.equal(ids.length,new Set(ids).size);
assert(!/russia\.(js|css)|route\.html|mode-ru/.test(html));
for(const id of ['scene','scene-world','scene-left','scene-right','scene-label','traffic-layer','crash-layer','traffic-label','traffic-pause','weather','road','score','dial','bar','status','detail','calculate','reset','theme','sound-mode','custom-enabled','custom-color','custom-bg','custom-radius','appearance-trigger','appearance-dialog'])assert(ids.includes(id),id);
assert(html.indexOf('class="lab-workspace"')<html.indexOf('id="scene"'));
assert(html.includes('minimal-lab.css?v=2'));
assert(fs.readFileSync('docs/sw.js','utf8').includes('./minimal-lab.css?v=2'));
for(const asset of ['traffic.css?v=3','traffic.js?v=1','crash.js?v=1','traffic-scene.js?v=2']){
 assert(html.includes(asset));
 assert(fs.readFileSync('docs/sw.js','utf8').includes('./'+asset));
}
assert(html.includes('class="scene-cafe"'));
assert(html.includes('class="cafe-sign">10Б IT класс</span>'));
assert(fs.readFileSync('docs/traffic.css','utf8').includes('.scene.has_amenity .scene-cafe{display:block}'));
const elements=new Map(),storage=new Map([['accident-ai-appearance','minimal'],['lab-custom','true']]);
class Node {
 constructor(id='',className=''){
  this.id=id;this.className=className;this.textContent='';this.value='';this.checked=false;this.disabled=false;this.hidden=false;this.open=false;this.children=[];this.listeners={};this.attrs={};this.dataset={};
  const classes=new Set(className.split(' ').filter(Boolean));
  this.classList={add:(...args)=>args.forEach(x=>classes.add(x)),remove:(...args)=>args.forEach(x=>classes.delete(x)),toggle:(x,v)=>{const b=v===undefined?!classes.has(x):v;b?classes.add(x):classes.delete(x);return b},contains:x=>classes.has(x)};
  this.style={setProperty:(name,value)=>{this.style[name]=value}};
  if(id)elements.set(id,this);
 }
 set innerHTML(markup){
  this.markup=markup;
  for(const [,id] of markup.matchAll(/\bid="([^"]+)"/g)){
   const el=$(id);
   const tag=markup.match(new RegExp('<input[^>]*id="'+id+'"[^>]*>'))?.[0];
   if(tag){el.type=tag.match(/type="([^"]+)"/)?.[1];el.value=tag.match(/value="([^"]+)"/)?.[1]||'';el.min=tag.match(/min="([^"]+)"/)?.[1];el.max=tag.match(/max="([^"]+)"/)?.[1]}
  }
 }
 addEventListener(ev,fn){(this.listeners[ev]??=[]).push(fn)}
 async fire(ev){if(this['on'+ev])await this['on'+ev]({preventDefault(){}});for(const fn of this.listeners[ev]||[])await fn({preventDefault(){}})}
 setAttribute(name,value){this.attrs[name]=value}
 getAttribute(name){return this.attrs[name]}
 append(...n){for(const node of n)node.parentNode=this;this.children.push(...n)}
 remove(){if(this.parentNode)this.parentNode.children=this.parentNode.children.filter(c=>c!==this)}
 getClientRects(){return [1]}
 after(node){const i=main.children.indexOf(this);main.children.splice(i+1,0,node)}
 matches(selector){return selector.split(',').some(s=>this.classList.contains(s.trim().slice(1))||this.className.split(' ').includes(s.trim().slice(1)))}
 querySelector(selector){if(selector==='.intro')return intro;if(selector==='.brand small')return brandLabel;return null}
 querySelectorAll(selector){if(selector==='[data-appearance]')return appearances;if(selector==='[data-accent]')return accents;return []}
 showModal(){this.open=true}
}
function $(id){return elements.get(id)||new Node(id)}
for(const id of ids)$(id);
const body=new Node('','lab-page liquid');
const main=new Node(),intro=new Node('','intro lab-intro'),workspace=new Node('','lab-workspace'),brandLabel=new Node();
main.children=[new Node('','lab-header'),intro,workspace,new Node('','lab-footer')];
const appearances=['classic','liquid','minimal','aurora','mono'].map(appearance=>{const b=new Node();b.dataset.appearance=appearance;return b});
const accents=['green','blue','purple','pink','orange','teal','graphite'].map(accent=>{const b=new Node();b.dataset.accent=accent;return b});
const doc={body,getElementById:$,createElement:()=>new Node(),querySelector:selector=>selector==='main'?main:null,querySelectorAll:selector=>selector.includes('range')?[...elements.values()].filter(e=>e.type==='range'):selector.includes('data-appearance')?[...appearances,...accents]:[]};
let lastPrediction=null;const frames=[],motion={matches:true};

for(const el of [ $('custom-color'),$('custom-bg') ])el.value='#1261c4';
const c=vm.createContext({document:doc,navigator:{},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,String(v))},performance:{now:()=>1000},requestAnimationFrame:fn=>{fn(1850);return 1},cancelAnimationFrame:()=>{},matchMedia:()=>motion,console,Option:function(label,value){this.text=label;this.value=value},window:null});
c.window=c;
c.accident={predict:async data=>{lastPrediction=data;return {probability:34.5}}};
Node.prototype.add=Node.prototype.append;
for(const file of ['renderer.js','lab.js'])vm.runInContext(fs.readFileSync('docs/'+file,'utf8'),c,{filename:file});
(async()=>{
 c.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};
 for(const file of ['traffic.js','crash.js','traffic-scene.js'])vm.runInContext(fs.readFileSync('docs/'+file,'utf8'),c,{filename:file});
 const traffic=$('traffic-layer'),pause=$('traffic-pause');
 assert.equal(traffic.children.length,4);assert.equal(pause.getAttribute('aria-pressed'),'true');
 const initial=traffic.children[0].style.transform;
 frames.shift()(1000);frames.shift()(1050);
 assert.equal(traffic.children[0].style.transform,initial);
 await pause.fire('click');assert.equal(pause.getAttribute('aria-pressed'),'false');
 for(let i=0;i<100;i++)frames.shift()(1100+i*50);
 assert.notEqual(traffic.children[0].style.transform,initial);
 await pause.fire('click');assert.equal(pause.getAttribute('aria-pressed'),'true');
 c.requestAnimationFrame=fn=>{fn(1850);return 1};
 assert(body.classList.contains('liquid'));assert(!body.classList.contains('custom-theme'));
 assert.equal(storage.get('accident-ai-appearance'),'liquid');
 assert.equal(body.dataset.accent,'green');
 $('temp_c').value='-5';await $('temp_c').fire('input');
 assert.equal($('temp_cout').textContent,'-5 °C');
 $('has_junction').checked=true;await $('has_junction').fire('change');
 assert($('scene').classList.contains('has_junction'));
 $('has_amenity').checked=true;await $('has_amenity').fire('change');assert($('scene').classList.contains('has_amenity'));
 await $('scene-right').fire('click');assert.equal($('scene-world').style['--angle'],'-3deg');
 await $('calculate').fire('click');assert.equal($('score').textContent,'34.5%');assert.equal(lastPrediction.has_junction,true);assert.equal(lastPrediction.temp_c,-5);
 const crash=$('crash-layer'),scene=$('scene');
 assert(scene.classList.contains('traffic-demo'));assert(scene.classList.contains('crash-static'));assert.equal(crash.children.length,2);
 assert($('traffic-label').textContent.includes('Перевороты'));
 assert($('traffic-label').textContent.includes('Возгорание'));
 await $('reset').fire('click');assert.equal($('score').textContent,'—');assert(!$('scene').classList.contains('has_junction'));assert(!$('scene').classList.contains('has_amenity'));assert.equal(traffic.children.length,4);assert.equal(crash.children.length,0);assert(!scene.classList.contains('traffic-demo'));
 motion.matches=false;
 $('has_crossing').checked=true;await $('has_crossing').fire('change');
 await $('calculate').fire('click');
 assert(scene.classList.contains('traffic-demo'));assert(!scene.classList.contains('crash-static'));assert.equal(crash.children.length,4);
 assert.equal(lastPrediction.has_crossing,true);
 assert($('traffic-label').textContent.includes('Столкновение'));
 assert.equal($('score').textContent,'34.5%');
 c.requestAnimationFrame=fn=>{frames.push(fn);return frames.length};
 let clock=7000;const advance=(n)=>{for(let i=0;i<n;i++)frames.shift()(clock+=50)};
 advance(40);assert($('traffic-label').textContent.includes('Возгорание'));
 assert(crash.children[0].classList.contains('crash-wreck'));assert(crash.children[1].classList.contains('crash-wreck'));
 await pause.fire('click');const stopped=crash.children[0].style.transform;
 advance(50);assert.equal(crash.children[0].style.transform,stopped);assert.equal(crash.children.length,4);
 await pause.fire('click');advance(150);assert.equal(crash.children.length,0);assert(!scene.classList.contains('traffic-demo'));
 await $('reset').fire('click');c.requestAnimationFrame=fn=>{fn(1850);return 1};
 await $('theme').fire('click');assert(body.classList.contains('dark'));
 for(let i=0;i<5;i++)await $('appearance-trigger').fire('click');
 assert($('appearance-dialog').open);
 await appearances[1].fire('click');assert(body.classList.contains('liquid'));
 await appearances[2].fire('click');assert(body.classList.contains('minimal'));
 console.log('Liquid Glass UI smoke checks passed: migrated theme, controls, scene, traffic pause/resume/reset, crash modes and cleanup, calculation, appearance, production XGBoost only.');
})().catch(err=>{console.error(err);process.exitCode=1});
