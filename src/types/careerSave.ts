import type { CareerPortraits } from '../game/careerPortraits';
import type { CouncilDecision } from '../game/nablCouncil';
import type { GateReceipt, TicketSelection } from '../game/matchdayFinance';
import type { NABLDraftState } from '../game/nablDraft';
import type { DraftArchive, RookieRights } from '../game/nablDraftRoster';
import type { CollegeRecap, CollegeSeason } from '../game/collegeCompetition';
import type { CompetitionRulesId } from '../game/competitionRules';
import type { ContractOffer } from '../game/contractNegotiation';
import type { ArchivedTradeOffer, ClubTradeOffer, CompletedClubTrade } from '../game/clubTrades';
import type { ScoutReport, ShortlistEntry } from '../game/recruitment';
import type { FanConsultation, FanMove } from '../game/fanFeed';
import type { MediaCase } from '../game/gmMedia';
import type { GMCommunications } from '../game/gmCommunications';
import type { CampPlan, CampResult } from '../game/developmentCamps';
import type { FirstWeekChoice } from '../game/firstWeek';
import type { SeasonPlayerRow } from '../game/seasonPlayerStats';
import type { TrainingFocus } from '../components/TrainingScreen';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { TacticalSettings } from '../game/tactics';
import type { Player, PlayerConditionChange, PlayerDevelopmentChange, RotationPlan, Standing, Team } from './basketball';

export type CareerPhase = 'Preseason' | 'Regular Season' | 'Playoffs' | 'Offseason';

export type CareerSaveVersion = 1;

export type SeasonChampionRecord = {
  seasonNumber: number;
  championTeamId: string;
  championTeamName: string;
  championSeed?: number;
  runnerUpTeamId?: string;
  runnerUpTeamName?: string;
};

export type SeasonStandingArchive = {
  seasonNumber: number;
  standings: Standing[];
};

// Keep the historical scoreboard, not large replay, practice and box-score payloads.
export type ArchivedGame = Pick<SimulatedGameResult, 'fixtureId' | 'neutralVenue' | 'homeTeamId' | 'awayTeamId' | 'homeScore' | 'awayScore' | 'winnerTeamId'>;

export type ArchivedPlayerStint = Pick<SeasonPlayerRow, 'teamId' | 'playerId' | 'games' | 'minutes' | 'points' | 'rebounds' | 'assists'> & {
  clubName: string;
  shootingSample?: { games: number; made: number; attempts: number; threesMade: number; threes: number };
};

export type SeasonResultArchive = {
  managedClubId?: string; // Older seasons can be identified from their player lines or board records.
  competitionRulesId?: CompetitionRulesId;
  seasonNumber: number;
  regularSeasonResults: ArchivedGame[];
  playoffResults: ArchivedGame[];
  playInResults?: ArchivedGame[];
  managedClubPlayers?: { league: SeasonPlayerRow[]; playoffs: SeasonPlayerRow[]; playIn?: SeasonPlayerRow[] };
  publicFreeAgentPlayers?: { league: ArchivedPlayerStint[]; playoffs: ArchivedPlayerStint[]; playIn?: ArchivedPlayerStint[] };
  otherTradeStints?: { league: ArchivedPlayerStint[]; playoffs: ArchivedPlayerStint[]; playIn?: ArchivedPlayerStint[] };
};

export type ManagerCareerRecord = {
  seasonsCompleted: number;
  regularSeasonWins: number;
  regularSeasonLosses: number;
  playoffWins: number;
  playInWins?: number;
  playInLosses?: number;
  playoffLosses: number;
  championships: number;
  bestRegularSeasonFinish?: number;
};

export type FreeAgentEntry = {
  player: Player;
  draftClearanceSeason?: number;
  intakeSeason?: number;
  rivalDepartureSeason?: number;
  departure?: { club: string; clubId?: string; kind: 'Released' | 'Expired'; annualWage: number };
};

export type RivalSigning = {
  source?: 'draft' | 'market';
  teamId: string;
  player: Player;
  startsIn: number;
  endsAfter: number;
};

export type MarketDecision = {
  playerId: string;
  playerName: string;
  teamName: string;
  season: number;
  annualWage: number;
  minutes: number;
  reason: 'Preferred rotation' | 'Preferred club' | 'No counter-offer';
};

