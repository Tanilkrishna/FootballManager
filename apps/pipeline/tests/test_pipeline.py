"""Unit tests for Football Manager Data Pipeline."""
import pytest
import sys
from pathlib import Path

# Add pipeline directory to sys.path
PIPELINE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(PIPELINE_DIR))

from registry import ProvenanceRegistry, REGISTERED_SOURCES
from synthesizers.rating_engine import RatingSynthesizer, POSITION_ARCHETYPES


def test_provenance_sources_registered():
    """Verifies that all required sources are registered with CC0 licenses."""
    assert "transfermarkt-datasets" in REGISTERED_SOURCES
    assert "openfootball" in REGISTERED_SOURCES
    assert "wikidata" in REGISTERED_SOURCES

    tm = REGISTERED_SOURCES["transfermarkt-datasets"]
    assert "CC0" in tm["license"]
    assert "trademark_notice" in tm


def test_rating_synthesizer_ovr_bounds():
    """Verifies that calculated OVR is strictly bounded and realistic."""
    # Elite player (e.g. 150M market value, 2800 minutes, 25 goals)
    elite_ovr = RatingSynthesizer.calculate_base_ovr(
        market_value_eur=150_000_000,
        comp_id="GB1",
        minutes_played=2800,
        goals=25,
        assists=8,
        appearances=34,
        position="ST",
        age=24,
    )
    assert 85 <= elite_ovr <= 94, f"Expected elite OVR between 85 and 94, got {elite_ovr}"

    # Young prospect (e.g. 15M market value, 900 minutes, 3 goals)
    young_ovr = RatingSynthesizer.calculate_base_ovr(
        market_value_eur=15_000_000,
        comp_id="ES1",
        minutes_played=900,
        goals=3,
        assists=2,
        appearances=18,
        position="RW",
        age=18,
    )
    assert 65 <= young_ovr <= 80, f"Expected young prospect OVR between 65 and 80, got {young_ovr}"

    # Verify Potential curve: Young talent must have significant growth room
    young_pot = RatingSynthesizer.calculate_potential(young_ovr, age=18, is_elite_prospect=True)
    assert young_pot > young_ovr, f"Expected POT ({young_pot}) > OVR ({young_ovr})"
    assert young_pot <= 99


def test_attribute_synthesis_bounds_and_roles():
    """Verifies that all 50 attributes are bounded in [1, 100] and follow positional archetypes."""
    # Test Striker
    st_attrs = RatingSynthesizer.synthesize_attributes(
        base_ovr=86,
        position="ST",
        goals=22,
        assists=5,
        yellow_cards=2,
        red_cards=0,
        seed=101,
    )
    # Must contain exactly 50 attributes
    assert len(st_attrs) == 50, f"Expected 50 attributes, got {len(st_attrs)}"

    for key, val in st_attrs.items():
        assert 1 <= val <= 100, f"Attribute {key}={val} out of bounds [1, 100]"

    # Strikers should have high finishing and low goalkeeper stats
    assert st_attrs["finishing"] >= 80
    assert st_attrs["gkReflexes"] <= 25

    # Test Goalkeeper
    gk_attrs = RatingSynthesizer.synthesize_attributes(
        base_ovr=85,
        position="GK",
        goals=0,
        assists=0,
        seed=202,
    )
    assert gk_attrs["gkReflexes"] >= 80
    assert gk_attrs["gkDiving"] >= 78
    assert gk_attrs["finishing"] <= 35


def test_sqlite_database_quality_and_fk_integrity():
    """Verifies that the generated SQLite database has 0 FK errors, valid bounds, and balanced teams."""
    from validators.data_validator import DataQualityValidator
    from config import SQLITE_DB_PATH

    assert SQLITE_DB_PATH.exists(), f"Expected database to exist at {SQLITE_DB_PATH}"

    validator = DataQualityValidator(SQLITE_DB_PATH)
    report = validator.run_full_validation()

    assert report["foreign_keys_valid"] is True, "Foreign key integrity check failed"
    assert report["attribute_bounds_valid"] is True, "Attribute or rating boundary check failed"
    assert report["top_teams_balanced"] is True, "Top teams balance check failed"
    assert len(report["top_10_players"]) == 10, "Expected at least 10 top players"


def test_datapack_import_export(tmp_path):
    """Verifies that community data packs can be exported and re-imported cleanly on an isolated DB copy."""
    import shutil
    from normalizers.mod_manager import DataPackManager
    from config import SQLITE_DB_PATH

    isolated_db = tmp_path / "isolated_fbm_core.db"
    shutil.copy2(SQLITE_DB_PATH, isolated_db)
    mgr = DataPackManager(isolated_db)
    test_pack_file = tmp_path / "test_arsenal_pack.json"

    mgr.export_club_datapack("11", test_pack_file)
    assert test_pack_file.exists(), "Data pack file was not created"

    import_result = mgr.import_datapack(test_pack_file)
    assert import_result["playersImported"] > 0, "No players were imported from data pack"


