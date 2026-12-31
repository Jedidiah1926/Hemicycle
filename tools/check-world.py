"""전 세계 자료로 국제관계 모형을 확인한다 (numpy만 사용).

python tools/check-world.py 자료폴더
  gravity.csv      CEPII Gravity V202211에서 year가 2010~2019인 행 (머리줄 포함)
  country.json     World Bank 국가 목록, 지표코드.json  2010~2019년 WDI
원자료는 저장소에 넣지 않는다. 받는 방법은 docs/evidence/INTERNATIONAL_EVIDENCE.md
"""
import csv
import importlib.util
import json
import sys
from pathlib import Path
import numpy as np

spec = importlib.util.spec_from_file_location('gravity', Path(__file__).with_name('check-gravity.py'))
G = importlib.util.module_from_spec(spec)
spec.loader.exec_module(G)
NAMES = ['distance', 'contiguity', 'colonial', 'agreement', 'disagreement']
GAME = np.array([-1.14, 0.52, 0.84, 0.28, 0])


def num(v):
    try:
        return float(v)
    except ValueError:
        return np.nan


def trade(folder):
    """2010~2014년과 2015~2019년의 평균 무역액 행렬."""
    rows = {}
    with open(folder / 'gravity.csv', newline='') as f:
        for r in csv.DictReader(f):
            if r['country_exists_o'] != '1' or r['country_exists_d'] != '1' or r['iso3_o'] == r['iso3_d']:
                continue
            k = (r['iso3_o'], r['iso3_d'], int(r['year']) > 2014)
            rows.setdefault(k, []).append([num(r[c]) for c in (
                'tradeflow_baci', 'distw_harmonic', 'contig', 'col_dep_ever', 'fta_wto', 'diplo_disagreement')])
    ids = sorted({k[0] for k in rows})
    at, n = {c: i for i, c in enumerate(ids)}, len(ids)
    y, z = np.zeros((2, n, n)), np.full((2, 5, n, n), np.nan)
    for (o, d, late), v in rows.items():
        if d not in at:
            continue
        v = np.array(v)
        i, j, t = at[o], at[d], int(late)
        y[t, i, j] = np.nan_to_num(v[:, 0]).mean()
        for m in range(5):
            seen = v[:, m + 1][np.isfinite(v[:, m + 1])]
            if len(seen):
                z[t, m, i, j] = seen.mean()
    # 어느 기간에든 교역이나 거리가 없는 나라는 뺀다.
    ok = np.isfinite(z[:, 0]).sum((0, 2)) > n
    ok &= (y.sum(2) > 0).all(0) & (y.sum(1) > 0).all(0)
    pick = np.flatnonzero(ok)
    y, z = y[:, pick][:, :, pick], z[:, :, pick][:, :, :, pick]
    use = np.isfinite(z[:, :4]).all((0, 1)) & ~np.eye(len(pick), dtype=bool)
    z[:, 0] = np.log(z[:, 0])
    z[:, 0] -= np.nanmean(z[:, 0][:, use])
    return [ids[i] for i in pick], y, np.nan_to_num(z), use, np.isfinite(z[:, 4]).all(0)


def ppml(y, x, use, steps=30):
    start = np.zeros(len(x))
    start[0] = -1
    y = y * use / (y * use).sum()
    beta = start
    for _ in range(steps):
        mu = G.fit_margins(y, x, beta, use)
        score = np.array([((y - mu) * v).sum() for v in x])
        r = []
        for v in x:
            z = v.copy()
            for _ in range(40):
                z -= ((mu * z).sum(1) / np.maximum(mu.sum(1), 1e-30))[:, None]
                z -= ((mu * z).sum(0) / np.maximum(mu.sum(0), 1e-30))[None, :]
            r.append(z)
        change = np.linalg.solve(np.array([[(mu * a * b).sum() for b in r] for a in r]), score)
        change *= min(1, 1 / max(np.abs(change).max(), 1e-12))
        beta = beta + change
        if np.abs(change).max() < 1e-7:
            break
    return beta


