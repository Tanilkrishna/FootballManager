"""Pipeline configuration and paths."""
from pathlib import Path

# Base Paths
PROJECT_ROOT = Path(__file__).resolve().parent.parent.parent
DATA_DIR = PROJECT_ROOT / "data"
RAW_DATA_DIR = DATA_DIR / "raw"
PROCESSED_DATA_DIR = DATA_DIR / "processed"
SQLITE_DB_PATH = DATA_DIR / "fbm_core.db"

RAW_DATA_DIR.mkdir(parents=True, exist_ok=True)
PROCESSED_DATA_DIR.mkdir(parents=True, exist_ok=True)

# Upstream CC0 Data Mirrors
TM_BASE_URL = "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data"
TM_FILES = {
    "competitions": "competitions.csv.gz",
    "clubs": "clubs.csv.gz",
    "players": "players.csv.gz",
    "appearances": "appearances.csv.gz",
    "transfers": "transfers.csv.gz",
    "player_valuations": "player_valuations.csv.gz",
}

# Initial Staged Scope: Top 5 European Leagues & UEFA Competitions
ACTIVE_COMPETITIONS = {
    "GB1": {"name": "Premier League", "country": "England", "tier": 1, "reputation": 95, "teams_count": 20},
    "ES1": {"name": "La Liga", "country": "Spain", "tier": 1, "reputation": 92, "teams_count": 20},
    "IT1": {"name": "Serie A", "country": "Italy", "tier": 1, "reputation": 89, "teams_count": 20},
    "L1":  {"name": "Bundesliga", "country": "Germany", "tier": 1, "reputation": 90, "teams_count": 18},
    "FR1": {"name": "Ligue 1", "country": "France", "tier": 1, "reputation": 85, "teams_count": 18},
    "CL":  {"name": "UEFA Champions League", "country": "Europe", "tier": 1, "reputation": 99, "teams_count": 36},
    "EL":  {"name": "UEFA Europa League", "country": "Europe", "tier": 2, "reputation": 88, "teams_count": 36},
}

# Tiered Database Configurations
DB_TIERS = {
    "small": list(ACTIVE_COMPETITIONS.keys()),
    "medium": list(ACTIVE_COMPETITIONS.keys()) + ["PO1", "NL1", "TR1", "BE1", "SC1", "BRA1", "ARG1"],
    "large": "all",  # All 50+ competitions
}
