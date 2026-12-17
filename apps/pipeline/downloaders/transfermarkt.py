"""Downloader for dcaribou/transfermarkt-datasets (CC0 1.0 Universal)."""
import gzip
import shutil
from pathlib import Path
from typing import Dict, List, Optional
import requests
from tqdm import tqdm

from config import RAW_DATA_DIR, TM_BASE_URL, TM_FILES


class TransfermarktDownloader:
    """Fetches and extracts Transfermarkt CC0 dataset files."""

    def __init__(self, output_dir: Path = RAW_DATA_DIR):
        self.output_dir = output_dir

    def download_file(self, file_key: str, force: bool = False) -> Path:
        """Downloads a single gzipped CSV file and decompresses it."""
        if file_key not in TM_FILES:
            raise KeyError(f"Unknown file key: {file_key}. Available: {list(TM_FILES.keys())}")

        gz_filename = TM_FILES[file_key]
        csv_filename = gz_filename.replace(".gz", "")
        gz_path = self.output_dir / gz_filename
        csv_path = self.output_dir / csv_filename

        if csv_path.exists() and not force:
            print(f"[CACHE] {csv_filename} already exists at {csv_path}")
            return csv_path

        url = f"{TM_BASE_URL}/{gz_filename}"
        print(f"[FETCH] Downloading {url} -> {gz_path}")

        headers = {"User-Agent": "FBM-Pipeline/1.0 (Mozilla/5.0)"}
        response = requests.get(url, stream=True, headers=headers, timeout=60)
        response.raise_for_status()
        total_size = int(response.headers.get("content-length", 0))

        with open(gz_path, "wb") as f, tqdm(
            desc=gz_filename,
            total=total_size,
            unit="B",
            unit_scale=True,
            unit_divisor=1024,
        ) as bar:
            for chunk in response.iter_content(chunk_size=1024 * 64):
                if chunk:
                    f.write(chunk)
                    bar.update(len(chunk))

        print(f"[EXTRACT] Decompressing {gz_path} -> {csv_path}")
        with gzip.open(gz_path, "rb") as f_in, open(csv_path, "wb") as f_out:
            shutil.copyfileobj(f_in, f_out)

        return csv_path

    def download_required_tables(self, keys: Optional[List[str]] = None, force: bool = False) -> Dict[str, Path]:
        """Downloads all tables required for the ingestion pipeline."""
        target_keys = keys or ["competitions", "clubs", "players", "appearances", "transfers"]
        paths = {}
        for key in target_keys:
            paths[key] = self.download_file(key, force=force)
        return paths


if __name__ == "__main__":
    dl = TransfermarktDownloader()
    dl.download_required_tables(["competitions", "clubs"])
