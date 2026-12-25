import type { BadgeProgress } from '../game/playerBadges';
import type { TeamTrainingProgress } from '../game/teamTrainingProgress';
import type { MedicalCase } from '../game/medicalRoom';
import type { ClubBrand } from '../game/clubTheme';
import type { ClubKit, PlayerAppearance } from '../game/clubVisuals';
import type { OffensiveRole, PlayerSkills } from '../game/playerSkills';
import type { CampResult } from '../game/developmentCamps';

export type Nation = 'England' | 'Wales' | 'Scotland' | 'United States' | 'Canada' | 'Spain' | 'Andorra' | 'Portugal' | 'France' | 'Monaco' | 'Germany' | 'Italy' | 'Greece' | 'Türkiye' | 'Serbia' | 'Slovenia' | 'Lithuania' | 'Latvia' | 'Croatia' | 'Czechia' | 'Romania' | 'Belgium' | 'Brazil' | 'Australia' | 'New Zealand' | 'South Korea' | 'China' | 'Japan' | 'Argentina';

export type Position = 'PG' | 'SG' | 'SF' | 'PF' | 'C';

export type PlayerRole = 'Starter' | 'Rotation' | 'Depth' | 'Prospect';

export type PlayerArchetype =
  | 'Floor General'
  | 'Sharpshooter'
  | 'Slasher'
  | 'Lockdown Defender'
  | 'Rim Protector'
  | 'Stretch Big'
  | 'Glass Cleaner'
  | 'Two-Way Wing'
  | 'Playmaking Big'
  | 'Sixth Man'
  | 'Veteran Leader'
  | 'Raw Prospect';

export type InjurySeverity = 'Knock' | 'Minor' | 'Major';

export type PlayerInjury = {
  type: string;
  severity: InjurySeverity;
  gamesRemaining: number;
  medical?: MedicalCase;
};

export type PlayerContract = {
  annualWage: number;
  promisedMinutes?: number;
  yearsRemaining: number;
  status: 'Secure' | 'Expiring' | 'Renewal Needed' | 'Youth Deal';
};

export type Player = {
  id: string;
  name: string;
  age: number;
  position: Position;
  /** Saved experience in adjacent roles; primary position remains unchanged. */
  positionFamiliarity?: Partial<Record<Position, number>>;
  role: PlayerRole;
  archetype: PlayerArchetype;
  /** Personal playing preference, independent of the skill-generating archetype. */
  offensivePreference?: {version:1; role:OffensiveRole};
  overall: number;
  potential: number;
  /** Present only once versioned Expected Peak evidence has been gathered. */
  peakForecast?: import('../game/peakForecast').PeakForecastEvidence;
  careerAging?: import('../game/careerAging').CareerAging;
  skills?: Partial<PlayerSkills>;
  morale: number;
  form: number;
  fatigue?: number;
  injury?: PlayerInjury | null;
  developmentProgress?: number;
  weakHandTraining?: number;
  lastHandPractice?: { hand: 'left' | 'right'; before: number; after: number; fatigue: number };
  campSkillGains?: Partial<PlayerSkills>;
  teamTraining?: TeamTrainingProgress;
  badgeProgress?: BadgeProgress;
  lastDevelopmentCamp?: Pick<CampResult, 'season' | 'provider' | 'status' | 'changes'>;
  lastHandCamp?: { season: number; hand: 'left' | 'right'; before: number; after: number };
  // Registered with the borrower until the end of the current season.
  loan?: {
    parentId: string;
    parentName: string;
    borrowerId: string;
    borrowerName: string;
    season: number;
    parentMinutes?: number;
    parentRole?: PlayerRole;
  };
  contract?: PlayerContract;
  nextSeasonContract?: PlayerContract;
  plannedMinutes?: number;
  appearance?: PlayerAppearance;
};

export type Team = {
  id: string;
  name: string;
  nation: Nation;
  city: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  tertiaryColor?: string;
  kit?: ClubKit;
  brand?: ClubBrand;
  logoUrl?: string;
  miniLogoUrl?: string;
  identity: string;
  foundedYear: number;
  championships: number;
  historicPlayers: string[];
  legacyStory: string;
  playStyle: string;
  reputation: number;
  /** Set once a club's reputation has moved: the figure it began the career with. */
  openingReputation?: number;
  record: {
    wins: number;
    losses: number;
  };
  // Parent contracts only. The active registration is on the borrower's roster.
  loanedOut?: Player[];
  roster: Player[];
};

export type Fixture = {
  /** Explicit display purposes; omitted by existing regular and playoff producers. */
  calendarPurpose?: import('../game/calendarEventPurpose').FixtureCalendarPurposeV1;
  neutralVenue?: true;
  id: string;
  round: number;
  homeTeamId: string;
  awayTeamId: string;
};

export type Standing = {
  teamId: string;
  teamName: string;
  shortName: string;
  nation: Nation;
  primaryColor: string;
  played: number;
  wins: number;
  losses: number;
  pointsFor: number;
  pointsAgainst: number;
  pointDifference: number;
  winPercentage: number;
};

export type RotationEntry = {
  playerId: string;
  minutes: number;
  isStarter: boolean;
  benchOrder: number;
};

export type RotationPlan = RotationEntry[];

export type PlayerConditionChange = {
  playerId: string;
  playerName: string;
  minutes: number;
  fatigueChange: number;
  formChange: number;
  moraleChange: number;
  nextFatigue: number;
  nextForm: number;
  nextMorale: number;
  injury?: PlayerInjury | null;
  note: string;
};

export type PlayerDevelopmentChange = {
  playerId: string;
  playerName: string;
  minutes: number;
  progressGain: number;
  nextProgress: number;
  overallBefore: number;
  overallAfter: number;
  potential: number;
  note: string;
};
