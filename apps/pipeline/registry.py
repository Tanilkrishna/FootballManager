"""Data Source Verification & Licensing Provenance Registry.
Tracks upstream licenses, snapshot versions, cryptographic checksums, and legal notices.
"""
import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, Any

from config import DATA_DIR

PROVENANCE_MANIFEST_PATH = DATA_DIR / "LICENSE_PROVENANCE.json"

REGISTERED_SOURCES = {
    "transfermarkt-datasets": {
        "source_name": "transfermarkt-datasets",
        "repository_url": "https://github.com/dcaribou/transfermarkt-datasets",
        "author": "David Caribou (dcaribou)",
        "license": "CC0 1.0 Universal (Public Domain Dedication)",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "snapshot_cutoff_date": "2026-07-06",
        "trademark_notice": (
            "CC0 1.0 covers factual data and statistics. It does NOT convey trademark rights "
            "for club badges, official logos, or registered commercial brand names. Visual club crests "
            "and official emblems must remain segregated in community mod packs."
        ),
        "expected_tables": [
            "competitions",
            "clubs",
            "players",
            "appearances",
            "transfers",
            "player_valuations",
        ],
    },
    "openfootball": {
        "source_name": "openfootball",
        "repository_url": "https://github.com/openfootball",
        "author": "Gerald Bauer & openfootball contributors",
        "license": "CC0 1.0 Universal (Public Domain)",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "trademark_notice": "Public domain match fixtures, results, and tournament schedules.",
    },
    "wikidata": {
        "source_name": "wikidata",
        "repository_url": "https://www.wikidata.org",
        "author": "Wikimedia Foundation & Wikidata contributors",
        "license": "CC0 1.0 Universal (Public Domain)",
        "license_url": "https://creativecommons.org/publicdomain/zero/1.0/",
        "trademark_notice": "Geographic coordinates, stadium capacities, and foundation years.",
    },
}


class ProvenanceRegistry:
    """Manages data provenance tracking, checksum verification, and audit manifests."""

    @staticmethod
    def compute_sha256(file_path: Path) -> str:
        """Computes SHA-256 hash of a file."""
        sha256 = hashlib.sha256()
        with open(file_path, "rb") as f:
            while chunk := f.read(65536):
                sha256.update(chunk)
        return sha256.hexdigest()

    @staticmethod
    def create_record(
        source_key: str,
        file_path: Path,
        records_count: int,
        data_quality_score: float = 1.0,
        extra_metadata: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """Creates a standardized provenance record for an ingested entity table."""
        if source_key not in REGISTERED_SOURCES:
            raise ValueError(f"Unknown data source: {source_key}")

        source_info = REGISTERED_SOURCES[source_key]
        checksum = ProvenanceRegistry.compute_sha256(file_path) if file_path.exists() else "unhashed"

        record = {
            "source": source_info["source_name"],
            "license": source_info["license"],
            "license_url": source_info["license_url"],
            "repository": source_info["repository_url"],
            "author": source_info["author"],
            "file_name": file_path.name,
            "sha256_checksum": checksum,
            "records_count": records_count,
            "data_quality_score": round(data_quality_score, 3),
            "verified_at": datetime.now(timezone.utc).isoformat(),
            "trademark_disclaimer": source_info["trademark_notice"],
        }
        if extra_metadata:
            record["metadata"] = extra_metadata
        return record

    @staticmethod
    def export_manifest(provenance_records: Dict[str, Any]) -> None:
        """Writes the complete provenance audit manifest to disk."""
        manifest = {
            "title": "Football Manager Simulation - Data Provenance & License Manifest",
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "sources": REGISTERED_SOURCES,
            "ingested_tables": provenance_records,
        }
        with open(PROVENANCE_MANIFEST_PATH, "w", encoding="utf-8") as f:
            json.dump(manifest, f, indent=2)
        print(f"[*] Provenance manifest exported to {PROVENANCE_MANIFEST_PATH}")