export type CareerHistory = {
  /** Unactivated until official dates and registration proofs are available. */
  argentineRegistration?: Record<number, import('../game/argentineRegistration').ArgentineRegistrationSeason>;
  managerProfile?: import('../game/managerProfile').ManagerProfile;
  difficulty?: import('../game/careerDifficulty').CareerDifficulty;
  worldSocial?: import('../game/worldSocial').WorldSocialState;
  transferMarket?: import('../game/transferRegistry').TransferBook;
  boardEmployment?: import('../game/boardEmployment').BoardEmployment;
  boardDirectors?: Record<string, import('../game/boardDirectors').DirectorOffice>;
  boardReviews?: (Pick<import('../game/boardEmployment').BoardEmployment, 'clubId' | 'season' | 'review' | 'wins' | 'targetWins' | 'ledger'> & { clubName: string })[];
  formerClubStaff?: Record<string, import('../game/staffDepartment').StaffDepartment>;
  formerManagedClubs?: Record<string, Omit<Team, 'roster'>>;
  iberianPyramid?: import('../game/iberianPyramid').IberianPyramidState;
  iberianLastMovement?: import('../components/IberianPyramidPanel').IberianSeasonMovement;
  britishAcademy?: import('../game/britishAcademy').BritishAcademyState;
  teamTraining?: import('../game/teamTrainingPlan').TeamTrainingPlan;
  teamTrainingLog?: import('../game/teamTrainingPlan').TrainingLogEntry[];
  workloadPlans?: { season: number; limits: Record<string, import('../game/fixtureWorkload').FixtureWorkload>; recovery: string[] };
  rivalWorkload?: import('../game/rivalWorkload').RivalWorkloads;
  competitionRulesId?: CompetitionRulesId;
  collegeBasketball?: CollegeSeason;
  nablDraft?: NABLDraftState;
  nablCouncil?: CouncilDecision[];
  nablGovernors?: Record<string, import('../game/nablGovernor').GovernorOffice>;
  nablDraftArchive?: DraftArchive[];
  nablRookieRights?: RookieRights[];
  lastCollegeBasketball?: CollegeRecap;
  firstWeek?: FirstWeekChoice;
  rivalSignings?: RivalSigning[];
  offseasonCamp?: CampPlan;
  developmentFund?: { season: number; balance: number };
  campResults?: CampResult[];
  gmCommunications?: GMCommunications;
  /** Optional, independently versioned Argentine cup; legacy careers do not opt in automatically. */
  argentineCupVersion?: 1;
  argentineCups?: import('../game/argentineCup').ArgentineCupSeason[];
  titleCelebrations?: import('../game/titleCelebration').TitleCelebration[];
  renewalTalk?: import('../game/renewalTalks').RenewalTalk;
  mediaCase?: MediaCase;
  fanConsultation?: FanConsultation;
  fixtureUniforms?: import('../game/fixtureUniforms').FixtureUniforms;
  matchdayTicket?: TicketSelection;
  arenas?: Record<string, import('../game/arenaOperations').Arena>;
  /** Explicit future opt-in only; no inferred lease or revenue rights for existing careers. */
  venueCommercials?: Record<string, import('../game/venueCommercial').VenueCommercialState>;
  rivalVenueDevelopment?: import('../game/rivalVenueDevelopment').RivalVenueLedger;
  matchdayReceipts?: GateReceipt[];
  ownerFinance?: import('../game/ownerFinance').OwnerFinanceLetter[];
  matchdayWageAward?: { clubId: string; amount: number };
  fanMoves?: FanMove[];
  recruitmentShortlist?: ShortlistEntry[];
  recruitmentReports?: ScoutReport[];
  regionalScouting?: import('../game/regionalScouting').RegionalScoutMission[];
  contractOffer?: ContractOffer;
  clubTradeOffer?: ClubTradeOffer;
  pastTradeOffers?: ArchivedTradeOffer[]; // Replaced offers, read-only, newest last.
  completedClubTrades?: CompletedClubTrade[];
  medicalFund?: { season: number; balance: number };
  rivalRosters?: Record<string, Player[]>;
  rivalRollover?: {
    season: number; retired: number; renewed: number; signings: number; released: number;
    marketSignings?: number; coverSignings?: number; developed?: number; rebuilding?: number; contending?: number;
  };
  portraitCohort?: CareerPortraits;
  prospectIntakeSeason?: number;
  talentSeed?: number;
  peakForecastVersion?: 1;
  /** First season in which the pro aging curve was actually applied. */
  agingCurveStartSeason?: number;
  postseasonConditionVersion?: 1;
  retiredPlayers?: { playerId: string; name: string; age: number; season: number; staffRole?: string }[];
  marketDecisions?: MarketDecision[];
  freeAgentMarket?: FreeAgentEntry[];
  replacementWageLimit?: number;
  clubBudgetVersion?: 1;
  /** Each club's distance from its opening reputation. Clubs that have not moved are left out. */
  clubReputation?: Record<string, number>;
  /** What last season did to the managed club's reputation. */
  lastReputation?: import('../game/clubReputation').SeasonReputation;
  leagueBudgetGrowth?: Partial<Record<CompetitionRulesId, number>>;
  clubBudgetAward?: { clubId: string; rules: CompetitionRulesId };
  champions: SeasonChampionRecord[];
  standingsArchive: SeasonStandingArchive[];
  resultArchive: SeasonResultArchive[];
  replayArchive?: import('../game/replayArchive').ArchivedRecording[];
  managerRecord: ManagerCareerRecord;
};

export type CareerSave = {
  version: CareerSaveVersion;
  saveName: string;
  createdAt: string;
  updatedAt: string;
  currentSeason: number;
  currentPhase: CareerPhase;
  selectedTeamId: string;
  leagueTeams: Team[];
  selectedTeamState: Team;
  rotationPlan: RotationPlan;
  tactics: TacticalSettings;
  trainingFocus: TrainingFocus;
  regularSeasonResults: SimulatedGameResult[];
  playoffResults: SimulatedGameResult[];
  latestConditionReport: PlayerConditionChange[];
  latestDevelopmentReport: PlayerDevelopmentChange[];
  rngSeed: number;
  rngCalls: number;
  history: CareerHistory;
};

export function createEmptyCareerHistory(): CareerHistory {
  return {
    champions: [],
    standingsArchive: [],
    resultArchive: [],
    managerRecord: {
      seasonsCompleted: 0,
      regularSeasonWins: 0,
      regularSeasonLosses: 0,
      playoffWins: 0,
      playoffLosses: 0,
      championships: 0,
    },
  };
}
