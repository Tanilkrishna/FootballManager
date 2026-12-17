import sqlite3

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()
cursor.execute("SELECT id, name, competitionId FROM Club WHERE id = '336' OR name LIKE '%Sporting%'")
print('Sporting in Club table:', cursor.fetchall())

cursor.execute("SELECT id, name, competitionId FROM Club WHERE name LIKE '%Sporting CP%'")
print('Sporting CP:', cursor.fetchall())

# Check competitions in DB
cursor.execute("SELECT id, name FROM Competition")
print('Competitions:', cursor.fetchall())

conn.close()
