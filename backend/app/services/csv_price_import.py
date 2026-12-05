import csv
from datetime import date, datetime, timezone
import hashlib
import io
import json
import math
from pathlib import Path
import re
import uuid
from typing import Any, Dict, List, Tuple

from app.db.database import LocalSQLiteStore

EXPECTED_PRICE_UNIT = "INR/quintal"
MAX_CSV_BYTES = 20 * 1024 * 1024
SOURCE_LABEL = "Imported CSV (authenticity not independently verified)"


class CSVImportError(ValueError):
    """Raised when an uploaded market-price CSV fails validation."""


def _normalize(value: str) -> str:
    return " ".join(value.split()).casefold()


def _normalize_header(value: str) -> str:
    decoded = re.sub(r"_x[0-9a-f]{4}_", " ", value.strip().lstrip("\ufeff"), flags=re.I)
    return " ".join(re.sub(r"[^a-z0-9]+", " ", decoded.casefold()).split())


def _parse_date(value: str, line_number: int) -> str:
    for date_format in ("%d/%m/%Y", "%Y-%m-%d", "%d-%m-%Y"):
        try:
            parsed = datetime.strptime(value.strip(), date_format).date()
        except ValueError:
            continue
        if parsed > date.today():
            raise CSVImportError(f"Row {line_number}: arrival date is in the future.")
        return parsed.isoformat()
    raise CSVImportError(
        f"Row {line_number}: invalid arrival date; expected DD/MM/YYYY or YYYY-MM-DD."
    )


def _identity_key(values: Tuple[str, ...]) -> str:
    serialized = json.dumps(values, ensure_ascii=True, separators=(",", ":"))
    return hashlib.sha256(serialized.encode("utf-8")).hexdigest()


def parse_market_prices_csv(content: bytes, price_unit: str) -> Tuple[List[Dict[str, Any]], int]:
    """Parse the known AGMARKNET CSV schema after explicit unit confirmation."""
    if price_unit.strip().casefold() != EXPECTED_PRICE_UNIT.casefold():
        raise CSVImportError(
            f"Price unit must be explicitly confirmed as {EXPECTED_PRICE_UNIT}."
        )
    if not content:
        raise CSVImportError("The uploaded CSV file is empty.")
    if len(content) > MAX_CSV_BYTES:
        raise CSVImportError("CSV file exceeds the 20 MB import limit.")

    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as exc:
        raise CSVImportError("CSV must use UTF-8 encoding.") from exc

    try:
        dialect = csv.Sniffer().sniff(text[:8192], delimiters=",;\t|")
        reader = csv.DictReader(io.StringIO(text, newline=""), dialect=dialect, strict=True)
        raw_headers = reader.fieldnames or []
        aliases = {
            "state": "state",
            "district": "district",
            "market": "market",
            "commodity": "commodity",
            "variety": "variety",
            "grade": "grade",
            "arrival date": "arrival_date",
            "min price": "min_price",
            "max price": "max_price",
            "modal price": "modal_price",
        }
        header_map: Dict[str, str] = {}
        for header in raw_headers:
            canonical = aliases.get(_normalize_header(header))
            if canonical:
                if canonical in header_map.values():
                    raise CSVImportError(f"CSV has duplicate {canonical.replace('_', ' ')} columns.")
                header_map[header] = canonical

        required = {
            "state",
            "district",
            "market",
            "commodity",
            "arrival_date",
            "min_price",
            "max_price",
            "modal_price",
        }
        missing = sorted(required - set(header_map.values()))
        if missing:
            raise CSVImportError(
                "CSV is missing required columns: " + ", ".join(item.replace("_", " ") for item in missing)
            )

        parsed: List[Dict[str, Any]] = []
        seen: Dict[str, Tuple[float, float, float]] = {}
        duplicate_rows = 0
        for raw in reader:
            line_number = reader.line_num
            if None in raw:
                raise CSVImportError(f"Row {line_number}: more values than CSV headers.")
            row = {
                canonical: (raw.get(header) or "").strip()
                for header, canonical in header_map.items()
            }
            for field in ("state", "district", "market", "commodity", "arrival_date"):
                if not row.get(field):
                    raise CSVImportError(
                        f"Row {line_number}: {field.replace('_', ' ')} cannot be blank."
                    )

            try:
                minimum, maximum, modal = (
                    float(row[key]) for key in ("min_price", "max_price", "modal_price")
                )
            except ValueError as exc:
                raise CSVImportError(f"Row {line_number}: prices must be numeric.") from exc
            if not all(math.isfinite(value) and value > 0 for value in (minimum, maximum, modal)):
                raise CSVImportError(f"Row {line_number}: prices must be finite and greater than zero.")
            if not minimum <= modal <= maximum:
                raise CSVImportError(f"Row {line_number}: prices must satisfy min <= modal <= max.")

            price_date = _parse_date(row["arrival_date"], line_number)
            state = " ".join(row["state"].split())
            district = " ".join(row["district"].split())
            market_name = " ".join(row["market"].split())
            crop_name = " ".join(row["commodity"].split())
            variety = " ".join(row.get("variety", "").split())
            grade = " ".join(row.get("grade", "").split())
            identity = (
                _normalize(state),
                _normalize(district),
                _normalize(market_name),
                _normalize(crop_name),
                _normalize(variety),
                _normalize(grade),
                price_date,
            )
            fingerprint = _identity_key(identity)
            values = (minimum, maximum, modal)
            if fingerprint in seen:
                if seen[fingerprint] != values:
                    raise CSVImportError(
                        f"Row {line_number}: conflicting duplicate market/crop/date record."
                    )
                duplicate_rows += 1
                continue
            seen[fingerprint] = values
            parsed.append(
                {
                    "identity_key": fingerprint,
                    "state": state,
                    "district": district,
                    "market_name": market_name,
                    "crop_name": crop_name,
                    "variety": variety,
                    "grade": grade,
                    "min_price_per_quintal": minimum,
                    "max_price_per_quintal": maximum,
                    "modal_price_per_quintal": modal,
                    "price_date": price_date,
                    "price_unit": EXPECTED_PRICE_UNIT,
                }
            )
    except csv.Error as exc:
        raise CSVImportError("CSV could not be parsed; check its quoting and delimiter.") from exc

    if not parsed:
        raise CSVImportError("CSV contains no usable market-price rows.")
    return parsed, duplicate_rows


