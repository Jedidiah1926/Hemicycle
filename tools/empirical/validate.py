"""Estimate the empirical coefficients and score them out of sample.

    python tools/empirical/validate.py                  # World Bank checks, committed panel
    python tools/empirical/validate.py --vdem DIR       # adds votes and coups (run fetch.py --vdem DIR first)
    python tools/empirical/validate.py --write          # also rewrites validation.csv and estimates.json
    python tools/empirical/validate.py --check-engine   # shipped constants and functions equal the estimates

Needs numpy. Every model is scored on countries and years it was not fitted on, unless a row says otherwise.
To repeat this with newer data run fetch.py, then this file, then compare validation.csv in the diff.
"""
from pathlib import Path
import csv, json, subprocess, sys, zlib
import numpy as np

OUT = Path('docs/evidence/empirical')
FOLDS = 5
COVID = (2020, 2021)
rows, estimates = [], {}
# What the game uses. Rows named `shipped` score these values, so a change in the source shows up here.
SHIP = json.JSONDecoder().raw_decode(Path('frontend/src/core/empirical.ts').read_text().split('export const values = ')[1])[0]

def load():
    table = {}
    with (OUT / 'panel.csv').open() as f:
        for r in csv.DictReader(f):
            table.setdefault(r['country'], {})[int(r['year'])] = {k: float(v) if v not in ('',) else np.nan for k, v in r.items() if k not in ('country', 'year', 'income')} | {'income': r['income']}
    return table
panel = load()
blank = dict.fromkeys(next(iter(next(iter(panel.values())).values())), np.nan)
def at(c, y, k): return panel[c].get(y, blank)[k]
fold = lambda c: zlib.crc32(c.encode()) % FOLDS
rmse = lambda e: float(np.sqrt(np.mean(np.square(e)))) if len(e) else np.nan
ols = lambda X, y: np.linalg.lstsq(X, y, rcond=None)[0]
def record(test, group, unit, mask, **models):
    """One line of validation.csv. `models` maps a name to its errors on every observation."""
    row = dict(test=test, group=group, unit=unit, n=int(mask.sum()), **{k: round(rmse(e[mask]), 3) for k, e in models.items()})
    if row['n'] >= 8: rows.append(row)
def groups(c, y, test):
    """Holdout cuts asked for in the brief: world, income, regime, Korea, and crisis years."""
    rich = np.array([panel[a].get(b, blank)['income'] == 'High income' for a, b in zip(c, y)])
    # Governance scores start in 1996, so each country keeps its mean. Zero is the world average.
    means = {a: np.nanmean([v['voice'] for v in panel[a].values()] or [np.nan]) if any(v['voice'] == v['voice'] for v in panel[a].values()) else np.nan for a in set(c)}
    voice = np.array([means[a] for a in c])
    crisis = np.isin(y, (2009, *COVID))
    return {'world': test, 'high income': test & rich, 'other income': test & ~rich, 'freer half (WGI voice > 0)': test & (voice > 0),
            'less free half (WGI voice <= 0)': test & (voice <= 0), 'Korea': test & (c == 'KOR'), 'crisis years 2009, 2020, 2021': test & crisis, 'without crisis years': test & ~crisis}

# ---- trend: the engine's own three-year moving averages, known before the year they are used in ----
def trends(c):
    state, out = {}, {}
    for y in sorted(panel[c]):
        out[y] = dict(state)
        for k in ('growth', 'inflation', 'unemployment'):
            v = at(c, y, k)
            if v == v: state[k] = state.get(k, v) + (v - state.get(k, v)) * (1 - np.exp(-1 / 3))
    return out
trend = {c: trends(c) for c in panel}

# ---- 1. How fast does unemployment return to its country norm? ----
def bank():
    text = Path('frontend/src/core/state-samples.ts').read_text()
    s = json.loads(text.split('export const samples = ')[1])
    center, scale, r = np.array(s['center']), np.array(s['scale']), np.array(s['rows'])
    def slope(x):
        z = np.clip((np.array(x) - center) / scale, -3, 3)
        w = np.exp(-((z - r[:, :6]) ** 2).sum(1) / 2)
        return float((w * r[:, 6]).sum() / w.sum())
    return slope
