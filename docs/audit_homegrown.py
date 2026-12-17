import sqlite3

conn = sqlite3.connect('data/fbm_core.db')
c = conn.cursor()
c.execute("SELECT id FROM Club WHERE name LIKE '%Arsenal%' LIMIT 1")
club_id = c.fetchone()[0]

c.execute("""
    SELECT id, firstName, lastName, commonName, birthDate, nationality, provenanceJson 
    FROM Player 
    WHERE clubId = ?
""", (club_id,))
players = c.fetchall()

seniors = [p for p in players if p[4] < '2003-01-01']
u21s = [p for p in players if p[4] >= '2003-01-01']

print(f"Total Arsenal players: {len(players)}")
print(f"Senior players (born < 2003-01-01): {len(seniors)}")
print(f"U21 exempt players (born >= 2003-01-01): {len(u21s)}")

uk_nationalities = {'england', 'united kingdom', 'wales', 'scotland', 'northern ireland'}

hg_seniors = []
non_hg_seniors = []

for p in seniors:
    nat = (p[5] or '').strip().lower()
    if nat in uk_nationalities:
        hg_seniors.append(p)
    else:
        non_hg_seniors.append(p)

print(f"\nSenior Home-Grown Players: {len(hg_seniors)}")
for p in hg_seniors:
    print(f"  HG: {p[1]} {p[2]} ({p[5]}, born {p[4]})")

print(f"\nSenior Non-Home-Grown Players: {len(non_hg_seniors)}")
for p in non_hg_seniors:
    print(f"  Non-HG: {p[1]} {p[2]} ({p[5]}, born {p[4]})")

print(f"\nRule Verification:")
print(f"  Max squad size: 25 (Arsenal has {len(seniors)}) -> {'PASS' if len(seniors) <= 25 else 'FAIL'}")
print(f"  Max non-homegrown: 17 (Arsenal has {len(non_hg_seniors)}) -> {'PASS' if len(non_hg_seniors) <= 17 else 'FAIL'}")
print(f"  Available non-HG headroom: {17 - len(non_hg_seniors)} slot(s)")
