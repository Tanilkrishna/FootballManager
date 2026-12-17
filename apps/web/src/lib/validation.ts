import { z } from 'zod';
import { REAL_NATIONALITIES, TACTICAL_PHILOSOPHIES } from './constants.ts';

const allowedNationalities = REAL_NATIONALITIES as unknown as [string, ...string[]];
const allowedPhilosophies = TACTICAL_PHILOSOPHIES.map(p => p.id) as [string, ...string[]];

export const createCareerSchema = z.object({
  managerName: z
    .string()
    .trim()
    .min(2, 'Manager name must be at least 2 characters long')
    .max(50, 'Manager name cannot exceed 50 characters')
    .regex(/^[a-zA-Z\s.'-]+$/, 'Manager name contains invalid characters'),
  nationality: z.enum(allowedNationalities, {
    errorMap: () => ({ message: 'Please select a valid nationality from the list' }),
  }),
  tacticalPhilosophy: z.enum(allowedPhilosophies, {
    errorMap: () => ({ message: 'Please select a valid tactical philosophy' }),
  }),
  clubId: z.string().min(1, 'Please select a club to manage'),
  difficulty: z.enum(['BEGINNER', 'STANDARD', 'PROFESSIONAL', 'EXPERT']).optional(),
});

export type CreateCareerDto = z.infer<typeof createCareerSchema>;

export const clubQuerySchema = z.object({
  search: z.string().optional(),
  competitionId: z.string().optional(),
  country: z.string().optional(),
  sortBy: z.enum(['reputation', 'name', 'squadValue', 'budget']).default('reputation'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(12),
});

export type ClubQueryDto = z.infer<typeof clubQuerySchema>;

export const formationEnum = z.enum([
  '4-3-3',
  '4-2-3-1',
  '4-4-2',
  '3-5-2',
  '3-4-3',
  '5-3-2',
]);

export const updateTacticsSchema = z.object({
  formation: formationEnum,
  mentality: z.enum(['VERY_DEFENSIVE', 'DEFENSIVE', 'BALANCED', 'ATTACKING', 'VERY_ATTACKING']).optional(),
  tempo: z.enum(['SLOW', 'NORMAL', 'FAST']).optional(),
  pressingIntensity: z.enum(['LOW', 'BALANCED', 'HIGH']).optional(),
  defensiveLine: z.enum(['DEEP', 'BALANCED', 'HIGH']).optional(),
  width: z.enum(['NARROW', 'BALANCED', 'WIDE']).optional(),
  passingStyle: z.enum(['SHORT', 'MIXED', 'DIRECT']).optional(),
  counterAttack: z.boolean().optional(),
  defensiveTransition: z.enum(['REGROUP', 'COUNTER_PRESS']).optional(),
  buildUp: z.enum(['PATIENT', 'MIXED', 'FAST_TRANSITION']).optional(),
  expectedVersion: z.number().int().optional(),
});

export type UpdateTacticsDto = z.infer<typeof updateTacticsSchema>;

export const updateLineupSchema = z.object({
  formation: formationEnum,
  starters: z.array(z.string()).length(11, 'Starting XI must contain exactly 11 players'),
  substitutes: z.array(z.string()).max(15, 'Substitutes cannot exceed maximum bench capacity'),
  captainId: z.string().optional(),
  viceCaptainId: z.string().optional(),
  setPieces: z
    .object({
      penaltyTakerId: z.string().optional(),
      freeKickTakerId: z.string().optional(),
      cornerTakerId: z.string().optional(),
    })
    .optional(),
  roles: z.record(z.string()).optional(),
  tactics: updateTacticsSchema.partial().optional(),
  expectedVersion: z.number().int().optional(),
});

export type UpdateLineupDto = z.infer<typeof updateLineupSchema>;