slope = bank()
def jobs():
    data = []
    for c in panel:
        for y in panel[c]:
            t = trend[c][y]
            x = [t.get(k, np.nan) for k in ('growth', 'inflation', 'unemployment')] + [at(c, y - 1, k) for k in ('manufacturing', 'agriculture', 'age65')]
            u, last, g = at(c, y, 'unemployment'), at(c, y - 1, 'unemployment'), at(c, y, 'growth')
            past = [v for v in (at(c, k, 'unemployment') for k in range(1970, y)) if v == v]
            if len(past) >= 8 and np.isfinite([*x, u, last, g]).all():
                data.append((c, y, u - last, slope(x), np.clip(g - t['growth'], -8, 8), np.mean(past) - last))
    c, y = np.array([d[0] for d in data]), np.array([d[1] for d in data])
    du, b, gap, away = np.array([d[2:] for d in data]).T
    # One-year changes: the response to growth is the shipped one, only the return speed varies.
    def error(s): return du - b * gap - away * (1 - np.exp(-s))
    for name, m in groups(c, y, y >= 2011).items():
        record('unemployment, one-year change', name, 'pp', m, previous=error(.8), shipped=error(SHIP['jobsReturn']), no_change=du, no_return=error(0))
    for name, m in {'1971-1999, never used to fit the growth response': y < 2000}.items():
        record('unemployment, one-year change', name, 'pp', m, previous=error(.8), shipped=error(SHIP['jobsReturn']), no_change=du, no_return=error(0))
    # Several horizons. The anchor is the mean known at the start, so nothing leaks backwards.
    grid, best = np.arange(0, 1.001, .01), {}
    for h in (1, 3, 5, 10):
        d = []
        for k in panel:
            for t in panel[k]:
                past = [v for v in (at(k, j, 'unemployment') for j in range(1970, t + 1)) if v == v]
                now, later = at(k, t, 'unemployment'), at(k, t + h, 'unemployment')
                if len(past) >= 8 and now == now and later == later: d.append((k, t, now, later, np.mean(past)))
        k, t = np.array([q[0] for q in d]), np.array([q[1] for q in d]); now, later, norm = np.array([q[2:] for q in d]).T
        err = lambda s: later - norm - (now - norm) * np.exp(-s * h)
        fit = (t + h) <= 2010
        best[h] = float(min(grid, key=lambda s: rmse(err(s)[fit])))
        for name, m in groups(k, t, t >= 2011).items():
            if name in ('world', 'high income', 'other income', 'Korea'):
                record(f'unemployment level, {h} years ahead', name, 'pp', m, previous=err(.8), shipped=err(SHIP['jobsReturn']), no_change=err(0), refit=err(best[h]))
    estimates['jobsReturn'] = dict(per_horizon=best, rule='median of the 3, 5 and 10 year fits to targets up to 2010', value=float(np.median([best[h] for h in (3, 5, 10)])))

