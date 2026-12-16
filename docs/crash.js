/* Сценарная иллюстрация ДТП. Не физический движок и не результат ML-модели. */
(function(root,factory){
  const traffic=typeof module!=='undefined'&&module.exports?require('./traffic.js'):root.AccidentTraffic;
  const api=factory(traffic);
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.AccidentCrash=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(traffic){
  'use strict';
  const clamp=(n,a=0,b=1)=>Math.max(a,Math.min(b,n));
  const ease=t=>1-(1-clamp(t))**3;
  const between=(a,b,t)=>a+(b-a)*t;
  function createScenario(cars,conditions={},rng=Math.random){
    const suitable=cars.filter(c=>!c.service&&c.length<=55&&['north','south'].includes(c.lane));
    const pick=list=>list[Math.min(list.length-1,Math.floor(rng()*list.length))];
    function actor(c,lane,id){
      if(c)return {...c,lane,id};
      const type=pick(['compact','sedan','suv','van']),spec=traffic.TYPES[type];
      return {id,lane,type,width:spec.width,length:spec.length,color:pick(spec.colors)};
    }
    if(!conditions.has_crossing){
      const car=pick(suitable.filter(c=>c.s>=32&&c.s<=205));
      const lane=car?.lane||pick(['south','north']),model=actor(car,lane,'demo-a');
      return {kind:'rollover',actors:[model],start:car?.s??70,impact:3.05,duration:7.3};
    }
    const lane=pick(['south','north']);
    const first=pick(suitable.filter(c=>c.lane===lane))||pick(suitable);
    const second=pick(suitable.filter(c=>c.id!==first?.id));
    const a=actor(first,lane,'demo-a'),b=actor(second,lane,'demo-b');
    // Leader brakes just before a zebra, follower catches up at the scripted contact.
    const zebra=conditions.has_junction?292:214;
    const stop=zebra-11-b.length/2,contact=stop-(a.length+b.length)/2;
    return {kind:'collision',actors:[a,b],zebra,stop,contact,startA:Math.max(a.length/2+4,contact-76),startB:stop-24,impact:1.55,duration:6.7};
  }
  function transform(car,s,lateral=0,yaw=0,z=0,pitch=0,roll=0){
    const p=traffic.pointOf({...car,s});
    return {...p,x:p.x+lateral,angle:p.angle+yaw,z,pitch,roll,s};
  }
  function sample(scenario,seconds){
    const t=clamp(seconds,0,scenario.duration),after=t-scenario.impact;
    let poses;
    if(scenario.kind==='rollover'){
      const a=scenario.actors[0],sign=a.lane==='south'?1:-1,start=scenario.start;
      const flight=clamp((t-.65)/(scenario.impact-.65)),slide=ease(after/1.1);
      const s=start+(t<.65?26*clamp(t/.65):26+91*flight)+29*slide;
      poses=[transform(a,s,sign*(Math.sin(Math.PI*flight)*14+slide*8),Math.sin(Math.PI*flight)*18*sign+slide*32*sign,
        65*Math.sin(Math.PI*flight),1080*flight,Math.sin(Math.PI*flight*2)*22)];
    }else{
      const [a,b]=scenario.actors,sign=a.lane==='south'?1:-1,u=clamp(t/scenario.impact),slide=ease(after/1.5);
      const sA=between(scenario.startA,scenario.contact,u)+48*slide;
      const sB=between(scenario.startB,scenario.stop,ease(u))+60*slide;
      const bump=after>=0&&after<.52?Math.sin(Math.PI*after/.52):0;
      poses=[transform(a,sA,-sign*12*slide,sign*(48*slide),bump*5,0,8*bump),
        transform(b,sB,sign*26*slide,-sign*32*slide,bump*8,0,-13*bump)];
    }
    const burst=after>=0&&after<.72?Math.sin(Math.PI*clamp(after/.72)):.0;
    const fire=after>=0?clamp(after/.28)*clamp((scenario.duration-t)/.8):0;
    const smoke=after>=0?clamp(after/.65)*clamp((scenario.duration-t)/.95):0;
    return {t,after,poses,burst,fire,smoke,finished:t>=scenario.duration};
  }
  return {createScenario,sample};
});
