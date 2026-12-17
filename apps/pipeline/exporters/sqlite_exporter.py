"""SQLite Database Exporter.
Exports normalized records to an indexed SQLite file ready for game runtime.
"""
import sqlite3
from pathlib import Path
from typing import Dict, Any
import pandas as pd

from config import SQLITE_DB_PATH

CREATE_TABLES_SQL = """
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS Competition (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT NOT NULL,
    country TEXT NOT NULL,
    confederation TEXT NOT NULL DEFAULT 'UEFA',
    tier INTEGER NOT NULL DEFAULT 1,
    reputation INTEGER NOT NULL DEFAULT 50,
    format TEXT NOT NULL DEFAULT 'LEAGUE',
    teamsCount INTEGER NOT NULL DEFAULT 20,
    relegationSlots INTEGER NOT NULL DEFAULT 3,
    promotionSlots INTEGER NOT NULL DEFAULT 3,
    continentalSlots INTEGER NOT NULL DEFAULT 4,
    active BOOLEAN NOT NULL DEFAULT 1,
    provenanceJson TEXT
);

CREATE TABLE IF NOT EXISTS Stadium (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 25000,
    city TEXT NOT NULL,
    country TEXT NOT NULL,
    latitude REAL,
    longitude REAL
);

CREATE TABLE IF NOT EXISTS Club (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    shortName TEXT NOT NULL,
    competitionId TEXT NOT NULL,
    stadiumId TEXT,
    reputation INTEGER NOT NULL DEFAULT 50,
    primaryColor TEXT NOT NULL DEFAULT '#FFFFFF',
    secondaryColor TEXT NOT NULL DEFAULT '#000000',
    balanceEur INTEGER NOT NULL DEFAULT 10000000,
    transferBudgetEur INTEGER NOT NULL DEFAULT 5000000,
    weeklyWageBudgetEur INTEGER NOT NULL DEFAULT 100000,
    trainingFacilities INTEGER NOT NULL DEFAULT 50,
    youthFacilities INTEGER NOT NULL DEFAULT 50,
    dataQuality REAL NOT NULL DEFAULT 1.0,
    provenanceJson TEXT,
    FOREIGN KEY (competitionId) REFERENCES Competition(id),
    FOREIGN KEY (stadiumId) REFERENCES Stadium(id)
);

CREATE TABLE IF NOT EXISTS Player (
    id TEXT PRIMARY KEY,
    firstName TEXT NOT NULL,
    lastName TEXT NOT NULL,
    commonName TEXT NOT NULL,
    birthDate TEXT NOT NULL,
    nationality TEXT NOT NULL,
    secondNationality TEXT,
    heightCm INTEGER NOT NULL DEFAULT 180,
    weightKg INTEGER NOT NULL DEFAULT 75,
    preferredFoot TEXT NOT NULL DEFAULT 'RIGHT',
    clubId TEXT,
    squadNumber INTEGER,
    marketValueEur INTEGER NOT NULL DEFAULT 0,
    wageWeeklyEur INTEGER NOT NULL DEFAULT 500,
    overallRating INTEGER NOT NULL DEFAULT 60,
    potentialRating INTEGER NOT NULL DEFAULT 70,
    dataQuality REAL NOT NULL DEFAULT 1.0,
    isSynthetic BOOLEAN NOT NULL DEFAULT 0,
    provenanceJson TEXT,
    FOREIGN KEY (clubId) REFERENCES Club(id)
);

CREATE TABLE IF NOT EXISTS PlayerPosition (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    playerId TEXT NOT NULL,
    position TEXT NOT NULL,
    proficiency INTEGER NOT NULL DEFAULT 100,
    isPrimary BOOLEAN NOT NULL DEFAULT 0,
    FOREIGN KEY (playerId) REFERENCES Player(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS PlayerAttributes (
    playerId TEXT PRIMARY KEY,
    ballControl INTEGER NOT NULL,
    crossing INTEGER NOT NULL,
    curve INTEGER NOT NULL,
    dribbling INTEGER NOT NULL,
    finishing INTEGER NOT NULL,
    freeKickAccuracy INTEGER NOT NULL,
    headingAccuracy INTEGER NOT NULL,
    longPassing INTEGER NOT NULL,
    longShots INTEGER NOT NULL,
    marking INTEGER NOT NULL,
    penalties INTEGER NOT NULL,
    shortPassing INTEGER NOT NULL,
    shotPower INTEGER NOT NULL,
    slidingTackle INTEGER NOT NULL,
    standingTackle INTEGER NOT NULL,
    volleys INTEGER NOT NULL,
    aggression INTEGER NOT NULL,
    anticipation INTEGER NOT NULL,
    composure INTEGER NOT NULL,
    concentration INTEGER NOT NULL,
    decisions INTEGER NOT NULL,
    determination INTEGER NOT NULL,
    flair INTEGER NOT NULL,
    leadership INTEGER NOT NULL,
    offTheBall INTEGER NOT NULL,
    positioning INTEGER NOT NULL,
    teamwork INTEGER NOT NULL,
    vision INTEGER NOT NULL,
    workRateAttacking INTEGER NOT NULL,
    workRateDefending INTEGER NOT NULL,
    acceleration INTEGER NOT NULL,
    agility INTEGER NOT NULL,
    balance INTEGER NOT NULL,
    jumpingReach INTEGER NOT NULL,
    naturalFitness INTEGER NOT NULL,
    pace INTEGER NOT NULL,
    stamina INTEGER NOT NULL,
    strength INTEGER NOT NULL,
    gkDiving INTEGER NOT NULL,
    gkHandling INTEGER NOT NULL,
    gkKicking INTEGER NOT NULL,
    gkPositioning INTEGER NOT NULL,
    gkReflexes INTEGER NOT NULL,
    gkOneOnOnes INTEGER NOT NULL,
    injuryProneness INTEGER NOT NULL,
    consistency INTEGER NOT NULL,
    bigMatchTemperament INTEGER NOT NULL,
    controversy INTEGER NOT NULL,
    ambition INTEGER NOT NULL,
    loyalty INTEGER NOT NULL,
    FOREIGN KEY (playerId) REFERENCES Player(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS Fixture (
    id TEXT PRIMARY KEY,
    competitionId TEXT NOT NULL,
    season TEXT NOT NULL,
    round INTEGER NOT NULL,
    homeClubId TEXT NOT NULL,
    awayClubId TEXT NOT NULL,
    scheduledDate TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'SCHEDULED',
    homeScore INTEGER,
    awayScore INTEGER,
    isVerified BOOLEAN NOT NULL DEFAULT 1,
    matchEventsJson TEXT,
    FOREIGN KEY (competitionId) REFERENCES Competition(id),
    FOREIGN KEY (homeClubId) REFERENCES Club(id),
    FOREIGN KEY (awayClubId) REFERENCES Club(id)
);

CREATE INDEX IF NOT EXISTS idx_player_club ON Player(clubId);
CREATE INDEX IF NOT EXISTS idx_player_ovr ON Player(overallRating);
CREATE INDEX IF NOT EXISTS idx_player_pot ON Player(potentialRating);
CREATE INDEX IF NOT EXISTS idx_club_comp ON Club(competitionId);
CREATE INDEX IF NOT EXISTS idx_pos_player ON PlayerPosition(playerId);
CREATE INDEX IF NOT EXISTS idx_fixture_comp ON Fixture(competitionId, round);
CREATE INDEX IF NOT EXISTS idx_fixture_date ON Fixture(scheduledDate);
"""


