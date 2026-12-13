import sys,json,math,pathlib

def predict(d,assets):
    import pandas as pd
    import xgboost
    m=assets/'model.ubj'; f=assets/'features.json'
    if not m.exists() or not f.exists(): raise ValueError('Файлы модели отсутствуют. Переустановите приложение.')
    bounds={'temp_c':(-30,50),'visibility_km':(0,16),'wind_kmh':(0,100),'precip_mm':(0,100)}
    for k,(lo,hi) in bounds.items():
        if not lo<=float(d[k])<=hi: raise ValueError('Недопустимый параметр: '+k)
    road={k:int(bool(d[k])) for k in ['has_amenity','has_bump','has_crossing','has_junction','has_signal']}
    v=float(d['visibility_km'])/1.609; p=float(d['precip_mm'])/25.4
    row={'Temperature(F)':float(d['temp_c'])*9/5+32,'Visibility(mi)':v,'Wind_Speed(mph)':float(d['wind_kmh'])/1.609,'Precipitation(in)':p,'Amenity':road['has_amenity'],'Bump':road['has_bump'],'Crossing':road['has_crossing'],'Junction':road['has_junction'],'Traffic_Signal':road['has_signal'],'Sunrise_Sunset_Night':int(bool(d['is_night'])),'Road_Complexity':sum(road.values()),'Is_Rain':int(p>0),'Is_Fog':int(v<2),'Hour_Sin':math.sin(math.pi),'Hour_Cos':math.cos(math.pi),'Day_Sin':0,'Day_Cos':1,'State_Severity_Mean':0.3}
    model=xgboost.Booster(); model.load_model(m); features=json.loads(f.read_text())
    return round(float(model.predict(xgboost.DMatrix(pd.DataFrame([row]).reindex(columns=features,fill_value=0)))[0])*100,1)
if __name__=='__main__':
    try: print(json.dumps({'probability':predict(json.load(sys.stdin),pathlib.Path(sys.argv[1]))}))
    except Exception as e: print(json.dumps({'error':str(e)},ensure_ascii=True))
