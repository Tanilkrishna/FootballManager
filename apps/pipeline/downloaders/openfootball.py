"""Downloader for openfootball/football.json (CC0 1.0 Universal)."""
import json
from pathlib import Path
from typing import Dict, List, Optional
import requests

from config import RAW_DATA_DIR

OPENFOOTBALL_BASE_URL = "https://raw.githubusercontent.com/openfootball/football.json/master"

LEAGUE_FILES = {
    "GB1": "2024-25/en.1.json",
    "ES1": "2024-25/es.1.json",
    "L1":  "2024-25/de.1.json",
    "IT1": "2024-25/it.1.json",
    "FR1": "2024-25/fr.1.json",
}


class OpenFootballDownloader:
    """Fetches official fixtures and league structures from openfootball."""

    def __init__(self, output_dir: Path = RAW_DATA_DIR / "openfootball"):
        self.output_dir = output_dir
        self.output_dir.mkdir(parents=True, exist_ok=True)

    def download_competition_fixtures(self, comp_id: str, force: bool = False) -> Optional[Path]:
        """Downloads the fixtures JSON for a specific competition."""
        if comp_id not in LEAGUE_FILES:
            return None

        rel_path = LEAGUE_FILES[comp_id]
        out_path = self.output_dir / f"{comp_id}_fixtures.json"

        if out_path.exists() and not force:
            print(f"[CACHE] Fixtures for {comp_id} already cached at {out_path}")
            return out_path

        url = f"{OPENFOOTBALL_BASE_URL}/{rel_path}"
        print(f"[FETCH] Downloading {url} -> {out_path}")
        response = requests.get(url, timeout=30)
        if response.status_code != 200:
            print(f"[WARN] Could not fetch {url} (status: {response.status_code})")
            return None

        data = response.json()
        with open(out_path, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2)

        return out_path

    def download_all_active(self, comp_ids: Optional[List[str]] = None) -> Dict[str, Path]:
        """Downloads fixtures for all specified active competitions."""
        targets = comp_ids or list(LEAGUE_FILES.keys())
        results = {}
        for comp_id in targets:
            path = self.download_competition_fixtures(comp_id)
            if path:
                results[comp_id] = path
        return results


if __name__ == "__main__":
    dl = OpenFootballDownloader()
    dl.download_all_active()
