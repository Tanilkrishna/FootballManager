import test from 'node:test';
import assert from 'node:assert';
import { SqliteWorldRepository } from '@fbm/db';
import { prepareTestDatabase } from '@fbm/db/testing';
import { FootballWorld } from '@fbm/engine';

prepareTestDatabase();

test('Apps/Web smoke test: successfully imports and interacts with @fbm/db and @fbm/engine', async () => {
  assert.ok(SqliteWorldRepository, 'SqliteWorldRepository should be defined');
  assert.ok(FootballWorld, 'FootballWorld should be defined');

  const repo = new SqliteWorldRepository();
  const comps = await repo.loadCompetitions();
  assert.strictEqual(comps.length, 7, 'Should load 7 competitions from DB');
  await repo.disconnect();
});
