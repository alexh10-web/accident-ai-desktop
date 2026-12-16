/* DOM/3D renderer for the isolated traffic engine. */
(function(){
  'use strict';
  const api=window.AccidentTraffic,crashes=window.AccidentCrash,$=id=>document.getElementById(id);
  const scene=$('scene'),layer=$('traffic-layer'),status=$('traffic-label'),pauseButton=$('traffic-pause');
  if(!api||!scene||!layer||!status||!pauseButton)return;
  const ids=['temp_c','precip_mm','visibility_km','wind_kmh','is_night','has_signal','has_junction','has_crossing','has_bump','has_amenity'];
  function conditions(){
    return Object.fromEntries(ids.map(id=>{const el=$(id);return [id,el.type==='checkbox'?el.checked:Number(el.value)]}));
  }
  const world=new api.TrafficWorld(conditions());
  const vehicles=new Map(),people=new Map(),reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const crashLayer=$('crash-layer');
  let paused=reduced.matches,lastTime=0,lastPaint=0,demo=null;
  const carMarkup='<div class="traffic-glow"></div><div class="scene-car traffic-model"><div class="car-body"></div><div class="car-roof"></div><div class="car-glass windshield"></div><div class="car-glass rear-glass"></div><div class="car-window window-left"></div><div class="car-window window-right"></div><div class="car-side left"></div><div class="car-side right"></div><div class="car-end front"></div><div class="car-end rear"></div><i class="wheel w1"></i><i class="wheel w2"></i><i class="wheel w3"></i><i class="wheel w4"></i><div class="traffic-cargo"><i class="cargo-top"></i><i class="cargo-left"></i><i class="cargo-right"></i><i class="cargo-back"></i></div><div class="traffic-lightbar"><i></i><i></i></div><div class="traffic-ladder"></div><div class="traffic-livery"></div></div>';
  const pedestrianMarkup='<i class="person-shadow"></i><div class="person-figure"><i class="person-head"></i><i class="person-coat"></i><i class="person-arm left"></i><i class="person-arm right"></i><i class="person-leg left"></i><i class="person-leg right"></i></div><i class="person-umbrella"></i>';
  function createVehicle(car,parent){
    const el=document.createElement('div');el.className='traffic-vehicle vehicle-'+car.type;
    el.innerHTML=carMarkup;el.setAttribute('aria-hidden','true');
    el.style.setProperty('--paint',car.color);
    el.style.setProperty('--side',shade(car.color));
    el.style.setProperty('--vehicle-w',String(car.width/38));
    el.style.setProperty('--vehicle-l',String(car.length/76));
    parent.append(el);return el;
  }
  function vehicle(car){
    let el=vehicles.get(car.id);
    if(!el){el=createVehicle(car,layer);vehicles.set(car.id,el)}
    const p=api.pointOf(car);
    el.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,0) rotateZ('+p.angle+'deg)';
    el.classList.toggle('braking',car.braking);
    // Fade while entering/leaving the model edge instead of driving off the floating board.
    const fade=Math.min(1,Math.max(0,(car.s-car.length/2)/16),Math.max(0,(api.SIZE+car.length/2-car.s)/car.length));
    el.style.opacity=String(fade);
  }
  function shade(hex){
    const value=Number.parseInt(hex.slice(1),16);
    return '#'+[16,8,0].map(shift=>Math.round(((value>>shift)&255)*.73).toString(16).padStart(2,'0')).join('');
  }
  function pedestrian(p){
    let el=people.get(p.id);
    if(!el){
      el=document.createElement('div');el.className='traffic-pedestrian';el.innerHTML=pedestrianMarkup;
      el.style.setProperty('--coat',p.color);el.setAttribute('aria-hidden','true');
      layer.append(el);people.set(p.id,el);
    }
    el.style.transform='translate3d('+p.x.toFixed(2)+'px,'+p.y.toFixed(2)+'px,1px) rotateZ('+p.angle+'deg)';
    el.classList.toggle('walking',p.walking);el.classList.toggle('umbrella',p.umbrella);
  }
  function prune(map,ids){
    for(const [id,el] of map)if(!ids.has(id)){el.remove();map.delete(id)}
  }
  function render(){
    for(const car of world.cars)vehicle(car);
    prune(vehicles,new Set(world.cars.map(c=>c.id)));
    const persons=world.pedestrianPoints();for(const p of persons)pedestrian(p);
    prune(people,new Set(persons.map(p=>p.id)));
    scene.dataset.trafficLight=world.light();
    const weather=world.profile.speed<.72?'Замедленный поток':'Движение';
    const pedestrianText=world.ped?.state==='walking'?' · Пешеходы переходят':world.ped?.state==='waiting'?' · Уступают пешеходам':'';
    const text=weather+' · '+world.cars.length+' '+pluralCars(world.cars.length)+pedestrianText;
    if(status.textContent!==text)status.textContent=text;
  }
  function makeEffect(){
    const node=className=>{const el=document.createElement('div');el.className=className;return el};
    const root=node('crash-effect'),shadow=node('crash-shadow'),glow=node('crash-ground-glow'),blast=node('crash-blast');
    const flame=node('crash-flame');flame.innerHTML='<i></i><i></i><i></i>';
    const smoke=Array.from({length:6},()=>node('crash-smoke'));
    const sparks=Array.from({length:14},()=>node('crash-spark'));
    root.append(shadow,glow,flame,blast,...smoke,...sparks);crashLayer.append(root);
    return {root,shadow,glow,flame,blast,smoke,sparks};
  }
  const pos=(x,y,z=0)=>'translate3d('+x.toFixed(2)+'px,'+y.toFixed(2)+'px,'+z.toFixed(2)+'px)';
  function renderDemo(){
    if(!demo)return;
    const {scenario,actors,effects,staticMode}=demo;
    const state=crashes.sample(scenario,staticMode?scenario.impact+1.6:demo.elapsed);
    for(let i=0;i<actors.length;i++){
      const p=state.poses[i],el=actors[i],e=effects[i];
      el.style.transform=pos(p.x,p.y,p.z)+' rotateZ('+p.angle+'deg) rotateX('+p.pitch+'deg) rotateY('+p.roll+'deg)';
      el.classList.toggle('crash-wreck',state.after>=0);
      e.root.style.transform=pos(p.x,p.y);
      e.shadow.style.opacity=String(Math.max(.12,.48-p.z/190));
      e.shadow.style.transform='scale('+(1+p.z/110)+') rotateZ('+p.angle+'deg)';
      e.glow.style.opacity=String(state.fire*.8);
      e.flame.style.opacity=String(state.fire);
      e.blast.style.opacity=String(staticMode?0:state.burst*.95);
      e.blast.style.transform='translateZ(14px) rotateX(-90deg) scale('+(0.35+Math.max(0,state.after)*3.2)+')';
      e.smoke.forEach((smoke,j)=>{
        const u=state.after<0?0:staticMode ? .35+j*.10 : ((Math.max(0,state.after)+j*.34)%2.35)/2.35;
        smoke.style.opacity=String(state.smoke*(1-u)*.58);
        smoke.style.transform=pos((j%3-1)*7+15*u,(j%2?1:-1)*10*u,14+62*u)+' rotateX(-90deg) scale('+(0.5+u*1.6)+')';
      });
      e.sparks.forEach((spark,j)=>{
        const u=Math.max(0,state.after)/.7,angle=j*2*Math.PI/e.sparks.length;
        spark.style.opacity=String(!staticMode&&u<1?state.burst*(1-u):0);
        spark.style.transform=pos(Math.cos(angle)*u*55,Math.sin(angle)*u*55,9+25*Math.sin(Math.PI*Math.min(1,u)))+' rotateZ('+j*360/e.sparks.length+'deg)';
      });
    }
    const label='Демонстрация ДТП · '+(scenario.kind==='collision'?'Столкновение':'Перевороты')+(state.after>=0?' · Возгорание':'');
    if(status.textContent!==label)status.textContent=label;
  }
  function finishDemo(){
    if(!demo)return;
    for(const node of [...demo.actors,...demo.effects.map(e=>e.root)])node.remove();
    demo=null;scene.classList.remove('traffic-demo','crash-static');render();
  }
  function launchDemo(){
    if(!crashes||!crashLayer)return;
    finishDemo();
    const scenario=crashes.createScenario(world.cars,conditions());
    demo={scenario,elapsed:0,staticMode:reduced.matches,actors:scenario.actors.map(car=>createVehicle(car,crashLayer)),effects:scenario.actors.map(()=>makeEffect())};
    scene.classList.add('traffic-demo');scene.classList.toggle('crash-static',demo.staticMode);
    for(const el of demo.actors)el.classList.add('crash-actor');
    if(!demo.staticMode&&paused)setPaused(false);
    lastTime=0;renderDemo();
  }
  function pluralCars(n){const k=n%10,m=n%100;return m>=11&&m<=14?'машин':k===1?'машина':k>=2&&k<=4?'машины':'машин'}
  function setPaused(value){
    paused=value;scene.classList.toggle('traffic-paused',paused);
    pauseButton.textContent=paused?'▶':'II';
    pauseButton.setAttribute('aria-pressed',String(paused));
    const label=paused?'Возобновить движение':'Приостановить движение';
    pauseButton.setAttribute('aria-label',label);pauseButton.title=label;
    lastTime=0;if(demo)renderDemo();else render();
  }
  for(const id of ids){const input=$(id);input.addEventListener(input.type==='checkbox'?'change':'input',()=>{finishDemo();world.setConditions(conditions());render()})}
  $('reset').addEventListener('click',()=>{finishDemo();world.setConditions(conditions());world.reset();render()});
  $('calculate').addEventListener('click',launchDemo);
  pauseButton.addEventListener('click',()=>setPaused(!paused));
  reduced.addEventListener?.('change',()=>{if(reduced.matches){if(demo){demo.staticMode=true;demo.elapsed=0;scene.classList.add('crash-static')}setPaused(true)}});
  function tick(t){
    requestAnimationFrame(tick);
    const dt=lastTime?(t-lastTime)/1000:0;lastTime=t;
    if(document.hidden||scene.getClientRects().length===0)return;
    if(demo){
      if(paused&&!demo.staticMode)return;
      demo.elapsed+=Math.min(dt,.05);
      if(demo.elapsed>=(demo.staticMode?3.5:demo.scenario.duration)){finishDemo();return}
      if(t-lastPaint>=16){renderDemo();lastPaint=t}
      return;
    }
    if(paused)return;
    world.step(Math.min(dt,.05));
    if(t-lastPaint>=16){render();lastPaint=t}
  }
  setPaused(paused);
  render();requestAnimationFrame(tick);
})();
