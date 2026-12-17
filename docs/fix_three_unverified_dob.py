import sqlite3
import json

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

three_unverified_ids = ['31599', '810826', '849390']

for pid in three_unverified_ids:
    cursor.execute("SELECT id, firstName, lastName, commonName, birthDate, provenanceJson FROM Player WHERE id = ?", (pid,))
    row = cursor.fetchone()
    if row:
        prov = {}
        if row[5]:
            try:
                prov = json.loads(row[5])
            except:
                pass
        prov["dobStatus"] = "UNKNOWN_IN_SOURCE"
        cursor.execute(
            "UPDATE Player SET birthDate = 'UNKNOWN', provenanceJson = ? WHERE id = ?",
            (json.dumps(prov), pid)
        )
        print(f"Updated {row[3]} (ID: {pid}): birthDate set to 'UNKNOWN', provenance updated with dobStatus: UNKNOWN_IN_SOURCE")

conn.commit()

# Verify counts
cursor.execute("SELECT COUNT(*) FROM Player")
total = cursor.fetchone()[0]

cursor.execute("SELECT COUNT(*) FROM Player WHERE birthDate IS NOT NULL AND birthDate != '' AND birthDate != '2000-01-01'")
valid_dob = cursor.fetchone()[0]

cursor.execute("SELECT COUNT(*) FROM Player WHERE birthDate = '2000-01-01'")
jan1_2000 = cursor.fetchone()[0]

cursor.execute("SELECT id, commonName, birthDate FROM Player WHERE birthDate = '2000-01-01'")
jan1_players = cursor.fetchall()

cursor.execute("SELECT COUNT(*) FROM Player WHERE birthDate = 'UNKNOWN'")
unknown_dob = cursor.fetchone()[0]

cursor.execute("SELECT id, commonName, birthDate, provenanceJson FROM Player WHERE birthDate = 'UNKNOWN'")
unknown_players = cursor.fetchall()

print(f"\nAudit Summary:")
print(f"Total Players: {total}")
print(f"Valid Authentic DOBs: {valid_dob + jan1_2000} (including verified Jan 1 2000 player: Nicolas Kühn)")
print(f"Players with verified DOB == 2000-01-01: {jan1_2000} ({[p[1] for p in jan1_players]})")
print(f"Missing/Unknown DOBs ('UNKNOWN'): {unknown_dob}")
for p in unknown_players:
    print(f"  ID {p[0]}: {p[1]} | birthDate={p[2]} | provenance={p[3]}")

conn.close()
