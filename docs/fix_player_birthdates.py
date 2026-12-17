import sqlite3
import csv
from datetime import datetime

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

# 1. Read real birth dates from data/raw/players.csv
raw_dobs = {}
with open('data/raw/players.csv', 'r', encoding='utf-8') as f:
    reader = csv.DictReader(f)
    for row in reader:
        pid = row.get('player_id', '').strip()
        dob_raw = row.get('date_of_birth', '').strip()
        if pid and dob_raw:
            # Parse 'YYYY-MM-DD HH:MM:SS' or 'YYYY-MM-DD'
            dob = dob_raw.split()[0]
            try:
                # Validate date
                datetime.strptime(dob, '%Y-%m-%d')
                raw_dobs[pid] = dob
            except ValueError:
                pass

print(f"Loaded {len(raw_dobs)} authentic real-world dates of birth from players.csv")

# 2. Match and update Player table in data/fbm_core.db
cursor.execute("SELECT id, firstName, lastName, birthDate FROM Player")
db_players = cursor.fetchall()
print(f"Total players in DB to update: {len(db_players)}")

updated_count = 0
not_found_count = 0

for pid, fn, ln, current_dob in db_players:
    if pid in raw_dobs:
        real_dob = raw_dobs[pid]
        cursor.execute("UPDATE Player SET birthDate = ? WHERE id = ?", (real_dob, pid))
        updated_count += 1
    else:
        not_found_count += 1

conn.commit()
print(f"Successfully updated {updated_count} players with authentic dates of birth.")
print(f"Unmatched players: {not_found_count}")

# 3. Verify statistics after update
cursor.execute("SELECT birthDate, count(*) FROM Player GROUP BY birthDate ORDER BY count(*) DESC LIMIT 5")
print("Top 5 birthDate distribution after fix:")
for row in cursor.fetchall():
    print(f"  {row[0]}: {row[1]} players")

# 4. Check sample players
cursor.execute("""
    SELECT id, commonName, birthDate 
    FROM Player 
    WHERE commonName IN ('Viktor Gyökeres', 'Bukayo Saka', 'Declan Rice', 'Martin Ødegaard', 'James Milner')
""")
print("Verified sample players:")
for row in cursor.fetchall():
    print(f"  {row[1]} ({row[0]}): DOB = {row[2]}")

conn.close()
