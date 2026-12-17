export function formatCurrency(amount: number | bigint | undefined | null): string {
  if (amount === undefined || amount === null) return '€0';
  const val = typeof amount === 'bigint' ? Number(amount) : amount;
  
  if (Math.abs(val) >= 1_000_000_000) {
    return `€${(val / 1_000_000_000).toFixed(2)}B`;
  }
  if (Math.abs(val) >= 1_000_000) {
    return `€${(val / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `€${(val / 1_000).toFixed(0)}k`;
  }
  return `€${val.toLocaleString()}`;
}

export const formatCurrencyEur = formatCurrency;

export function formatNumber(val: number | bigint | undefined | null): string {
  if (val === undefined || val === null) return '0';
  return val.toLocaleString();
}

export function formatDate(dateString: string | Date | undefined | null): string {
  if (!dateString) return 'N/A';
  const d = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (isNaN(d.getTime())) return String(dateString);
  return d.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function formatDateTime(dateString: string | Date | undefined | null): string {
  if (!dateString) return 'N/A';
  const d = typeof dateString === 'string' ? new Date(dateString) : dateString;
  if (isNaN(d.getTime())) return String(dateString);
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function getConditionColor(condition: number): string {
  if (condition >= 90) return 'text-emerald-400';
  if (condition >= 75) return 'text-yellow-400';
  if (condition >= 60) return 'text-orange-400';
  return 'text-red-400';
}

export function getRatingColor(rating: number): string {
  if (rating >= 85) return 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30';
  if (rating >= 75) return 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30';
  if (rating >= 65) return 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30';
  return 'bg-slate-500/20 text-slate-300 border-slate-500/30';
}

const ENUM_OVERRIDES: Record<string, string> = {
  TIKI_TAKA: 'Possession (Tiki-Taka)',
  POSSESSION: 'Possession',
  GEGENPRESS: 'Gegenpress',
  DIRECT_COUNTER: 'Direct Counter-Attack',
  WING_PLAY: 'Wing Play',
  KEY_PLAYER: 'Key Player',
  FIRST_TEAM: 'First Team',
  ROTATION: 'Rotation',
  BACKUP: 'Backup',
  YOUTH_PROSPECT: 'Youth Prospect',
  EMPLOYED: 'Employed',
  UNEMPLOYED: 'Unemployed',
  RETIRED: 'Retired',
  IN_PROGRESS: 'In Progress',
  NOT_STARTED: 'Scheduled',
  FULL_TIME: 'Full Time',
  COMPLETED: 'Completed',
  POSTPONED: 'Postponed',
  ABANDONED: 'Abandoned',
  TRANSFER_OFFER: 'Transfer Offer',
  CONTRACT_NEGOTIATION: 'Contract Negotiation',
  JOB_OFFER: 'Job Offer',
  BOARD_EVALUATION: 'Board Evaluation',
  PLAYER_PROMISE: 'Player Promise',
  ACTION_REQUIRED: 'Action Required',
  CONTRACTS_BOARD: 'Contracts & Board',
  MATCH_PREP: 'Match Prep',
};

export function formatEnum(value: string | undefined | null): string {
  if (!value) return '—';
  const key = String(value).trim();
  if (!key) return '—';
  if (ENUM_OVERRIDES[key]) return ENUM_OVERRIDES[key];
  return key
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