def import_market_prices_csv(
    db: LocalSQLiteStore,
    content: bytes,
    source_file: str,
    price_unit: str,
) -> Dict[str, Any]:
    """Validate, back up, and idempotently import CSV market prices into SQLite."""
    records, duplicate_rows = parse_market_prices_csv(content, price_unit)
    safe_filename = Path(source_file.replace("\\", "/")).name[:255] or "market-prices.csv"
    source_name = f"{SOURCE_LABEL}: {safe_filename}"
    imported_at = datetime.now(timezone.utc).isoformat()

    markets = db.fetch_all(
        "SELECT id, name, state, district, agmarknet_market_name FROM markets"
    )
    market_lookup: Dict[Tuple[str, str, str], str] = {}
    for market in markets:
        state = _normalize(market["state"])
        district = _normalize(market["district"])
        for alias in (market["name"], market.get("agmarknet_market_name") or ""):
            if alias.strip():
                market_lookup[(state, district, _normalize(alias))] = market["id"]

    crops = db.fetch_all("SELECT id, name FROM crops")
    crop_lookup = {_normalize(crop["name"]): crop["id"] for crop in crops}
    new_crops: List[Dict[str, Any]] = []
    for crop_name in dict.fromkeys(record["crop_name"] for record in records):
        if _normalize(crop_name) not in crop_lookup:
            crop_id = str(uuid.uuid4())
            crop_lookup[_normalize(crop_name)] = crop_id
            new_crops.append(
                {"id": crop_id, "name": crop_name, "created_at": imported_at}
            )

    matched_market_rows = 0
    for record in records:
        record["id"] = str(uuid.uuid4())
        record["source_name"] = source_name
        record["source_file"] = safe_filename
        record["imported_at"] = imported_at
        record["crop_id"] = crop_lookup[_normalize(record["crop_name"])]
        record["market_id"] = market_lookup.get(
            (
                _normalize(record["state"]),
                _normalize(record["district"]),
                _normalize(record["market_name"]),
            )
        )
        if record["market_id"]:
            matched_market_rows += 1

    backup_path = (
        Path(db.db_path).resolve().parent
        / "backups"
        / f"{Path(db.db_path).stem}_pre_csv_import_{datetime.now().strftime('%Y%m%d_%H%M%S_%f')}.db"
    )
    stats = db.import_csv_market_prices(records, new_crops, str(backup_path))
    return {
        **stats,
        "source_rows": len(records) + duplicate_rows,
        "duplicate_rows": duplicate_rows,
        "matched_market_rows": matched_market_rows,
        "unmapped_market_rows": len(records) - matched_market_rows,
        "price_unit": EXPECTED_PRICE_UNIT,
        "source_name": source_name,
        "backup_file": backup_path.name if backup_path.exists() else None,
    }