# ---- 2. Money growth and prices ----
def prices():
    d = []
    for c in panel:
        for y in panel[c]:
            i, last, m, g = at(c, y, 'inflation'), at(c, y - 1, 'inflation'), at(c, y, 'money'), at(c, y, 'growth')
            if np.isfinite([i, last, m, g]).all() and m < 300 and i < 300 and m > -20: d.append((c, y, i, np.clip(last, -5, 100), m - g))
    c, y = np.array([q[0] for q in d]), np.array([q[1] for q in d]); i, last, x = np.array([q[2:] for q in d]).T
    f, train = np.array([fold(k) for k in c]), y < 2005
    k = 1 - np.exp(-2.5)
    pieces = np.c_[np.minimum(x, 10), np.clip(x - 10, 0, 20), np.maximum(x - 30, 0)] * k
    def anchored(w): return last * (1 - k) + k * (w * 2 + (1 - w) * (.6 * last + .4 * np.maximum(-2, x)))
    for w in (.8, .6, .4):  # weight on the 2% target: confidence/100, plus .15 for an independent bank
        r = i - anchored(w); new = np.zeros(len(i)); old = r - k * .45 * (x - 2); old = old - old[train].mean()
        X = np.c_[np.ones(len(i)), pieces]
        for j in range(FOLDS):
            a = train & (f != j); new[f == j] = (r - X @ ols(X[a], r[a]))[f == j]
        b = ols(X[train], r[train])
        flat = r - r[train].mean()
        for name, m in {**groups(c, y, ~train), 'money growth under 10% above output': ~train & (x < 10), 'money growth over 30% above output': ~train & (x > 30)}.items():
            record(f'inflation, target weight {w}', name, 'pp', m, previous=old, shipped=new, no_money=flat)
        if w == .8: estimates['moneyPrices'] = dict(rule='fit to years before 2005 at target weight 0.8', below10=float(b[1]), from10to30=float(b[2]), above30=float(b[3]), intercept_not_used=float(b[0]))

# ---- 3. Potential growth and the age structure ----
def potential():
    final = None
    for H in (5, 10):
        d = []
        for c in panel:
            for y in panel[c]:
                g = np.array([at(c, y + j, 'growth') for j in range(1, H + 1)]); a = at(c, y, 'age65')
                if np.isfinite(g).all() and a == a: d.append((c, y, 100 * np.log1p(g / 100).mean(), a))
        c, y = np.array([q[0] for q in d]), np.array([q[1] for q in d]); g, a = np.array([q[2:] for q in d]).T
        f = np.array([fold(k) for k in c]); X = np.c_[np.ones(len(a)), a]
        for start in (1995, 2000, 2005, 2010, 2015)[:5 if H == 5 else 4]:
            test, train = (y >= start) & (y < start + 5), (y + H <= start) & (y + H > start - 40)
            line = np.zeros(len(g))
            for j in range(FOLDS):
                q = train & (f != j); line[f == j] = X[f == j] @ ols(X[q], np.clip(g[q], -5, 10))
            for name, m in groups(c, y, test).items():
                if name in ('world', 'high income', 'other income', 'Korea') or 'half' in name:
                    record(f'average growth over the next {H} years, from {start}', name, 'pp/year', m, previous=g - 1.6, shipped=g - (.8 + line / 2), full_line=g - line)
        if H == 10:
            q = y + H > y.max() + H - 40; final = ols(X[q], np.clip(g[q], -5, 10))
    estimates['ageGrowth'] = dict(rule='half way between the old constant 1.6 and the line fitted to the last 40 years of ten-year averages', intercept=float(.8 + final[0] / 2), slope=float(final[1] / 2), full_intercept=float(final[0]), full_slope=float(final[1]))

