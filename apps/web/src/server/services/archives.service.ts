import { worldRepository } from '../db/client.ts';

export class ArchivesService {
  public static async query(
    saveId: string,
    params: {
      type?: string;
      season?: string;
      competitionId?: string;
      clubId?: string;
      recordType?: string;
      limit?: number;
      offset?: number;
    }
  ) {
    const type = params.type || 'fixtures';
    const limit = Math.max(1, Math.min(200, Number(params.limit ?? 50)));
    const offset = Math.max(0, Number(params.offset ?? 0));

    if (type === 'stats') {
      const stats = await worldRepository.getCareerStorageStats(saveId);
      return { saveId, type, stats };
    }

    if (type === 'players') {
      const items = await worldRepository.getArchivedPlayers(saveId, {
        recordType: params.recordType,
        clubId: params.clubId,
        limit,
        offset,
      });
      return { saveId, type, limit, offset, count: items.length, items };
    }

    if (type === 'transactions') {
      const items = await worldRepository.queryArchivedTransactions(saveId, {
        clubId: params.clubId,
        season: params.season,
        limit,
        offset,
      });
      return { saveId, type, limit, offset, count: items.length, items };
    }

    const items = await worldRepository.queryArchivedFixtures(saveId, {
      season: params.season,
      competitionId: params.competitionId,
      clubId: params.clubId,
      limit,
      offset,
    });
    return { saveId, type: 'fixtures', limit, offset, count: items.length, items };
  }
}
