'use strict';
const assert=require('node:assert/strict');
const model=require('./docs/model.json');
const predict=require('./docs/model.js');
assert.equal(model.learner.feature_names.length,16);
for(let i=0;i<100;i++){
 const p=predict(model,{temp_c:-30+i*.8,visibility_km:i%17,wind_kmh:i,precip_mm:i%31,is_night:i%2===0,has_signal:i%3===0,has_crossing:i%4===0,has_junction:i%5===0,has_bump:i%6===0,has_amenity:i%7===0});
 assert(Number.isFinite(p)&&p>=0&&p<=1);
}
console.log('Production XGBoost model passed 100 input checks.');
