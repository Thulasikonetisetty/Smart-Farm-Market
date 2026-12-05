"""Validate, back up, and import an AGMARKNET-format market-price CSV.

Run from the backend directory, for example:
  python scripts/import_market_prices_csv.py ..\\9ef84268-d588-465a-a308-a864a43d0070.csv --price-unit INR/quintal
"""

import argparse
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.db.database import get_db
from app.services.csv_price_import import CSVImportError, import_market_prices_csv


def main() -> None:
    project_root = Path(__file__).resolve().parents[2]
    parser = argparse.ArgumentParser(description="Import validated AGMARKNET-format CSV prices.")
    parser.add_argument(
        "csv_path",
        nargs="?",
        type=Path,
        default=project_root / "9ef84268-d588-465a-a308-a864a43d0070.csv",
        help="Path to the CSV file (defaults to the project-root dataset).",
    )
    parser.add_argument(
        "--price-unit",
        required=True,
        choices=("INR/quintal",),
        help="Explicitly confirm the unit represented by the CSV price columns.",
    )
    args = parser.parse_args()

    try:
        content = args.csv_path.read_bytes()
        result = import_market_prices_csv(
            db=get_db(),
            content=content,
            source_file=args.csv_path.name,
            price_unit=args.price_unit,
        )
    except (OSError, CSVImportError) as exc:
        parser.error(str(exc))

    print(
        "CSV import complete: "
        f"{result['inserted']} inserted, {result['updated']} updated, "
        f"{result['unchanged']} unchanged, {result['duplicate_rows']} duplicate source rows skipped."
    )
    print(
        f"Rows with exact existing market matches: {result['matched_market_rows']}; "
        f"unmapped (not used for distance recommendations): {result['unmapped_market_rows']}."
    )
    if result["backup_file"]:
        print(f"Pre-import database backup: {result['backup_file']}")


if __name__ == "__main__":
    main()
