import sqlite3
import json

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

cursor.execute("SELECT provenanceJson, count(*) FROM Player GROUP BY provenanceJson ORDER BY count(*) DESC LIMIT 20")
rows = cursor.fetchall()
print('Provenance breakdown in Player table:')
for r in rows:
    print(' ', r[1], 'players:', r[0])

# Check where players came from in apps/pipeline or data ingestion
conn.close()
