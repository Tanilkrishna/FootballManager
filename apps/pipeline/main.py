"""Master Pipeline Orchestrator for Football Manager Game Data.
Executes Phase 2 (Provenance), Phase 4 (Ingestion), Phase 5 (Normalization),
Phase 6 (Rating Synthesis), and Phase 7 (Validation).
"""
import argparse
import sys
from pathlib import Path
import pandas as pd

from config import RAW_DATA_DIR, PROCESSED_DATA_DIR, ACTIVE_COMPETITIONS
from registry import ProvenanceRegistry
from downloaders.transfermarkt import TransfermarktDownloader
from downloaders.openfootball import OpenFootballDownloader
from normalizers.ingest_core import NormalizationEngine
from normalizers.fixture_normalizer import FixtureNormalizer
from synthesizers.rating_engine import RatingSynthesizer
from exporters.sqlite_exporter import SQLiteExporter
from validators.data_validator import DataQualityValidator


def run_pipeline(scope: str = "small", force_download: bool = False):
    print("=" * 70)
    print("⚽ FOOTBALL MANAGER SIMULATION — DATA INGESTION & RATING PIPELINE")
    print("=" * 70)
    print(f"[*] Target scope: {scope.upper()} (Top 5 European Leagues & UEFA Competitions)")

    # 1. Download Upstream Datasets
    print("\n--- PHASE 1 & 2: ACQUIRING VERIFIED CC0 DATASETS ---")
    tm_dl = TransfermarktDownloader(RAW_DATA_DIR)
    of_dl = OpenFootballDownloader(RAW_DATA_DIR / "openfootball")

    required_tables = ["competitions", "clubs", "players", "appearances"]
    downloaded_paths = tm_dl.download_required_tables(required_tables, force=force_download)

    print("[*] Downloading OpenFootball fixtures for active competitions...")
    of_dl.download_all_active(list(ACTIVE_COMPETITIONS.keys()))

    # 2. Ingest Raw Tables with Pandas
    print("\n--- PHASE 4: INGESTING RAW DATA INTO STAGING ---")
    df_comps_raw = pd.read_csv(downloaded_paths["competitions"])
    df_clubs_raw = pd.read_csv(downloaded_paths["clubs"])
    df_players_raw = pd.read_csv(downloaded_paths["players"])
    df_apps_raw = pd.read_csv(downloaded_paths["appearances"])

    print(f"[*] Raw records loaded: {len(df_comps_raw)} comps, {len(df_clubs_raw)} clubs, {len(df_players_raw)} players, {len(df_apps_raw)} appearances")

    # 3. Normalization & Rating Synthesis
    print("\n--- PHASE 5 & 6: NORMALIZATION & 1-100 ATTRIBUTE SYNTHESIS ---")
    engine = NormalizationEngine(RAW_DATA_DIR, PROCESSED_DATA_DIR)

    active_comp_ids = list(ACTIVE_COMPETITIONS.keys())
    df_comps, prov_comps = engine.normalize_competitions(df_comps_raw)
    print(f"[✓] Normalized Competitions: {len(df_comps)} active leagues")

    df_clubs, df_stadiums, prov_clubs = engine.normalize_clubs_and_stadiums(df_clubs_raw, active_comp_ids)
    print(f"[✓] Normalized Clubs: {len(df_clubs)} clubs across {len(df_stadiums)} stadiums")

    active_club_ids = df_clubs["id"].tolist()
    df_players, df_attributes, df_positions, prov_players = engine.normalize_players_and_attributes(
        df_players_raw, df_apps_raw, active_club_ids
    )
    print(f"[✓] Normalized Players: {len(df_players)} players with complete 50 individual 1-100 attributes and positions")

    # Ingest and normalize official OpenFootball fixtures
    fixture_norm = FixtureNormalizer(RAW_DATA_DIR / "openfootball")
    df_fixtures = fixture_norm.normalize_fixtures(df_clubs)

    # 4. Database Export
    print("\n--- PHASE 3: DATABASE SEEDING (SQLITE CORE ENGINE) ---")
    exporter = SQLiteExporter()
    exporter.export(
        df_competitions=df_comps,
        df_stadiums=df_stadiums,
        df_clubs=df_clubs,
        df_players=df_players,
        df_attributes=df_attributes,
        df_positions=df_positions,
        df_fixtures=df_fixtures,
    )

    # 5. Provenance Manifest Export
    provenance_records = {
        "Competition": prov_comps,
        "Club": prov_clubs,
        "Player": prov_players,
    }
    ProvenanceRegistry.export_manifest(provenance_records)

    # 6. Quality Validation
    print("\n--- PHASE 9: DATA INTEGRITY & SQUAD BALANCING AUDIT ---")
    validator = DataQualityValidator()
    report = validator.run_full_validation()
    for check in report["checks"]:
        print(check)

    print("\n🏆 Top 10 Rated Clubs by Average Squad OVR:")
    for club_name, avg_ovr in report.get("top_10_clubs", []):
        print(f"  - {club_name:<30}: OVR {avg_ovr}")

    print("\n⭐ Top 10 Players by Overall Rating:")
    for name, nat, ovr, pot, mval in report.get("top_10_players", []):
        val_str = f"€{mval:,}" if mval else "N/A"
        print(f"  - {name:<26} ({nat}) | OVR: {ovr} | POT: {pot} | Value: {val_str}")

    print("\n" + "=" * 70)
    print("✅ PIPELINE EXECUTION COMPLETED SUCCESSFULLY!")
    print("=" * 70)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Football Manager Data Pipeline")
    parser.add_argument("--scope", default="small", choices=["small", "medium", "large"], help="Database scope")
    parser.add_argument("--force", action="store_true", help="Force re-download of raw files")
    args = parser.parse_args()

    run_pipeline(scope=args.scope, force_download=args.force)