# ---- 4. Economic conditions and the senior government party's next vote ----
MONTHS = 4 * (1 - .75 ** 12)  # a monthly impulse held for a year, as the engine accumulates it
def votes(folder):
    d = []
    for r in csv.DictReader((folder / 'votes.csv').open()):
        c, y = r['country'], int(r['year'])
        if c not in panel or not r['democracy'] or float(r['democracy']) <= .5 or y - int(r['previous']) > 6 or float(r['before']) <= 5: continue
        s = [v for lag in (0, 1) for v in (*[at(c, y - lag, k) for k in ('growth', 'inflation', 'unemployment')], *[trend[c].get(y - lag, {}).get(k, np.nan) for k in ('growth', 'inflation', 'unemployment')])]
        if np.isfinite(s).all(): d.append((c, y, float(r['after']) - float(r['before']), float(r['before']), float(r['partners']), *s))
    c, y = np.array([q[0] for q in d]), np.array([q[1] for q in d]); A = np.array([q[2:] for q in d]).T
    change, before, partners, S = A[0], A[1], A[2], A[3:]
    train = y < 2008; X = np.c_[np.ones(len(y)), (before - 35) / 10]  # cost of ruling and party size, absent from the game
    def effect(lag, kind, a, b, u, cap):
        g, i, n, tg, ti, tn = S[6 * lag:6 * lag + 6]
        gap = g - (2 if kind == 'level' else tg)
        w = np.where(gap < 0, .2, .12) if kind == 'old' else a
        return MONTHS * cap * np.tanh((gap * w - b * np.maximum(0, i - ti - 2) - u * np.maximum(0, n - tn)) / cap)
    def errors(*q):  # mean squared error of the two lags, with the intercept learnt from training years
        out = []
        for lag in (0, 1):
            r = change - effect(lag, *q); out.append(r - X @ ols(X[train], r[train]))
        return out
    join = lambda e: np.sqrt((e[0] ** 2 + e[1] ** 2) / 2)
    grid = [('level' if L else 'trend', a, b, u, cap) for L in (0, 1) for a in (0, .04, .08, .12, .16) for b in (0, .045, .09) for u in (0, .075, .15, .225, .3, .375, .45) for cap in (.45, .9, 1.5, 2.5, 5)]
    live = ('level', *(SHIP['economicVote'][k] for k in ('growth', 'inflation', 'unemployment', 'cap')))
    best = min(grid, key=lambda q: rmse(join(errors(*q))[train]))
    old, new, none = join(errors('old', 0, .09, .15, .45)), join(errors(*best)), join(errors('level', 0, 0, 0, 1))
    shipped = join(errors(*live))
    for name, m in {'training years 1972-2007 (fitted)': train, **groups(c, y, ~train)}.items():
        record('vote change of the senior government party', name, 'pp', m, previous=old, shipped=shipped, no_economy=none, refit=new)
    rng, held = np.random.default_rng(0), np.unique(c[~train]); gains = {}
    for name, base in (('previous', old), ('no_economy', none)):
        part = {k: ((base ** 2 - shipped ** 2)[~train & (c == k)]) for k in held}
        draws = [np.concatenate([part[k] for k in rng.choice(held, len(held))]).mean() for _ in range(2000)]
        gains[name] = [round(float(v), 2) for v in (np.mean((base ** 2 - shipped ** 2)[~train]), *np.percentile(draws, [5, 95]))]
    h = effect(0, *live); one = partners <= 1
    Z = np.c_[X, one, h * one, h * ~one]; b = ols(Z, change); r = change - Z @ b; V = np.linalg.inv(Z.T @ Z); se = np.sqrt(np.diag(V @ (Z.T * r ** 2) @ Z @ V))
    estimates['economicVote'] = dict(rule='grid, training elections before 2008 only', reference=best[0], growth=best[1], inflation=best[2], unemployment=best[3], cap=best[4], elections=len(y), held_out=int((~train).sum()),
        mse_gain_mean_p5_p95=gains, cost_of_ruling_pp=round(float(change.mean()), 2), responsibility_single_party=[round(float(b[3]), 2), round(float(se[3]), 2)], responsibility_coalition=[round(float(b[4]), 2), round(float(se[4]), 2)])

