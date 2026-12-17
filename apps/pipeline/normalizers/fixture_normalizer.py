"""Fixture Normalizer & Ingestion Module.
Ingests OpenFootball fixtures for the active Top 5 European leagues into the game database.
"""
import json
import re
from pathlib import Path
from typing import Dict, List, Any, Optional
import pandas as pd

from config import RAW_DATA_DIR, ACTIVE_COMPETITIONS

NAME_ALIASES = {
    # England (GB1)
    "Manchester United FC": "Manchester United",
    "Manchester City FC": "Manchester City",
    "Arsenal FC": "Arsenal FC",
    "Liverpool FC": "Liverpool FC",
    "Chelsea FC": "Chelsea FC",
    "Tottenham Hotspur FC": "Tottenham Hotspur",
    "Newcastle United FC": "Newcastle United",
    "Aston Villa FC": "Aston Villa",
    "Brighton & Hove Albion FC": "Brighton & Hove Albion",
    "West Ham United FC": "West Ham United",
    "Crystal Palace FC": "Crystal Palace",
    "Brentford FC": "Brentford FC",
    "Fulham FC": "Fulham FC",
    "Everton FC": "Everton FC",
    "Wolverhampton Wanderers FC": "Wolverhampton Wanderers",
    "AFC Bournemouth": "AFC Bournemouth",
    "Nottingham Forest FC": "Nottingham Forest",
    "Leicester City FC": "Leicester City",
    "Ipswich Town FC": "Ipswich Town",
    "Southampton FC": "Southampton FC",

    # Spain (ES1)
    "Real Madrid CF": "Real Madrid CF",
    "FC Barcelona": "FC Barcelona",
    "Atlético Madrid": "Atlético de Madrid",
    "Real Sociedad": "Real Sociedad",
    "Athletic Club": "Athletic Bilbao",
    "Villarreal CF": "Villarreal CF",
    "Real Betis": "Real Betis Balompié",
    "Sevilla FC": "Sevilla FC",
    "Valencia CF": "Valencia CF",
    "Girona FC": "Girona FC",
    "Celta Vigo": "RC Celta de Vigo",
    "Getafe CF": "Getafe CF",
    "CA Osasuna": "CA Osasuna",
    "RCD Mallorca": "RCD Mallorca",
    "Rayo Vallecano": "Rayo Vallecano",
    "Deportivo Alavés": "Deportivo Alavés",
    "UD Las Palmas": "UD Las Palmas",
    "RCD Espanyol Barcelona": "RCD Espanyol Barcelona",
    "Real Valladolid CF": "Real Valladolid CF",
    "CD Leganés": "CD Leganés",

    # Germany (L1)
    "FC Bayern München": "FC Bayern München",
    "Borussia Dortmund": "Borussia Dortmund",
    "Bayer 04 Leverkusen": "Bayer 04 Leverkusen",
    "RB Leipzig": "RB Leipzig",
    "VfB Stuttgart": "VfB Stuttgart",
    "Eintracht Frankfurt": "Eintracht Frankfurt",
    "VfL Wolfsburg": "VfL Wolfsburg",
    "Borussia Mönchengladbach": "Borussia Mönchengladbach",
    "SC Freiburg": "SC Freiburg",
    "1.FC Union Berlin": "1.FC Union Berlin",
    "SV Werder Bremen": "SV Werder Bremen",
    "1.FSV Mainz 05": "1.FSV Mainz 05",
    "FC Augsburg": "FC Augsburg",
    "1.FC Heidenheim 1846": "1.FC Heidenheim 1846",
    "TSG 1899 Hoffenheim": "TSG 1899 Hoffenheim",
    "VfL Bochum": "VfL Bochum",
    "FC St. Pauli": "FC St. Pauli",
    "Holstein Kiel": "Holstein Kiel",

    # Italy (IT1)
    "FC Internazionale Milano": "Inter Milan",
    "AC Milan": "AC Milan",
    "Juventus FC": "Juventus FC",
    "Atalanta BC": "Atalanta BC",
    "AS Roma": "AS Roma",
    "SS Lazio": "SS Lazio",
    "SSC Napoli": "SSC Napoli",
    "ACF Fiorentina": "ACF Fiorentina",
    "Bologna FC 1909": "Bologna FC 1909",
    "Torino FC": "Torino FC",
    "Genoa CFC": "Genoa CFC",
    "AC Monza": "AC Monza",
    "Udinese Calcio": "Udinese Calcio",
    "Cagliari Calcio": "Cagliari Calcio",
    "Empoli FC": "Empoli FC",
    "Hellas Verona FC": "Hellas Verona",
    "US Lecce": "US Lecce",
    "Parma Calcio 1913": "Parma Calcio 1913",
    "Como 1907": "Como 1907",
    "Venezia FC": "Venezia FC",

    # France (FR1)
    "Paris Saint-Germain FC": "Paris Saint-Germain FC",
    "AS Monaco FC": "AS Monaco",
    "Olympique de Marseille": "Olympique Marseille",
    "Lille OSC": "LOSC Lille",
    "OGC Nice": "OGC Nice",
    "Olympique Lyonnais": "Olympique Lyon",
    "Stade Rennais FC": "Stade Rennais FC",
    "RC Lens": "RC Lens",
    "Stade Brestois 29": "Stade Brestois 29",
    "Stade de Reims": "Stade Reims",
    "Toulouse FC": "Toulouse FC",
    "RC Strasbourg Alsace": "RC Strasbourg Alsace",
    "Montpellier Hérault SC": "Montpellier Hérault SC",
    "FC Nantes": "FC Nantes",
    "Le Havre AC": "AC Le Havre",
    "AJ Auxerre": "AJ Auxerre",
    "Angers SCO": "Angers SCO",
    "AS Saint-Étienne": "AS Saint-Étienne",
}


