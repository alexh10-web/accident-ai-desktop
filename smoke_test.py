from predict import predict
from pathlib import Path
v=predict(dict(temp_c=4,visibility_km=7,wind_kmh=51,precip_mm=52,is_night=False,has_signal=True,has_junction=False,has_crossing=False,has_bump=False,has_amenity=False),Path('assets'))
assert 0 <= v <= 100
print('Model test:',v)