# ---- 5. Values that were compared with data and left alone ----
def benchmarks(folder):
    out = {}
    # Budget balance and the engine's own output gap (decays at 1.2 a year). Engine: 1.2% of ~28% revenue per point.
    d = []
    for c in panel:
        gap = before = 0.
        for y in sorted(panel[c]):
            g, t = at(c, y, 'growth'), trend[c][y].get('growth', np.nan)
            before, gap = gap, np.clip(gap * np.exp(-1.2) + (g - t if np.isfinite(g - t) else 0), -15, 15)
            b, r = at(c, y, 'lending') - at(c, y - 1, 'lending'), at(c, y, 'revenue') - at(c, y - 1, 'revenue')
            if np.isfinite([b, r]).all() and abs(b) < 10 and abs(r) < 10 and abs(gap - before) < 15: d.append((y, gap - before, b, r))
    y, x, b, r = np.array(d).T; late = y > 2010
    fit = np.polyfit(x[~late], b[~late], 1)[0]
    out['balance_per_gap_point'] = dict(engine=.34, to_2010=round(float(fit), 3), after_2010=round(float(np.polyfit(x[late], b[late], 1)[0]), 3), revenue_only_after_2010=round(float(np.polyfit(x[late], r[late], 1)[0]), 3))
    record('annual change in the budget balance', 'world after 2010', '% of GDP', late, kept=b - .34 * x, refit=b - fit * x, no_change=b)
    # Interest actually paid, as a share of the debt of the year before.
    d = []
    for c in panel:
        for y in panel[c]:
            debt, past = at(c, y - 1, 'debt'), [at(c, y - j, 'inflation') for j in range(1, 6)]
            rate = at(c, y, 'interest') * at(c, y, 'revenue') / debt if debt > 5 else np.nan
            if np.isfinite([rate, *past]).all() and 0 < rate < 30 and np.mean(past) < 30: d.append((c, rate, debt, np.mean(past)))
    c = np.array([q[0] for q in d]); rate, debt, past = np.array([q[1:] for q in d]).T
    within = lambda v: v - np.array([v[c == k].mean() for k in c])
    b = ols(np.c_[within(past), within(debt)], within(rate))
    out['paid_interest_rate'] = dict(n=len(d), countries=len(set(c)), median=round(float(np.median(rate)), 2), p99=round(float(np.percentile(rate, 99)), 1), per_inflation_point=round(float(b[0]), 3), per_debt_point=round(float(b[1]), 3), engine_per_debt_point_above_90=.05)
    # Growth in years with fighting, against the country's mean and the world's year.
    d = [(c, y, np.clip(at(c, y, 'growth'), -40, 40), np.nan_to_num(at(c, y, 'deaths'))) for c in panel for y in panel[c] if y >= 1989 and at(c, y, 'growth') == at(c, y, 'growth')]
    c, y = np.array([q[0] for q in d]), np.array([q[1] for q in d]); g, k = np.array([q[2:] for q in d]).T
    g = g - np.array([g[y == v].mean() for v in range(1989, 2026)])[y - 1989]; g = g - np.array([g[c == v].mean() for v in c])
    out['growth_by_battle_deaths_per_100k'] = {n: dict(n=int(m.sum()), growth=round(float(g[m].mean()), 2), se=round(float(g[m].std() / np.sqrt(m.sum())), 2)) for n, m in {'0': k == 0, '0-1': (k > 0) & (k <= 1), '1-10': (k > 1) & (k <= 10), '10-50': (k > 10) & (k <= 50), '50+': k > 50}.items()}
    if folder:
        q = list(csv.DictReader((folder / 'coups.csv').open())); tries = np.array([float(r['e_pt_coup_attempts']) for r in q]); wins = np.array([float(r['e_pt_coup']) for r in q]); y = np.array([float(r['year']) for r in q]); reg = np.array([float(r['v2x_regime'] or 'nan') for r in q])
        rate = lambda m: dict(country_years=int(m.sum()), attempts=int(tries[m].sum()), attempts_per_year=round(float(tries[m].mean()), 4), success=round(float(wins[m].sum() / max(1, tries[m].sum())), 3))
        out['coups'] = {'1950-2025': rate(y > 0), '1950-1989': rate(y < 1990), '1990-2025': rate(y >= 1990), **{n: rate(reg == i) for i, n in enumerate(('closed autocracy', 'electoral autocracy', 'electoral democracy', 'liberal democracy'))}}
    # Size of the business cycle in the five countries used for the presets. simulate.cjs compares these with the game.
    def swings(a, b):
        g = [np.array([v for v in (at(k, t, 'growth') for t in range(a, b + 1)) if v == v]) for k in ('KOR', 'USA', 'GBR', 'DEU', 'JPN')]
        return dict(growth_sd=round(float(np.mean([v.std() for v in g])), 2), contraction_share=round(float((np.concatenate(g) < 0).mean()), 3))
    out['cycle'] = {'1970-2007': swings(1970, 2007), '2008-2019': swings(2008, 2019), '2008-2025': swings(2008, 2025)}
    estimates['benchmarks'] = out