class FixtureNormalizer:
    """Parses OpenFootball JSON fixtures and resolves club IDs."""

    def __init__(self, raw_of_dir: Path = RAW_DATA_DIR / "openfootball"):
        self.raw_of_dir = raw_of_dir

    def normalize_fixtures(self, df_clubs: pd.DataFrame) -> pd.DataFrame:
        """Loads and normalizes fixtures for all active competitions."""
        club_lookup: Dict[str, str] = {}
        for _, row in df_clubs.iterrows():
            c_id = str(row["id"])
            c_name = str(row["name"]).strip()
            club_lookup[c_name.lower()] = c_id

        fixtures = []
        comp_files = {
            "GB1": self.raw_of_dir / "GB1_fixtures.json",
            "ES1": self.raw_of_dir / "ES1_fixtures.json",
            "IT1": self.raw_of_dir / "IT1_fixtures.json",
            "L1":  self.raw_of_dir / "L1_fixtures.json",
            "FR1": self.raw_of_dir / "FR1_fixtures.json",
        }

        for comp_id, file_path in comp_files.items():
            if not file_path.exists():
                continue

            with open(file_path, "r", encoding="utf-8") as f:
                data = json.load(f)

            season = data.get("name", "2024/25")
            matches = data.get("matches", [])

            for idx, match in enumerate(matches):
                team1_raw = match.get("team1", "").strip()
                team2_raw = match.get("team2", "").strip()

                # Resolve alias or name
                team1_name = NAME_ALIASES.get(team1_raw, team1_raw)
                team2_name = NAME_ALIASES.get(team2_raw, team2_raw)

                home_id = club_lookup.get(team1_name.lower())
                away_id = club_lookup.get(team2_name.lower())

                if not home_id:
                    # Fallback fuzzy match
                    home_id = next((c_id for name, c_id in club_lookup.items() if team1_name.lower() in name or name in team1_name.lower()), None)
                if not away_id:
                    away_id = next((c_id for name, c_id in club_lookup.items() if team2_name.lower() in name or name in team2_name.lower()), None)

                if not home_id or not away_id:
                    continue

                round_str = match.get("round", "Matchday 1")
                round_num_match = re.search(r"\d+", round_str)
                round_num = int(round_num_match.group(0)) if round_num_match else 1

                date_str = match.get("date", "2024-08-17")
                time_str = match.get("time", "15:00")
                scheduled_date = f"{date_str} {time_str}"

                score = match.get("score", {}).get("ft")
                home_score = score[0] if score and len(score) >= 2 else None
                away_score = score[1] if score and len(score) >= 2 else None

                fixture_id = f"fix_{comp_id}_{round_num}_{idx+1}"

                fixtures.append({
                    "id": fixture_id,
                    "competitionId": comp_id,
                    "season": "2024/2025",
                    "round": round_num,
                    "homeClubId": home_id,
                    "awayClubId": away_id,
                    "scheduledDate": scheduled_date,
                    "status": "COMPLETED" if home_score is not None else "SCHEDULED",
                    "homeScore": home_score,
                    "awayScore": away_score,
                    "isVerified": True,
                    "matchEventsJson": None,
                })

        df_out = pd.DataFrame(fixtures)
        print(f"[✓] Normalized {len(df_out)} official fixtures across 5 European leagues.")
        return df_out