def gravity(folder):
    ids, y, z, use, votes = trade(folder)
    print(f'trade: {len(ids)} countries, {int(use.sum())} directed pairs, train 2010-2014, test 2015-2019')
    fit = ppml(y[0], z[0, :4], use)
    print('  PPML ' + ' '.join(f'{k} {v:.3f}' for k, v in zip(NAMES, fit)))
    both = use & votes
    wide = ppml(y[0], z[0], both)
    print('  with UN voting distance ' + ' '.join(f'{k} {v:.3f}' for k, v in zip(NAMES, wide)), '| pairs', int(both.sum()),
          '| voting distance sd %.2f' % z[0, 4][both].std())
    for name, b in [('no geography', GAME * 0), ('distance only (game)', GAME * [1, 0, 0, 0, 0]), ('game', GAME), ('PPML', np.r_[fit, 0])]:
        print('  hold-out share RMSE %-22s %.3f' % (name, G.error(y[1], z[1, :4], b[:4], use)))
    # 처음 보는 나라: 국가를 다섯 묶음으로 나누고 한 묶음이 든 관측을 모두 빼고 추정한다.
    group = np.random.default_rng(1).permutation(len(ids)) % 5
    got = {'no geography': [], 'game': [], 'PPML': []}
    for g in range(5):
        out = (group[:, None] == g) | (group[None, :] == g)
        b = ppml(y[0], z[0, :4], use & ~out)
        for name, v in [('no geography', GAME[:4] * 0), ('game', GAME[:4]), ('PPML', b)]:
            got[name].append((G.error(y[1], z[1, :4], v, use, out), int((use & out).sum())))
    for name, v in got.items():
        e, w = np.array(v).T
        print('  unseen-country share RMSE %-16s %.3f' % (name, np.sqrt((e ** 2 * w).sum() / w.sum())))


def panel(folder):
    real = {c['iso2Code'] for c in json.loads((folder / 'country.json').read_text())[1] if c['region']['id'] != 'NA'}
    out = {}
    for code in ['NY.GDP.MKTP.CD', 'NY.GDP.PCAP.PP.KD', 'SP.POP.TOTL', 'NV.IND.MANF.ZS', 'NV.AGR.TOTL.ZS', 'NE.TRD.GNFS.ZS']:
        got = {}
        for r in json.loads((folder / f'{code}.json').read_text())[1]:
            if r['country']['id'] in real and r['value'] is not None and 2010 <= int(r['date']) <= 2019:
                got.setdefault(r['country']['id'], []).append(r['value'])
        out[code] = {k: float(np.mean(v)) for k, v in got.items()}
    ids = sorted(set.intersection(*(set(v) for v in out.values())))
    return ids, {k: np.array([v[c] for c in ids]) for k, v in out.items()}


def structure(folder):
    """상태 벡터의 빈 값을 채우는 식. 국가를 반으로 나눠 추정과 시험을 200번 바꿔 한다."""
    ids, d = panel(folder)
    size, pc = np.log(d['NY.GDP.MKTP.CD']), np.log(d['NY.GDP.PCAP.PP.KD'])
    print(f'structure: {len(ids)} countries, means of 2010-2019')
    print('  log income sd %.2f, manufacturing mean %.1f sd %.1f, agriculture median %.1f, trade/GDP median %.0f' % (
        pc.std(), d['NV.IND.MANF.ZS'].mean(), d['NV.IND.MANF.ZS'].std(), np.median(d['NV.AGR.TOTL.ZS']), np.median(d['NE.TRD.GNFS.ZS'])))
    rng = np.random.default_rng(1)
    tests = [('log income ~ log GDP', pc, size, 6 / 24), ('log agriculture ~ log income', np.log(d['NV.AGR.TOTL.ZS']), pc, -24 / 32),
             ('manufacturing ~ log income', d['NV.IND.MANF.ZS'], pc, 0), ('log trade share ~ log GDP', np.log(d['NE.TRD.GNFS.ZS']), size, 0)]
    for name, y, x, now in tests:
        err = []
        for _ in range(200):
            p = rng.permutation(len(ids))
            a, b = p[:len(p) // 2], p[len(p) // 2:]
            slope = np.polyfit(x[a], y[a], 1)[0]
            err.append([np.mean((y[b] - y[a].mean() - s * (x[b] - x[a].mean())) ** 2) for s in (0, now, slope)])
        slope = np.polyfit(x, y, 1)[0]
        rest = (y - np.polyval(np.polyfit(x, y, 1), x)).std()
        e = np.sqrt(np.mean(err, 0))
        print(f'  {name}: slope {slope:.3f}, residual sd {rest:.2f}, game {now:.3f} | hold-out RMSE mean {e[0]:.3f} game {e[1]:.3f} fitted {e[2]:.3f}')


if __name__ == '__main__':
    path = Path(sys.argv[1])
    structure(path)
    gravity(path)