def check_engine():
    js = """const fs=require('node:fs');const H=require('node:vm').runInNewContext(fs.readFileSync('js/election-core.js','utf8')+';HemiElection')
    const q=JSON.parse(fs.readFileSync(0,'utf8')),e=H.empirical,s=H.spillovers
    console.log(JSON.stringify({c:e.values,age:q.age.map(e.potentialGrowth),money:q.money.map(e.moneyInflation),vote:q.vote.map(([g,i,u,r])=>s.monthly('purse',s.economicVote(g,i,u,r),1))}))"""
    age, money = [0, 3.5, 14, 19, 29, 80], [-20, 0, 5, 10, 25, 60, 200]
    vote = [[g, i, u, [3, 2, 6]] for g in (-5, 0, 4) for i in (1, 9) for u in (4, 11)]
    got = json.loads(subprocess.check_output(['node', '-e', js], input=json.dumps(dict(age=age, money=money, vote=vote)), text=True)); v = got['c']
    e = estimates
    near = lambda a, b, tol: abs(a - b) <= tol or sys.exit(f'engine {a} differs from estimate {b}')
    near(v['jobsReturn'], e['jobsReturn']['value'], .011)
    for k in ('below10', 'from10to30', 'above30'): near(v['moneyPrices'][k], e['moneyPrices'][k], .006)
    near(v['ageGrowth']['intercept'], e['ageGrowth']['intercept'], .006); near(v['ageGrowth']['slope'], e['ageGrowth']['slope'], .0006)
    m = v['moneyPrices']; a = v['ageGrowth']; w = v['economicVote']
    for x, y in zip(money, got['money']): near(y, m['below10'] * min(x, 10) + m['from10to30'] * np.clip(x - 10, 0, 20) + m['above30'] * max(0, x - 30), 1e-9)
    for x, y in zip(age, got['age']): near(y, a['intercept'] + a['slope'] * np.clip(x, *a['range']), 1e-9)
    for (g, i, u, r), y in zip(vote, got['vote']): near(y, w['cap'] * np.tanh((w['growth'] * (g - 2) - w['inflation'] * max(0, i - r[1] - 2) - w['unemployment'] * max(0, u - r[2])) / w['cap']), 1e-9)
    if 'economicVote' in e:
        for k in ('growth', 'inflation', 'unemployment', 'cap'): near(w[k], e['economicVote'][k], 1e-9)
    print('engine matches the estimates')

if __name__ == '__main__':
    folder = Path(sys.argv[sys.argv.index('--vdem') + 1]) if '--vdem' in sys.argv else None
    jobs(); prices(); potential()
    if folder: votes(folder)
    benchmarks(folder)
    for r in rows: print(' | '.join(f'{k}={v}' if k not in ('test', 'group') else str(v) for k, v in r.items()))
    print(json.dumps(estimates, indent=1))
    if '--write' in sys.argv:
        if not folder: sys.exit('--write needs --vdem DIR, otherwise the vote results would be lost')
        keys = ['test', 'group', 'unit', 'n', 'previous', 'shipped', 'kept', 'refit', 'no_change', 'no_return', 'no_money', 'full_line', 'no_economy']
        with (OUT / 'validation.csv').open('w') as f:
            w = csv.DictWriter(f, keys, restval='', lineterminator='\n'); w.writeheader(); w.writerows(rows)
        (OUT / 'estimates.json').write_text(json.dumps(estimates, indent=1, ensure_ascii=False) + '\n')
    if '--check-engine' in sys.argv: check_engine()
