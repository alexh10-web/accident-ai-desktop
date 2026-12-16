/* Изолированная анимационная модель городской сцены.
   Единицы — условные координаты диорамы, не реальные км/ч или интенсивность движения.
   Ни один параметр этой симуляции не передаётся в ML-модели. */
(function(root,factory){
  const api=factory();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.AccidentTraffic=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
  'use strict';
  const SIZE=420,EPS=1e-5;
  const TYPES={
    compact:{label:'Хэтчбек',width:23,length:38,speed:1.04,colors:['#a4bbb9','#e9c54a','#d7dde3','#5d8dbb']},
    sedan:{label:'Седан',width:24,length:46,speed:1.02,colors:['#d24248','#e3e7e9','#42536b','#a1b3ba','#323b43']},
    suv:{label:'Кроссовер',width:29,length:50,speed:.98,colors:['#4a6d61','#d8cbb6','#59636e','#cfd6dd']},
    van:{label:'Фургон',width:29,length:54,speed:.9,colors:['#e4e6df','#8da6b6','#c8ae79']},
    bus:{label:'Автобус',width:31,length:72,speed:.82,colors:['#d2dbe3','#a6c4a6','#eab850']},
    truck:{label:'Грузовик',width:30,length:66,speed:.8,colors:['#78929d','#c2b9a2','#cfdae1']},
    police:{label:'Полиция',width:25,length:46,speed:1.03,colors:['#edf2f6'],service:true},
    ambulance:{label:'Скорая помощь',width:29,length:55,speed:.94,colors:['#f5f5ec'],service:true},
    fire:{label:'Пожарная машина',width:31,length:64,speed:.85,colors:['#c83933'],service:true},
    utility:{label:'Дорожная служба',width:29,length:53,speed:.85,colors:['#ed9a36'],service:true}
  };
  const LANES={
    south:{axis:'vertical',x:176,angle:180,point:s=>[176,s]},
    north:{axis:'vertical',x:244,angle:0,point:s=>[244,SIZE-s]},
    east:{axis:'horizontal',y:244,angle:90,point:s=>[s,244]},
    west:{axis:'horizontal',y:176,angle:-90,point:s=>[SIZE-s,176]}
  };
  const BASE_CONDITIONS={temp_c:20,precip_mm:0,visibility_km:10,wind_kmh:10,is_night:false,has_junction:false,has_crossing:false,has_signal:false,has_bump:false,has_amenity:false};
  const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
  function trafficProfile(input={}){
    const c={...BASE_CONDITIONS,...input},wet=Number(c.precip_mm)>0,snow=wet&&c.temp_c<=0;
    const rainFactor=wet?(snow?.64:.80):1;
    const visibilityFactor=clamp(.53+Math.max(0,c.visibility_km)*.117,.53,1);
    const windFactor=1-clamp(c.wind_kmh/200,0,.2);
    const speed=clamp(rainFactor*visibilityFactor*windFactor*(c.is_night?.92:1),.32,1);
    const density=clamp((snow?.58:wet?.77:1)*visibilityFactor*(c.is_night?.8:1),.28,1);
    return {speed,density,gap:12+(1-speed)*20,spawnInterval:3.2/density,snow,wet};
  }
  function signalPhase(time,junction){
    if(junction){
      const t=time%28;
      if(t<11)return {axis:'vertical',light:'green'};
      if(t<13)return {axis:null,light:'yellow'};
      if(t<14)return {axis:null,light:'red'};
      if(t<25)return {axis:'horizontal',light:'green'};
      return {axis:null,light:t<27?'yellow':'red'};
    }
    const t=time%20;
    return t<12?{axis:'vertical',light:'green'}:t<14?{axis:null,light:'yellow'}:{axis:null,light:'red'};
  }
  function crossingInfo(junction){
    return junction?[
      {id:'north',axis:'vertical',center:128},
      {id:'south',axis:'vertical',center:292},
      {id:'west',axis:'horizontal',center:128},
      {id:'east',axis:'horizontal',center:292}
    ]:[{id:'middle',axis:'vertical',center:214}];
  }
  function crossBand(crossing,lane){
    if(crossing.axis!==LANES[lane].axis)return null;
    const center=lane==='north'||lane==='west'?SIZE-crossing.center:crossing.center;
    return {start:center-12,end:center+12};
  }
  function pointOf(car){const [x,y]=LANES[car.lane].point(car.s);return {x,y,angle:LANES[car.lane].angle}}
  class TrafficWorld {
    constructor(conditions={},rng=Math.random){
      this.rng=rng;this.conditions={...BASE_CONDITIONS,...conditions};this.nextId=1;this.bag=[];this.completed=0;
      this.pedestrianCycles=0;this.yieldEvents=0;this.reset();
    }
    random(min,max){return min+(max-min)*this.rng()}
    nextType(){
      if(!this.bag.length){
        this.bag=['compact','sedan','suv','sedan','van','compact','bus','truck','sedan','police','suv','ambulance','van','utility','sedan','fire','compact'];
        for(let i=this.bag.length-1;i>0;i--){const j=Math.floor(this.rng()*(i+1));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]]}
      }
      return this.bag.pop();
    }
    makeCar(lane,s,type){
      const kind=type||this.nextType(),spec=TYPES[kind];
      return {id:this.nextId++,lane,s,type:kind,width:spec.width,length:spec.length,color:spec.colors[Math.floor(this.rng()*spec.colors.length)],service:!!spec.service,
        desired:spec.speed*this.random(.91,1.09)*57,v:0,braking:false,wait:0};
    }
    reset(){
      this.time=0;this.cars=[];this.ped=null;this.nextPed=this.random(4,8);this.axis='vertical';this.axisUntil=7;this.lastGrant=null;this.spawnTimers={};
      this.lanes=this.conditions.has_junction?['south','north','east','west']:['south','north'];
      // Start with several recognizably different vehicles, never overlapping.
      this.cars.push(this.makeCar('south',74,'compact'),this.makeCar('south',306,'suv'),this.makeCar('north',92,'utility'),this.makeCar('north',285,'sedan'));
      if(this.conditions.has_junction)this.cars.push(this.makeCar('east',75,'van'),this.makeCar('west',70,'bus'));
      for(const lane of this.lanes)this.spawnTimers[lane]=this.random(1.3,3.8);
      this.profile=trafficProfile(this.conditions);
    }
    setConditions(next){
      const prev=this.conditions;
      this.conditions={...prev,...next};this.profile=trafficProfile(this.conditions);
      if(!!prev.has_junction!==!!this.conditions.has_junction||!!prev.has_crossing!==!!this.conditions.has_crossing)this.reset();
    }
    get entry(){return this.conditions.has_crossing?116:142}
    get exit(){return this.conditions.has_crossing?304:278}
    committed(car,start,end){
      return car.s+car.length/2>start-4+EPS&&car.s-car.length/2<end+4;
    }
    occupiedAxes(){
      return new Set(this.cars.filter(c=>this.committed(c,this.entry,this.exit)).map(c=>LANES[c.lane].axis));
    }
    chooseAxis(phase){
      if(!this.conditions.has_junction)return null;
      const occupied=this.occupiedAxes();
      if(this.conditions.has_signal)return occupied.size&&!occupied.has(phase.axis)?null:phase.axis;
      const demand=axis=>this.cars.some(c=>LANES[c.lane].axis===axis&&!this.committed(c,this.entry,this.exit)&&c.s+c.length/2<=this.entry-4+EPS&&c.s>this.entry-115);
      const other=this.axis==='vertical'?'horizontal':'vertical';
      // A lease ends when another direction is waiting; vehicles already inside finish crossing.
      if(occupied.size){
        const axis=[...occupied][0];this.axis=axis;
        return demand(other)&&this.time>=this.axisUntil?null:axis;
      }
      if((this.time>=this.axisUntil||!demand(this.axis))&&demand(other)){
        this.axis=other;this.axisUntil=this.time+6.5;
      }else if(this.time>=this.axisUntil&&!demand(other))this.axisUntil=this.time+6.5;
      return this.axis;
    }
    startPedestrianGroup(){
      const choices=crossingInfo(this.conditions.has_junction),crossing=choices[Math.floor(this.rng()*choices.length)];
      const jobs=1+Math.floor(this.rng()*3);
      this.ped={crossing,state:'waiting',elapsed:0,direction:this.rng()<.5?1:-1,
        walkers:Array.from({length:jobs},(_,i)=>({id:this.nextId++,delay:i*.55,duration:this.random(7.5,9.5)/(this.profile.snow?.82:1),offset:(i-(jobs-1)/2)*5,color:['#d4a84e','#536985','#a56267','#4f7864','#cab89a'][Math.floor(this.rng()*5)]}))};
    }
    advancePedestrians(dt){
      if(!this.conditions.has_crossing){this.ped=null;return}
      if(!this.ped&&this.time>=this.nextPed)this.startPedestrianGroup();
      if(!this.ped)return;
      if(this.ped.state==='waiting'){
        const conflict=this.cars.some(c=>{const b=crossBand(this.ped.crossing,c.lane);return b&&this.committed(c,b.start,b.end)});
        if(!conflict){this.ped.state='walking';this.ped.elapsed=0;this.pedestrianCycles++}
      }else{
        this.ped.elapsed+=dt;
        if(this.ped.walkers.every(w=>this.ped.elapsed>=w.duration+w.delay+.4)){
          this.ped=null;this.nextPed=this.time+this.random(5,11)/Math.sqrt(this.profile.density);
        }
      }
    }
    pedestrianPoints(){
      if(!this.ped)return [];
      const g=this.ped;
      return g.walkers.map(w=>{
        const progress=g.state==='waiting'?0:clamp((g.elapsed-w.delay)/w.duration,0,1);
        const across=g.direction>0?135+150*progress:285-150*progress;
        return {...w,x:g.crossing.axis==='vertical'?across:g.crossing.center+w.offset,
          y:g.crossing.axis==='vertical'?g.crossing.center+w.offset:across,
          angle:g.crossing.axis==='vertical'?(g.direction>0?90:-90):(g.direction>0?180:0),
          walking:g.state==='walking'&&progress>0&&progress<1,umbrella:this.profile.wet};
      });
    }
    spawn(dt){
      for(const lane of this.lanes){
        this.spawnTimers[lane]-=dt;if(this.spawnTimers[lane]>0)continue;
        // Front may enter only once a whole largest vehicle and its gap can fit.
        const first=this.cars.filter(c=>c.lane===lane).sort((a,b)=>a.s-b.s)[0];
        if(this.cars.length>=22||first&&first.s-first.length/2<75+this.profile.gap){this.spawnTimers[lane]=.7;continue}
        const car=this.makeCar(lane,0);car.s=car.length/2+1;car.v=car.desired*this.profile.speed*.75;this.cars.push(car);
        this.spawnTimers[lane]=this.profile.spawnInterval*this.random(.85,1.45)*(LANES[lane].axis==='horizontal'?1.15:1);
      }
    }
    step(delta){
      const dt=clamp(Number(delta)||0,0,.05);
      if(!dt)return;
      this.time+=dt;
      this.advancePedestrians(dt);
      const rawPhase=signalPhase(this.time,this.conditions.has_junction);
      const phase=this.conditions.has_signal&&this.ped?.crossing.axis===rawPhase.axis?{axis:null,light:'red'}:rawPhase;
      const grant=this.chooseAxis(phase);
      this.lastGrant=grant;
      for(const lane of this.lanes){
        const axis=LANES[lane].axis;
        const cars=this.cars.filter(c=>c.lane===lane).sort((a,b)=>b.s-a.s);
        let leader=null;
        for(const car of cars){
          let limit=Infinity,reason='';
          const stop=(start,end,why)=>{
            if(this.committed(car,start,end))return;
            const line=start-4-car.length/2;
            if(car.s<=line+EPS&&line<limit){limit=line;reason=why}
          };
          if(leader)limit=leader.s-leader.length/2-car.length/2-this.profile.gap;
          if(this.conditions.has_junction&&grant!==axis)stop(this.entry,this.exit,'junction');
          if(!this.conditions.has_junction&&this.conditions.has_signal&&phase.axis!==axis)stop(193,227,'signal');
          if(this.ped){
            const band=crossBand(this.ped.crossing,lane);
            if(band)stop(band.start,band.end,'pedestrian');
          }
          let desired=car.desired*this.profile.speed;
          // A speed bump affects a short piece of the main carriageway only.
          const bump=lane==='south'?342:78;
          if(this.conditions.has_bump&&axis==='vertical'&&Math.abs(car.s-bump)<45)desired*=.6;
          const distance=Math.max(0,limit-car.s);
          const target=Math.min(desired,Math.sqrt(2*100*distance));
          const old=car.v;
          car.v+=clamp(target-car.v,-100*dt,36*dt);
          const move=Math.min(distance,car.v*dt);
          car.s+=move;car.v=move/dt;
          car.braking=car.v<old-.4||car.v<desired*.45;
          if(reason==='junction'&&car.v<2&&car.wait<.1)this.yieldEvents++;
          car.wait=car.v<2?car.wait+dt:0;
          leader=car;
        }
      }
      // Remove only after the rear has reached the edge; render fades the last few units.
      this.cars=this.cars.filter(c=>{if(c.s>SIZE+c.length/2){this.completed++;return false}return true});
      this.spawn(dt);
    }
    light(){
      if(!this.conditions.has_signal)return 'off';
      const phase=signalPhase(this.time,this.conditions.has_junction);
      // The visible signal faces the vertical main road.
      if(this.ped&&this.ped.crossing.axis==='vertical')return 'red';
      if(phase.axis==='vertical')return 'green';
      if(phase.light==='yellow'&&this.time%(this.conditions.has_junction?28:20)<14)return 'yellow';
      return 'red';
    }
  }
  return {TrafficWorld,TYPES,LANES,trafficProfile,pointOf,crossBand,signalPhase,SIZE};
});
