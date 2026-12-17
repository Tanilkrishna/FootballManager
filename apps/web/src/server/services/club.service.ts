import { prisma } from '../db/client.ts';
import type { ClubQueryDto } from '../../lib/validation.ts';

export interface ClubSummary {
  id: string;
  name: string;
  shortName: string;
  competitionId: string;
  competitionName: string;
  country: string;
  reputation: number;
  primaryColor: string;
  secondaryColor: string;
  stadiumName: string | null;
  squadSize: number;
  squadValueEur: number;
  transferBudgetEur: number;
  weeklyWageBudgetEur: number;
  weeklyWageBillEur: number;
}

export interface ClubListResult {
  clubs: ClubSummary[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  availableCompetitions: Array<{ id: string; name: string; country: string }>;
  availableCountries: string[];
}

export interface ClubDetailResult {
  club: {
    id: string;
    name: string;
    shortName: string;
    competitionId: string;
    competitionName: string;
    country: string;
    reputation: number;
    primaryColor: string;
    secondaryColor: string;
    stadium: {
      name: string;
      capacity: number;
      city: string;
    } | null;
    finances: {
      balanceEur: number;
      transferBudgetEur: number;
      weeklyWageBudgetEur: number;
      weeklyWageBillEur: number;
    };
    facilities: {
      training: number;
      youth: number;
    };
    squadSize: number;
    squadValueEur: number;
  };
  squad: Array<{
    id: string;
    name: string;
    primaryPosition: string;
    overallRating: number;
    potentialRating: number;
    marketValueEur: number;
    wageWeeklyEur: number;
    nationality: string;
    birthDate: string;
    heightCm: number;
    weightKg: number;
    preferredFoot: string;
  }>;
}

export class ClubService {
  public static async listClubs(query: ClubQueryDto): Promise<ClubListResult> {
    const { search, competitionId, country, sortBy, sortOrder, page, limit } = query;

    // Load available competitions for filters
    const allCompetitions = await prisma.competition.findMany({
      select: { id: true, name: true, country: true },
      orderBy: { name: 'asc' },
    });

    // Build where clause
    const where: any = {};

    if (competitionId) {
      where.competitionId = competitionId;
    }

    if (country) {
      where.competition = { country };
    }

    if (search && search.trim().length > 0) {
      const term = search.trim();
      where.OR = [
        { name: { contains: term } },
        { shortName: { contains: term } },
      ];
    }

    // Fetch matching clubs with related competition, stadium, and squad player aggregates
    const rawClubs = await prisma.club.findMany({
      where,
      include: {
        competition: { select: { name: true, country: true } },
        stadium: { select: { name: true } },
        players: {
          select: {
            marketValueEur: true,
            wageWeeklyEur: true,
          },
        },
      },
    });

    // Map and aggregate
    const clubsSummaries: ClubSummary[] = rawClubs.map((club) => {
      const squadSize = club.players.length;
      let squadValueEur = 0;
      let weeklyWageBillEur = 0;

      for (const p of club.players) {
        squadValueEur += Number(p.marketValueEur || 0);
        weeklyWageBillEur += Number(p.wageWeeklyEur || 0);
      }

      return {
        id: club.id,
        name: club.name,
        shortName: club.shortName,
        competitionId: club.competitionId,
        competitionName: club.competition.name,
        country: club.competition.country,
        reputation: club.reputation,
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        stadiumName: club.stadium?.name ?? null,
        squadSize,
        squadValueEur,
        transferBudgetEur: Number(club.transferBudgetEur),
        weeklyWageBudgetEur: Number(club.weeklyWageBudgetEur),
        weeklyWageBillEur,
      };
    });

    // Sort in-memory (to support computed squadValueEur sorting accurately)
    clubsSummaries.sort((a, b) => {
      let valA: number | string = 0;
      let valB: number | string = 0;

      switch (sortBy) {
        case 'name':
          valA = a.name.toLowerCase();
          valB = b.name.toLowerCase();
          return sortOrder === 'asc'
            ? valA.localeCompare(valB as string)
            : (valB as string).localeCompare(valA);
        case 'squadValue':
          valA = a.squadValueEur;
          valB = b.squadValueEur;
          break;
        case 'budget':
          valA = a.transferBudgetEur;
          valB = b.transferBudgetEur;
          break;
        case 'reputation':
        default:
          valA = a.reputation;
          valB = b.reputation;
          break;
      }

      return sortOrder === 'asc' ? (valA as number) - (valB as number) : (valB as number) - (valA as number);
    });

    // Extract available distinct countries
    const countriesSet = new Set<string>();
    for (const c of allCompetitions) {
      if (c.country) countriesSet.add(c.country);
    }
    const availableCountries = Array.from(countriesSet).sort();

    // Paginate
    const total = clubsSummaries.length;
    const totalPages = Math.ceil(total / limit) || 1;
    const startIndex = (page - 1) * limit;
    const paginatedClubs = clubsSummaries.slice(startIndex, startIndex + limit);

    return {
      clubs: paginatedClubs,
      total,
      page,
      limit,
      totalPages,
      availableCompetitions: allCompetitions,
      availableCountries,
    };
  }

  public static async getClubDetails(clubId: string): Promise<ClubDetailResult | null> {
    const club = await prisma.club.findUnique({
      where: { id: clubId },
      include: {
        competition: true,
        stadium: true,
        players: {
          include: {
            positions: true,
          },
          orderBy: [
            { overallRating: 'desc' },
            { marketValueEur: 'desc' },
          ],
        },
      },
    });

    if (!club) return null;

    let squadValueEur = 0;
    let weeklyWageBillEur = 0;

    const squad = club.players.map((p) => {
      const primaryPos =
        p.positions.find((pos) => pos.isPrimary)?.position ||
        p.positions[0]?.position ||
        'CM';

      const val = Number(p.marketValueEur || 0);
      const wage = Number(p.wageWeeklyEur || 0);
      squadValueEur += val;
      weeklyWageBillEur += wage;

      return {
        id: p.id,
        name: p.commonName || `${p.firstName} ${p.lastName}`,
        primaryPosition: primaryPos,
        overallRating: p.overallRating,
        potentialRating: p.potentialRating,
        marketValueEur: val,
        wageWeeklyEur: wage,
        nationality: p.nationality,
        birthDate: p.birthDate,
        heightCm: p.heightCm,
        weightKg: p.weightKg,
        preferredFoot: p.preferredFoot,
      };
    });

    return {
      club: {
        id: club.id,
        name: club.name,
        shortName: club.shortName,
        competitionId: club.competitionId,
        competitionName: club.competition.name,
        country: club.competition.country,
        reputation: club.reputation,
        primaryColor: club.primaryColor,
        secondaryColor: club.secondaryColor,
        stadium: club.stadium
          ? {
              name: club.stadium.name,
              capacity: club.stadium.capacity,
              city: club.stadium.city,
            }
          : null,
        finances: {
          balanceEur: Number(club.balanceEur),
          transferBudgetEur: Number(club.transferBudgetEur),
          weeklyWageBudgetEur: Number(club.weeklyWageBudgetEur),
          weeklyWageBillEur,
        },
        facilities: {
          training: club.trainingFacilities,
          youth: club.youthFacilities,
        },
        squadSize: club.players.length,
        squadValueEur,
      },
      squad,
    };
  }
}
