"""Download the public panel used by validate.py.

    python tools/empirical/fetch.py            # World Bank only, rewrites docs/evidence/empirical/panel.csv
    python tools/empirical/fetch.py --vdem DIR # also reads a clone of vdeminstitute/vdemdata

World Development Indicators and Worldwide Governance Indicators are CC BY 4.0, so the
derived panel is committed. V-Dem and V-Party files are not copied into the repository:
the second form writes votes.csv and coups.csv next to DIR for local use (needs pyreadr).
"""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import csv, json, sys, time, urllib.request

OUT = Path('docs/evidence/empirical')
API = 'https://api.worldbank.org/v2/'
COLUMNS = {  # column: (indicator, World Bank source id)
    'growth': ('NY.GDP.MKTP.KD.ZG', 2), 'inflation': ('FP.CPI.TOTL.ZG', 2),
    'unemployment': ('SL.UEM.TOTL.NE.ZS', 2),  # national estimates, not the ILO model, which imputes from growth
    'manufacturing': ('NV.IND.MANF.ZS', 2), 'agriculture': ('NV.AGR.TOTL.ZS', 2),
    'age65': ('SP.POP.65UP.TO.ZS', 2), 'money': ('FM.LBL.BMNY.ZG', 2),
    'revenue': ('GC.REV.XGRT.GD.ZS', 2), 'lending': ('GC.NLD.TOTL.GD.ZS', 2),
    'debt': ('GC.DOD.TOTL.GD.ZS', 2), 'interest': ('GC.XPN.INTP.RV.ZS', 2),
    'deaths': ('VC.BTL.DETH', 2), 'population': ('SP.POP.TOTL', 2), 'voice': ('GOV_WGI_VA.EST', 3),
}

def read(path):
    for attempt in range(5):
        try:
            return json.load(urllib.request.urlopen(API + path, timeout=90))
        except OSError:
            if attempt == 4: raise
            time.sleep(2 ** attempt)

def series(code, source):
    out, page = {}, 1
    while True:
        head, rows = read(f'country/all/indicator/{code}?format=json&per_page=20000&date=1970:2025&source={source}&page={page}')
        for r in rows or []:
            if r['value'] is not None and r['countryiso3code']:
                out[r['countryiso3code'], int(r['date'])] = float(r['value'])
        if page >= head['pages']: return out
        page += 1

def panel():
    places = {r['id']: r['incomeLevel']['value'] for r in read('country?format=json&per_page=400')[1] if r['region']['id'] != 'NA'}
    with ThreadPoolExecutor(6) as pool:
        data = dict(zip(COLUMNS, pool.map(lambda c: series(*c), COLUMNS.values())))
    top = {}
    for (c, _), v in data['population'].items(): top[c] = max(v, top.get(c, 0))
    # Battle deaths become deaths per 100,000. Microstates are dropped: their series are mostly imputed.
    deaths = {k: 1e5 * v / data['population'][k] for k, v in data['deaths'].items() if k in data['population']}
    data['deaths'] = deaths
    names = [k for k in COLUMNS if k != 'population']
    with (OUT / 'panel.csv').open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['country', 'year', 'income', *names])
        for c in sorted(places):
            if top.get(c, 0) < 1e6: continue
            for y in range(1970, 2026):
                row = [data[k].get((c, y)) for k in names]
                if any(v is not None for v in row):
                    w.writerow([c, y, places[c], *['' if v is None else f'{v:.3f}'.rstrip('0').rstrip('.') for v in row]])

def vdem(folder):
    import pyreadr
    folder = Path(folder)
    frame = lambda name: next(iter(pyreadr.read_r(str(folder / 'data' / name)).values()))
    v = frame('vdem.RData')[['country_text_id', 'year', 'v2x_polyarchy', 'v2x_regime', 'e_pt_coup', 'e_pt_coup_attempts']]
    v = v[v.year >= 1950].dropna(subset=['e_pt_coup_attempts'])
    v.to_csv(folder / 'coups.csv', index=False)
    democracy = {(r.country_text_id, int(r.year)): r.v2x_polyarchy for r in v.itertuples()}
    p = frame('vparty.RData')[['country_text_id', 'year', 'v2paid', 'v2pavote', 'v2pagovsup']].dropna(subset=['v2paid'])
    with (folder / 'votes.csv').open('w') as f:
        w = csv.writer(f, lineterminator='\n')
        w.writerow(['country', 'year', 'previous', 'before', 'after', 'partners', 'democracy'])
        for c, z in p.groupby('country_text_id'):
            years = sorted(int(y) for y in z.year.unique())
            for a, b in zip(years, years[1:]):
                old, new = z[z.year == a], z[z.year == b].set_index('v2paid').v2pavote
                # Senior government party formed after election a, followed to election b.
                lead = old[old.v2pagovsup == 0].sort_values('v2pavote', ascending=False).head(1)
                for r in lead.itertuples():
                    v1 = new.get(r.v2paid)
                    if v1 is None or v1 != v1 or r.v2pavote != r.v2pavote: continue
                    w.writerow([c, b, a, round(r.v2pavote, 3), round(float(v1), 3), int(old.v2pagovsup.isin([0, 1]).sum()), democracy.get((c, b), '')])

if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    if '--vdem' in sys.argv: vdem(sys.argv[sys.argv.index('--vdem') + 1])
    else: panel()
