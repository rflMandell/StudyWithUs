export type LeagueDivision = 'BRONZE' | 'SILVER' | 'GOLD' | 'DIAMOND' | 'MASTER';

export type LeagueOutcome = 'PROMOTED' | 'STAYED' | 'RELEGATED';

export type LeagueZone = 'PROMOTION' | 'SAFE' | 'RELEGATION';

export interface LeagueDivisionInfo {
  division: LeagueDivision;
  tier: number;
  displayName: string;
  maxPoolSize: number;
  promoteTopN: number;
  relegateBottomN: number;
}

export interface LeagueLeaderboardEntry {
  rank: number;
  userId: string;
  username: string;
  name: string;
  avatarUrl?: string | null;
  weeklyScore: number;
  zone: LeagueZone;
}

export interface LeagueView {
  seasonId: string;
  weekKey: string;
  poolId: string;
  poolNumber: number;
  currentDivision: LeagueDivision;
  highestDivision: LeagueDivision;
  myRank: number;
  myWeeklyScore: number;
  myZone: LeagueZone;
  poolSize: number;
  promoteCount: number;
  relegateCount: number;
  leaderboard: LeagueLeaderboardEntry[];
}

export interface LeagueHistoryEntry {
  id: string;
  seasonId: string;
  weekKey: string;
  poolId: string;
  division: LeagueDivision;
  nextDivision: LeagueDivision;
  finalRank: number;
  weeklyScore: number;
  outcome: LeagueOutcome;
  recordedAt: string;
}
