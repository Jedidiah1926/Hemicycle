"""Rebuild aggregate examples from public Rdatasets snapshots. No individual records are saved."""
import csv
import io
from pathlib import Path
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1] / "frontend/src/research"
BASE = "https://raw.githubusercontent.com/vincentarelbundock/Rdatasets/master/csv/"


def read(path):
    with urlopen(BASE + path, timeout=20) as src:
        return list(csv.DictReader(io.StringIO(src.read().decode())))


def save(name, rows):
    with (ROOT / name).open("w", newline="") as f:
        writer = csv.writer(f, lineterminator="\n")
        writer.writerow(["block", "group", "events", "total"])
        writer.writerows(rows)


def main():
    tv = read("pscl/RockTheVote.csv")
    survey = read("carData/BEPS.csv")
    if len(tv) != 85 or len(survey) != 1525:
        raise ValueError("Source size changed. Check definitions before regenerating.")
    save("us.csv", [(r["strata"], r["treated"], r["r"], r["n"]) for r in tv])
    rows = []
    for score in range(1, 6):
        group = [r for r in survey if int(r["economic.cond.national"]) == score]
        rows.append((score, int(score >= 4), sum(r["vote"] == "Labour" for r in group), len(group)))
    # Compare 4–5 vs 1–2, excluding the middle category.
    save("gb.csv", [r for r in rows if r[0] != 3])


if __name__ == "__main__":
    main()
