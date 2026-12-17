import sqlite3
import json

conn = sqlite3.connect('data/fbm_core.db')
cursor = conn.cursor()

# Gyokeres query
cursor.execute("SELECT id, firstName, lastName, commonName, clubId, birthDate, nationality, wageWeeklyEur, marketValueEur, isSynthetic, provenanceJson FROM Player WHERE lastName LIKE '%Gyökeres%' OR lastName LIKE '%Gyokeres%' OR commonName LIKE '%Gyökeres%'")
gyokeres = cursor.fetchall()
print('Gyokeres in Player table:', gyokeres)

# Birth dates in Player table
cursor.execute("SELECT count(*) FROM Player WHERE birthDate IS NULL OR birthDate = ''")
print('Players with NULL or empty birthDate:', cursor.fetchone()[0])

cursor.execute("SELECT count(*) FROM Player WHERE birthDate IS NOT NULL AND birthDate != ''")
print('Players with non-empty birthDate:', cursor.fetchone()[0])

cursor.execute("SELECT birthDate, count(*) FROM Player GROUP BY birthDate ORDER BY count(*) DESC LIMIT 5")
print('Top 5 birthDate values in Player table:', cursor.fetchall())

# Arsenal club and squad
cursor.execute("SELECT id, name, competitionId FROM Club WHERE name LIKE '%Arsenal%'")
arsenal = cursor.fetchall()
print('Arsenal in Club table:', arsenal)

if arsenal:
    ars_id = arsenal[0][0]
    cursor.execute("SELECT count(*) FROM Player WHERE clubId = ?", (ars_id,))
    print(f'Total players in DB with clubId = {ars_id}:', cursor.fetchone()[0])

    cursor.execute("SELECT id, firstName, lastName, commonName, birthDate, overallRating, marketValueEur, wageWeeklyEur, isSynthetic FROM Player WHERE clubId = ? LIMIT 10", (ars_id,))
    rows = cursor.fetchall()
    print('Sample Arsenal players in DB:')
    for r in rows:
        print(' ', r)

conn.close()
