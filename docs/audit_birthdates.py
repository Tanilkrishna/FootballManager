import sqlite3
import csv
import json

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

# Get table info
cursor.execute("PRAGMA table_info(Player)")
columns = [col[1] for col in cursor.fetchall()]
print("Player table columns:", columns)

cursor.execute("SELECT COUNT(*) FROM Player")
total_players = cursor.fetchone()[0]
print(f"Total players in DB: {total_players}")

# Check players with 2000-01-01
cursor.execute("SELECT id, firstName, lastName, commonName, birthDate, clubId, provenanceJson FROM Player WHERE birthDate LIKE '2000-01-01%' OR birthDate IS NULL")
fallback_rows = cursor.fetchall()
print(f"Players with birthDate starting with 2000-01-01 or NULL: {len(fallback_rows)}")
for r in fallback_rows:
    print(r)

# Check all players against data/raw/players.csv
csv_dob_by_source_id = {}
csv_dob_by_name = {}
with open('data/raw/players.csv', 'r', encoding='utf-8') as f:
    reader = csv.DictReader(f)
    for row in reader:
        pid = row.get('player_id')
        name = row.get('name', '').strip()
        dob = row.get('date_of_birth', '').strip()
        if pid:
            csv_dob_by_source_id[pid] = dob
        if name:
            csv_dob_by_name[name.lower()] = dob

cursor.execute("SELECT id, firstName, lastName, commonName, birthDate, clubId, provenanceJson FROM Player")
all_db_players = cursor.fetchall()

missing_in_csv = []
for p in all_db_players:
    pid, first, last, common, dob, club, prov = p
    src_id = None
    if prov:
        try:
            p_data = json.loads(prov)
            src_id = p_data.get('sourceId')
        except:
            pass
    matched = False
    if src_id and str(src_id) in csv_dob_by_source_id:
        matched = True
    elif common and common.lower() in csv_dob_by_name:
        matched = True
    elif f"{first} {last}".strip().lower() in csv_dob_by_name:
        matched = True
    
    if not matched:
        missing_in_csv.append(p)

print(f"\nTotal players not found in players.csv: {len(missing_in_csv)}")
for p in missing_in_csv:
    print("Not in CSV:", p)

conn.close()
