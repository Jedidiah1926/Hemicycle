"""Run from repo root. Optional --refresh reads downloaded World Bank ZIPs and OWID CSV from the given directory."""
import csv, io, json, math, re, statistics, sys, zipfile
from pathlib import Path

root = Path("docs/evidence")
codes = ["KOR","USA","GBR","DEU","JPN"]
indicators = ["NY.GDP.MKTP.KD.ZG","FP.CPI.TOTL.ZG","SL.UEM.TOTL.ZS"]
panel = root / "panel.csv"
if "--refresh" in sys.argv:
    src = Path(sys.argv[-1])
    rows = {(c,y): [] for c in codes for y in range(1999,2025)}
    for variable in indicators:
        with zipfile.ZipFile(src / variable) as z:
            stream = io.StringIO(z.read(next(n for n in z.namelist() if n.startswith('API_'))).decode("utf-8-sig"))
            for _ in range(4): next(stream)
            for row in csv.DictReader(stream):
                c = row["Country Code"]
                if c in codes:
                    for y in range(1999,2025):
                        rows[c,y].append(round(float(row[str(y)]),5))
    life = {(r[1],int(r[2])):r[3] for r in list(csv.reader((src/"hap").open()))[1:]}
    with panel.open("w") as out:
        writer = csv.writer(out,lineterminator="\n")
        writer.writerow(["country","year","growth","inflation","unemployment","life"])
        for (c,y),values in rows.items():
            assert len(values)==3
            writer.writerow([c,y,*values,life.get((c,y),"")])

data = {(r[0],int(r[1])):tuple(float(x) if x else None for x in r[2:]) for r in list(csv.reader(panel.open()))[1:]}
# Freeze reference levels before the holdout. Preserve the existing two-point inflation buffer.
ref = {c:[round(statistics.median(data[c,y][k] for y in range(1999,2019)),4) for k in range(3)] for c in codes}
prior = {}
for c in codes:
    trend = data[c,1999][:3]
    for year in range(1999,2025):
        prior[c,year] = trend
        trend = tuple(a+(b-a)*(1-math.exp(-1/3)) for a,b in zip(trend,data[c,year][:3]))
# 'state' is the rule in the game (weights from tools/empirical/validate.py, 0.73.0 and earlier used 'before').
vote = json.loads(re.search(r'"economicVote": ({.*?})', Path("frontend/src/core/empirical.ts").read_text())[1])
def signal(c,y,local,social,strength=1,omit=None):
    g,i,u,_ = data[c,y]
    g0,i0,u0 = prior[c,y] if local in ('state','before') else ref[c] if local else (2,2,6)
    gap = g-g0
    prices,jobs = max(0,i-i0-2),max(0,u-u0)
    if omit=="growth": gap=0
    if omit=="inflation": prices=0
    if omit=="jobs": jobs=0
    if social:
        return -3*math.tanh(min(6,1.2*(.5*jobs+.25*prices))/3)
    if local=='state':
        raw = (0 if omit=="growth" else vote["growth"]*(g-2))-vote["inflation"]*prices-vote["unemployment"]*jobs
        return 4*(1-.75**12)*vote["cap"]*math.tanh(strength*raw/vote["cap"])
    raw = gap*(.1 if gap<0 else .06)-.045*prices-.075*jobs
    return 4*(1-.75**12)*.45*math.tanh(strength*raw/.45)

def assess(social):
    if social:
        outcomes = [(c,y,x[3]-data[c,y-1][3]) for (c,y),x in data.items()
                    if x[3]!=None and data[c,y-1][3]!=None]
    else:
        outcomes = [(c,int(y),float(b)-float(a)) for c,y,_,a,b in list(csv.reader((root/"elections.csv").open()))[1:]]
    train = [r for r in outcomes if r[1]<2020]
    test = [r for r in outcomes if r[1]>=2020]
    print("life" if social else "vote",len(train),len(test))
    for local in (False,True,'before','state'):
        train = [r for r in outcomes if r[1]<2020]
        test = [r for r in outcomes if r[1]>=2020]
        def pred(c,y,strength=1,omit=None):
            if social: return signal(c,y,local,True)-signal(c,y-1,local,True)
            return signal(c,y-1,local,False,strength,omit)
        # Fit intercept for the proxy outcome only. It is not a monthly game effect.
        xbar=statistics.mean(pred(c,y) for c,y,_ in train)
        ybar=statistics.mean(v for _,_,v in train)
        slope=sum((pred(c,y)-xbar)*(v-ybar) for c,y,v in train)/sum((pred(c,y)-xbar)**2 for c,y,_ in train)
        scale=max(0,min(2,slope)) if not social else max(0,slope)
        def rmse(rows,b):
            return round(math.sqrt(statistics.mean((v-ybar-b*(pred(c,y)-xbar))**2 for c,y,v in rows)),5)
        if not social:
            def score(rows,b,omit=None):
                avg=statistics.mean(pred(c,y,b,omit) for c,y,_ in train)
                return math.sqrt(statistics.mean((v-ybar-pred(c,y,b,omit)+avg)**2 for c,y,v in rows))
            best=min([i/20 for i in range(41)],key=lambda b:score(train,b))
            print("local",local,"strength",best,"null",round(score(test,0),5),"fixed",round(score(test,1),5),
                  "fit",round(score(test,best),5),"by country",{c:round(score([r for r in test if r[0]==c],best),4) for c in codes})
            if local:
                print("remove one input", {k:round(score(test,best,k),5) for k in ("growth","inflation","jobs")})
                print("country baseline",{c:round(score([r for r in test if r[0]==c],0),4) for c in codes})
                print("without Korean impeachment elections")
                train=[r for r in train if not (r[0]=="KOR" and r[1]==2017)]
                test=[r for r in test if not (r[0]=="KOR" and r[1]==2025)]
                ybar=statistics.mean(v for _,_,v in train)
                print("local unscaled",round(score(test,1),5), "scaled",round(score(test,best),5))
            continue
        print("local",local,"slope",round(slope,5),"null",rmse(test,0),"fixed",rmse(test,1),"fit",rmse(test,scale),
              "by country",{c:rmse([r for r in test if r[0]==c],scale) for c in codes})
print(json.dumps(ref))
assess(False)
assess(True)

if "--check-engine" in sys.argv:
    import subprocess
    js = """
    const fs = require('node:fs')
    const engine = require('node:vm').runInNewContext(fs.readFileSync('js/election-core.js','utf8')+'; HemiElection.spillovers')
    const rows = JSON.parse(fs.readFileSync(0,'utf8'))
    console.log(JSON.stringify(rows.map(([ref,g,i,u]) =>
        engine.standingEffect(0,engine.monthly('purse',engine.economicVote(g,i,u,ref),1),12))))
    """
    inputs = [[prior[c,y],*values[:3]] for (c,y),values in data.items()]
    actual = json.loads(subprocess.check_output(["node","-e",js],input=json.dumps(inputs),text=True))
    expected = [signal(c,y,'state',False) for c,y in data]
    assert len(actual)==len(expected)
    assert max(abs(a-b) for a,b in zip(actual,expected))<1e-10
    print("engine parity",len(actual))
