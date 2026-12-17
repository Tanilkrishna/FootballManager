import sqlite3

conn = sqlite3.connect('data/fbm_core.db')
c = conn.cursor()

# Check Arsenal players
c.execute("SELECT id FROM Club WHERE name LIKE '%Arsenal%' LIMIT 1")
ars_id = c.fetchone()[0]

c.execute("SELECT id, firstName, lastName, commonName, birthDate FROM Player WHERE clubId = ?", (ars_id,))
rows = c.fetchall()
print(f"Total Arsenal players: {len(rows)}")
unknown_count = sum(1 for r in rows if r[4] == 'UNKNOWN' or not r[4])
print(f"Arsenal players with unknown DOB: {unknown_count}")
u21_pl_cutoff = sum(1 for r in rows if r[4] and r[4] >= '2003-01-01')
seniors_pl = sum(1 for r in rows if r[4] and r[4] < '2003-01-01')
print(f"Born on or after 2003-01-01 (U21 2024/25 cutoff): {u21_pl_cutoff}")
print(f"Born before 2003-01-01 (Senior): {seniors_pl}")

for r in rows:
    if r[4] and '2002-12-01' <= r[4] <= '2003-02-01':
        print(f"Borderline player: {r[1]} {r[2]} ({r[3]}) - DOB: {r[4]}")

# Check the three unknown DOB records
print("\nVerifying the 3 unknown DOB records in DB:")
c.execute("SELECT id, firstName, lastName, commonName, birthDate, clubId, provenanceJson FROM Player WHERE birthDate = 'UNKNOWN'")
unknowns = c.fetchall()
for u in unknowns:
    print(f"ID: {u[0]} | Name: {u[1]} {u[2]} ({u[3]}) | ClubId: {u[5]} | DOB: {u[4]} | Prov: {u[6]}")
