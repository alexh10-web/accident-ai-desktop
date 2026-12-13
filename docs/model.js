function predictModel(model,d){
 const l=model.learner, v=d.visibility_km/1.609,p=d.precip_mm/25.4;
 const road=['has_amenity','has_bump','has_crossing','has_junction','has_signal'].map(k=>Number(Boolean(d[k])));
 const row=[d.temp_c*9/5+32,v,d.wind_kmh/1.609,p,...road,Math.sin(Math.PI),-1,Number(p>0),Number(v<2),road.reduce((a,b)=>a+b,0),0.3,Number(Boolean(d.is_night))].map(Math.fround);
 const base=Number(String(l.learner_model_param.base_score).replace(/[\[\]]/g,''));let sum=Math.fround(Math.log(base/(1-base)));
 for(const t of l.gradient_booster.model.trees){let i=0;while(t.left_children[i]!==-1){const x=row[t.split_indices[i]];i=Number.isNaN(x)?(t.default_left[i]?t.left_children[i]:t.right_children[i]):x<Math.fround(t.split_conditions[i])?t.left_children[i]:t.right_children[i];}sum=Math.fround(sum+Math.fround(t.split_conditions[i]));}
 return 1/(1+Math.exp(-sum));
}
if(typeof module!=='undefined')module.exports=predictModel;
if(typeof window!=='undefined'){let pending;window.accident={predict:async d=>{try{pending??=fetch('./model.json').then(r=>{if(!r.ok)throw Error('Не удалось загрузить модель');return r.json()});return {probability:Math.round(predictModel(await pending,d)*1000)/10};}catch(e){pending=null;throw e;}}};}
