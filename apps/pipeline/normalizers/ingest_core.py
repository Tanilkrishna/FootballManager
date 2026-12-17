"""Core Ingestion, Cleaning & Normalization Engine.
Processes raw Transfermarkt and OpenFootball files into unified schema records.
"""
from datetime import datetime, timezone
import json
import math
from pathlib import Path
from typing import Dict, List, Any, Tuple
import pandas as pd
import numpy as np

from config import ACTIVE_COMPETITIONS, RAW_DATA_DIR, PROCESSED_DATA_DIR
from registry import ProvenanceRegistry
from synthesizers.rating_engine import RatingSynthesizer

POSITION_MAP = {
    "Centre-Forward": "ST",
    "Second Striker": "CF",
    "Left Winger": "LW",
    "Right Winger": "RW",
    "Attacking Midfield": "CAM",
    "Central Midfield": "CM",
    "Defensive Midfield": "DM",
    "Left Midfield": "LM",
    "Right Midfield": "RM",
    "Centre-Back": "CB",
    "Left-Back": "LB",
    "Right-Back": "RB",
    "Goalkeeper": "GK",
}

DEFAULT_CLUB_COLORS = {
    "Arsenal FC": ("#EF0107", "#FFFFFF"),
    "Manchester City FC": ("#6CABDD", "#FFFFFF"),
    "Liverpool FC": ("#C8102E", "#FFFFFF"),
    "Chelsea FC": ("#034694", "#FFFFFF"),
    "Manchester United FC": ("#DA291C", "#FBE122"),
    "Real Madrid CF": ("#FFFFFF", "#00529F"),
    "FC Barcelona": ("#A50044", "#004D98"),
    "FC Bayern München": ("#DC052D", "#FFFFFF"),
    "Paris Saint-Germain FC": ("#004170", "#DA291C"),
    "Juventus FC": ("#000000", "#FFFFFF"),
    "Inter Milan": ("#001C58", "#0062AC"),
    "AC Milan": ("#FB090B", "#000000"),
}


