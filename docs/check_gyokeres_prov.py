import sqlite3
import json

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

cursor.execute("SELECT id, commonName, provenanceJson FROM Player WHERE commonName LIKE '%Gyökeres%'")
rows = cursor.fetchall()
for r in rows:
    print("Gyökeres in Player:", r[0], r[1], r[2])

cursor.execute("SELECT id, commonName, provenanceJson FROM Player WHERE clubId = '11' LIMIT 5")
for r in cursor.fetchall():
    print("Arsenal sample:", r[0], r[1], r[2])

conn.close()
