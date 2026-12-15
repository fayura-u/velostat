"""Build the browser dataset from the original, unmodified UCI archive."""
import csv
from hashlib import sha256
import io
import json
from pathlib import Path
import sys
import zipfile
from datetime import date, timedelta

# https://archive.ics.uci.edu/static/public/275/bike+sharing+dataset.zip
HASHES = {
    "day.csv": "a6bcf826782d3c0fbfdcbeead17cd0884185a0dafe8ff10cd48a874ee7ba18be",
    "hour.csv": "e03de4ee4ef4dc376ac6e04bf829673c6269e8eba5c60fa121640fa2f829504f",
}


def rows(archive, name):
    raw = archive.read(name)
    if sha256(raw).hexdigest() != HASHES[name]:
        raise ValueError(f"Unexpected version of {name}. Check the source before updating.")
    return csv.DictReader(io.StringIO(raw.decode("ascii")))


def prepare(archive):
    by_date = {}
    for i, row in enumerate(rows(archive, "day.csv")):
        day = row["dteday"]
        if day != (date(2011, 1, 1) + timedelta(days=i)).isoformat():
            raise ValueError(f"Unexpected date at row {i}: {day}")
        if int(row["registered"]) + int(row["casual"]) != int(row["cnt"]):
            raise ValueError(f"Invalid total on {day}")
        by_date[day] = dict(date=day, registered=int(row["registered"]),
                            casual=int(row["casual"]), hours=[None] * 24)
    hourly_registered = dict.fromkeys(by_date, 0)
    for row in rows(archive, "hour.csv"):
        day, hour = row["dteday"], int(row["hr"])
        if by_date[day]["hours"][hour] is not None:
            raise ValueError(f"Duplicate hour on {day}")
        by_date[day]["hours"][hour] = int(row["cnt"])
        hourly_registered[day] += int(row["registered"])

    for day, record in by_date.items():
        total = sum(value or 0 for value in record["hours"])
        if (total != record["registered"] + record["casual"]
                or hourly_registered[day] != record["registered"]):
            raise ValueError(f"Daily and hourly sums disagree on {day}")
    return list(by_date.values())


if __name__ == "__main__":
    with zipfile.ZipFile(sys.argv[1]) as zip_file:
        records = prepare(zip_file)
    output = Path(__file__).resolve().parents[1] / "public/data/rides.json"
    output.parent.mkdir(exist_ok=True, parents=True)
    output.write_text("[\n" + ",\n".join(json.dumps(r, separators=(",", ":"))
                                       for r in records) + "\n]\n", encoding="utf-8")
    print(f"Verified and wrote {len(records)} days to {output.name}")
