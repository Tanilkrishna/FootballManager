import sqlite3

con = sqlite3.connect('data/fbm_core.db')
cur = con.cursor()
clubs = cur.execute("SELECT id, name FROM Club LIMIT 10").fetchall()
print("First 10 clubs:", clubs)

arsenal = cur.execute("SELECT id, name FROM Club WHERE name LIKE '%Arsenal%'").fetchall()
print("Arsenal clubs:", arsenal)