class NormalizationEngine:
    """Cleans, normalizes, and enriches football data with provenance and attributes."""

    def __init__(self, raw_dir: Path = RAW_DATA_DIR, processed_dir: Path = PROCESSED_DATA_DIR):
        self.raw_dir = raw_dir
        self.processed_dir = processed_dir
        self.provenance_records = {}

    def normalize_competitions(self, df_raw: pd.DataFrame) -> Tuple[pd.DataFrame, Dict[str, Any]]:
        """Filters active competitions and structures competition table."""
        active_ids = list(ACTIVE_COMPETITIONS.keys())
        df = df_raw[df_raw["competition_id"].isin(active_ids)].copy()

        competitions = []
        for _, row in df.iterrows():
            c_id = str(row["competition_id"])
            cfg = ACTIVE_COMPETITIONS.get(c_id, {})
            name = cfg.get("name", row.get("name", c_id))
            country = cfg.get("country", row.get("country_name", "International"))
            tier = cfg.get("tier", 1)
            rep = cfg.get("reputation", 80)
            tot_clubs_raw = row.get("total_clubs")
            default_cnt = int(tot_clubs_raw) if pd.notna(tot_clubs_raw) else 20
            teams_cnt = cfg.get("teams_count", default_cnt)

            comp_record = {
                "id": c_id,
                "name": name,
                "code": str(row.get("competition_code", c_id)),
                "country": country,
                "confederation": str(row.get("confederation", "UEFA")),
                "tier": tier,
                "reputation": rep,
                "format": "LEAGUE" if not c_id.startswith("C") and not c_id.startswith("E") else "GROUP_KNOCKOUT",
                "teamsCount": teams_cnt,
                "relegationSlots": 3 if tier == 1 else 0,
                "promotionSlots": 3 if tier > 1 else 0,
                "continentalSlots": 4 if tier == 1 else 0,
                "active": True,
                "provenanceJson": json.dumps({
                    "source": "transfermarkt-datasets",
                    "license": "CC0 1.0",
                    "original_id": c_id,
                }),
            }
            competitions.append(comp_record)

        df_out = pd.DataFrame(competitions)
        provenance = ProvenanceRegistry.create_record(
            "transfermarkt-datasets",
            self.raw_dir / "competitions.csv",
            records_count=len(df_out),
            data_quality_score=1.0,
        )
        return df_out, provenance

    def normalize_clubs_and_stadiums(
        self, df_clubs_raw: pd.DataFrame, active_comp_ids: List[str]
    ) -> Tuple[pd.DataFrame, pd.DataFrame, Dict[str, Any]]:
        """Normalizes clubs and creates associated stadium records."""
        # Filter clubs belonging to active competitions and recent seasons
        df = df_clubs_raw[
            (df_clubs_raw["domestic_competition_id"].isin(active_comp_ids)) &
            (df_clubs_raw["last_season"] >= 2023)
        ].copy()

        stadiums = []
        clubs = []
        seen_stadiums = set()

        for _, row in df.iterrows():
            club_id = str(row["club_id"])
            club_name = str(row["name"])
            short_name = str(row.get("club_code", club_name[:3])).upper()[:4]
            comp_id = str(row["domestic_competition_id"])

            stadium_name = str(row.get("stadium_name", f"{club_name} Stadium"))
            stadium_seats = int(row.get("stadium_seats", 30000)) if not pd.isna(row.get("stadium_seats")) else 30000
            stadium_id = f"std_{club_id}"

            if stadium_id not in seen_stadiums:
                seen_stadiums.add(stadium_id)
                stadiums.append({
                    "id": stadium_id,
                    "name": stadium_name,
                    "capacity": max(5000, stadium_seats),
                    "city": str(row.get("stadium_name", "City")),
                    "country": ACTIVE_COMPETITIONS.get(comp_id, {}).get("country", "Europe"),
                })

            market_val = int(row.get("total_market_value", 50000000)) if not pd.isna(row.get("total_market_value")) else 50000000
            colors = DEFAULT_CLUB_COLORS.get(club_name, ("#1E40AF", "#FFFFFF"))

            # Derive realistic club finances from valuation
            balance = int(market_val * 0.15)
            transfer_budget = int(market_val * 0.08)
            weekly_wage_budget = int(market_val * 0.0035)

            # Reputation derived from market value (1-100)
            reputation = min(96, max(45, int(math.log10(max(1000000, market_val)) * 8 + 15)))

            clubs.append({
                "id": club_id,
                "name": club_name,
                "shortName": short_name,
                "competitionId": comp_id,
                "stadiumId": stadium_id,
                "reputation": reputation,
                "primaryColor": colors[0],
                "secondaryColor": colors[1],
                "balanceEur": balance,
                "transferBudgetEur": transfer_budget,
                "weeklyWageBudgetEur": weekly_wage_budget,
                "trainingFacilities": min(95, max(40, reputation + 2)),
                "youthFacilities": min(95, max(40, reputation - 3)),
                "dataQuality": 1.0,
                "provenanceJson": json.dumps({"source": "transfermarkt-datasets", "license": "CC0 1.0"}),
            })

        df_clubs_out = pd.DataFrame(clubs)
        df_stadiums_out = pd.DataFrame(stadiums)
        provenance = ProvenanceRegistry.create_record(
            "transfermarkt-datasets",
            self.raw_dir / "clubs.csv",
            records_count=len(df_clubs_out),
            data_quality_score=0.98,
        )
        return df_clubs_out, df_stadiums_out, provenance

    def normalize_players_and_attributes(
        self,
        df_players_raw: pd.DataFrame,
        df_appearances_raw: pd.DataFrame,
        active_club_ids: List[str],
    ) -> Tuple[pd.DataFrame, pd.DataFrame, pd.DataFrame, Dict[str, Any]]:
        """Filters players, aggregates performance stats, and synthesizes 1-100 attributes."""
        # Filter active players
        df_p = df_players_raw[
            (df_players_raw["current_club_id"].astype(str).isin(active_club_ids)) &
            (df_players_raw["last_season"] >= 2023)
        ].copy()

        # Aggregate player appearances
        df_apps = df_appearances_raw[df_appearances_raw["player_id"].isin(df_p["player_id"])].copy()
        apps_agg = df_apps.groupby("player_id").agg({
            "appearance_id": "count",
            "minutes_played": "sum",
            "goals": "sum",
            "assists": "sum",
            "yellow_cards": "sum",
            "red_cards": "sum",
        }).reset_index().rename(columns={"appearance_id": "appearances_count"})

        df_p = df_p.merge(apps_agg, on="player_id", how="left")
        df_p["appearances_count"] = df_p["appearances_count"].fillna(0).astype(int)
        df_p["minutes_played"] = df_p["minutes_played"].fillna(0).astype(int)
        df_p["goals"] = df_p["goals"].fillna(0).astype(int)
        df_p["assists"] = df_p["assists"].fillna(0).astype(int)
        df_p["yellow_cards"] = df_p["yellow_cards"].fillna(0).astype(int)
        df_p["red_cards"] = df_p["red_cards"].fillna(0).astype(int)

        players = []
        attributes_list = []
        positions_list = []

        current_year = 2026

        for _, row in df_p.iterrows():
            player_id = str(row["player_id"])
            first_name = str(row.get("first_name", "")) if not pd.isna(row.get("first_name")) else ""
            last_name = str(row.get("last_name", "")) if not pd.isna(row.get("last_name")) else ""
            common_name = str(row.get("name", f"{first_name} {last_name}".strip()))
            club_id = str(row["current_club_id"])
            comp_id = str(row.get("current_club_domestic_competition_id", "GB1"))

            # Calculate Age
            dob_raw = row.get("date_of_birth")
            dob_str = str(dob_raw).strip() if pd.notna(dob_raw) else ""
            birth_date = None
            age = None
            if dob_str:
                try:
                    # Strip time portion if present (e.g. '1998-06-04 00:00:00')
                    clean_dob = dob_str.split()[0]
                    birth_date = datetime.strptime(clean_dob, "%Y-%m-%d")
                    age = max(16, min(42, current_year - birth_date.year))
                except Exception:
                    birth_date = None
                    age = None
            if age is None:
                # Deterministic fallback based on ID hash rather than silent default
                age = 18 + (abs(hash(player_id)) % 18)

            # Map Position
            sub_pos = str(row.get("sub_position", "Central Midfield"))
            primary_pos = POSITION_MAP.get(sub_pos, "CM")

            market_val = int(row.get("market_value_in_eur", 0)) if not pd.isna(row.get("market_value_in_eur")) else 0
            mins = int(row["minutes_played"])
            goals = int(row["goals"])
            assists = int(row["assists"])
            apps = int(row["appearances_count"])
            yc = int(row["yellow_cards"])
            rc = int(row["red_cards"])

            # 1. Synthesize Base OVR & POT
            base_ovr = RatingSynthesizer.calculate_base_ovr(
                market_value_eur=market_val,
                comp_id=comp_id,
                minutes_played=mins,
                goals=goals,
                assists=assists,
                appearances=apps,
                position=primary_pos,
                age=age,
            )
            pot_rating = RatingSynthesizer.calculate_potential(
                base_ovr=base_ovr,
                age=age,
                is_elite_prospect=market_val > 25000000 and age <= 21,
            )

            # 2. Synthesize all 38 individual 1-100 attributes
            seed = int(player_id) if player_id.isdigit() else 42
            attrs = RatingSynthesizer.synthesize_attributes(
                base_ovr=base_ovr,
                position=primary_pos,
                goals=goals,
                assists=assists,
                yellow_cards=yc,
                red_cards=rc,
                seed=seed,
            )
            attrs["playerId"] = player_id

            # Weekly wage calculated based on OVR & market value
            weekly_wage = max(500, int((base_ovr ** 2.7) * 0.45 + (market_val * 0.00006)))

            prov = {"source": "transfermarkt-datasets", "license": "CC0 1.0"}
            if not birth_date:
                prov["dobStatus"] = "UNKNOWN_IN_SOURCE"

            players.append({
                "id": player_id,
                "firstName": first_name,
                "lastName": last_name,
                "commonName": common_name,
                "birthDate": birth_date.strftime("%Y-%m-%d") if birth_date else "UNKNOWN",
                "nationality": str(row.get("country_of_citizenship", "ENG")),
                "heightCm": int(row.get("height_in_cm", 182)) if not pd.isna(row.get("height_in_cm")) else 182,
                "weightKg": 75,
                "preferredFoot": str(row.get("foot", "right")).upper() if not pd.isna(row.get("foot")) else "RIGHT",
                "clubId": club_id,
                "squadNumber": None,
                "marketValueEur": market_val,
                "wageWeeklyEur": weekly_wage,
                "overallRating": base_ovr,
                "potentialRating": pot_rating,
                "dataQuality": 1.0,
                "isSynthetic": False,
                "provenanceJson": json.dumps(prov),
            })

            attributes_list.append(attrs)

            positions_list.append({
                "playerId": player_id,
                "position": primary_pos,
                "proficiency": 100,
                "isPrimary": True,
            })

        df_players_out = pd.DataFrame(players)
        df_attributes_out = pd.DataFrame(attributes_list)
        df_positions_out = pd.DataFrame(positions_list)

        provenance = ProvenanceRegistry.create_record(
            "transfermarkt-datasets",
            self.raw_dir / "players.csv",
            records_count=len(df_players_out),
            data_quality_score=0.99,
        )

        return df_players_out, df_attributes_out, df_positions_out, provenance
