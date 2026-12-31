"""중력 모형 계수의 추정과 표본 외 검증 (numpy만 사용).

python tools/check-gravity.py trade.csv
입력 열: Destination, Origin, Product, Year, dist_km, Euros
(R 패키지 fixest의 trade 자료. 원자료는 저장소에 넣지 않는다. 받는 방법은 docs/evidence/INTERNATIONAL_EVIDENCE.md)
수출국·수입국 고정효과가 있는 PPML을 풀 때 고정효과는 비례 배분(IPF)으로, 기울기는 뉴턴법으로 구한다.
"""
import csv
import sys
import numpy as np

BORDERS = 'BE-FR BE-NL BE-DE BE-LU FR-LU FR-DE FR-IT FR-ES DE-DK DE-NL DE-LU DE-AT AT-IT ES-PT FI-SE GB-IE'.split()


def load(path):
    with open(path, newline='') as f:
        rows = list(csv.DictReader(f))
    ids = sorted({r['Origin'] for r in rows} | {r['Destination'] for r in rows})
    at = {c: i for i, c in enumerate(ids)}
    goods = sorted({int(float(r['Product'])) for r in rows})
    years = sorted({int(float(r['Year'])) for r in rows})
    n = len(ids)
    y = np.zeros((len(goods), len(years), n, n))
    dist = np.zeros((n, n))
    for r in rows:
        o, d = at[r['Origin']], at[r['Destination']]
        y[goods.index(int(float(r['Product']))), years.index(int(float(r['Year']))), o, d] += float(r['Euros'])
        dist[o, d] = dist[d, o] = float(r['dist_km'])
    near = np.zeros((n, n))
    for pair in BORDERS:
        a, b = (at[x] for x in pair.split('-'))
        near[a, b] = near[b, a] = 1
    off = ~np.eye(n, dtype=bool)
    x = np.zeros((2, n, n))
    x[0][off] = np.log(dist[off])
    x[0][off] -= x[0][off].mean()
    x[1] = near
    return ids, goods, years, y, x, off


def fit_margins(y, x, beta, use, rounds=80):
    """같은 수출·수입 합계를 갖는 예측 무역액."""
    mu = np.exp(np.tensordot(beta, x, 1)) * use
    mu = np.broadcast_to(mu, y.shape).copy()
    rows, cols = (y * use).sum(-1), (y * use).sum(-2)
    for _ in range(rounds):
        mu *= (rows / np.maximum(mu.sum(-1), 1e-30))[..., None]
        mu *= (cols / np.maximum(mu.sum(-2), 1e-30))[..., None, :]
    return mu


def ppml(y, x, use, steps=25):
    beta = np.array([-1.0, 0.3])
    # 자료 단위를 줄여 수치 안정성을 확보한다. 상품·연도별 합계 1로 두어 큰 상품이 결과를 지배하지 않게 한다.
    y = y * use
    y = y / np.maximum(y.sum((-1, -2), keepdims=True), 1e-30)
    for _ in range(steps):
        mu = fit_margins(y, x, beta, use)
        score = np.array([((y - mu) * v).sum() for v in x])
        # 고정효과를 뺀 설명변수: 가중 이중 제거를 반복한다.
        r = []
        for v in x:
            z = np.broadcast_to(v, y.shape).copy()
            for _ in range(30):
                z -= ((mu * z).sum(-1) / np.maximum(mu.sum(-1), 1e-30))[..., None]
                z -= ((mu * z).sum(-2) / np.maximum(mu.sum(-2), 1e-30))[..., None, :]
            r.append(z)
        info = np.array([[(mu * a * b).sum() for b in r] for a in r])
        change = np.linalg.solve(info, score)
        change *= min(1, 1 / max(np.abs(change).max(), 1e-12))
        beta = beta + change
        if np.abs(change).max() < 1e-7:
            break
    return beta


def error(y, x, beta, use, focus=None):
    """수입국의 상품별 수입 비중 예측 오차 (%p, RMSE)."""
    mu = fit_margins(y, x, beta, use)
    total = (y * use).sum(-2, keepdims=True)
    gap = (mu - y * use) / np.maximum(total, 1e-30) * 100
    pick = np.broadcast_to(use if focus is None else use & focus, y.shape) & (total > 0)
    return float(np.sqrt((gap[pick] ** 2).mean()))


def main(path):
    ids, goods, years, y, x, off = load(path)
    split = [i for i, v in enumerate(years) if v <= 2012]
    test = [i for i, v in enumerate(years) if v > 2012]
    train, hold = y[:, split], y[:, test]
    pooled = ppml(train, x, off)
    print('train', years[split[0]], years[split[-1]], 'test', years[test[0]], years[test[-1]], 'countries', len(ids), 'goods', len(goods))
    print('pooled distance %.3f contiguity %.3f' % tuple(pooled))
    literature = np.array([-1.14, 0.52])
    for name, beta in [('no geography', np.zeros(2)), ('Head-Mayer structural median', literature), ('pooled PPML', pooled)]:
        print('  hold-out share RMSE %-30s %.3f' % (name, error(hold, x, beta, off)))
    by_good = np.array([ppml(train[g:g + 1], x, off) for g in range(len(goods))])
    err = np.sqrt(np.mean([error(hold[g:g + 1], x, by_good[g], off) ** 2 for g in range(len(goods))]))
    print('  hold-out share RMSE %-30s %.3f' % ('per-good PPML', err))
    print('per-good distance min/median/max', np.round(np.percentile(by_good[:, 0], [0, 50, 100]), 3))
    # 국가 일반화: 한 나라가 든 관측을 모두 빼고 추정한 뒤 그 나라의 무역을 예측한다.
    total = train.sum((0, 1))
    z = np.c_[np.log(total.sum(1)), np.log(total.sum(0)), (x[0] * off).sum(1) / (len(ids) - 1)]
    z = (z - z.mean(0)) / z.std(0)
    got = {'pooled': [], 'similar states': [], 'literature': [], 'none': []}
    for c in range(len(ids)):
        inside = off.copy()
        inside[c] = inside[:, c] = False
        focus = off & ~inside
        beta = ppml(train, x, inside)
        # 비슷한 상태의 국가에 큰 가중치를 두는 거리 가중 회귀
        w = np.exp(-((z - z[c]) ** 2).sum(1) / 4)
        local = ppml(train, x, inside * np.sqrt(np.outer(w, w)))
        for name, b in [('pooled', beta), ('similar states', local), ('literature', literature), ('none', np.zeros(2))]:
            got[name].append(error(hold, x, b, off, focus))
    print('leave-one-country-out share RMSE')
    for name, v in got.items():
        print('  %-16s %.3f' % (name, float(np.sqrt(np.mean(np.square(v))))))


if __name__ == '__main__':
    main(sys.argv[1])
