"""Pass a directory with the six WDI CSV downloads named CODE.zip."""
import csv, io, sys, zipfile
from pathlib import Path

codes = ['NY.GDP.MKTP.KD.ZG','FP.CPI.TOTL.ZG','SL.UEM.TOTL.ZS',
         'NV.IND.MANF.ZS','NV.AGR.TOTL.ZS','SP.POP.65UP.TO.ZS']
years = range(1999,2025)
def load(code):
    with zipfile.ZipFile(Path(sys.argv[1])/(code+'.zip')) as z:
        def read(prefix):
            return z.read(next(k for k in z.namelist() if k.startswith(prefix))).decode('utf-8-sig')
        countries={r['Country Code'] for r in csv.DictReader(io.StringIO(read('Metadata_Country'))) if r['Region']}
        text=read('API')
        return {r['Country Code']:[round(float(r[str(y)]),5) for y in years]
                for r in csv.DictReader(io.StringIO(text[text.index('"Country Name"'):]))
                if r['Country Code'] in countries and all(r[str(y)] for y in years)}
tables=[load(c) for c in codes]
with open('docs/evidence/state-panel.csv','w') as f:
    w=csv.writer(f,lineterminator='\n')
    w.writerow(['country','year','growth','inflation','unemployment','manufacturing','agriculture','age65'])
    for country in sorted(set.intersection(*(set(t) for t in tables))):
        for i,y in enumerate(years):
            w.writerow([country,y,*[t[country][i] for t in tables]])
