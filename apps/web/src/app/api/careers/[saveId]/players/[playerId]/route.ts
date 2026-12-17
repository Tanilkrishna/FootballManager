import { NextResponse } from 'next/server';
import { SquadService } from '../../../../../../server/services/squad.service.ts';
import { ScoutingService } from '../../../../../../server/services/scouting.service.ts';
import { CareerService } from '../../../../../../server/services/career.service.ts';

export async function GET(
  _request: Request,
  { params }: { params: { saveId: string; playerId: string } }
) {
  try {
    const { world, metadata } = await CareerService.loadCareerWorld(params.saveId);
    const player = world.players.find(p => p.id === params.playerId);
    if (!player || player.isArchived) {
      const archived = await CareerService.getArchivedPlayer(params.saveId, params.playerId);
      if (archived) {
        return NextResponse.json({
          archived: true,
          recordType: archived.recordType,
          player: JSON.parse(archived.payloadJson),
        });
      }
      if (!player) {
        return NextResponse.json({ error: `Player "${params.playerId}" not found` }, { status: 404 });
      }
    }

    // If own squad player, return full profile via SquadService
    if (player.clubId === metadata.clubId) {
      const data = await SquadService.getPlayerProfile(params.saveId, params.playerId);
      return NextResponse.json(data);
    }

    // External player: strictly enforce Server-Authoritative Fog of War
    const masked = await ScoutingService.getPlayerProfile(params.saveId, params.playerId);
    return NextResponse.json(masked);
  } catch (error: any) {
    const status = error.message?.includes('not found') ? 404 : 500;
    return NextResponse.json(
      { error: error.message || 'Failed to retrieve player profile' },
      { status }
    );
  }
}