class SQLiteExporter:
    """Exports structured pandas DataFrames to SQLite."""

    def __init__(self, db_path: Path = SQLITE_DB_PATH):
        self.db_path = db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

    def export(
        self,
        df_competitions: pd.DataFrame,
        df_stadiums: pd.DataFrame,
        df_clubs: pd.DataFrame,
        df_players: pd.DataFrame,
        df_attributes: pd.DataFrame,
        df_positions: pd.DataFrame,
        df_fixtures: pd.DataFrame = None,
    ) -> None:
        """Writes all tables to SQLite and builds indexes."""
        if self.db_path.exists():
            self.db_path.unlink()

        conn = sqlite3.connect(self.db_path)
        cur = conn.cursor()

        print(f"[*] Initializing database schema at {self.db_path}...")
        cur.executescript(CREATE_TABLES_SQL)

        print(f"[*] Seeding Competitions ({len(df_competitions)} rows)...")
        df_competitions.to_sql("Competition", conn, if_exists="append", index=False)

        print(f"[*] Seeding Stadiums ({len(df_stadiums)} rows)...")
        df_stadiums.to_sql("Stadium", conn, if_exists="append", index=False)

        print(f"[*] Seeding Clubs ({len(df_clubs)} rows)...")
        df_clubs.to_sql("Club", conn, if_exists="append", index=False)

        print(f"[*] Seeding Players ({len(df_players)} rows)...")
        df_players.to_sql("Player", conn, if_exists="append", index=False)

        print(f"[*] Seeding Player Positions ({len(df_positions)} rows)...")
        df_positions.to_sql("PlayerPosition", conn, if_exists="append", index=False)

        print(f"[*] Seeding Player Attributes ({len(df_attributes)} rows)...")
        df_attributes.to_sql("PlayerAttributes", conn, if_exists="append", index=False)

        if df_fixtures is not None and not df_fixtures.empty:
            print(f"[*] Seeding Official Fixtures ({len(df_fixtures)} rows)...")
            df_fixtures.to_sql("Fixture", conn, if_exists="append", index=False)

        conn.commit()
        conn.close()
        print(f"[SUCCESS] Database exported successfully to {self.db_path}")
