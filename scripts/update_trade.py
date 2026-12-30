"""Write trade.json: Bangladesh's goods trade with every partner, from the IMF (IMTS dataset)."""
import csv, datetime, io, json, pathlib, urllib.request

BASE = "https://api.imf.org/external/sdmx/2.1/data/"
KEY = "BGD.XG_FOB_USD+MG_CIF_USD..A"
FLOWS = {"XG_FOB_USD": "x", "MG_CIF_USD": "m"}
ROOT = pathlib.Path(__file__).resolve().parent.parent


def fetch(start):
    error = None
    for flow in ("IMF.STA,IMTS,1.0.0", "IMTS"):
        request = urllib.request.Request(
            f"{BASE}{flow}/{KEY}?startPeriod={start}",
            headers={"Accept": "application/vnd.sdmx.data+csv;version=1.0.0", "User-Agent": "geopolitics-bd"},
        )
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                return response.read().decode("utf-8-sig")
        except Exception as exc:
            error = exc
    raise SystemExit(f"IMF request failed: {error}")


def build(text, countries):
    values = {}  # (iso3, flow, year) -> USD
    for row in csv.DictReader(io.StringIO(text)):
        partner, flow, value = row.get("COUNTERPART_COUNTRY"), FLOWS.get(row.get("INDICATOR")), row.get("OBS_VALUE")
        if partner in countries and flow and value:
            values[partner, flow, int(row["TIME_PERIOD"])] = round(float(value))

    # Only keep years with broad coverage, so a half-reported year is not shown.
    coverage = {}
    for partner, _, year in values:
        coverage.setdefault(year, set()).add(partner)
    years = sorted(y for y, partners in coverage.items() if len(partners) >= 100)[-5:]

    partners = {}
    for code in sorted({p for p, _, y in values if y in years}):
        partners[code] = {f: [values.get((code, f, y)) for y in years] for f in ("x", "m")}

    # Sanity check: refuse to publish if the units or format have changed.
    india = partners.get("IND", {}).get("m", [None])[-1] if years else None
    if not india or not 3e9 < india < 4e10:
        raise SystemExit(f"Unexpected data (years={years}, imports from India={india}); trade.json left unchanged.")
    return years, partners


def main():
    countries = {c["id"] for c in json.loads((ROOT / "world.json").read_text(encoding="utf-8"))}
    today = datetime.date.today()
    years, partners = build(fetch(today.year - 7), countries)
    target = ROOT / "trade.json"
    if target.exists():
        old = json.loads(target.read_text())
        if old["years"] == years and old["partners"] == partners:
            return print("No change.")
    target.write_text(json.dumps({"retrieved": today.isoformat(), "years": years, "partners": partners}, separators=(",", ":")))
    print(f"Saved {len(partners)} partners for {years}")


if __name__ == "__main__":
    main()
