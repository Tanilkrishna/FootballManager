"""Community Mod & Data Pack Loader / Exporter.
Allows importing custom rosters, edited attributes, and community data packs
without modifying core open-source datasets.
"""
import json
import sqlite3
import sys
from pathlib import Path
from typing import Dict, Any, List

# Add pipeline directory to sys.path
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from config import SQLITE_DB_PATH, DATA_DIR

MOD_SAMPLE_PATH = DATA_DIR / "sample_datapack.json"


class DataPackManager:
    """Imports and exports JSON data packs for custom community rosters and edits."""

    def __init__(self, db_path: Path = SQLITE_DB_PATH):
        self.db_path = db_path

    def export_club_datapack(self, club_id: str, output_path: Path) -> None:
        """Exports a club and all its players to a community mod JSON pack."""
        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()

        cur.execute("SELECT * FROM Club WHERE id = ?", (club_id,))
        club_row = cur.fetchone()
        if not club_row:
            conn.close()
            raise ValueError(f"Club with ID {club_id} not found.")

        club_cols = [col[0] for col in cur.description]
        club_data = dict(zip(club_cols, club_row))

        cur.execute("""
            SELECT p.*, a.*
            FROM Player p
            LEFT JOIN PlayerAttributes a ON a.playerId = p.id
            WHERE p.clubId = ?
        """, (club_id,))
        player_rows = cur.fetchall()
        player_cols = [col[0] for col in cur.description]

        players = []
        for row in player_rows:
            d = dict(zip(player_cols, row))
            players.append(d)

        conn.close()

        pack = {
            "packName": f"Custom Pack - {club_data['name']}",
            "version": "1.0.0",
            "author": "Community Modder",
            "club": club_data,
            "players": players,
        }

        with open(output_path, "w", encoding="utf-8") as f:
            json.dump(pack, f, indent=2)

        print(f"[*] Club data pack exported to {output_path}")

    def import_datapack(self, pack_path: Path) -> Dict[str, Any]:
        """Imports a community data pack and updates or inserts into the SQLite database."""
        with open(pack_path, "r", encoding="utf-8") as f:
            pack = json.load(f)

        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()

        club = pack.get("club")
        if club:
            cur.execute("""
                INSERT OR REPLACE INTO Club (
                    id, name, shortName, competitionId, stadiumId, reputation,
                    primaryColor, secondaryColor, balanceEur, transferBudgetEur,
                    weeklyWageBudgetEur, trainingFacilities, youthFacilities, dataQuality, provenanceJson
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                club["id"], club["name"], club["shortName"], club["competitionId"],
                club.get("stadiumId"), club["reputation"], club["primaryColor"],
                club["secondaryColor"], club["balanceEur"], club["transferBudgetEur"],
                club["weeklyWageBudgetEur"], club["trainingFacilities"], club["youthFacilities"],
                1.0, json.dumps({"source": "community_datapack", "pack": pack.get("packName")})
            ))

        imported_players = 0
        for p in pack.get("players", []):
            cur.execute("""
                INSERT OR REPLACE INTO Player (
                    id, firstName, lastName, commonName, birthDate, nationality,
                    secondNationality, heightCm, weightKg, preferredFoot, clubId,
                    squadNumber, marketValueEur, wageWeeklyEur, overallRating,
                    potentialRating, dataQuality, isSynthetic, provenanceJson
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                p["id"], p["firstName"], p["lastName"], p["commonName"], p["birthDate"],
                p["nationality"], p.get("secondNationality"), p.get("heightCm", 180),
                p.get("weightKg", 75), p.get("preferredFoot", "RIGHT"), p.get("clubId"),
                p.get("squadNumber"), p.get("marketValueEur", 0), p.get("wageWeeklyEur", 1000),
                p.get("overallRating", 70), p.get("potentialRating", 75), 1.0, False,
                json.dumps({"source": "community_datapack", "pack": pack.get("packName")})
            ))
            imported_players += 1

        conn.commit()
        conn.close()

        print(f"[✓] Successfully imported data pack '{pack.get('packName')}' with {imported_players} players.")
        return {"packName": pack.get("packName"), "playersImported": imported_players}


if __name__ == "__main__":
    mgr = DataPackManager()
    # Export Arsenal as a reference community sample
    mgr.export_club_datapack("11", MOD_SAMPLE_PATH)
