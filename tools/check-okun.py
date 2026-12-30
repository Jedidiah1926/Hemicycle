"""First differences with intercept, using only prior years for calibration."""
import csv, math, statistics as st
from pathlib import Path
rows = list(csv.DictReader((Path(__file__).resolve().parents[1]/'docs/evidence/panel.csv').open()))
for country in sorted({r['country'] for r in rows}):
    series = [r for r in rows if r['country']==country]
    pairs = [(int(b['year']),float(b['growth']),float(b['unemployment'])-float(a['unemployment']))
             for a,b in zip(series,series[1:]) if int(b['year'])==int(a['year'])+1]
    x,y = zip(*[(g,u) for t,g,u in pairs if t<=2016])
    slope = st.linear_regression(x,y).slope
    def error(beta):
        return math.sqrt(st.mean((u-st.mean(y)-beta*(g-st.mean(x)))**2 for t,g,u in pairs if t>2016))
    print(country,round(slope,3),round(error(-.4),3),round(error(slope),3))
    assert error(slope) < error(-.4), country
    import re
    engine = (Path(__file__).resolve().parents[1]/'frontend/src/core/spillovers.ts').read_text()
    match = re.search(r'\b'+country+r':\s*(-?\d*\.\d+)',engine)
    assert match and float(match[1]) == round(slope,3), country
