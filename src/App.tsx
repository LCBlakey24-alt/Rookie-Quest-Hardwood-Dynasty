import { defaultNewProfile, allocateManagerPoint, creditManagerFixture, readManagerProfile, type ManagerProfile, type ManagerSkill } from './game/managerProfile';
import { completeMatchdayRotation } from './game/matchdayList';
import { pageWindow, useRosterPageCapacity } from './singleScreen';
import { ViewportPages } from './components/ViewportPages';
import { CalendarAdvance } from './components/CalendarAdvance';
import { calendarPrepDate, planCalendarAdvance, type CalendarDecision } from './game/calendarAdvance';
import { CareerGuide } from './components/CareerGuide';
import { guidePreference, setGuidePreference } from './game/careerGuide';
import { clubConfidence } from './game/clubConfidence';
import { WorldPlayerProvider } from './components/WorldPlayerDirectory';
import { rematchAdvice } from './game/rematchAdvice';
import type { RecruitmentControls } from './components/RecruitmentCompare';
import { applyRivalryChemistry, rivalryPostgame, resolveRivalry, settleWorldSocial } from './game/worldSocial';
import type { Nation } from './types/basketball';
import { TransferMarket } from './components/TransferMarket';
import { TransferDecisions } from './components/TransferDecisions';
import { transferDeadline } from './game/transferWindow';
import { advanceTransfers, applyTransfer, transferBook, transferEmails } from './game/transferMarket';
import { squadForRound } from './game/transferBook';
import { returningTeam } from './game/loanReturns';
import { DressingRoom } from './components/DressingRoom';
import { discussOffensiveStyle, holdTalk, roomState, settleRoom, type TalkAction } from './game/dressingRoom';
import { applyRenewal, type RenewalAction } from './game/renewalTalks';
import { Globe2, ArrowLeftRight, MessagesSquare, Armchair, FastForward, Play, Timer } from 'lucide-react';
import { GMOffice } from './components/GMOffice';
import { seriesHistory } from './game/clubStory';
import { takeQuestion } from './game/postgamePress';
import { ClubRecordBook } from './components/ClubRecordBook';
import { CurrencyContext } from './components/useCurrency';
import { currencyFor } from './game/currency';
import { FixturePairing } from './components/FixturePairing';
import { ClubForm } from './components/ClubForm';
import { matchPresentation, withMatchPortraits } from './game/matchPresentation';
import { venueArt } from './components/venueArt';
import { clubTitles } from './game/clubTitles';
import { fixtureKits, type KitPair } from './game/fixtureUniforms';
import { venueAt } from './game/arenaDevelopment';
import { ArenaInterior } from './components/ArenaInterior';
import { ArenaOperationsPanel } from './components/ArenaOperationsPanel';
import { heldSpots, offersFor, requestLine, settleSponsorNegotiations, sponsorNegotiations, type Market as SponsorMarket } from './game/sponsorDeals';
import { PartnerDealsContext, type PartnerDeals } from './components/partnerDeals';
import { isThemeNight, themeNights } from './game/themeNights';
import { openingArena, closeArenaNight, arenaCapacity, bookedTheme, events as arenaEvents } from './game/arenaOperations';
import type { ReactNode } from 'react';
import { FixtureBriefing } from './components/FixtureBriefing';
import { ClubWordmark } from './components/ClubWordmark';
import { LeagueMark } from './components/LeagueIdentity';
import { NablCouncilPanel } from './components/NablCouncilPanel';
import { GovernorBriefingPanel } from './components/GovernorBriefingPanel';
import { bookGovernorMeeting, governorEvidence, governorFor, governorOffice, governorSlots, resolveGovernorMeeting, withGovernorOffice,
  type GovernorAction, type GovernorSlot, type GovernorStance, type GovernorPriority } from './game/nablGovernor';
import { nablLotteryWeights, resolveNablCouncil, type CouncilAdvice } from './game/nablCouncil';
import { LeagueGovernancePanel } from './components/LeagueGovernancePanel';
import { MatchdayFinancePanel } from './components/MatchdayFinancePanel';
import { confirmTicketPrice, nextHomeGate, readGateLedger, recentGateForm, runGate, settleGate, standardTicketPrice, ticketPriceFor, type GateReceipt, type TicketPrice } from './game/matchdayFinance';
import { openingClubBudget } from './game/clubBudgets';
import { getSigningWageLimit } from './game/freeAgents';
import { NablDraftScreen } from './components/NablDraftScreen';
import { advanceDraft, draftComplete, startDraft } from './game/nablDraft';
import { availableRookieRights, claimRookie, NABL_ROSTER_LIMIT, rosterWithRookies } from './game/nablDraftRoster';
import { CollegeScreen } from './components/CollegeScreen';
import { collegeTeams } from './data/collegeTeams';
import { activeCollegeYear, recapCollegeSeason, collegeOverview, collegeScheduleFor, collegeSeasonFor, reportCollegeProspect, reportDraftProspect, simulateCollegeFixture, toggleCollegeWatch } from './game/collegeCompetition';
import { MAX_POSTSEASON_PASSES, hasPlayIn, isIB2Rules, isBSBLRules, isEuropeRules, isPlayInGame, quarterLength, regulationPeriods, usesIdentifiedFixtures, calendarModeFor } from './game/competitionRules';
import { ContractOffers } from './components/ContractOffers';
import { confirmContractOffer, contractNegotiationOpen, makeContractOffer } from './game/contractNegotiation';
import { TeamTrainingCalendar } from './components/TeamTrainingCalendar';
import { IberianPyramidPanel } from './components/IberianPyramidPanel';
import { BritishAcademy } from './components/BritishAcademy';
import { requestYouthReview,type YouthReviewTopic } from './game/youthContactPolicy';
import { reviewAcademyGuardian } from './game/academyGuardians';
import { academyFor, academyNamesFor, academyPathway, promoteAcademyProspect, scoutAcademyProspect } from './game/britishAcademy';
import { iberianMembership } from './game/iberianPyramid';
import { iberianPromotion } from './game/iberianPromotion';
import { trainingTarget, type PlayerTrainingAssignment } from './game/individualTrainingTargets';
import { teamTrainingCoachChoices, teamTrainingIntensities, teamTrainingSessions } from './game/teamTrainingEffects';
import { applyTrainingMonth, buildTeamTrainingMonth, emptyTeamTrainingPlan, lockedTrainingPreset, offseasonTrainingBlock,
  individualTrainingForDay, setIndividualDay, setTrainingDay, TRAINING_PERIODS, trainingForDay, type TrainingBlock, type TrainingPeriod, type TrainingPresetId } from './game/teamTrainingPlan';
import { prepareDatedMatch, runDatedPrepStep, runTrainingDays, trainingPrepDays } from './game/teamTrainingTimeline';
import { gameDateMonth } from './game/monthCalendar';
import { WorkloadPlanner } from './components/WorkloadPlanner';
import { normaliseWorkload, type FixtureWorkload } from './game/fixtureWorkload';
import { TradeCentre } from './components/TradeCentre';
import { confirmClubTrade, requestTradeMedical, requestTradeScout, submitClubTrade, tradeWindowOpen, withdrawClubTrade, type TradeTerms } from './game/clubTrades';
import { tradeConversation, type TradeActionKind } from './game/tradeConversation';
import { recruitmentScouts, requestRecruitmentReport, toggleRecruitmentShortlist } from './game/recruitment';
import type { ScoutBrief } from './game/regionalScoutBrief';
import { launchRegionalScout, missionsFor, settleRegionalScouts, type ScoutingWeeks } from './game/regionalScouting';
import { transferWorld } from './game/transferWorld';
import { MedicalRoom } from './components/MedicalRoom';
import { medicalAction, medicalProviders } from './game/medicalRoom';
import { FanConsultationPanel } from './components/GMFanFeed';
import { ticketOptions, recordFanMove, saveFanConsultation } from './game/fanFeed';
import { openCampMediaCase, resolveMediaCase, verifyMediaCase } from './game/gmMedia';
import { GMPhone } from './components/GMPhone';
import { recurringContacts, replyToRecurring } from './game/recurringConversations';
import { gmMessages, recordAppointmentWelcome, startGMContact, readGMMessage, replyToGMMessage } from './game/gmCommunications';
import { applyPresentation, readPresentation } from './game/presentationPreferences';
import { applySound, setMusicScene } from './audio/sound';
import { setActiveKeys } from './game/keyBindings';
import { careerAchievements } from './game/achievements';
import { awardAchievements } from './game/achievementStore';
import { GMDashboardSettings } from './components/GMDashboardSettings';
import { StatsTable } from './components/StatsTable';
import { matchDayScrollTop, readSidebarCollapsed, writeSidebarCollapsed, readSidebarGroups, writeSidebarGroups, toggleSidebarGroup } from './sidebarToggle';
import { ManagedKits } from './components/ClubBrandEditor';
import { normalizeClubKit } from './game/clubVisuals';
import { ClubCalendar } from './components/ClubCalendar';
import type { DatedCalendarEvent } from './components/FullMonthCalendar';
import { fixtureCalendarPurposes } from './game/calendarEventPurpose';
import { argentineCalendarRows } from './game/argentineCupCalendar';
import { buildClubCalendar } from './game/clubCalendar';
import { clubFixtureTurnarounds, fixtureDate, restBetweenFixtures, scheduledRoundDay } from './game/fixtureCalendar';
import { prepareRival, recordRivalWorkload, rivalInjuryForStaff } from './game/rivalWorkload';
import { clubThemeProperties, normalizeClubBrand } from './game/clubTheme';
import { getSeasonObjective } from './game/clubOffer';
import { ClubOfferScreen } from './components/ClubOfferScreen';
import { coachPlayProfile } from './game/playbook';
import { FirstWeekPanel, FirstWeekReview } from './components/FirstWeekPanel';
import { lineupForOpeningChoice, openingFixture, suggestedProspectMove, type FirstWeekChoice } from './game/firstWeek';
import { MatchScoreboard } from './components/MatchScoreboard';
import { intervalSettlement, type IntervalTone } from './game/intervalTalks';
import { LiveCoachingScreen } from './components/LiveCoachingScreen';
import { compactRecording } from './game/replayArchive';
import { controlLiveTimeout, type TimeoutControl, finishLiveCoaching, livePeriodLabel, liveTime, setIntervalTalk, setLiveFive, setLiveWorkload, startLiveCoaching, tickLiveCoaching } from './game/liveCoaching';
import { requestMatchReview, resolveReportLead } from './game/postgameStaff';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { Activity, Banknote, BarChart3, CalendarDays, Check, ChevronDown, ClipboardList, Dumbbell, FileText, House, Inbox, Medal, Menu, ScrollText, Shield, Trophy, TrendingUp, UserPlus, Users } from 'lucide-react';
import { CareerHistoryPanel } from './components/CareerHistoryPanel';
import { StaffControlPanel } from './components/StaffControlPanel';
import { openingDepartment, departmentMembers, dutyLead, staffDealsEnding } from './game/staffDepartment';
import { StaffScreen } from './components/StaffScreen';
import { SponsorLockup } from './components/SponsorLockup';
import { BoardFinanceScreen } from './components/BoardFinanceScreen';
import { BoardDirectorsPanel } from './components/BoardDirectorsPanel';
import { boardRelationshipEffect, bookDirectorMeeting, directorFor, directorMeetingEvidence, directorOffice, directorSlots,
  meetingTrainingRoutine, resolveDirectorMeeting, type DirectorRole, type MeetingAction, type MeetingAgenda } from './game/boardDirectors';
import { ContractsScreen } from './components/ContractsScreen';
import { DevelopmentScreen } from './components/DevelopmentScreen';
import { FreeAgentsScreen } from './components/FreeAgentsScreen';
import { InboxScreen } from './components/InboxScreen';
import { ManagerSetupScreen } from './components/ManagerProfilePanel';
import { ControllerHints, ControllerPromptBar } from './components/ControllerHints';
import { ReportIssueButton } from './components/ReportIssue';
import { fittedWith } from './game/arenaFittings';
import { LandingScreen, type TitlePage } from './components/LandingScreen';
import { addNamedCareer, checkpointCareer, namedSaveError, openNamedCareer, readSelectedCareer, useLegacyCareer, type CareerSelection } from './game/namedSaves';
import { LeagueScreen } from './components/LeagueScreen';
import { ArgentineCupWorkbench } from './components/ArgentineCupWorkbench';
import { argentineCupRegularWindow, argentineCupSchedule, freezeArgentineCup, isArgentineCupFixture, pendingArgentineCupFixtures,
  readArgentineCupArchive, saveArgentineCup, settleArgentineCupGame, type ArgentineCupFixture } from './game/argentineCup';
import { ReplayLibrary } from './components/ReplayLibrary';
import { MatchResultScreen } from './components/MatchResultScreen';
import { AnalyticsScreen } from './components/AnalyticsScreen';
import { LeagueLeadersPanel } from './components/LeagueLeadersPanel';
import { openingManagedPreferences, type StyleApproach } from './game/playerRoleFit';
import type { OffensiveRole } from './game/playerSkills';
import { PlayoffsScreen } from './components/PlayoffsScreen';
import { RosterScreen } from './components/RosterScreen';
import { ScheduleScreen } from './components/ScheduleScreen';
import { SeasonSummaryScreen } from './components/SeasonSummaryScreen';
import { TacticsScreen } from './components/TacticsScreen';
import { TeamSelectScreen } from './components/TeamSelectScreen';
import { TeamLogo } from './components/TeamLogo';
import { ClubMark } from './components/ClubMark';
import { HalfTimeScreen } from './components/HalfTimeScreen';
import { TrainingScreen, type TrainingFocus } from './components/TrainingScreen';
import { allStockClubs, competitions, fixturesForLeague, leagueForClub, leagueForRules, showOpeningNames, type LeagueKey } from './data/competitions';
import { getNablClub } from './data/nabl';
import { europePostseason } from './game/europePostseason';
import { nationalKeyForRules, nationalCut } from './data/nationalFormats';
import { nationalPlayoffField, nationalPostseason } from './game/nationalPostseason';
import { nablPostseason, nablTables } from './game/nablPostseason';
import { finalsMvp, playoffRun } from './game/trophyNight';
import { reputationReason, seasonReputations } from './game/clubReputation';
import { recordTitleCelebration, titleCelebrationId, titleCelebrations } from './game/titleCelebration';
import { TrophyNight } from './components/TrophyNight';
import { bsblPlayoffView, plannedStages, seriesPlayoffView, tableQualifiers } from './game/playoffView';
import { leagueTableGroups } from './game/leagueTable';
import { calculateStandings } from './game/calculateStandings';
import { calculateBoardConfidence, describeBoardMood } from './game/boardConfidence';
import { nextContinueStep } from './game/continueStep';
import { ContinueDock, type ContinueAction } from './components/ContinueDock';
import { boardObjectiveEmails,acceptBoardJob, applyBoardJob, boardJobCandidates, normaliseBoardEmployment, reviewBoardEmployment, startBoardEmployment } from './game/boardEmployment';
import { formerClubDepartment, formerClubHireIds, previewClubAppointment, transferClubOffice } from './game/clubAppointment';
import { BoardEmploymentPanel, EmploymentJobCentre } from './components/BoardEmploymentPanel';
import { lockRosterContracts, MIN_ROSTER_SIZE } from './game/contracts';
import { projectOffseasonRoster } from './game/contractOffseason';
import { resumePortraitCohort } from './game/portraitCohorts';
import type { CareerPortraits } from './game/careerPortraits';
import { availableMarket, openingFreeAgentMarket, establishMarketBaseline, prepareProspectMarket, releaseToMarket, replacementWageLimit } from './game/freeAgentMarket';
import { decodeLocalSeasonSave, encodeLocalSeasonSave, makeLocalSeasonSave, SAVE_VERSION, type LocalSeasonSave, loadLocalSeasonSave, readLocalPreference, writeLocalSeason, writeLocalPreference } from './game/localSave';
import type { PendingMatch } from './game/managedMatch';
import { applyPostGameCondition } from './game/playerCondition';
import { settleAbilityEvidence } from './game/playerBadges';
import { applyPostGameDevelopment } from './game/playerDevelopment';
import { startNextSeason } from './game/seasonTransition';
import { OffseasonDevelopment } from './components/OffseasonDevelopment';
import { applyRivalRosters, clearUnansweredBids, getRivalBid } from './game/rivalMarket';
import { getChampion } from './game/playoffs';
import { beginNextWeek, defaultRoutine, describePractice, FOCUS_LABELS, getPreparationEdge, isFocus, MATCH_DAY, planIndividualTraining, planPractice, PRACTICE_SLOTS, practiceSlotLabel, resolveLineup, resolveTraining, setDecisionOwners, WEEK_DAYS, type ManagerRoutine } from './game/managerRoutine';
import { routineWording } from './game/routineWording';
import { coversFixture, nextPlayoffStage, remainingFixtures } from './game/seasonProgress';
import { createDefaultRotation, normaliseRotation, updateRotationMinutes } from './game/rotation';
import { generateSeed } from './game/rng';
import { runSimulationHarness } from './game/simulationHarness';
import { calculateSimulationDiagnostics } from './game/simulationDiagnostics';
import { completedPostseasonDay, postseasonWorldDay, postseasonCondition, validPostseasonCondition } from './game/postseasonCondition';
import { useSimulationRng } from './game/useSimulationRng';
import { compactFixtureResult, finishMatch, startMatch, type MatchAtBreak, type SimulatedGameResult } from './game/simulateGame';
import { careerCpuTactics, careerDifficulties, careerDifficulty, defaultCareerDifficulty, difficultyDescriptions, type CareerDifficulty } from './game/careerDifficulty';
import { defaultTactics, tacticOptions, type Pace, type TacticalSettings } from './game/tactics';
import { calculateWinProbability } from './game/winProbability';
import type { Fixture, Player, PlayerConditionChange, PlayerDevelopmentChange, RotationPlan, Team } from './types/basketball';

import { createEmptyCareerHistory, type CareerHistory, type FreeAgentEntry } from './types/careerSave';
import { desktopBridge } from './game/gameStorage';

type ActiveView = 'Landing' | 'Manager Setup' | 'GM Office' | 'Dashboard' | 'Inbox' | 'Team Select' | 'Roster' | 'Dressing room' | 'Development' | 'Contracts' | 'Free Agents' | 'Transfer market' | 'Trade Centre' | 'College Basketball' | 'Draft Room' | 'Contract Offers' | 'Board & Finance' | 'Arena Management' | 'Staff' | 'Tactics' | 'Schedule' | 'Results' | 'League' | 'Argentine cup' | 'Playoffs' | 'Summary' | 'Training' | 'Analytics';
type DisplayDensity = 'Normal' | 'Compact' | 'Ultra' | 'TV' | 'Console';
type FocusMode = 'My Team' | 'League';
type SimKeyEvent = 'Next My Game' | 'Playoffs Start' | 'Season End';
const SIM_KEY_EVENT_HINTS: Record<SimKeyEvent, string> = {
  'Next My Game': 'Advance until your club appears again on the schedule.',
  'Playoffs Start': 'Fast-forward through the remaining regular-season fixtures.',
  'Season End': 'Sim every remaining regular-season and playoff game.',
};

const navGroups = [
  { name: 'Front office', items: [
    { label: 'Dashboard', icon: Activity, enabled: true },
    { label: 'Inbox', icon: Inbox, enabled: true },
    { label: 'GM Office', icon: Armchair, enabled: true },
  ] },
  { name: 'Squad', items: [
    { label: 'Roster', icon: Users, enabled: true },
    { label: 'Dressing room', icon: MessagesSquare, enabled: true },
    { label: 'Development', icon: TrendingUp, enabled: true },
    { label: 'Training', icon: Dumbbell, enabled: true },
    { label: 'Tactics', icon: Shield, enabled: true },
  ] },
  { name: 'Recruitment', items: [
    { label: 'Transfer market', icon: Globe2, enabled: true },
    { label: 'Free Agents', icon: UserPlus, enabled: true },
    { label: 'Trade Centre', icon: ArrowLeftRight, enabled: true },
    { label: 'College Basketball', icon: Users, enabled: true },
    { label: 'Draft Room', icon: Medal, enabled: true },
    { label: 'Contracts', icon: ScrollText, enabled: true },
    { label: 'Contract Offers', icon: UserPlus, enabled: true },
  ] },
  { name: 'Club', items: [
    { label: 'Board & Finance', icon: Banknote, enabled: true },
    { label: 'Arena Management', icon: House, enabled: true },
    { label: 'Staff', icon: Users, enabled: true },
  ] },
  { name: 'Competition', items: [
    { label: 'Schedule', icon: CalendarDays, enabled: true },
    { label: 'Results', icon: ClipboardList, enabled: true },
    { label: 'League', icon: Trophy, enabled: true },
    { label: 'Argentine cup', icon: Trophy, enabled: true },
    { label: 'Playoffs', icon: Medal, enabled: true },
    { label: 'Summary', icon: FileText, enabled: true },
    { label: 'Analytics', icon: BarChart3, enabled: true },
  ] },
] as const;

const DEFAULT_TEAM_ID = 'bristol-breakers';
function validCareerClub(save: LocalSeasonSave) {
  const league = leagueForRules(save.careerHistory.competitionRulesId);
  if (league === 'IBL' || league === 'IB2') {
    return iberianMembership(save.careerHistory.iberianPyramid, save.currentSeason)[league].includes(save.selectedTeamId);
  }
  return competitions[league].teams.some((team) => team.id === save.selectedTeamId);
}

/** Regular-season games for one club, using this season's Iberian membership where it applies. */
function clubSeasonGames(league: LeagueKey, history: CareerHistory, clubId: string, season: number) {
  const membership = league === 'IBL' || league === 'IB2' ? iberianMembership(history.iberianPyramid, season)[league] : undefined;
  return fixturesForLeague(league, season, undefined, membership).filter(f => f.homeTeamId === clubId || f.awayTeamId === clubId).length;
}

// Every league has a board. A career that predates its board cannot be dismissed in a season that already has results.
function openingBoardHistory(history: CareerHistory, team: Team, season: number, games: readonly SimulatedGameResult[]): CareerHistory {
  const league = leagueForRules(history.competitionRulesId);
  const restored = normaliseBoardEmployment(history.boardEmployment);
  if (restored?.clubId === team.id && (restored.outOfWork ? restored.season + 1 === season && !games.length : restored.season === season)) {
    return { ...history, boardEmployment: restored };
  }
  const count = clubSeasonGames(league, history, team.id, season);
  if (count < 6) return history;
  const hadMatches = games.some(f => f.homeTeamId === team.id || f.awayTeamId === team.id);
  return { ...history, boardEmployment: { ...startBoardEmployment(team, season, count, undefined, history.clubBudgetVersion === 1
    ? getSigningWageLimit(team, replacementWageLimit(history, team)) : undefined),
    ...(hadMatches ? { protectedFirstSeason: true as const } : {}) } };
}

export function App({ initialNamed, storageNotice, restartNotice }: {
  initialNamed: Awaited<ReturnType<typeof readSelectedCareer>>; storageNotice?: string;
  /** Shown once on the title screen. Unlike storageNotice it does not mean saving is in doubt. */
  restartNotice?: string;
}) {
  const [startingSave] = useState(() => {
    const loaded = initialNamed?.save ?? loadLocalSeasonSave();
    const save = loaded && validCareerClub(loaded) ? resumePortraitCohort(loaded) : null;
    if (save) showOpeningNames(save.careerHistory.portraitCohort?.openingNames, save.careerHistory.portraitCohort?.talentBalance);
    return save;
  });
  const initialSave = startingSave;
  const initialTeamId = initialSave?.selectedTeamId ?? DEFAULT_TEAM_ID;
  const [initialSelectedTeam] = useState(() => lockRosterContracts(initialSave?.selectedTeamState?.id === initialTeamId
    ? initialSave.selectedTeamState : getTeam(initialTeamId)));
  const [initialRotation] = useState(() => normaliseRotation(initialSelectedTeam, initialSave?.rotationPlan ?? createDefaultRotation(initialSelectedTeam)));
  const activeSlot = useRef<CareerSelection | null>(startingSave && initialNamed ? initialNamed.selection : null);
  const [activeCareerName, setActiveCareerName] = useState(startingSave && initialNamed ? initialNamed.card.name : null);
  const [setupSaving, setSetupSaving] = useState(false);
  const [marketLink, setMarketLink] = useState<{ playerId?: string; visit: number }>();
  const [talkTarget, setTalkTarget] = useState<string>();
  const [tradePrefill, setTradePrefill] = useState<TradeTerms & { offerNumber: number } | undefined>();
  const setupLock = useRef(false);
  const writeQueue = useRef<Promise<void>>(Promise.resolve());
  const pendingSaveCount = useRef(0);
  const [savingCareer, setSavingCareer] = useState(false);
  const [launchNotice, setLaunchNotice] = useState([restartNotice, storageNotice].filter(Boolean).join(' ') || null);
  const [trainingMonth, setTrainingMonth] = useState<number>();
  const [trainingSelectedDate, setTrainingSelectedDate] = useState<number>();
  const [workloadFixtureFocus, setWorkloadFixtureFocus] = useState<string>();
  const [contractTargetId, setContractTargetId] = useState<string>();
  const [recruitmentLead, setRecruitmentLead] = useState<{ name: string; visit: number }>();
  const [activeView, setActiveView] = useState<ActiveView>('Landing');
  const [arenaSection,setArenaSection]=useState<'arena'|'kits'>('arena');
  const [guideOffered, setGuideOffered] = useState(() => guidePreference() === 'pending');
  const titleFromSetup = useRef(false);
  const [titlePage, setTitlePage] = useState<TitlePage>('title');
  const [hasCareer, setHasCareer] = useState(Boolean(initialSave));
  const [setupProfile,setSetupProfile]=useState(defaultNewProfile);
  const [setupLeague, setSetupLeague] = useState<LeagueKey>('BSBL');
  const [setupDifficulty, setSetupDifficulty] = useState<CareerDifficulty>(defaultCareerDifficulty);
  const [setupError, setSetupError] = useState<string | null>(null);
  const [offerTeam, setOfferTeam] = useState<Team | null>(null);
  const [returnToCustom, setReturnToCustom] = useState(false);
  const [returnClubId, setReturnClubId] = useState<string | null>(null);
  const skipCareerWrite = useRef(false);
  const [results, setResults] = useState<SimulatedGameResult[]>(initialSave?.results ?? []);
  const [currentSeason, setCurrentSeason] = useState(initialSave?.currentSeason ?? 1);
  const [careerHistory, setCareerHistory] = useState(() => openingBoardHistory(establishMarketBaseline(initialSave?.careerHistory ?? createEmptyCareerHistory(), initialSelectedTeam),
    initialSelectedTeam, initialSave?.currentSeason ?? 1, initialSave?.results ?? []));
  const [playoffResults, setPlayoffResults] = useState<SimulatedGameResult[]>(initialSave?.playoffResults ?? []);
  const [selectedTeamId, setSelectedTeamId] = useState(initialTeamId);
  const [selectedTeamState, setSelectedTeamState] = useState<Team>(initialSelectedTeam);
  const [rotationPlan, setRotationPlan] = useState<RotationPlan>(initialRotation);
  const [latestConditionReport, setLatestConditionReport] = useState<PlayerConditionChange[]>(initialSave?.latestConditionReport ?? []);
  const [latestDevelopmentReport, setLatestDevelopmentReport] = useState<PlayerDevelopmentChange[]>(initialSave?.latestDevelopmentReport ?? []);
  const [tactics, setTactics] = useState<TacticalSettings>(initialSave?.tactics ?? defaultTactics);
  const [savedAt, setSavedAt] = useState<string | null>(initialSave?.savedAt ?? null);
  const [confirmedKit, setConfirmedKit] = useState(initialSave?.selectedTeamState?.kit);
  const [saveWarning, setSaveWarning] = useState<{ message: string; unsaved: boolean } | null>(null);
  // A named checkpoint can still be in the renderer's queue on Alt+F4.
  useEffect(() => {
    if (!desktopBridge()) return;
    const guard = (event: BeforeUnloadEvent) => {
      if (pendingSaveCount.current > 0) event.preventDefault();
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, []);
  const currentSaveRaw = useRef<string | null>(initialSave ? encodeLocalSeasonSave(initialSave) : null);
  const [routine, setRoutine] = useState<ManagerRoutine>(initialSave?.managerRoutine ?? defaultRoutine);
  const simulationLock = useRef(false);
  const [trainingFocus, setTrainingFocus] = useState<TrainingFocus>(initialSave?.trainingFocus ?? 'Balanced');
  const [simNotice, setSimNotice] = useState<string | null>(null);
  const [titleToast,setTitleToast]=useState<string|null>(null);
  const titleToastSeen=useRef<string|null>(null);
  const [calendarNotice, setCalendarNotice] = useState<string | null>(null);
  const [simKeyEvent, setSimKeyEvent] = useState<SimKeyEvent>('Next My Game');
  const [nablProgress, setNablProgress] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState(false);
  const [pendingMatch, setPendingMatch] = useState<PendingMatch | null>(initialSave?.pendingMatch ?? null);
  const livePendingRef=useRef(pendingMatch);
  useLayoutEffect(()=>{livePendingRef.current=pendingMatch},[pendingMatch]);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(readSidebarCollapsed);
  const [collapsedGroups,setCollapsedGroups]=useState(readSidebarGroups);
  useEffect(()=>{writeSidebarGroups(collapsedGroups);},[collapsedGroups]);
  useEffect(()=>{
    const group=navGroups.find(g=>g.items.some(i=>i.label===activeView));
    if(group)setCollapsedGroups(previous=>previous.includes(group.name)?previous.filter(name=>name!==group.name):previous);
  },[activeView]);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const mobileNavToggle = useRef<HTMLButtonElement>(null);
  const dashboardContent = useRef<HTMLElement>(null);
  const phoneHome = useRef<((button: HTMLButtonElement) => void) | null>(null);
  const careerView = useRef<HTMLDivElement>(null);
  const lastViewControl = useRef<HTMLElement | null>(null);
  const matchDayJump = useRef(false);
  const meetingJump = useRef(false);
  const [displayDensity, setDisplayDensity] = useState<DisplayDensity>(() => {
    if (typeof window === 'undefined') return 'Compact';
    const saved = readLocalPreference('hoop-dynasty-display-density');
    if (saved === 'Normal' || saved === 'Compact' || saved === 'Ultra' || saved === 'TV' || saved === 'Console') return saved;
    return desktopBridge()?.info().bigScreen ? 'TV' : 'Compact';
  });
  const [focusMode, setFocusMode] = useState<FocusMode>(() => {
    if (typeof window === 'undefined') return 'My Team';
    return readLocalPreference('hoop-dynasty-focus-mode') === 'League' ? 'League' : 'My Team';
  });
  const [presentation, setPresentation] = useState(readPresentation);
  const rosterPageCapacity = useRosterPageCapacity(presentation.textSize);
  const pagedRoster = activeView === 'Roster' && rosterPageCapacity > 0;
  const pagedDashboard = activeView === 'Dashboard' && rosterPageCapacity > 0;
  const pagedRecruitment = ['Free Agents','Transfer market'].includes(activeView) && rosterPageCapacity > 0;
  const pagedOffice = activeView === 'GM Office' && rosterPageCapacity > 0;
  const pagedInbox = activeView === 'Inbox' && rosterPageCapacity > 0;
  const pagedStaff = activeView === 'Staff' && rosterPageCapacity > 0;
  const pagedCup=activeView==='Argentine cup'&&presentation.textSize===100;
  const boundedNavigation = pagedRoster || pagedDashboard || pagedRecruitment || pagedOffice || pagedInbox || pagedStaff || pagedCup;
  const [dashboardPage,setDashboardPage] = useState<DashboardPage>('Match day');
  const dashboardShows = (page: DashboardPage) => activeView === 'Dashboard' && (!pagedDashboard || dashboardPage === page);
  const [viewportNavGroup,setViewportNavGroup] = useState<string | null>('Squad');
  useLayoutEffect(()=>{
    if(boundedNavigation)setViewportNavGroup(activeView === 'Roster' ? 'Squad' : pagedRecruitment ? 'Recruitment' : pagedStaff ? 'Club' : pagedCup ? 'Competition' : 'Front office');
    if(activeView==='Dashboard')setDashboardPage('Match day');
  },[activeView,boundedNavigation,pagedRecruitment,pagedStaff,pagedCup]);
  useEffect(() => { applyPresentation(presentation); applySound(presentation.sound); setActiveKeys(presentation.keys); }, [presentation]);
  useEffect(() => {
    setMusicScene(activeView === 'Landing' || activeView === 'Team Select' || activeView === 'Manager Setup' ? 'menu' : pendingMatch ? 'match' : 'office');
  }, [activeView, pendingMatch]);
  const [motionMode, setMotionMode] = useState<MotionMode>(() => {
    if (typeof window === 'undefined') return 'Standard';
    return readLocalPreference('hoop-dynasty-motion-mode') === 'Reduced' ? 'Reduced' : 'Standard';
  });
  const [rngSeed, setRngSeed] = useState<number>(initialSave?.rngSeed && initialSave.rngSeed > 0 ? initialSave.rngSeed : generateSeed());
  const { rng: simulationRng, reset: resetSimulationRng, rngCallsRef } = useSimulationRng(
    initialSave?.rngSeed && initialSave.rngSeed > 0 ? initialSave.rngSeed : rngSeed,
    initialSave?.rngCalls ?? 0,
  );
  const halftimeActionRef = useRef<HTMLButtonElement | null>(null);
  const isAtHalfTime = Boolean(pendingMatch);

  useLayoutEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    const view = careerView.current;
    const origin = lastViewControl.current;
    lastViewControl.current = null;
    if (!view) return;
    const controller = document.body.classList.contains('controller-input');
    if (document.activeElement === document.body && (controller || (origin && !origin.isConnected))) {
      const action = controller ? view.querySelector<HTMLElement>(
        '[data-opening-decision], .match-day-actions .primary-action:not(:disabled), .result-report-links a',
      ) : null;
      const desktopTab = view.closest('main')?.querySelector<HTMLButtonElement>('.sidebar-nav [aria-current="page"]');
      const visibleTab = mobileNavToggle.current?.getClientRects().length ? mobileNavToggle.current : desktopTab;
      const target = action && action.getBoundingClientRect().bottom <= window.innerHeight ? action : visibleTab;
      target?.focus({ preventScroll: true });
    }
    // Resolve the starting opacity before paint, including on rapid consecutive changes.
    view.classList.add('gm-view-arriving');
    void getComputedStyle(view).opacity;
    view.classList.remove('gm-view-arriving');
  }, [activeView, isAtHalfTime]);

  // Continue on match day from another page opens the Dashboard at the match-day card.
  useLayoutEffect(() => {
    if (!matchDayJump.current || activeView !== 'Dashboard' || (pagedDashboard && dashboardPage!=='Match day')) return;
    matchDayJump.current = false;
    scrollToMatchDay();
  }, [activeView, dashboardPage, pagedDashboard]);

  // Continue on a meeting's day opens Board & Finance at that meeting.
  useLayoutEffect(() => {
    if (!meetingJump.current || activeView !== 'Board & Finance') return;
    meetingJump.current = false;
    const meeting = document.querySelector<HTMLElement>('[data-meeting-due]');
    if (!meeting) return;
    meeting.scrollIntoView({ block: 'center', behavior: 'instant' });
    meeting.focus({ preventScroll: true });
  }, [activeView]);

  useEffect(() => {
    if (isAtHalfTime && displayDensity === 'TV' && !isSimulating) halftimeActionRef.current?.focus();
  }, [isAtHalfTime, displayDensity, isSimulating]);

  const selectedTeam = selectedTeamState.id === selectedTeamId ? selectedTeamState : getTeam(selectedTeamId);
  const rules = careerHistory.competitionRulesId;
  const leagueName = leagueForRules(rules);
  const calendarMode = calendarModeFor(rules);
  const wording = routineWording(calendarMode);
  const currency = currencyFor(presentation.currency, leagueName);
  const isNabl = leagueName === 'NABL';
  const nationalKey = nationalKeyForRules(rules);
  const playInEnabled = hasPlayIn(rules);
  const modernFixtures = usesIdentifiedFixtures(rules);
  const iberianTier = leagueName === 'IBL' || leagueName === 'IB2' ? leagueName : undefined;
  const iberianPyramid = useMemo(() => iberianMembership(careerHistory.iberianPyramid, currentSeason), [careerHistory.iberianPyramid, currentSeason]);
  const iberianClubs = useMemo(() => [...competitions.IBL.teams, ...competitions.IB2.teams], []);
  const leagueMembership = iberianTier ? iberianPyramid[iberianTier] : undefined;
  const teams = useMemo(() => leagueMembership ? leagueMembership.map(id => getTeam(id, iberianClubs))
    : competitions[leagueName].teams, [leagueName, leagueMembership, iberianClubs]);
  const previousStandings = leagueName === 'CPL' ? careerHistory.standingsArchive.find((row) => row.seasonNumber === currentSeason - 1)?.standings : undefined;
  const seasonFixtures = useMemo(() => fixturesForLeague(leagueName, currentSeason, previousStandings?.map(({teamId}) => teamId), leagueMembership),
    [leagueName, currentSeason, previousStandings, leagueMembership]);
  const cupEnabled = leagueName === 'APL' && careerHistory.argentineCupVersion === 1;
  const argentineCup = useMemo(() => cupEnabled ? readArgentineCupArchive(careerHistory.argentineCups)
    .find(cup => cup.season === currentSeason) : undefined, [cupEnabled,careerHistory.argentineCups,currentSeason]);
  const cupFixtures = useMemo(() => argentineCupSchedule(argentineCup), [argentineCup]);
  const fixtureDays = useMemo(() => new Map<string,number|undefined>([
    ...seasonFixtures.map(({id,round}) => [id,scheduledRoundDay(leagueName,currentSeason,round)] as const),
    ...cupFixtures.map(({id,day})=>[id,day] as const)
  ]), [seasonFixtures,leagueName,currentSeason,cupFixtures]);
  const totalRounds = seasonFixtures.at(-1)!.round;
  // A roster release can invalidate the old stored plan. Keep its normalized
  // replacement stable so the checkpoint effect settles after that release.
  const rotation = useMemo(() => normaliseRotation(selectedTeam, rotationPlan), [selectedTeam, rotationPlan]);
  const collegeSeed = rngSeed;
  const collegeDepartures = useMemo(() => careerHistory.nablDraftArchive?.flatMap(draft => [...new Set([
    ...draft.selections.map(({playerId})=>playerId), ...(draft.entryDepartures ?? []),
  ])].map(playerId=>({playerId,season:draft.season}))) ?? [], [careerHistory.nablDraftArchive]);
  const collegeYear = activeCollegeYear(careerHistory.collegeBasketball,currentSeason);
  const draftState = isNabl && careerHistory.nablDraft?.season === currentSeason ? careerHistory.nablDraft : undefined;
  const showCollegePrograms = isNabl && (activeView === 'College Basketball' || (activeView === 'Draft Room' && Boolean(draftState)));
  const collegePrograms = useMemo(() => showCollegePrograms
    ? collegeTeams(collegeYear, collegeSeed, collegeDepartures, careerHistory.portraitCohort) : [], [showCollegePrograms, collegeYear, collegeSeed, collegeDepartures, careerHistory.portraitCohort]);
  const collegeSchedule = useMemo(() => activeView === 'College Basketball' && collegePrograms.length ? collegeScheduleFor(collegePrograms, collegeYear) : [], [activeView, collegePrograms, collegeYear]);
  const collegeState = collegeSeasonFor(careerHistory.collegeBasketball, collegeYear);
  const [collegeNotice, setCollegeNotice] = useState<string | null>(null);
  const [draftNotice,setDraftNotice] = useState<string | null>(null);
  const competitionClubs = useMemo(() => teams.map(club => {
    const former = careerHistory.formerManagedClubs?.[club.id];
    return former?.id === club.id && typeof former.name === 'string' ? { ...former, roster: club.roster } : club;
  }), [teams, careerHistory.formerManagedClubs]);
  const effectiveTeams = applyRivalRosters(mergeTeamState(competitionClubs, selectedTeam), careerHistory, currentSeason, selectedTeam.id);
  const topPlayers = [...selectedTeam.roster]
    .sort((a, b) => b.overall - a.overall)
    .slice(0, 3);

  useEffect(() => {
    document.body.classList.remove('density-normal', 'density-compact', 'density-ultra', 'density-tv', 'density-console');
    document.body.classList.add(`density-${displayDensity.toLowerCase()}`);
    writeLocalPreference('hoop-dynasty-display-density', displayDensity);
  }, [displayDensity]);

  useEffect(() => {
    writeLocalPreference('hoop-dynasty-focus-mode', focusMode);
  }, [focusMode]);

  useLayoutEffect(() => {
    document.body.classList.toggle('reduced-motion', motionMode === 'Reduced');
    writeLocalPreference('hoop-dynasty-motion-mode', motionMode);
  }, [motionMode]);
  useEffect(()=>{
    if(motionMode==='Reduced'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const anim=careerView.current?.animate?.([{opacity:.86,transform:'translateY(3px)'},{opacity:1,transform:'translateY(0)'}],{duration:160,easing:'ease-out'});
    return ()=>anim?.cancel();
  },[activeView,motionMode]);
  useEffect(()=>{
    if(motionMode==='Reduced'||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const calendar=dashboardContent.current?.querySelector<HTMLElement>('.gm-calendar');
    const anim=calendar?.animate?.([{opacity:.8},{opacity:1}],{duration:180,easing:'ease-out'});
    return ()=>anim?.cancel();
  },[routine.day,motionMode]);



  useEffect(() => {
    document.body.style.setProperty('--team-primary', selectedTeam.primaryColor);
    document.body.style.setProperty('--team-secondary', selectedTeam.secondaryColor);
    document.body.style.setProperty('--team-tertiary', selectedTeam.tertiaryColor ?? '#38bdf8');
  }, [selectedTeam.primaryColor, selectedTeam.secondaryColor, selectedTeam.tertiaryColor]);

  const latestResult = [...results, ...playoffResults]
    .reverse()
    .find((result) => result.homeTeamId === selectedTeam.id || result.awayTeamId === selectedTeam.id) ?? null;
  const clubBook = useMemo(() => seriesHistory(careerHistory, currentSeason, selectedTeam, competitionClubs, results, playoffResults),
    [careerHistory, currentSeason, selectedTeam, competitionClubs, results, playoffResults]);
  const usesBSBLRules = isBSBLRules(careerHistory.competitionRulesId);
  const finalTable = usesBSBLRules || isEuropeRules(rules) || isIB2Rules(rules) || nationalKey ? { drawSeed: `${rngSeed}:${currentSeason}` } : undefined;
  const standings = calculateStandings(effectiveTeams, results, results.length === seasonFixtures.length ? finalTable : undefined);
  const userStanding = standings.find((standing) => standing.teamId === selectedTeam.id);
  const outstanding = remainingFixtures(seasonFixtures, results);
  const regularCupWindow = argentineCupRegularWindow(cupEnabled,argentineCup,outstanding,id=>fixtureDays.get(id));
  const cupNext = pendingArgentineCupFixtures(argentineCup);
  const cupDue = cupEnabled && cupNext.length > 0 && regularCupWindow.length === 0;

  function fixtureArenaInfo(fixture: Fixture) {
    const home = getTeam(fixture.homeTeamId, effectiveTeams);
    const away = getTeam(fixture.awayTeamId, effectiveTeams);
    const other = home.id === selectedTeam.id ? away : away.id === selectedTeam.id ? home : undefined;
    const selection = {
      series: other && clubBook.against(other),
      rematch: other && rematchAdvice({team:selectedTeam,opponent:other,season:currentSeason,games:[...results,...playoffResults],archive:careerHistory.resultArchive,department:routine.department}),
      onReviewRematch: other ? ()=>setActiveView('Tactics') : undefined,
      kits:fixtureKits(home,away,currentSeason,fixture.id,careerHistory.fixtureUniforms),
      onKits:(pair:KitPair) => setCareerHistory(history => ({...history, fixtureUniforms:{
        ...pair, season:currentSeason,fixtureId:fixture.id,homeId:home.id,awayId:away.id}}))
    };
    if (fixture.neutralVenue) return selection;
    const venue = venueAt(careerHistory.arenas?.[home.id] ?? openingArena(), home, leagueName, fixtureDays.get(fixture.id) ?? arenaDay);
    return { ...selection, grade: venue.site.grade, capacity: arenaCapacity(home, leagueName, venue.levels.seating, venue.site.extraSeats),
      onArena: home.id === selectedTeam.id ? () => {setArenaSection('arena');setActiveView('Arena Management');} : undefined };
  }
  const playoffView = () => post ? seriesPlayoffView(post, plannedStages(leagueName), tableQualifiers(leagueName, leagueTableGroups(leagueName, standings, conferenceTables), standings))
    : bsblPlayoffView(standings, playoffResults);
  /** The same sum the rollover makes, shown before the season is closed. */
  function reputationForecast() {
    if (!champion) return undefined;
    const id = champion.standing.teamId;
    const runnerUp = post ? post.runnerUp?.standing.teamId : playoffRun(playoffView(), id).at(-1)?.opponent.teamId;
    const ours = seasonReputations(currentSeason, effectiveTeams, standings, id, runnerUp).find(({ clubId }) => clubId === selectedTeam.id);
    return ours && reputationReason(ours);
  }
  function trophyNight() {
    if (!champion) return null;
    const id = champion.standing.teamId;
    const winner = effectiveTeams.find(team => team.id === id);
    const view = playoffView();
    const run = playoffRun(view, id);
    return <TrophyNight career={String(rngSeed)} league={leagueName} season={currentSeason} club={selectedTeam} champion={champion} winner={winner}
      titles={winner ? clubTitles(winner, careerHistory.champions, { seasonNumber: currentSeason, championTeamId: id }) : 1}
      grade={winner && venueAt(careerHistory.arenas?.[id] ?? openingArena(), winner, leagueName, arenaDay).site.grade}
      run={run} mvp={finalsMvp(playoffResults, id, run.at(-1)?.opponent.teamId)} mine={playoffRun(view, selectedTeam.id)} table={goalStandings}
      promoted={leagueName === 'IB2' && id !== selectedTeam.id && iberianPromotion(standings, playoffResults).promoted.includes(selectedTeam.id)} />;
  }
  const nextArenaFixture = nextHomeGate(outstanding, selectedTeam.id);
  const nextTicketFixture = nextArenaFixture;
  const confirmedTicketPrice = nextTicketFixture ? ticketPriceFor(careerHistory.matchdayTicket, {
    season: currentSeason, clubId: selectedTeam.id, fixtureId: nextTicketFixture.id,
  }) : standardTicketPrice;
  const nextFixture = outstanding.find((fixture) => fixture.homeTeamId === selectedTeam.id || fixture.awayTeamId === selectedTeam.id);
  const currentRound = outstanding[0]?.round ?? totalRounds;
  const cupCheckpoint = cupEnabled && (cupDue || regularCupWindow.length<outstanding.length
    && (!nextFixture || !regularCupWindow.some(f=>f.id===nextFixture.id)));
  const pendingCupClub = cupNext.find(f=>f.homeTeamId===selectedTeam.id||f.awayTeamId===selectedTeam.id);
  const activeCupClub = cupDue ? pendingCupClub : undefined;
  const currentRoundFixtures = seasonFixtures.filter((fixture) => fixture.round === currentRound);
  const conferenceTables = isNabl ? nablTables(standings, results) : null;
  const post = conferenceTables ? nablPostseason(conferenceTables, playoffResults, results)
    : isIB2Rules(rules) ? iberianPromotion(standings, playoffResults) : isEuropeRules(rules) ? europePostseason(rules, standings, playoffResults) : nationalKey ? nationalPostseason(nationalKey, standings, playoffResults) : null;
  const pendingPlayoffs = post?.next ?? nextPlayoffStage(standings, playoffResults);
  const userInNextPlayoffGame = outstanding.length === 0
    && pendingPlayoffs.some(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId].includes(selectedTeam.id));
  const champion = outstanding.length === 0 ? (post ? post.champion : getChampion(standings, playoffResults)) : null;
  const offseasonRoster = champion ? projectOffseasonRoster(selectedTeam) : null;
  const draftPending = Boolean(draftState && !draftComplete(draftState));
  const collegeDraftFinished = Boolean(recapCollegeSeason(careerHistory.collegeBasketball)?.season === currentSeason);
  const rookieForecast = offseasonRoster && isNabl
    ? rosterWithRookies(offseasonRoster.team,availableRookieRights(careerHistory,currentSeason),currentSeason+1) : offseasonRoster?.team;
  const projectedSquadSize = rookieForecast?.roster.length ?? 0;
  const nextRosterShortage = Math.max(0, MIN_ROSTER_SIZE - projectedSquadSize);
  const marketHistory = champion ? prepareProspectMarket(careerHistory, selectedTeam, currentSeason + 1, rngSeed) : careerHistory;
  const market = availableMarket(marketHistory, offseasonRoster?.team ?? selectedTeam, effectiveTeams);
  const hasRivalBids = market.some(entry =>
    getRivalBid(entry, teams, selectedTeam, careerHistory, currentSeason + (champion ? 1 : 0)));
  const clubGameCount = seasonFixtures.filter(game => game.homeTeamId === selectedTeam.id || game.awayTeamId === selectedTeam.id).length;
  const openingCampResult = careerHistory.campResults?.find(camp =>
    camp.season === currentSeason - 1 && selectedTeam.roster.some(player => player.id === camp.playerId));
  const academyPromoted = careerHistory.britishAcademy?.clubId === selectedTeam.id
    && careerHistory.britishAcademy.promotions?.some(row => row.season === currentSeason);
  const boardStored = careerHistory.boardEmployment;
  const boardTradeWindowClosed = !tradeWindowOpen({ round: nextFixture?.round, busy: false, history: careerHistory });
  const employment = useMemo(() => {
    if (clubGameCount < 6) return undefined;
    const restored = normaliseBoardEmployment(boardStored);
    const previous = restored?.clubId === selectedTeam.id &&
      (restored.outOfWork ? restored.season + 1 === currentSeason && !results.length : restored.season === currentSeason) ? restored : undefined;
    const board = startBoardEmployment(selectedTeam, currentSeason, clubGameCount, previous);
    return reviewBoardEmployment(board, selectedTeam, results, false, { academyPromoted, tradeWindowClosed: boardTradeWindowClosed });
  }, [leagueName, boardStored, selectedTeam, currentSeason, clubGameCount, results, academyPromoted, boardTradeWindowClosed]);
  const boardFinal = employment && champion && !employment.outOfWork
    ? reviewBoardEmployment(employment, selectedTeam, results, true, { academyPromoted, tradeWindowClosed: boardTradeWindowClosed, champion: champion?.standing.teamId === selectedTeam.id }) : undefined;
  // Retain real board reviews and wage deadlines even when the player stays on other screens.
  useEffect(() => {
    if (!employment || employment.outOfWork || !hasCareer) return;
    setCareerHistory(history => {
      const prior = history.boardEmployment;
      if (prior?.clubId !== employment.clubId || prior.season !== employment.season || prior.played > employment.played) return history;
      if (JSON.stringify(prior) === JSON.stringify(employment)) return history;
      return { ...history, boardEmployment: employment };
    });
  }, [employment, hasCareer]);
  const careerOpen = activeView !== 'Landing' && activeView !== 'Team Select' && activeView !== 'Manager Setup';
  useEffect(()=>{
    if(!careerOpen||!cupEnabled||argentineCup||pendingMatch||isSimulating)return;
    const cup=freezeArgentineCup(currentSeason,rngSeed,effectiveTeams,seasonFixtures,results);
    if(cup)setCareerHistory(history=>saveArgentineCup(history,cup));
  },[careerOpen,cupEnabled,argentineCup,pendingMatch,isSimulating,currentSeason,rngSeed,effectiveTeams,seasonFixtures,results]);
  const careerPhase = champion ? 'Offseason' : outstanding.length === 0 ? 'Playoffs' : 'Regular Season';
  // Read-only: achievements are worked out from the career and kept outside it.
  const championId = champion?.standing.teamId;
  useEffect(() => {
    if (careerOpen) awardAchievements(careerAchievements({ clubId: selectedTeamId, season: currentSeason, history: careerHistory, results, playoffResults, championId }));
  }, [careerOpen, selectedTeamId, currentSeason, careerHistory, results, playoffResults, championId]);
  // Show the pending checkpoint in the same frame as the decision it records.
  useLayoutEffect(() => {
    if (!careerOpen) return;
    if (skipCareerWrite.current) {
      skipCareerWrite.current = false;
      return;
    }
    const snapshot = makeLocalSeasonSave(results, tactics, playoffResults, selectedTeamId, trainingFocus, rotation, selectedTeam, latestConditionReport, latestDevelopmentReport, rngSeed, rngCallsRef.current, { careerPhase, currentSeason, careerHistory: employment ? { ...careerHistory, boardEmployment: employment } : careerHistory }, routine, pendingMatch);
    const id = activeSlot.current?.id;
    if (!id) {
      const write = writeLocalSeason(snapshot);
      currentSaveRaw.current = write.encoded;
      if (write.primary === 'saved') {
        setSavedAt(snapshot.savedAt);
        setConfirmedKit(snapshot.selectedTeamState?.kit);
      }
      setSaveWarning(write.primary === 'failed'
        ? { message: `Career not saved (${write.reason}). Export the current career before closing or reloading.`, unsaved: true }
        : write.backup === 'failed' ? { message: 'Career saved, but the previous backup could not be updated.', unsaved: false } : null);
      return;
    }
    const encoded = encodeLocalSeasonSave(snapshot);
    currentSaveRaw.current = encoded;
    pendingSaveCount.current += 1;
    setSavingCareer(true);
    writeQueue.current = writeQueue.current.then(async () => {
      const selected = activeSlot.current;
      if (selected?.id !== id) return;
      try {
        activeSlot.current = await checkpointCareer(selected, snapshot, encoded);
        setConfirmedKit(snapshot.selectedTeamState?.kit);
        setSavedAt(snapshot.savedAt);
        setSaveWarning(null);
      } catch (error) {
        setSaveWarning({ message: `Career not saved. ${namedSaveError(error)} Export the current session before closing.`, unsaved: true });
      }
    }).finally(() => {
      pendingSaveCount.current -= 1;
      if (pendingSaveCount.current === 0) setSavingCareer(false);
    });
  }, [careerOpen, results, tactics, playoffResults, currentSeason, careerHistory, selectedTeamId, trainingFocus, rotation, selectedTeam, latestConditionReport, latestDevelopmentReport, rngSeed, routine, careerPhase, pendingMatch, employment]);

  const involvesClub = (fixture: Pick<Fixture, 'homeTeamId' | 'awayTeamId'>) => fixture.homeTeamId === selectedTeam.id || fixture.awayTeamId === selectedTeam.id;
  const phoneClock = { season: currentSeason, day: routine.day,
    clubGamesPlayed: results.filter(involvesClub).length + playoffResults.filter(involvesClub).length };
  useEffect(()=>{
    if(!careerOpen||championId!==selectedTeam.id||careerHistory.champions.some(row=>row.seasonNumber===currentSeason))return;
    const id=titleCelebrationId(currentSeason,leagueName,selectedTeam.id);
    if(titleCelebrations(careerHistory).some(row=>row.id===id))return;
    setCareerHistory(history=>recordTitleCelebration(history,selectedTeam,championId,leagueName,competitions[leagueName].title,phoneClock,routine.department));
    const toastKey=rngSeed+":"+id;
    if(titleToastSeen.current!==toastKey){
      titleToastSeen.current=toastKey;
      setTitleToast('Champions! '+selectedTeam.name+' won the '+competitions[leagueName].title+' title. Check your inbox and trophy cabinet.');
    }
  },[careerOpen,championId,selectedTeam.id,leagueName,currentSeason,careerHistory.titleCelebrations]);
  useEffect(()=>{
    if(!titleToast)return;
    const timer=window.setTimeout(()=>setTitleToast(null),6000);
    return()=>window.clearTimeout(timer);
  },[titleToast]);
  const room = roomState(careerHistory.gmCommunications, selectedTeam, currentSeason);
  const requests = selectedTeam.roster.filter(p => room.players[p.id]?.request).map(p => p.id);
  function handleYouthReview(id:string,topic:YouthReviewTopic){
    if(simulationLock.current||pendingMatch)return;
    setCareerHistory(history=>requestYouthReview(history,selectedTeam,phoneClock,id,topic)??history);
  }
  function openTalk(id: string) {
    setTalkTarget(id);
    setActiveView('Dressing room');
  }
  const leadScout = [...recruitmentScouts(routine.department)].sort((a,b) => b.scouting - a.scouting)[0];
  const leadMedic = medicalProviders(routine.department)[0];
  const futureClubFixtures = outstanding.filter(involvesClub);
  const deadlineRound = transferDeadline(careerHistory.competitionRulesId);
  const tradeContext = { team: selectedTeam, clubs: competitionClubs, history: careerHistory, clock: phoneClock,
    futureClubFixtures,
    windowGames: futureClubFixtures.filter(f => f.round <= deadlineRound).length,
    round: nextFixture?.round, busy: Boolean(pendingMatch) || isSimulating,
    reviewers: { scout: leadScout && { name: leadScout.name, ability: leadScout.scouting },
      medic: leadMedic && { name: leadMedic.name, ability: leadMedic.medical } },
    currentInjury: (clubId: string, playerId: string) => {
      const roster = effectiveTeams.find(club => club.id === clubId)?.roster ?? careerHistory.rivalRosters?.[clubId];
      if (!Array.isArray(roster) || !roster.some(p => p?.id === playerId)) return undefined;
      const ledger = careerHistory.rivalWorkload;
      const isKnown = ledger?.season === currentSeason && ledger.injuries && Object.hasOwn(ledger.injuries, playerId);
      const nextDay = nextFixture && fixtureDays.get(nextFixture.id);
      const day = nextDay !== undefined && calendarMode === 'weekly' ? nextDay - MATCH_DAY + routine.day : nextDay;
      // A returning loanee's local season can open before the parent's. Never
      // interpret a date before the parent's injury record as a clearance.
      const record = isKnown && ledger.injuries?.[playerId];
      return record ? rivalInjuryForStaff(ledger, currentSeason, clubId, playerId,
        day === undefined ? undefined : Math.max(record.lastDay, day)) : undefined;
    },
  };
  const tradeThread = tradeConversation(tradeContext);
  const transfers = transferBook(tradeContext);
  function openTransferMarket(playerId?: string) {
    setMarketLink(last => ({ playerId, visit: (last?.visit ?? 0) + 1 }));
    setActiveView('Transfer market');
  }
  // One entry point for every offer action, from the phone or the Trade Centre.
  // An action names its offer; anything aimed at a replaced or closed offer is ignored.
  const handleTradeAction = (kind: TradeActionKind, offerNumber: number) => {
    const offer = careerHistory.clubTradeOffer;
    if (!offer || offer.number !== offerNumber) return;
    if (kind === 'review') { setActiveView('Trade Centre'); return; }
    if (kind === 'load-counter') {
      if (offer.reply.kind === 'counter') setTradePrefill({ rivalId: offer.rivalId, incomingId: offer.incomingId, outgoingId: offer.reply.outgoingId, offerNumber });
      setActiveView('Trade Centre');
      return;
    }
    if (simulationLock.current) return;
    if (kind === 'withdraw') { setCareerHistory((history) => withdrawClubTrade(history, phoneClock, offerNumber)); return; }
    if (kind === 'request-scout') { const next = requestTradeScout(tradeContext, offerNumber); if (next) setCareerHistory(next); return; }
    if (kind === 'request-medical') { const next = requestTradeMedical(tradeContext, offerNumber); if (next) setCareerHistory(next); return; }
    const done = confirmClubTrade(tradeContext, offerNumber);
    if (done) {
      setSelectedTeamState(done.team);
      setCareerHistory(done.history);
      setRotationPlan(normaliseRotation(done.team, rotation));
    }
  };
  const staffReviewDue = !employment?.outOfWork && (careerPhase !== 'Regular Season' || clubGameCount-phoneClock.clubGamesPlayed<=3);
  const staffDeadlineCount = staffReviewDue ? staffDealsEnding(routine.department,currentSeason).length : 0;
  const messages = [...boardObjectiveEmails(boardFinal??employment,selectedTeam.name,currency.boardLetter),...transferEmails(tradeContext, currency.exact),
    ...gmMessages(careerHistory, selectedTeam, phoneClock,{department:routine.department,due:staffReviewDue}, currency.exact)];
  const nextPlayoffFixture = outstanding.length === 0 && !champion
    ? pendingPlayoffs.find(involvesClub) : undefined;
  const preparationDue = Boolean(nextFixture || nextPlayoffFixture);
  // A single shortlist and the same scout reports follow a player between
  // contracted and free-agent pools. Refresh estimates from today's roster.
  const recruitmentFor = (pool: FreeAgentEntry[]): RecruitmentControls => ({
    history: careerHistory, department: routine.department, clock: phoneClock,
    onShortlist: id => setCareerHistory(previous => toggleRecruitmentShortlist(previous, pool, id)),
    onReport: (playerId, scoutId, focus) => setCareerHistory(previous => requestRecruitmentReport(previous, {
      playerId, scoutId, focus, market: pool, department: routine.department, season: currentSeason, gamesPlayed: phoneClock.clubGamesPlayed,
      requestedAt: !champion && preparationDue ? phoneClock : undefined, comparisonRoster:selectedTeam.roster,
    })),
  });
  const contractContext = { team: selectedTeam, clubs: teams, history: marketHistory, clock: phoneClock,
    offseason: Boolean(champion), blocked: Boolean(pendingMatch) || isSimulating || (!champion && !preparationDue) };
  const currentOffer = careerHistory.contractOffer;
  const activeNegotiationId = currentOffer && currentOffer.offseason === contractContext.offseason
    && contractNegotiationOpen(currentOffer, phoneClock, market) ? currentOffer.playerId : undefined;
  const clubFixtures = useMemo(() => seasonFixtures.filter(fixture =>
    fixture.homeTeamId === selectedTeam.id || fixture.awayTeamId === selectedTeam.id), [seasonFixtures, selectedTeam.id]);
  const datedClubFixtures=useMemo(()=>cupEnabled?[...clubFixtures,...cupFixtures.filter(f=>f.homeTeamId===selectedTeam.id||f.awayTeamId===selectedTeam.id)]
    .sort((a,b)=>(fixtureDays.get(a.id)??0)-(fixtureDays.get(b.id)??0)):clubFixtures,[cupEnabled,clubFixtures,cupFixtures,selectedTeam.id,fixtureDays]);
  const fixtureTurnarounds = cupEnabled ? new Map(datedClubFixtures.flatMap((f,i)=>{
    const previous=i>0?fixtureDays.get(datedClubFixtures[i-1].id):undefined,day=fixtureDays.get(f.id);
    return day!==undefined&&previous!==undefined&&day>previous?[[f.id,day-previous-1] as const]:[];
  })) : clubFixtureTurnarounds(leagueName, currentSeason, clubFixtures);
  const lastManagedPostseasonDay = [...playoffResults].reverse().find(game => involvesClub(game) && validPostseasonCondition(game.postseasonCondition))?.postseasonCondition?.day
    ?? fixtureDays.get(clubFixtures.at(-1)?.id ?? '');
  const nextPostseasonCondition = nextPlayoffFixture ? postseasonCondition(careerHistory.postseasonConditionVersion,
    leagueName, currentSeason, totalRounds, nextPlayoffFixture, lastManagedPostseasonDay) : undefined;
  const clearDays = nextFixture ? fixtureTurnarounds.get(nextFixture.id) : nextPostseasonCondition?.clearDays;
  const workloadPlans = careerHistory.workloadPlans?.season === currentSeason ? careerHistory.workloadPlans : undefined;
  const recoveryFor = (id: string | undefined) => Boolean(id && Array.isArray(workloadPlans?.recovery) && workloadPlans.recovery.includes(id));
  const recoveryFixture = recoveryFor(nextFixture?.id);
  const firstPlanningDate = futureClubFixtures[0] && fixtureDays.get(futureClubFixtures[0].id);
  const fixturesToPlan = futureClubFixtures.filter((fixture, index) => {
    const d = fixtureDays.get(fixture.id);
    return fixture.id === workloadFixtureFocus || (firstPlanningDate !== undefined && d !== undefined ? d <= firstPlanningDate + 6 : index < 3);
  }).map((fixture) => {
    const day = fixtureDays.get(fixture.id);
    const home = fixture.homeTeamId === selectedTeam.id;
    const rival = getTeam(home ? fixture.awayTeamId : fixture.homeTeamId, effectiveTeams);
    return { id: fixture.id, label: (day === undefined ? 'Round ' + fixture.round : fixtureDate(day)) + (home ? ' · vs ' : ' · at ') + rival.name,
      clearDays: fixtureTurnarounds.get(fixture.id) };
  });
  const detailedTraining = careerHistory.teamTraining;
  const detailedTrainingLog = Array.isArray(careerHistory.teamTrainingLog) ? careerHistory.teamTrainingLog : [];
  const trainingFixtureWindows = useMemo(() => {
    const windows = new Map<string, number[]>();
    let prior: number | undefined;
    for (const fixture of datedClubFixtures) {
      const day = fixtureDays.get(fixture.id);
      if (day !== undefined) {
        windows.set(fixture.id, trainingPrepDays(day, prior));
        prior = day;
      }
    }
    return windows;
  }, [datedClubFixtures, fixtureDays]);
  const prepFixture=activeCupClub??nextFixture;
  const nextTrainingDates = prepFixture ? trainingFixtureWindows.get(prepFixture.id) : undefined;
  const detailedThisFixture = Boolean(detailedTraining?.enabled && nextTrainingDates);
  const fixturesWithDates = datedClubFixtures.flatMap(fixture => {
    const day = fixtureDays.get(fixture.id);
    if (day === undefined) return [];
    const home = fixture.homeTeamId === selectedTeam.id;
    const other = getTeam(home ? fixture.awayTeamId : fixture.homeTeamId, effectiveTeams);
    return [{ day, label: (isArgentineCupFixture(fixture.id)?'Cup · vs ':home?'vs ':'at ') + other.name }];
  });
  const firstRegular = fixturesWithDates[0]?.day;
  const lastRegular = fixturesWithDates.at(-1)?.day;
  const nextOpening = scheduledRoundDay(leagueName, currentSeason + 1, 1);
  const lastRegularDay = scheduledRoundDay(leagueName,currentSeason,totalRounds)!;
  const datedPostseason = careerHistory.postseasonConditionVersion === 1;
  const seasonEndDay = datedPostseason ? completedPostseasonDay(1,lastRegularDay,playoffResults) : lastRegular;
  const playoffToday = careerPhase === 'Playoffs' ? postseasonWorldDay({version:careerHistory.postseasonConditionVersion,
    lastRegularDay,games:playoffResults,next:nextPostseasonCondition,playing:pendingMatch?.playoff ? pendingMatch.match.postseasonCondition : undefined,
    slot:routine.day,matchSlot:MATCH_DAY}) : undefined;
  // Offseason time must follow the actual championship, especially long series leagues.
  // Before the winner is known, the provisional block remains readable but cannot be booked on a dated career.
  const offseasonAfter = champion ? seasonEndDay : lastRegular;
  const offseasonBlock = offseasonAfter !== undefined && nextOpening !== undefined
    ? offseasonTrainingBlock(offseasonAfter, nextOpening) : undefined;
  const offseasonThrough = detailedTraining?.offseason?.season === currentSeason
    ? detailedTraining.offseason.through : (offseasonBlock?.start ?? 0) - 1;
  const trainingMin = firstRegular !== undefined ? firstRegular - MATCH_DAY : 0;
  const trainingMax = Math.max(offseasonBlock?.end ?? seasonEndDay ?? trainingMin, playoffToday ?? trainingMin);
  const matchTrainingDate = prepFixture && fixtureDays.get(prepFixture.id);
  const trainingToday = champion && offseasonBlock ? Math.min(offseasonBlock.end, Math.max(offseasonBlock.start, offseasonThrough + 1))
    : champion && datedPostseason && seasonEndDay !== undefined ? seasonEndDay
    : playoffToday ?? (cupDue && !activeCupClub ? cupNext[0]?.day : undefined) ?? nextTrainingDates?.[Math.floor(nextTrainingDates.length * routine.day / MATCH_DAY)] ?? matchTrainingDate
      ?? Math.min(trainingMax, (lastRegular ?? trainingMin) + 1);
  // Date-based field assignments survive quick simulation, reloads and season boundaries.
  useEffect(() => {
    if (!careerOpen || !missionsFor(careerHistory, selectedTeam.id).some(m => m.completedDay === undefined && m.dueDay <= trainingToday)) return;
    const world = transferWorld(selectedTeam, careerHistory, currentSeason, competitionClubs);
    setCareerHistory(previous => settleRegionalScouts(previous, selectedTeam.id, trainingToday, world));
  }, [careerOpen, careerHistory, selectedTeam, currentSeason, trainingToday, competitionClubs]);
  const bookRegionalScout = (country: Nation, scoutId: string, weeks: ScoutingWeeks, brief?:ScoutBrief) => {
    if (simulationLock.current || pendingMatch || isSimulating) return;
    const world = transferWorld(selectedTeam, careerHistory, currentSeason, competitionClubs);
    setCareerHistory(previous => launchRegionalScout({ team: selectedTeam, history: previous, department: routine.department,
      world, country, scoutId, weeks, season: currentSeason, today: trainingToday, brief }));
  };
  const matchesOnTrainingCalendar = new Map(fixturesWithDates.map(({day,label}) => [day,label]));
  if(datedPostseason) {
    // Display only actual recorded playoff fixtures and the existing next slot, not a guessed bracket calendar.
    for(const game of playoffResults.filter(involvesClub)) if(validPostseasonCondition(game.postseasonCondition)) {
      const home = game.homeTeamId===selectedTeam.id;
      const other=effectiveTeams.find(team=>team.id===(home?game.awayTeamId:game.homeTeamId));
      matchesOnTrainingCalendar.set(game.postseasonCondition.day,`Playoffs · ${home?'vs':'at'} ${other?.name??'Opponent'}`);
    }
    if(nextPlayoffFixture && nextPostseasonCondition) {
      const home=nextPlayoffFixture.homeTeamId===selectedTeam.id;
      const other=effectiveTeams.find(team=>team.id===(home?nextPlayoffFixture.awayTeamId:nextPlayoffFixture.homeTeamId));
      matchesOnTrainingCalendar.set(nextPostseasonCondition.day,`Playoffs · ${home?'vs':'at'} ${other?.name??'Opponent'}`);
    }
  }
  const canEditTraining = (day: number) => Number.isSafeInteger(day) && !matchesOnTrainingCalendar.has(day) && (
    (firstRegular !== undefined && lastRegular !== undefined && day >= trainingMin && day < lastRegular
      && careerPhase === 'Regular Season' && day >= trainingToday)
    || Boolean((!datedPostseason || champion) && offseasonBlock && day >= offseasonBlock.start && day <= offseasonBlock.end && day > offseasonThrough)
  );
  const minTrainingMonth = gameDateMonth(trainingMin);
  const maxTrainingMonth = gameDateMonth(trainingMax);
  const currentTrainingMonth = Math.max(minTrainingMonth, Math.min(maxTrainingMonth, gameDateMonth(trainingToday)));
  const chosenTrainingMonth = Math.min(maxTrainingMonth, Math.max(minTrainingMonth, trainingMonth ?? currentTrainingMonth));
  const trainingMonthData = activeView === 'Training' ? buildTeamTrainingMonth(chosenTrainingMonth, trainingToday,
    trainingMin, trainingMax, canEditTraining, matchesOnTrainingCalendar, detailedTraining) : undefined;
  const officeMap = careerHistory.boardDirectors;
  const activeDirectorOffice = employment && !employment.outOfWork && officeMap && Object.hasOwn(officeMap,selectedTeam.id)
    ? officeMap[selectedTeam.id] : undefined;
  const boardAppointment = directorOffice(activeDirectorOffice).pending;
  const nextBoardMeeting = boardAppointment?.season === currentSeason && !pendingMatch ? boardAppointment : undefined;
  const boardFixtureDate = nextFixture ? fixtureDays.get(nextFixture.id) : undefined;
  // Meeting slots before the next game, dated by this league's calendar. Only Britain plays to a weekly rhythm.
  const boardMeetingSlots = nextFixture ? directorSlots({ season: currentSeason, fixtureId: nextFixture.id },
    boardFixtureDate, nextTrainingDates, calendarMode === 'weekly') : [];
  const boardMeetingDue = Boolean(nextFixture && nextBoardMeeting?.fixtureId === nextFixture.id && nextBoardMeeting.day === routine.day);
  const storedGovernor = isNabl && careerHistory.nablGovernors && Object.hasOwn(careerHistory.nablGovernors,selectedTeam.id)
    ? careerHistory.nablGovernors[selectedTeam.id] : undefined;
  const activeGovernor = isNabl ? governorOffice(careerHistory,selectedTeam.id) : undefined;
  const upcomingBriefing = activeGovernor?.booking?.season===currentSeason && !pendingMatch ? activeGovernor.booking : undefined;
  const briefingDue = Boolean(nextFixture && upcomingBriefing?.fixtureId === nextFixture.id && upcomingBriefing.day === routine.day);
  const briefingSlots = isNabl && activeView==='Board & Finance' && careerPhase==='Regular Season'
    ? futureClubFixtures.slice(0,2).flatMap(fixture=>governorSlots(currentSeason,fixture.id,trainingFixtureWindows.get(fixture.id)??[],
      fixture.id===nextFixture?.id?routine.day:0)) : [];
  const briefingEvidence = isNabl&&activeView==='Board & Finance' ? governorEvidence(selectedTeam,standings) : undefined;
  const academyPrefix = `brit-academy-${selectedTeam.id}-`;
  // One academy per club in every league; every caller reads the same intake for this club and season.
  const clubAcademy = (history: CareerHistory) => academyFor(history.britishAcademy, selectedTeam, currentSeason,
    history.talentSeed ?? rngSeed, history.portraitCohort, academyNamesFor(leagueName, competitions[leagueName].teams));
  const academyMinutes = activeView === 'Board & Finance' ? results.filter(involvesClub).reduce((total,result) => {
    const box = result.homeTeamId===selectedTeam.id ? result.homeBoxScore : result.awayBoxScore;
    return total + (box ?? []).reduce((minutes,row) => minutes+(row.playerId.startsWith(academyPrefix) ? row.minutes : 0),0);
  },0) : 0;
  const meetingEvidence = employment ? directorMeetingEvidence(selectedTeam,employment,academyMinutes) : undefined;
  const shortTurnaround = clearDays !== undefined && clearDays < 3;
  const calendar = buildClubCalendar({
    season: currentSeason, today: trainingToday, league: leagueName, mode: calendarMode, phase: careerPhase, routine: pendingMatch?.preparedRoutine ?? routine,
    trainingFocus, team: selectedTeam, clubs: effectiveTeams,
    fixture: pendingMatch
      ? { id:pendingMatch.fixtureId, round: (activeCupClub ?? nextFixture ?? nextPlayoffFixture)?.round ?? currentRound,
          homeTeamId: pendingMatch.match.home.team.id, awayTeamId: pendingMatch.match.away.team.id, neutralVenue: pendingMatch.match.neutralVenue,
          calendarPurpose: (cupFixtures.find(f=>f.id===pendingMatch.fixtureId) ?? nextFixture ?? nextPlayoffFixture)?.calendarPurpose }
      : activeCupClub ?? nextFixture ?? nextPlayoffFixture,
    previousFixture: prepFixture && datedClubFixtures.filter(f=>(fixtureDays.get(f.id)??Infinity)<(fixtureDays.get(prepFixture.id)??-Infinity)).at(-1),
    followingFixture: activeCupClub ? datedClubFixtures.find(f=>(fixtureDays.get(f.id)??-Infinity)>(fixtureDays.get(activeCupClub.id)??Infinity)) : futureClubFixtures[1],
    dateFor: cupEnabled ? id=>fixtureDays.get(id) : undefined,
    cup: Boolean(activeCupClub||pendingMatch&&isArgentineCupFixture(pendingMatch.fixtureId)),
    recoveryFixture, recoveryFollowing: recoveryFor(futureClubFixtures[1]?.id),
    detailed: detailedThisFixture,
    meeting: nextBoardMeeting ? { ...nextBoardMeeting, name:directorFor(selectedTeam.id,nextBoardMeeting.role).name }
      : upcomingBriefing && { ...upcomingBriefing, name:governorFor(selectedTeam.id).name, title:'Governor' },
    inProgress: Boolean(pendingMatch), staffDeadlineCount,
    postseason: playoffToday !== undefined ? {today:playoffToday,fixtureDay:pendingMatch?.playoff ? pendingMatch.match.postseasonCondition?.day : nextPostseasonCondition?.day} : undefined,
  });
  // Read-only calendar: existing ledger dates and booked actions, not a fabricated bracket or new simulation state.
  const calendarEvents: DatedCalendarEvent[] = [];
  const calendarUndated: string[] = [];
  const purposeMatchTitle = (game: { homeTeamId: string; awayTeamId: string }) =>
    `${effectiveTeams.find(t => t.id === game.homeTeamId)?.name ?? game.homeTeamId} vs ${effectiveTeams.find(t => t.id === game.awayTeamId)?.name ?? game.awayTeamId}`;
  if (activeView === 'Schedule') {
    if (cupEnabled) {
      for (const row of argentineCalendarRows(argentineCup, focusMode==='My Team'?selectedTeam.id:undefined)) calendarEvents.push({
        id:row.fixture.id,day:row.fixture.day,purposes:row.purposes,title:purposeMatchTitle(row.fixture),
        detail:row.detail,destination:'argentineCup',
      });
      if (!argentineCup) calendarUndated.push('Argentine Cup fixtures confirmed after the first-half qualification checkpoint.');
    }
    for (const [index, result] of playoffResults.entries()) {
      if ((focusMode === 'League' || involvesClub(result)) && validPostseasonCondition(result.postseasonCondition)) {
        calendarEvents.push({ id: 'playoff-result-' + (result.fixtureId ?? index), day: result.postseasonCondition.day,
          purposes: fixtureCalendarPurposes({}, 'playoff'), title: purposeMatchTitle(result),
          result, detail: `${result.homeScore}–${result.awayScore} Final` });
      }
    }
    if (nextPlayoffFixture && nextPostseasonCondition && !playoffResults.some(result => coversFixture(result,nextPlayoffFixture))) {
      calendarEvents.push({ id: 'playoff-next-' + nextPlayoffFixture.id, day: nextPostseasonCondition.day,
        purposes: fixtureCalendarPurposes(nextPlayoffFixture, 'playoff'), title: purposeMatchTitle(nextPlayoffFixture),
        detail: 'Confirmed next postseason fixture' });
    } else if ((nextPlayoffFixture && !nextPostseasonCondition) || playoffResults.some(game => !validPostseasonCondition(game.postseasonCondition))) {
      calendarUndated.push('Undated playoff fixtures remain in Playoffs and Results.');
    }
    const deadlineDay = deadlineRound > 0 && deadlineRound <= totalRounds ? scheduledRoundDay(leagueName,currentSeason,deadlineRound) : undefined;
    if (deadlineDay !== undefined) calendarEvents.push({ id:'trade-deadline', day:deadlineDay,
      purposes:[{kind:'admin',label:'Transfer window'}], title:'Final eligible trade / transfer round',
      detail:`Round ${deadlineRound}. Registration and transfer rules govern eligibility; no clock time is assumed.` });
    if (nextBoardMeeting) calendarEvents.push({id:'board-meeting',day:nextBoardMeeting.date,
      purposes:[{kind:'admin',label:'Board meeting'}],title:directorFor(selectedTeam.id,nextBoardMeeting.role).name,detail:'Booked board appointment'});
    if (upcomingBriefing) calendarEvents.push({id:'governor-briefing',day:upcomingBriefing.date,
      purposes:[{kind:'admin',label:'Governor briefing'}],title:governorFor(selectedTeam.id).name,detail:'Booked governor briefing'});
    if (staffDeadlineCount > 0) {
      if (champion && seasonEndDay !== undefined) calendarEvents.push({id:'staff-expiry',day:seasonEndDay,
        purposes:[{kind:'admin',label:'Staff contracts'}],title:`${staffDeadlineCount} staff deal(s) end at season end`});
      else calendarUndated.push('Staff deals ending this season; date depends on the season finish.');
    }
    if (isNabl) calendarUndated.push(draftState && draftComplete(draftState) ? 'NABL draft completed; no recorded calendar date.'
      : draftState ? 'NABL draft in progress; no recorded calendar date.' : 'NABL draft opens after the Finals; exact date not confirmed.');
  }
  const calendarActivities = (day: number): DatedCalendarEvent[] => {
    if (matchesOnTrainingCalendar.has(day)) return [];
    const routineDay = calendar.days.find(entry => entry.date === day && (entry.kind === 'practice' || entry.kind === 'recovery'));
    const booked = day >= trainingMin && day <= trainingMax && detailedTraining?.enabled
      && (day < lastRegularDay || Boolean(champion && offseasonBlock && day >= offseasonBlock.start && day <= offseasonBlock.end))
      ? Object.keys(trainingForDay(detailedTraining, day)).length : 0;
    const reports = detailedTrainingLog.filter(entry => entry.day === day && !entry.playerId);
    if (reports.length || booked || routineDay) return [{ id:'training-'+day, day,
      purposes:[{kind:'training',label:'Training / recovery'}],
      title: reports.length ? 'Completed team training' : booked ? `${booked} planned team session(s)` : routineDay!.label,
      detail: reports.length ? reports.map(report => report.title).join(' · ') : undefined }];
    return [];
  };
  const arenaDay = careerPhase === 'Offseason' && (offseasonBlock || datedPostseason) ? trainingToday
    : careerPhase === 'Regular Season' && nextFixture && boardFixtureDate !== undefined ? trainingToday
    : playoffToday ?? calendar.days[0]?.date ?? lastRegularDay;
  const arena = venueAt(careerHistory.arenas?.[selectedTeam.id] ?? openingArena(),selectedTeam,leagueName,arenaDay);
  const sponsorSeats = arenaCapacity(selectedTeam, leagueName, arena.levels.seating, arena.site.extraSeats);
  const sponsorMarket = useMemo<SponsorMarket>(()=>({ seed: rngSeed, season: currentSeason, clubId: selectedTeam.id, competition: leagueName, reputation: selectedTeam.reputation,
    seats: sponsorSeats, attendance: arena.last?.attendance, played: phoneClock.clubGamesPlayed, total: clubGameCount, today: trainingToday }),
  [rngSeed,currentSeason,selectedTeam.id,leagueName,selectedTeam.reputation,sponsorSeats,arena.last?.attendance,phoneClock.clubGamesPlayed,clubGameCount,trainingToday]);
  useEffect(()=>{
    if(!careerOpen||pendingMatch||isSimulating)return;
    const current=careerHistory.arenas?.[selectedTeam.id];
    if(!current||settleSponsorNegotiations(current.partners,sponsorMarket)===current.partners)return;
    setCareerHistory(previous=>{
      const raw=previous.arenas?.[selectedTeam.id];
      if(!raw)return previous;
      const partners=settleSponsorNegotiations(raw.partners,sponsorMarket);
      if(partners===raw.partners)return previous;
      return {...previous,arenas:{...previous.arenas,[selectedTeam.id]:{...raw,partners}}};
    });
  },[careerOpen,pendingMatch,isSimulating,careerHistory.arenas,selectedTeam.id,sponsorMarket]);
  // The same sold places stay the same object, so a court on screen is not rebuilt after every game.
  const soldPlaces = JSON.stringify(Object.fromEntries(Object.entries(careerHistory.arenas ?? {}).map(([id, { partners }]) => [id, heldSpots(partners, currentSeason)])));
  const partnerDeals = useMemo<PartnerDeals>(() => {
    const clubs: PartnerDeals['clubs'] = JSON.parse(soldPlaces);
    return { clubs, replays: clubs[selectedTeam.id]?.replays };
  }, [soldPlaces, selectedTeam.id]);
  const userGameResult = [...results].reverse().find((result) => result.homeTeamId === selectedTeam.id || result.awayTeamId === selectedTeam.id) ?? null;
  const boardConfidence = employment ? Math.max(0,Math.min(100,employment.confidence +
    (employment.outOfWork ? 0 : boardRelationshipEffect(activeDirectorOffice)))) : calculateBoardConfidence({
    standings,
    selectedTeamId: selectedTeam.id,
    latestUserGame: userGameResult,
    results,
    selectedTeam,
  });
  const diagnostics = useMemo(() => calculateSimulationDiagnostics(results, selectedTeam.id), [results, selectedTeam.id]);
  const tiredCount = selectedTeam.roster.filter((player) => (player.fatigue ?? 0) >= 65).length;
  const injuredCount = selectedTeam.roster.filter((player) => Boolean(player.injury)).length;
  const developmentReady = selectedTeam.roster.filter((player) => (player.developmentProgress ?? 0) >= 75 && player.overall < player.potential).length;
  const managerTasks: ManagerTask[] = [];
  if(sponsorNegotiations(arena.partners,sponsorMarket).some(row=>row.reply&&!row.closed&&row.reply!=='walked'))
    managerTasks.push({view:'Board & Finance',text:'Sponsor negotiation response ready. Review the terms in Sponsors.'});
  if (requests.length) managerTasks.push({ view: 'Dressing room', text: requests.length === 1
    ? selectedTeam.roster.find(p => p.id === requests[0])!.name + ' has requested a transfer'
    : requests.length + ' players have requested transfers' });
  if (transfers.bids.length || transfers.offer || transfers.races.length) managerTasks.push({ view: 'Transfer market',
    text: transfers.bids.length ? transfers.bids.length + (transfers.bids.length === 1 ? ' bid for your players' : ' bids for your players')
      : !transfers.offer ? 'Review active rival bids' : 'Review your ' + (transfers.offer?.kind === 'loan' ? 'loan' : 'transfer') + ' negotiation' });
  if (upcomingBriefing) managerTasks.push({ view: 'Board & Finance',
    text: `Governor briefing: ${governorFor(selectedTeam.id).name} · ${fixtureDate(upcomingBriefing.date,true)}.` });
  if (nextBoardMeeting) managerTasks.push({ view: 'Board & Finance',
    text: `Board meeting: ${directorFor(selectedTeam.id,nextBoardMeeting.role).name} · ${fixtureDate(nextBoardMeeting.date,true)}.` });
  if (tiredCount) managerTasks.push({ view: 'Training', text: `${tiredCount} player${tiredCount === 1 ? '' : 's'} on fatigue watch` });
  if (injuredCount) managerTasks.push({ view: 'Tactics', text: `${injuredCount} injured player${injuredCount === 1 ? ' needs' : 's need'} their minutes managed` });
  if (developmentReady) managerTasks.push({ view: 'Development', text: `${developmentReady} prospect${developmentReady === 1 ? '' : 's'} near OVR growth` });
  const boardTask = employment?.wageReview?.status === 'Open' ? `Board payroll deadline: end of league game ${employment.wageReview.deadline}.`
      : employment?.wageReview?.status === 'Missed' ? 'Board payroll deadline missed. Review contracts and bring wages back under the ceiling.'
      : employment?.wageReview?.status === 'Deferred' ? 'The board deferred the payroll deadline. Any unresolved savings carry into next season.'
      : employment?.review === 'Warning' || employment?.review === 'Review' ? 'The board has formally raised concerns. Read its review in Board & Finance.'
      : !employment && boardConfidence < 55 ? 'Board confidence is below 55%' : null;
  if (boardTask) managerTasks.push({ view: ['Open', 'Missed'].includes(employment?.wageReview?.status ?? '') ? 'Contracts' : 'Board & Finance', text: boardTask });
  const seasonObjective = employment ? { title: 'Board win target', targetRank: 0,
    summary: `${employment.wins} regular-season win${employment.wins === 1 ? '' : 's'} against a target of ${employment.targetWins} · ${employment.review}` }
    : getSeasonObjective(selectedTeam.reputation);
  const goalStandings = conferenceTables?.[getNablClub(selectedTeam.id)?.conference ?? 'East'] ?? standings;
  const objectiveProgress = employment ? Math.min(100, employment.wins / employment.targetWins * 100)
    : getObjectiveProgress(goalStandings, selectedTeam.id, seasonObjective.targetRank);
  const scheduleFixtures = focusMode === 'My Team' ? clubFixtures : seasonFixtures;
  const nextHomeTeam = nextFixture ? getTeam(nextFixture.homeTeamId, effectiveTeams) : null;
  const nextAwayTeam = nextFixture ? getTeam(nextFixture.awayTeamId, effectiveTeams) : null;
  const opponent = nextHomeTeam?.id === selectedTeam.id ? nextAwayTeam : nextHomeTeam;
  const opponentPreviousFixture = nextFixture && opponent
    ? seasonFixtures.filter((fixture) => fixture.round < nextFixture.round
      && (fixture.homeTeamId === opponent.id || fixture.awayTeamId === opponent.id)).at(-1) : undefined;
  const opponentTurnaround = nextFixture && opponentPreviousFixture
    ? restBetweenFixtures(fixtureDays.get(opponentPreviousFixture.id), fixtureDays.get(nextFixture.id)) : undefined;
  const preparedForOdds = nextFixture ? prepareDatedMatch({ team: selectedTeam, routine, manualFocus: trainingFocus, clearDays,
    recoveryFixture, dates: nextTrainingDates, plan: detailedTraining, log: detailedTrainingLog }) : null;
  const preparedTeam = preparedForOdds?.team ?? selectedTeam;
  const firstFixture = currentSeason === 1 ? openingFixture(seasonFixtures, selectedTeam.id) : undefined;
  const weekChoice = firstFixture && careerHistory.firstWeek?.fixtureId === firstFixture.id ? careerHistory.firstWeek : undefined;
  const firstWeekOnDashboard = firstFixture && nextFixture?.id === firstFixture.id && weekChoice?.choice !== 'skip';
  const firstWeekResult = firstFixture && weekChoice && weekChoice.choice !== 'skip' && !weekChoice.reviewed ? results.find(
    (result) => coversFixture(result, firstFixture),
  ) : undefined;
  const normalPreview = resolveLineup(preparedTeam, rotation, routine, clearDays);
  const previewLineup = nextFixture
    ? lineupForOpeningChoice(preparedTeam, normalPreview, nextFixture.id, weekChoice, routine.department, rotation)
    : normalPreview;
  const chooseFirstWeek = (firstWeek: FirstWeekChoice) => setCareerHistory((current) => ({ ...current, firstWeek }));
  const preparationEdge = getPreparationEdge(preparedForOdds?.routine.completed ?? [],careerHistory.managerProfile);
  const nextMatchup = nextHomeTeam && nextAwayTeam
    ? calculateWinProbability(
      nextHomeTeam.id === selectedTeam.id ? preparedTeam : nextHomeTeam,
      nextAwayTeam.id === selectedTeam.id ? preparedTeam : nextAwayTeam,
      {
        homeTactics: nextHomeTeam.id === selectedTeam.id ? tactics : careerCpuTactics(careerHistory.difficulty, nextHomeTeam, preparedTeam),
        awayTactics: nextAwayTeam.id === selectedTeam.id ? tactics : careerCpuTactics(careerHistory.difficulty, nextAwayTeam, preparedTeam),
        homeRotation: nextHomeTeam.id === selectedTeam.id ? previewLineup : null,
        awayRotation: nextAwayTeam.id === selectedTeam.id ? previewLineup : null,
        homePreparation: nextHomeTeam.id === selectedTeam.id ? preparationEdge : undefined,
        awayPreparation: nextAwayTeam.id === selectedTeam.id ? preparationEdge : undefined,
      },
    ) : null;
  const nextMatchupLabel = nextMatchup?.matchupLabel ?? null;
  const nextMatchupOdds = nextMatchup && nextHomeTeam && nextAwayTeam
    ? `Win odds: ${nextHomeTeam.shortName} ${(nextMatchup.homeWinProbability * 100).toFixed(1)}% · ${nextAwayTeam.shortName} ${(nextMatchup.awayWinProbability * 100).toFixed(1)}%`
    : null;

  useEffect(() => {
    if (import.meta.env.DEV && diagnostics.games > 0) {
      console.info('[Sim Diagnostics]', diagnostics);
    }
  }, [diagnostics]);

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.info('[Sim Harness 500 games]', runSimulationHarness(500, rngSeed));
    }
  }, [rngSeed]);

  useEffect(() => {
    if (!simNotice) return;
    const timer = window.setTimeout(() => setSimNotice(null), 900);
    return () => window.clearTimeout(timer);
  }, [results, playoffResults, simNotice]);

  function closeMobileNav() {
    if (!mobileNavOpen) return;
    setMobileNavOpen(false);
    if (mobileNavToggle.current?.getClientRects().length) {
      mobileNavToggle.current.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }

  function openMainMenu(page: TitlePage = 'title') {
    closeMobileNav();
    if (simulationLock.current || setupLock.current) return;
    titleFromSetup.current = activeView === 'Team Select' || activeView === 'Manager Setup';
    setTitlePage(page);
    setActiveView('Landing');
  }

  // The club setup and solo careers may have changed which opening names are showing.
  function resumeCareer(history = careerHistory) {
    skipCareerWrite.current = true;
    showOpeningNames(history.portraitCohort?.openingNames, history.portraitCohort?.talentBalance);
    setActiveView('Dashboard');
  }

  function beginClubSetup() {
    // No mutation to the active career until the GM confirms by taking a club.
    if (simulationLock.current) return;
    showOpeningNames(2,2);
    setSetupLeague(leagueName);
    setSetupDifficulty(defaultCareerDifficulty);
    setSetupError(null);
    setOfferTeam(null);
    setReturnClubId(null);
    setReturnToCustom(false);
    setSetupProfile(defaultNewProfile());
    setActiveView('Manager Setup');
  }

  function handleExportSave(raw = currentSaveRaw.current) {
    if (!raw) {
      setSimNotice('No save found to export.');
      return;
    }
    const blob = new Blob([raw], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `hardwood-champions-save-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setSimNotice('Save exported.');
  }

  function applyCareer(loaded: LocalSeasonSave, selection: CareerSelection | null, name: string | null) {
    const save = resumePortraitCohort(loaded);
    showOpeningNames(save.careerHistory.portraitCohort?.openingNames, save.careerHistory.portraitCohort?.talentBalance);
    activeSlot.current = selection;
    setActiveCareerName(name);
    setLaunchNotice(null);
    const team = lockRosterContracts(save.selectedTeamState?.id === save.selectedTeamId
      ? save.selectedTeamState : getTeam(save.selectedTeamId));
    const nextSeed = save.rngSeed > 0 ? save.rngSeed : generateSeed();
    setTalkTarget(undefined);
    setMarketLink(undefined);
    setTradePrefill(undefined);
    setSelectedTeamId(save.selectedTeamId);
    setSelectedTeamState(team);
    setRotationPlan(normaliseRotation(team, save.rotationPlan ?? createDefaultRotation(team)));
    setCareerHistory(openingBoardHistory(establishMarketBaseline(save.careerHistory, team), team, save.currentSeason, save.results));
    setCurrentSeason(save.currentSeason);
    setPendingMatch(save.pendingMatch);
    setResults(save.results);
    setPlayoffResults(save.playoffResults);
    setLatestConditionReport(save.latestConditionReport);
    setLatestDevelopmentReport(save.latestDevelopmentReport);
    setTactics(save.tactics);
    setTrainingFocus(save.trainingFocus);
    setRoutine(save.managerRoutine);
    setRngSeed(nextSeed);
    resetSimulationRng(nextSeed, save.rngCalls);
    currentSaveRaw.current = encodeLocalSeasonSave(save);
    setSavedAt(save.savedAt);
    setConfirmedKit(save.selectedTeamState?.kit);
    setSaveWarning(null);
    setHasCareer(true);
    resumeCareer(save.careerHistory);
  }

  async function loadFromMenu(save: LocalSeasonSave, name: string | null) {
    if (!validCareerClub(save)) throw new Error('This career uses an unknown club slot. Nothing was replaced.');
    await writeQueue.current;
    if (name !== null) {
      const stored = await addNamedCareer(save, name);
      applyCareer(save, stored.selection, stored.card.name);
    } else {
      try { await useLegacyCareer(); }
      catch (error) { if (activeSlot.current || !storageNotice) throw error; }
      applyCareer(save, null, null);
    }
  }

  async function openNamedFromMenu(id: string) {
    await writeQueue.current;
    const stored = await openNamedCareer(id, validCareerClub);
    applyCareer(stored.save, stored.selection, stored.card.name);
  }

  async function copyCurrentFromMenu(name: string) {
    const current = currentSaveRaw.current;
    const save = current && decodeLocalSeasonSave(current);
    if (!save) throw new Error('No readable current career to copy.');
    await loadFromMenu(save, name);
  }

  async function confirmNewClub(team: Team, openingRoutine: ManagerRoutine, name: string, managerProfile:ManagerProfile) {
    if (setupLock.current) return;
    setupLock.current = true;
    setSetupSaving(true);
    setSetupError(null);
    const seed = generateSeed() || 1;
    team = openingManagedPreferences(team);
    // New careers draw from the widened third-donor face bank. Resumed careers
    // keep the cohort they were saved with, so established faces never change.
    const portraitCohort: CareerPortraits = { version: 1, seed, firstSeason: 1, faces: 3, worldBankFrom: 1, namesFrom: 1, openingNames: 2, talentBalance: 2 };
    const fresh: LocalSeasonSave = {
      version: SAVE_VERSION, currentSeason: 1, careerPhase: 'Regular Season',
      careerHistory: recordAppointmentWelcome(openingBoardHistory(establishMarketBaseline({
        ...createEmptyCareerHistory(), managerProfile:readManagerProfile(managerProfile), difficulty: setupDifficulty, talentSeed: seed, peakForecastVersion:1, postseasonConditionVersion:1, portraitCohort, freeAgentMarket: openingFreeAgentMarket(portraitCohort),
        competitionRulesId: competitions[leagueForClub(team.id)].id, clubBudgetVersion: 1,
        ...(leagueForClub(team.id)==='APL'?{argentineCupVersion:1 as const}:{}) }, team), team, 1, []),team,1,openingRoutine.department),
      rngSeed: seed, rngCalls: 0,
      playoffResults: [], results: [], selectedTeamId: team.id, selectedTeamState: team,
      rotationPlan: createDefaultRotation(team), latestConditionReport: [], latestDevelopmentReport: [],
      tactics: {...defaultTactics,offensiveRotation:'Balanced read & react'}, savedAt: new Date().toISOString(), trainingFocus: 'Balanced',
      managerRoutine: openingRoutine, pendingMatch: null,
    };
    try {
      await loadFromMenu(fresh, name);
      if (guidePreference() === null) { setGuidePreference('pending'); setGuideOffered(true); }
    } catch (error) {
      setSetupError(namedSaveError(error));
    } finally {
      setupLock.current = false;
      setSetupSaving(false);
    }
  }

  function handleSelectTeam(teamId: string) {
    setReturnClubId(null);
    setSetupError(null);
    setReturnToCustom(false);
    setOfferTeam(lockRosterContracts(getTeam(teamId)));
  }

  function handleCreateManagerProfile(profile:ManagerProfile){
    if(pendingMatch||simulationLock.current)return;
    const valid=readManagerProfile(profile);
    if(!valid||valid.startSeason!==currentSeason||valid.background!=='rookie'||valid.experience!==0)return;
    setCareerHistory(history=>readManagerProfile(history.managerProfile)?history:{...history,managerProfile:valid});
  }
  function handleAllocateManagerPoint(skill:ManagerSkill,spent:number){
    if(pendingMatch||simulationLock.current)return;
    setCareerHistory(history=>{
      const next=allocateManagerPoint(history.managerProfile,skill,spent);
      return next?{...history,managerProfile:next}:history;
    });
  }

  function handleRenewContract(action: RenewalAction) {
    if (pendingMatch || simulationLock.current) return;
    const next = applyRenewal(selectedTeam, careerHistory, currentSeason, action);
    if (!next) return;
    setSelectedTeamState(next.team);
    setCareerHistory(next.history);
  }

  function handlePlayerTalk(id: string, action: TalkAction, serial: number, partner?: string) {
    if (pendingMatch || simulationLock.current) return;
    const next = holdTalk(selectedTeam, careerHistory, currentSeason, phoneClock.clubGamesPlayed, id,
      action, serial, preparationDue, partner);
    if (!next) return;
    setSelectedTeamState(next.team);
    setCareerHistory(next.history);
  }

  function handlePlayerStyleTalk(id:string,target:OffensiveRole,approach:StyleApproach,serial:number) {
    if(pendingMatch||simulationLock.current)return;
    const next=discussOffensiveStyle(selectedTeam,careerHistory,currentSeason,phoneClock.clubGamesPlayed,id,target,approach,serial);
    if(!next)return;
    setSelectedTeamState(next.team);
    setCareerHistory(next.history);
  }

  function handleReleasePlayer(playerId: string) {
    if (pendingMatch) return;
    const transfer = releaseToMarket(selectedTeam, careerHistory, playerId);
    if (!transfer) return;
    setSelectedTeamState(transfer.team);
    setCareerHistory(recordFanMove(transfer.history, selectedTeam, transfer.team, playerId, currentSeason));
  }

  function handleChangePlayerPosition(playerId: string, position: Player['position']) {
    setSelectedTeamState((currentTeam) => ({
      ...currentTeam,
      roster: currentTeam.roster.map((player) => (player.id === playerId ? { ...player, position } : player)),
    }));
  }

  function handleCreateCustomTeam(input: {
    baseTeamId: string;
    name: string;
    city: string;
    shortName: string;
    tier: 'Top' | 'Mid' | 'Bottom';
    primaryColor: string;
    secondaryColor: string;
    tertiaryColor: string;
    logoUrl: string;
    miniLogoUrl?: string;
    kit: NonNullable<Team['kit']>;
    brand: NonNullable<Team['brand']>;
  }) {
    const baseTeam = getTeam(input.baseTeamId);
    const tierReputation = input.tier === 'Top' ? 82 : input.tier === 'Mid' ? 72 : 62;
    const overallDelta = input.tier === 'Top' ? 4 : input.tier === 'Mid' ? 0 : -4;
    const customTeam = lockRosterContracts({
      ...baseTeam,
      id: baseTeam.id,
      name: input.name,
      city: input.city,
      shortName: input.shortName.toUpperCase().slice(0, 3),
      primaryColor: input.primaryColor,
      secondaryColor: input.secondaryColor,
      tertiaryColor: input.tertiaryColor,
      logoUrl: input.logoUrl,
      miniLogoUrl: input.miniLogoUrl,
      kit: normalizeClubKit(input.kit, baseTeam.id, input.primaryColor),
      brand: normalizeClubBrand(input.brand, input),
      reputation: tierReputation,
      identity: `${input.tier} tier expansion club`,
      legacyStory: `${input.name} are a newly-controlled custom franchise slot.`,
      roster: baseTeam.roster.map((player) => ({
        ...player,
        overall: Math.max(55, Math.min(92, player.overall + overallDelta)),
        potential: Math.max(player.overall + overallDelta + 2, Math.min(95, player.potential + overallDelta)),
      })),
    });
    setReturnClubId(null);
    setSetupError(null);
    setReturnToCustom(true);
    setOfferTeam(customTeam);
  }

  function changeWorkload(fixtureId: string, limits?: FixtureWorkload, mode?: 'normal' | 'recovery') {
    if (simulationLock.current || !futureClubFixtures.some(({ id }) => id === fixtureId)) return;
    setCareerHistory((previous) => {
      const old = previous.workloadPlans?.season === currentSeason ? previous.workloadPlans : undefined;
      const recovery = new Set(Array.isArray(old?.recovery) ? old.recovery : []);
      if (mode === 'recovery') recovery.add(fixtureId);
      else if (mode === 'normal') recovery.delete(fixtureId);
      const plans = { ...old?.limits };
      if (limits !== undefined) {
        const valid = normaliseWorkload(limits, selectedTeam, quarterLength(rules) * regulationPeriods(rules));
        if (Object.keys(valid).length) plans[fixtureId] = valid;
        else delete plans[fixtureId];
      }
      return { ...previous, workloadPlans: { season: currentSeason, limits: plans, recovery: [...recovery] } };
    });
  }

  function openTrainingDay(day: number) {
    setTrainingMonth(gameDateMonth(day));
    setTrainingSelectedDate(day);
    setActiveView('Training');
  }

  function editTrainingBlock(day: number, period: TrainingPeriod, block?: TrainingBlock) {
    if (simulationLock.current || !canEditTraining(day)) return;
    if (block && (!Object.hasOwn(teamTrainingSessions, block.session) || !teamTrainingIntensities.includes(block.intensity))) return;
    if (block?.coachId && !teamTrainingCoachChoices(routine.department, block.session).some(coach => coach.id === block.coachId)) return;
    setCareerHistory(previous => {
      const slots = { ...trainingForDay({ ...emptyTeamTrainingPlan, ...previous.teamTraining, enabled: true }, day) };
      if (block) {
        for (const other of TRAINING_PERIODS) {
          if (other !== period && (block.session === 'rest' || slots[other]?.session === 'rest'
            || block.session === 'recovery' && slots[other]?.session === 'recovery')) delete slots[other];
        }
        slots[period] = block;
      } else delete slots[period];
      return { ...previous, teamTraining: setTrainingDay(previous.teamTraining, day, slots) };
    });
  }

  function assignIndividualTraining(day: number, playerId: string, assignment?: PlayerTrainingAssignment) {
    if (simulationLock.current || !canEditTraining(day) || !selectedTeam.roster.some(player => player.id === playerId)) return;
    if (assignment && (!trainingTarget(assignment.target) || !TRAINING_PERIODS.includes(assignment.period)
      || !teamTrainingIntensities.includes(assignment.intensity))) return;
    setCareerHistory(previous => {
      const plan = { ...emptyTeamTrainingPlan, ...previous.teamTraining, enabled: true };
      if (Object.values(trainingForDay(plan, day)).some(block => block?.session === 'rest')) return previous;
      const assignments = { ...individualTrainingForDay(plan, day) };
      if (assignment) assignments[playerId] = assignment;
      else delete assignments[playerId];
      return { ...previous, teamTraining: setIndividualDay(plan, day, assignments) };
    });
  }

  function applyCalendarPreset(preset: TrainingPresetId, repeat?: boolean) {
    if (simulationLock.current || !lockedTrainingPreset(preset)) return;
    setCareerHistory(previous => ({
      ...previous, teamTraining: applyTrainingMonth(previous.teamTraining, preset, chosenTrainingMonth, canEditTraining, repeat),
    }));
  }

  function offseasonWork(through: number) {
    if (!champion || !offseasonBlock || through <= offseasonThrough) return null;
    const end = Math.min(through, offseasonBlock.end);
    const start = Math.max(offseasonBlock.start, offseasonThrough + 1);
    if (end < start) return null;
    const days = Array.from({ length: end - start + 1 }, (_, i) => start + i);
    const completed = runTrainingDays({ team: selectedTeam, days, plan: detailedTraining, log: detailedTrainingLog,
      department: routine.department, phase: 'offseason' });
    return { team: completed.team, history: { ...careerHistory, teamTrainingLog: completed.log,
      teamTraining: { ...emptyTeamTrainingPlan, ...detailedTraining, offseason: { season: currentSeason, through: end } } } };
  }

  function advanceOffseasonTraining() {
    if (simulationLock.current || pendingMatch) return;
    const work = offseasonWork(offseasonThrough + 7);
    if (work) { setSelectedTeamState(work.team); setCareerHistory(work.history); }
  }

  function updateDirectorOffice(office: NonNullable<typeof activeDirectorOffice>) {
    setCareerHistory(previous => ({ ...previous,
      boardDirectors: { ...previous.boardDirectors, [selectedTeam.id]: office } }));
  }

  function handleBookBoardMeeting(role: DirectorRole, day: number) {
    const slot = boardMeetingSlots.find(item => item.day === day);
    if (!employment || employment.outOfWork || !slot || pendingMatch || simulationLock.current) return;
    const next = bookDirectorMeeting(activeDirectorOffice,role,slot,routine.day);
    if (next) updateDirectorOffice(next);
  }

  function handleBookGovernor(target: GovernorSlot) {
    if (!activeGovernor || !nextFixture || pendingMatch || simulationLock.current) return;
    const office = bookGovernorMeeting(activeGovernor,target,briefingSlots,{ season:currentSeason,fixtureId:nextFixture.id,day:routine.day });
    if (office) setCareerHistory(history=>withGovernorOffice(history,selectedTeam.id,office));
  }

  function handleGovernorBriefing(action: GovernorAction, brief?: { stance:GovernorStance; priority:GovernorPriority }) {
    if (!activeGovernor || !upcomingBriefing || !nextFixture || simulationLock.current || pendingMatch) return;
    if (action==='Advance') { if (briefingDue) handleAdvanceDay(); return; }
    const fixtureId = action==='Cancel' ? upcomingBriefing.fixtureId : nextFixture.id;
    const day = fixtureId===nextFixture.id ? routine.day : -1;
    const office = resolveGovernorMeeting(activeGovernor,selectedTeam.id,{ season:currentSeason,fixtureId,day },action,brief,briefingEvidence);
    if (!office) return;
    setCareerHistory(history=>withGovernorOffice(history,selectedTeam.id,office));
    if (action!=='Cancel') progressPrep(action==='Attend');
  }

  function progressPrep(attending: boolean) {
    const prepared = runDatedPrepStep({ team: selectedTeam,
      routine:attending && !detailedThisFixture ? meetingTrainingRoutine(routine) : routine,
      manualFocus:trainingFocus,clearDays,recoveryFixture,dates:nextTrainingDates,plan:detailedTraining,log:detailedTrainingLog });
    setSelectedTeamState(prepared.team);
    setRoutine({ ...prepared.routine,training:routine.training });
    if (prepared.log!==detailedTrainingLog) setCareerHistory(previous=>({ ...previous,teamTrainingLog:prepared.log }));
  }

  function handleAdvanceDay(action: MeetingAction = 'Advance', agenda?: MeetingAgenda) {
    if(cupCheckpoint){setActiveView('Argentine cup');return;}
    if (simulationLock.current || pendingMatch || !preparationDue || routine.day>=MATCH_DAY) return;
    const changed = nextFixture && resolveDirectorMeeting(activeDirectorOffice, { season:currentSeason,fixtureId:nextFixture.id,
      day:routine.day },action,meetingEvidence,agenda);
    if (action!=='Advance' && !changed) return;
    if (changed) updateDirectorOffice(changed);
    if (action==='Cancel') return;
    const missed = activeGovernor && nextFixture && resolveGovernorMeeting(activeGovernor,selectedTeam.id,
      { season:currentSeason,fixtureId:nextFixture.id,day:routine.day },'Advance');
    if (missed) setCareerHistory(history=>withGovernorOffice(history,selectedTeam.id,missed));
    progressPrep(action==='Attend');
  }

  function createBatchState(settleMarket = true) {
    const history = settleMarket ? clearUnansweredBids(careerHistory, selectedTeam, teams, currentSeason) : careerHistory;
    if (history !== careerHistory) setCareerHistory(history);
    return {
      marketHistory: history,
      communications: history.gmCommunications,
      clubGames: phoneClock.clubGamesPlayed,
      gateFormResults: results,
      lastManagedPostseasonDay,
      rivalWorkload: history.rivalWorkload,
      arenas: history.arenas,
      matchdayReceipts: readGateLedger(history),
      directorOffice: activeDirectorOffice,
      governorOffice: storedGovernor,
      trainingLog: detailedTrainingLog,
      managedTeam: selectedTeam, routine, conditionReport: latestConditionReport, developmentReport: latestDevelopmentReport,
      clubs: applyRivalRosters(mergeTeamState(teams, selectedTeam), history, currentSeason, selectedTeam.id),
    };
  }

  function startFixture(fixture: Fixture, state: ReturnType<typeof createBatchState>, tipOffOnly = false) {
    const homeIsUser = fixture.homeTeamId === selectedTeam.id;
    const awayIsUser = fixture.awayTeamId === selectedTeam.id;
    const regularDay = fixtureDays.get(fixture.id);
    const postseason = regularDay === undefined ? postseasonCondition(state.marketHistory.postseasonConditionVersion,
      leagueName, currentSeason, totalRounds, fixture, homeIsUser || awayIsUser ? state.lastManagedPostseasonDay : undefined) : undefined;
    const fixtureRest = postseason?.clearDays ?? fixtureTurnarounds.get(fixture.id);
    const dates = trainingFixtureWindows.get(fixture.id);
    const prepared = homeIsUser || awayIsUser ? prepareDatedMatch({ team: state.managedTeam, routine: state.routine,
      manualFocus: trainingFocus, clearDays: fixtureRest, recoveryFixture: recoveryFor(fixture.id),
      dates, plan: detailedTraining, log: state.trainingLog }) : null;
    const edge = { ...getPreparationEdge(prepared?.routine.completed ?? [],state.marketHistory.managerProfile),
      ...(prepared ? { playCoach: coachPlayProfile(prepared.routine.department) } : {}) };
    const lineup = prepared ? lineupForOpeningChoice(prepared.team, resolveLineup(prepared.team, rotation, prepared.routine, fixtureRest),
      fixture.id, weekChoice, prepared.routine.department, rotation) : null;
    const day = postseason?.day ?? regularDay;
    const rival = (id: string) => prepareRival(squadForRound(getTeam(id, state.clubs), state.marketHistory,
      currentSeason, regularDay === undefined ? undefined : isArgentineCupFixture(fixture.id)?currentRound:fixture.round), state.rivalWorkload, currentSeason, day, { injuries: true });
    const home = homeIsUser && prepared ? { team: prepared.team, rotation: lineup }
      : rival(fixture.homeTeamId);
    const away = awayIsUser && prepared ? { team: prepared.team, rotation: lineup }
      : rival(fixture.awayTeamId);
    const match = startMatch(applyRivalryChemistry(home.team, state.marketHistory), applyRivalryChemistry(away.team, state.marketHistory), {
        homeTactics: homeIsUser ? tactics : careerCpuTactics(state.marketHistory.difficulty,home.team,away.team,home.rotation),
        awayTactics: awayIsUser ? tactics : careerCpuTactics(state.marketHistory.difficulty,away.team,home.team,away.rotation),
        homeRotation: home.rotation,
        awayRotation: away.rotation,
        homeRolePreferences: homeIsUser ? true : undefined,
        awayRolePreferences: awayIsUser ? true : undefined,
        homePreparation: homeIsUser ? edge : undefined,
        awayPreparation: awayIsUser ? edge : undefined,
        competitionRulesId: rules,
        neutralVenue: fixture.neutralVenue,
        collectShotQuality: Boolean(prepared),
        collectImpact: Boolean(prepared),
        collectSpots: Boolean(prepared),
        enablePlaybook: Boolean(prepared),
        collectPlaybook: Boolean(prepared),
        tipOffOnly,
        onCourtFatigue: true,
        homeWorkload: homeIsUser ? workloadPlans?.limits?.[fixture.id] ?? {} : undefined,
        awayWorkload: awayIsUser ? workloadPlans?.limits?.[fixture.id] ?? {} : undefined,
        rng: simulationRng,
      },
    );
    if (postseason) match.postseasonCondition = postseason;
    match.kits = fixtureKits(home.team,away.team,currentSeason,fixture.id,careerHistory.fixtureUniforms);
    const venue = fixture.neutralVenue ? undefined : venueAt(state.arenas?.[home.team.id] ?? openingArena(),
      home.team, leagueName, day ?? arenaDay);
    const gate = homeIsUser && !fixture.neutralVenue && fixtureDays.has(fixture.id)
      ? runGate(fixture, currentSeason, home.team, away.team, ticketPriceFor(careerHistory.matchdayTicket, {
          season: currentSeason, clubId: selectedTeam.id, fixtureId: fixture.id,
        }), venue?.levels.seating, venue?.site.extraSeats, leagueName, recentGateForm(state.gateFormResults, selectedTeam.id), venue && bookedTheme(venue, fixture, currentSeason, home.team, leagueName), rngSeed) : undefined;
    match.presentation = matchPresentation(home.team, away.team, match.kits, venue?.site.grade, venue?.levels, gate && gate.attendance / gate.seats);
    const directorOffice = prepared ? resolveDirectorMeeting(state.directorOffice,
      { season:currentSeason,fixtureId:fixture.id,day:MATCH_DAY },'Advance') ?? state.directorOffice : state.directorOffice;
    const governor = prepared && state.governorOffice ? resolveGovernorMeeting(
      governorOffice({ nablGovernors:{[selectedTeam.id]:state.governorOffice} },selectedTeam.id),selectedTeam.id,
      { season:currentSeason,fixtureId:fixture.id,day:MATCH_DAY },'Advance') ?? state.governorOffice : state.governorOffice;
    return { match, preparedRoutine: prepared?.routine ?? null, trainingLog: prepared?.log ?? state.trainingLog, gate, directorOffice, governor };
  }

  function settleFixture(fixtureId: string, match: MatchAtBreak, preparedRoutine: ManagerRoutine | null,
    state: ReturnType<typeof createBatchState>, gate?: GateReceipt, pace?: Pace, liveResult?: SimulatedGameResult) {
    const side = match.home.team.id === selectedTeam.id ? 'home' : 'away';
    const result = liveResult ?? finishMatch(match, simulationRng, pace ? { side, pace } : undefined);
    if (liveResult && match.presentation) result.presentation = match.presentation;
    const social = settleWorldSocial(state.marketHistory, result, currentSeason, fixtureId, rngSeed, {home:match.home.team,away:match.away.team,managedId:selectedTeam.id,staff:departmentMembers(preparedRoutine?.department ?? state.routine.department)});
    const newSocial = social !== state.marketHistory;
    if (newSocial) state = { ...state, marketHistory: social };
    const postseason = validPostseasonCondition(match.postseasonCondition) ? match.postseasonCondition : undefined;
    if (postseason) result.postseasonCondition = postseason;
    const regularDay = fixtureDays.get(fixtureId);
    const day = postseason?.day ?? regularDay;
    if (day !== undefined) {
      let workload = state.rivalWorkload;
      if (match.home.team.id !== selectedTeam.id && result.homeBoxScore?.length) {
        workload = recordRivalWorkload(workload, currentSeason, day, match.home.team, result.homeBoxScore, { injuries: true, roster: getTeam(match.home.team.id, state.clubs).roster });
      }
      if (match.away.team.id !== selectedTeam.id && result.awayBoxScore?.length) {
        workload = recordRivalWorkload(workload, currentSeason, day, match.away.team, result.awayBoxScore, { injuries: true, roster: getTeam(match.away.team.id, state.clubs).roster });
      }
      state = { ...state, rivalWorkload: workload };
    }
    if (gate && preparedRoutine && fixtureDays.has(fixtureId) && gate.fixtureId === fixtureId &&
        gate.clubId === selectedTeam.id && gate.season === currentSeason && result.homeTeamId === selectedTeam.id) {
      state = { ...state, matchdayReceipts: settleGate(state.matchdayReceipts, gate) };
    }
    if (preparedRoutine && regularDay !== undefined && side === 'home' && !match.neutralVenue) {
      const previous = venueAt(state.arenas?.[selectedTeam.id] ?? openingArena(),match.home.team,leagueName,regularDay);
      const next = closeArenaNight(previous, { id: fixtureId, homeTeamId: result.homeTeamId, neutralVenue: match.neutralVenue },
        currentSeason, match.home.team, leagueName, rngSeed, gate?.attendance, result.winnerTeamId === selectedTeam.id);
      if (next !== previous) {
        state = { ...state, arenas: { ...state.arenas, [selectedTeam.id]: next } };
        result.arenaNight = next.last;
      }
    }
    if (!preparedRoutine) return { result, state };
    const profile=creditManagerFixture(state.marketHistory.managerProfile,currentSeason,selectedTeam.id,fixtureId,result);
    if(profile && profile!==state.marketHistory.managerProfile)state={...state,marketHistory:{...state.marketHistory,managerProfile:profile}};
    const { team, rotation: plan } = match[side];
    const played = side === 'home' ? result.homeBoxScore : result.awayBoxScore;
    const playingLineup = liveResult || match.quickClock ? plan.map((row) => ({
      ...row, minutes: Math.min(4 * quarterLength(match.competitionRulesId), played?.find((p) => p.playerId === row.playerId)?.minutes ?? 0),
      isStarter: played?.some((p) => p.playerId === row.playerId && p.isStarter) ?? false,
    })) : plan;
    const lineup = match.matchdayListVersion === 1 ? completeMatchdayRotation(team, playingLineup) : playingLineup;
    const practice = preparedRoutine.completed;
    const prepDates = detailedTraining?.enabled ? trainingFixtureWindows.get(fixtureId) : undefined;
    const datedRecovery = prepDates?.length ? new Set(state.trainingLog.filter(row =>
      row.session === 'recovery' && prepDates.includes(row.day)).map(row => row.day)).size : 0;
    const focus = practice.at(-1)?.focus ?? (datedRecovery ? 'Conditioning' : 'Balanced');
    const recordedMinutes = played ? new Map(team.roster.map((player) =>
      [player.id, played.find((row) => row.playerId === player.id)?.minutes ?? 0] as const)) : undefined;
    const condition = applyPostGameCondition(lockRosterContracts(team), lineup, focus, recordedMinutes,
      match.onCourtFatigue ? { clearDays: postseason?.clearDays ?? fixtureTurnarounds.get(fixtureId),
        recoverySlots: datedRecovery + practice.filter(({ focus }) => focus === 'Conditioning').length,
        regulationMinutes: regulationPeriods(match.competitionRulesId) * quarterLength(match.competitionRulesId) } : undefined, played);
    const development = applyPostGameDevelopment(condition.team, lineup,state.marketHistory.peakForecastVersion===1?{season:currentSeason,fixtureId,box:played}:undefined);
    const cupMatch=isArgentineCupFixture(fixtureId);
    const clubGames = state.clubGames + Number(!cupMatch);
    const settledRoom = recordedMinutes ? settleRoom(team, development.team, state.communications, currentSeason,
      clubGames, fixtureId, recordedMinutes, (result.homeScore > result.awayScore) === (side === 'home'), intervalSettlement(result.intervalTalks))
      : { team: development.team, communications: state.communications };
    if (newSocial) {
      settledRoom.team = rivalryPostgame(settledRoom.team, state.marketHistory, result);
      // Only a newly settled game on the new engine can award match evidence.
      if ((match.engineVersion ?? 0) >= 8) settledRoom.team = settleAbilityEvidence(settledRoom.team, played, currentSeason, fixtureId);
    }
    if (newSocial && !cupMatch && clubGames % 4 === 0) {
      const history = { ...state.marketHistory, gmCommunications: settledRoom.communications };
      settledRoom.communications = recurringContacts({
        team: settledRoom.team, department: preparedRoutine.department, tactics: match[side].tactics,
        rotation: lineup, market: availableMarket(history, settledRoom.team, state.clubs), history,
        clock: { season: currentSeason, day: 0, clubGamesPlayed: clubGames },
      }, result.winnerTeamId === selectedTeam.id);
    }
    // Keep the same market clock for quick, live, halftime and batched fixtures.
    // A completed rival bid must change the lineups used by the rest of this batch.
    const fixture = clubFixtures[clubGames - 1];
    if (!cupMatch && fixture?.id === fixtureId && tradeWindowOpen({ round: fixture.round, history: state.marketHistory })) {
      const nextRound = clubFixtures[clubGames]?.round;
      const changed = advanceTransfers({
        team: settledRoom.team, clubs: competitionClubs, round: fixture.round,
        history: { ...state.marketHistory, gmCommunications: settledRoom.communications, rivalWorkload: state.rivalWorkload },
        clock: { season: currentSeason, clubGamesPlayed: clubGames, day: 0 },
        currentInjury: (id, playerId) => state.rivalWorkload?.injuries?.[playerId]
          ? rivalInjuryForStaff(state.rivalWorkload, currentSeason, id, playerId,
            day === undefined ? undefined : Math.max(state.rivalWorkload.injuries[playerId].lastDay, day)) : undefined,
      }, !tradeWindowOpen({ round: nextRound, history: state.marketHistory }));
      const clubs = changed.rivalRosters === state.marketHistory.rivalRosters ? state.clubs
        : applyRivalRosters(mergeTeamState(competitionClubs, settledRoom.team), changed, currentSeason, selectedTeam.id);
      state = { ...state, clubs, marketHistory: changed };
    }
    return {
      result: { ...withMatchPortraits(result, match.home.team, match.away.team), managerPreparation: practice, staffReviewRules: 1 as const,
        postgameLead: resolveReportLead(preparedRoutine.department, preparedRoutine.reportLeadId) },
      state: {
        ...state,
        managedTeam: settledRoom.team, communications: settledRoom.communications, clubGames,
        lastManagedPostseasonDay: postseason?.day ?? state.lastManagedPostseasonDay,
        gateFormResults: [...state.gateFormResults, result].filter(game => game.homeTeamId === selectedTeam.id || game.awayTeamId === selectedTeam.id).slice(-5),
        routine: beginNextWeek(preparedRoutine),
        conditionReport: condition.changes.map(row => {
          const next = settledRoom.team.roster.find(p => p.id === row.playerId)?.morale ?? row.nextMorale;
          return next === row.nextMorale ? row : { ...row, nextMorale: next, moraleChange: row.moraleChange + next - row.nextMorale };
        }),
        developmentReport: development.changes,
      },
    };
  }

  function simulateFixturesBatch(fixtures: Fixture[], state: ReturnType<typeof createBatchState>) {
    const batchResults: SimulatedGameResult[] = [];
    for (const fixture of fixtures) {
      const { match, preparedRoutine, trainingLog, gate, directorOffice, governor } = startFixture(fixture, state);
      const settled = settleFixture(fixture.id, match, preparedRoutine, { ...state, trainingLog, directorOffice, governorOffice:governor }, gate);
      const result = modernFixtures && !preparedRoutine ? compactFixtureResult(settled.result) : settled.result;
      batchResults.push(modernFixtures ? { ...result, fixtureId: fixture.id } : result);
      state = settled.state;
    }
    return { batchResults, state };
  }

  function handlePlayToHalftime(playoff = false, live = false) {
    if(!playoff&&cupCheckpoint){setActiveView('Argentine cup');return;}
    const fixtures = playoff ? pendingPlayoffs : regularCupWindow;
    const index = fixtures.findIndex(({ homeTeamId, awayTeamId }) => [homeTeamId, awayTeamId].includes(selectedTeam.id));
    if (index < 0 || pendingMatch || (playoff && outstanding.length > 0)) return;
    runSimAction(() => {
      const { batchResults, state } = simulateFixturesBatch(fixtures.slice(0, index), createBatchState());
      const fixture = fixtures[index];
      const { match, preparedRoutine, trainingLog, gate, directorOffice, governor } = startFixture(fixture, state, live);
      if (!preparedRoutine) return;
      if (batchResults.length) {
        commitBatchState(state);
        if (playoff) setPlayoffResults([...playoffResults, ...batchResults]);
        else setResults([...results, ...batchResults]);
      }
      if (trainingLog !== detailedTrainingLog) {
        setCareerHistory(previous => ({ ...previous, teamTrainingLog: trainingLog }));
      }
      if (directorOffice && directorOffice!==state.directorOffice) updateDirectorOffice(directorOffice);
      if (governor && governor!==state.governorOffice) setCareerHistory(history=>withGovernorOffice(history,selectedTeam.id,governor));
      setPendingMatch({ fixtureId: fixture.id, playoff, match, preparedRoutine, ...(gate ? { gate } : {}),
        ...(live ? { live: startLiveCoaching(match, match.home.team.id === selectedTeam.id ? 'home' : 'away', true) } : {}) });
    });
  }

  function handleLiveTick() {
    const current=livePendingRef.current;
    if (!current?.live) return;
    runSimAction(() => {
      const live = tickLiveCoaching(current.match, current.live!, simulationRng);
      if (live !== current.live) {
        const next={...current,live};
        // Update synchronously outside React's updater (the simulation consumes RNG).
        // Live control events therefore never roll back a completed minute.
        livePendingRef.current=next;
        setPendingMatch(next);
      }
    });
  }

  function handleLiveFinal() {
    if (!pendingMatch?.live) return;
    const { match, playoff, preparedRoutine } = pendingMatch;
    const result = finishLiveCoaching(match, pendingMatch.live);
    if (!result) return;
    runSimAction(() => {
      const settled = settleFixture(pendingMatch.fixtureId, match, preparedRoutine, createBatchState(false), pendingMatch.gate, undefined, result);
      settled.result.fixtureId = pendingMatch.fixtureId;
      if(isArgentineCupFixture(pendingMatch.fixtureId)){
        if(!completeCupGame(settled.result,settled.state))return;
        setPendingMatch(null);setActiveView('Argentine cup');return;
      }
      const previousRegular = results.map(game => compactRecording(game, currentSeason));
      const previousPlayoffs = playoffResults.map(game => compactRecording(game, currentSeason));
      setResults(playoff ? previousRegular : [...previousRegular, settled.result]);
      setPlayoffResults(playoff ? [...previousPlayoffs, settled.result] : previousPlayoffs);
      commitBatchState(settled.state);
      setPendingMatch(null);
      setActiveView('Results');
    });
  }

  function handleFinishPending(pace?: Pace) {
    if (!pendingMatch) return;
    runSimAction(() => {
      const { match, preparedRoutine, playoff } = pendingMatch;
      const settled = settleFixture(pendingMatch.fixtureId, match, preparedRoutine, createBatchState(false), pendingMatch.gate, pace);
      if (modernFixtures) settled.result.fixtureId = pendingMatch.fixtureId;
      if(isArgentineCupFixture(pendingMatch.fixtureId)){
        if(!completeCupGame(settled.result,settled.state))return;
        setPendingMatch(null);setActiveView('Argentine cup');return;
      }
      if (playoff) setPlayoffResults([...playoffResults, settled.result]);
      else setResults([...results, settled.result]);
      commitBatchState(settled.state);
      setPendingMatch(null);
      setActiveView('Results');
    });
  }

  // All cup games, CPU or managed, use the same real start/settle pathway.
  // Persist the independent receipt before leaving the match; never touch league arrays.
  function completeCupGame(result:SimulatedGameResult,state:ReturnType<typeof createBatchState>){
    const fixture=cupNext.find(f=>f.id===result.fixtureId);
    const next=fixture&&settleArgentineCupGame(argentineCup,result,fixture.day);
    if(!next)return false;
    commitBatchState(state);
    setCareerHistory(history=>saveArgentineCup(history,next));
    return true;
  }
  function handleCupFixture(fixture:ArgentineCupFixture,live:boolean){
    if(!cupDue||pendingMatch||simulationLock.current||isSimulating||employment?.outOfWork
      ||!cupNext.some(f=>f.id===fixture.id&&f.day===cupNext[0]?.day))return;
    runSimAction(()=>{
      const state=createBatchState(false);
      const {match,preparedRoutine,trainingLog,gate,directorOffice,governor}=startFixture(fixture,state,live);
      if(live&&preparedRoutine){
        if(trainingLog!==detailedTrainingLog)setCareerHistory(history=>({...history,teamTrainingLog:trainingLog}));
        setPendingMatch({fixtureId:fixture.id,playoff:false,match,preparedRoutine,
          live:startLiveCoaching(match,match.home.team.id===selectedTeam.id?'home':'away',true)});
        return;
      }
      const settled=settleFixture(fixture.id,match,preparedRoutine,{...state,trainingLog,directorOffice,governorOffice:governor},gate);
      if(completeCupGame({...settled.result,fixtureId:fixture.id},settled.state))setActiveView('Argentine cup');
    });
  }
  const cupWorkbench=()=> <ArgentineCupWorkbench key={currentSeason} cup={argentineCup} season={currentSeason}
    clubs={effectiveTeams} clubId={selectedTeam.id} due={cupDue} busy={isSimulating||Boolean(pendingMatch)||Boolean(employment?.outOfWork)}
    advance={()=>{if(!cupDue)playRegular(regularCupWindow,'Advanced to cup checkpoint.');}} play={handleCupFixture}/>;

  function commitBatchState(state: ReturnType<typeof createBatchState>) {
    setCareerHistory(previous => {
      const directorChanged = state.directorOffice && state.directorOffice!==previous.boardDirectors?.[selectedTeam.id];
      const governorChanged = state.governorOffice && state.governorOffice!==previous.nablGovernors?.[selectedTeam.id];
      return (!directorChanged && !governorChanged && previous.gmCommunications === state.communications
      && previous.managerProfile === state.marketHistory.managerProfile
      && previous.worldSocial === state.marketHistory.worldSocial
      && previous.transferMarket === state.marketHistory.transferMarket
      && previous.rivalWorkload === state.rivalWorkload
      && previous.arenas === state.arenas && previous.matchdayReceipts === state.matchdayReceipts
      && (previous.teamTrainingLog === state.trainingLog || !previous.teamTrainingLog && !state.trainingLog.length)) ? previous
      : { ...previous, managerProfile:state.marketHistory.managerProfile, worldSocial: state.marketHistory.worldSocial, transferMarket: state.marketHistory.transferMarket, rivalRosters: state.marketHistory.rivalRosters,
        clubTradeOffer: state.marketHistory.clubTradeOffer,
        freeAgentMarket: state.marketHistory.freeAgentMarket, replacementWageLimit: state.marketHistory.replacementWageLimit,
        gmCommunications: state.communications, arenas: state.arenas, rivalWorkload: state.rivalWorkload, teamTrainingLog: state.trainingLog, matchdayReceipts: state.matchdayReceipts,
        ...(directorChanged && { boardDirectors:{ ...previous.boardDirectors,[selectedTeam.id]:state.directorOffice! } }),
        ...(governorChanged && { nablGovernors:{ ...previous.nablGovernors,[selectedTeam.id]:state.governorOffice! } }) };
    });
    setSelectedTeamState(state.managedTeam);
    setRoutine(state.routine);
    setLatestConditionReport(state.conditionReport);
    setLatestDevelopmentReport(state.developmentReport);
  }

  function runSimAction(action: () => void) {
    if (simulationLock.current) return;
    simulationLock.current = true;
    setIsSimulating(true);
    try {
      action();
    } finally {
      window.setTimeout(() => {
        simulationLock.current = false;
        setIsSimulating(false);
      }, 0);
    }
  }

  async function advanceSeriesSeason(fixtures: Fixture[], includePlayoffs: boolean, notice: string) {
    if (simulationLock.current || pendingMatch) return;
    if(cupEnabled){
      const bounded=argentineCupRegularWindow(true,argentineCup,fixtures,id=>fixtureDays.get(id));
      const stopped=bounded.length!==fixtures.length;
      fixtures=bounded;
      if(stopped){includePlayoffs=false;notice='Paused at the Argentine Cup checkpoint.';}
      if(cupDue||!fixtures.length&&stopped){setActiveView('Argentine cup');return;}
    }
    simulationLock.current = true;
    setIsSimulating(true);
    setNablProgress(fixtures.length ? `${leagueName} regular season: 0 of ${fixtures.length} fixtures` : `${leagueName} postseason`);
    setSimNotice(null);
    let state = createBatchState();
    const regular = [...results];
    const postseason = [...playoffResults];
    const yieldFrame = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      for (let i = 0; i < fixtures.length; i += 24) {
        await yieldFrame();
        const batch = simulateFixturesBatch(fixtures.slice(i, i + 24), state);
        regular.push(...batch.batchResults);
        state = batch.state;
        if ((i / 24) % 4 === 0) setNablProgress(`${leagueName} regular season: ${i + batch.batchResults.length} of ${fixtures.length} fixtures`);
      }
      if (includePlayoffs) {
        setNablProgress(`${leagueName} postseason`);
        const table = calculateStandings(state.clubs, regular, finalTable);
        const tables = isNabl ? nablTables(table, regular) : null;
        for (let i = 0; i < MAX_POSTSEASON_PASSES; i++) {
          const stage = tables ? nablPostseason(tables, postseason, regular).next
            : isIB2Rules(rules) ? iberianPromotion(table, postseason).next : isEuropeRules(rules) ? europePostseason(rules, table, postseason).next : nationalKey ? nationalPostseason(nationalKey, table, postseason).next : [];
          if (!stage.length) break;
          if (i === MAX_POSTSEASON_PASSES - 1) throw new Error('Postseason still in progress. Check the bracket before continuing.');
          await yieldFrame();
          const batch = simulateFixturesBatch(stage, state);
          postseason.push(...batch.batchResults);
          state = batch.state;
        }
      }
      setSimNotice(notice);
      if (includePlayoffs) setActiveView('Summary');
    } catch (error) {
      setSimNotice(error instanceof Error ? error.message : 'Simulation interrupted.');
    } finally {
      setResults(regular);
      setPlayoffResults(postseason);
      commitBatchState(state);
      setNablProgress(null);
      simulationLock.current = false;
      setIsSimulating(false);
    }
  }

  async function advanceCollege(finish: boolean) {
    if (!isNabl || !collegeSchedule.length || simulationLock.current || pendingMatch) return;
    simulationLock.current = true;
    setIsSimulating(true);
    setCollegeNotice(null);
    setNablProgress('College basketball · Preparing fixtures');
    const teams = new Map(collegePrograms.map(program => [program.id, program]));
    const games = [...collegeState.games];
    const yieldFrame = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));
    try {
      for (let stage = 0; stage < (finish ? 70 : 1); stage++) {
        const view = collegeOverview(collegePrograms, collegeSchedule, games);
        if (!view.next.length) break;
        setNablProgress(`College basketball · ${view.phase} · ${games.length} games played`);
        for (let i = 0; i < view.next.length; i += 24) {
          await yieldFrame();
          for (const match of view.next.slice(i, i+24)) games.push(simulateCollegeFixture(teams, match, collegeSeed, collegeYear));
        }
      }
    } catch (error) {
      setCollegeNotice(error instanceof Error ? error.message : 'College simulation stopped.');
    } finally {
      setCareerHistory(previous => ({ ...previous,
        collegeBasketball: { ...collegeSeasonFor(previous.collegeBasketball, collegeYear), games } }));
      setNablProgress(null);
      setIsSimulating(false);
      simulationLock.current = false;
    }
  }

  function playRegular(fixtures: Fixture[], notice: string) {
    if(cupEnabled){
      const bounded=argentineCupRegularWindow(true,argentineCup,fixtures,id=>fixtureDays.get(id));
      if(bounded.length!==fixtures.length)notice='Paused at the Argentine Cup checkpoint.';
      fixtures=bounded;
      if(cupDue||!fixtures.length){setActiveView('Argentine cup');return;}
    }
    if (fixtures.length === 0) return;
    if (modernFixtures && fixtures.length > 24) { void advanceSeriesSeason(fixtures, false, notice); return; }
    runSimAction(() => {
      const batch = simulateFixturesBatch(fixtures, createBatchState());
      setResults([...results, ...batch.batchResults]);
      commitBatchState(batch.state);
      setSimNotice(notice);
    });
  }

  function handleSimulateToNextMyGame() {
    const index = nextFixture ? outstanding.findIndex((fixture) => fixture.id === nextFixture.id) : -1;
    playRegular(index < 0 ? outstanding : outstanding.slice(0, index + 1), 'Fixture results are ready.');
  }

  function handleSimulateCurrentRound() {
    playRegular(remainingFixtures(currentRoundFixtures, results), `Round ${currentRound} complete.`);
  }

  function handleSimulateRestOfSeason() {
    playRegular(outstanding, 'Regular season complete.');
  }

  function handleSimulateSeasonEnd() {
    if (champion) return;
    if(cupDue){setActiveView('Argentine cup');return;}
    if (modernFixtures) { void advanceSeriesSeason(outstanding, true, `${leagueName} season complete.`); return; }
    runSimAction(() => {
      const regular = simulateFixturesBatch(outstanding, createBatchState());
      const finalResults = [...results, ...regular.batchResults];
      const finalStandings = calculateStandings(regular.state.clubs, finalResults, finalTable);
      let post = [...playoffResults];
      let state = regular.state;
      for (let round = 0; round < 3; round++) {
        const stage = nextPlayoffStage(finalStandings, post);
        if (!stage.length) break;
        const batch = simulateFixturesBatch(stage, state);
        post = [...post, ...batch.batchResults];
        state = batch.state;
      }
      setResults(finalResults);
      setPlayoffResults(post);
      commitBatchState(state);
      setActiveView('Summary');
    });
  }

  function handleApplyBoardJob(id: string) {
    if (!employment?.outOfWork) return;
    setCareerHistory(history => {
      const board = normaliseBoardEmployment(history.boardEmployment);
      if (!board?.outOfWork || board.season !== employment.season || board.clubId !== employment.clubId) return history;
      const change = applyBoardJob(board, effectiveTeams, id);
      return change === board ? history : { ...history, boardEmployment: change };
    });
  }

  function appointmentOffer(club: Team) {
    const games = seasonFixtures.filter(game => game.homeTeamId === club.id || game.awayTeamId === club.id).length;
    return { games, budget: previewClubAppointment(careerHistory, club, currentSeason, games) };
  }

  function handleAcceptBoardJob(id: string) {
    if (!employment?.outOfWork || setupLock.current || simulationLock.current) return;
    const club = effectiveTeams.find(team => team.id === id);
    if (!club || club.roster.length < MIN_ROSTER_SIZE) return;
    const { games, budget } = appointmentOffer(club);
    const appointment = acceptBoardJob(employment, effectiveTeams, id, currentSeason, games, budget.backedCeiling);
    if (appointment === employment) return;
    const team = lockRosterContracts(club);
    const returningDepartment = formerClubDepartment(careerHistory, team.id, currentSeason)
      ?? (careerHistory.formerManagedClubs?.[team.id] ? undefined : openingDepartment(team.id));
    setCareerHistory(recordAppointmentWelcome(transferClubOffice(careerHistory, selectedTeam, team, appointment, routine.department),team,currentSeason,returningDepartment));
    setSelectedTeamId(team.id);
    setSelectedTeamState(team);
    setRotationPlan(createDefaultRotation(team));
    setRoutine(returningDepartment ? { ...defaultRoutine, department: returningDepartment } : defaultRoutine);
    setTactics({...defaultTactics,offensiveRotation:'Balanced read & react'});
    setTrainingFocus('Balanced');
    setTrainingMonth(undefined);
    setTrainingSelectedDate(undefined);
    setWorkloadFixtureFocus(undefined);
    setContractTargetId(undefined);
    setSimNotice(null);
    setActiveView('Dashboard');
    window.scrollTo(0,0);
  }

  function handleCouncilVote(advice: CouncilAdvice) {
    if (!isNabl || !champion || pendingMatch || simulationLock.current) return;
    setCareerHistory(history => resolveNablCouncil(history, {
      season: currentSeason, seed: rngSeed, clubId: selectedTeam.id, standings, seasonComplete: true, advice,
    }));
  }

  function handleStartNextSeason() {
    if (!champion || pendingMatch) return;
    const finalTraining = offseasonBlock && offseasonWork(offseasonBlock.end);
    const next = startNextSeason({
      season: currentSeason, history: finalTraining?.history ?? careerHistory, team: finalTraining?.team ?? selectedTeam, routine, standings,
      regularResults: results, playoffResults, remainingRegularGames: outstanding.length,
      matchInProgress: Boolean(pendingMatch), talentSeed: rngSeed, clubs: iberianTier ? iberianClubs : competitionClubs,
      dismissed: Boolean(boardFinal?.outOfWork),
    });
    if (!next) return;
    const exits = next.departedPlayerNames.length ? ` Expiring players leaving: ${next.departedPlayerNames.join(', ')}.` : '';
    const retirements = [...next.retiredPlayerNames, ...next.retiredStaffNames];
    const goodbye = (retirements.length ? ` Retiring: ${retirements.join(', ')}.` : '') +
      (next.expiredStaffNames.length ? ` Staff deals ending: ${next.expiredStaffNames.join(', ')}.` : '');
    const collegeCarry = careerHistory.collegeBasketball && !recapCollegeSeason(careerHistory.collegeBasketball)
      ? ' Your unfinished college season and scouting are kept.' : '';
    const skippedDraft = isNabl && !draftState ? ' This pro season’s draft will be skipped.' : '';
    const moving = next.leagueMovement ? ' Your club will ' + (next.leagueMovement.to === 'IBL' ? 'be promoted' : 'be relegated')
      + ' to ' + competitions[next.leagueMovement.to].title + '.' : '';
    const trainingCarry = finalTraining ? ' Remaining planned offseason sessions will run before rollover.' : '';
    if (boardFinal?.outOfWork ? !window.confirm(`Archive Season ${currentSeason} and open the GM job centre? ${selectedTeam.name} have ended your contract.`)
      : !window.confirm(`Archive Season ${currentSeason} and start Season ${next.season} with ${selectedTeam.name}?${exits}${goodbye}${collegeCarry}${skippedDraft}${trainingCarry}${moving}`)) return;
    runSimAction(() => {
      setTalkTarget(undefined);
      setCurrentSeason(next.season);
      const openingDay = scheduledRoundDay(leagueForRules(next.history.competitionRulesId), next.season, 1) ?? trainingMax + MATCH_DAY;
      const train = next.history.teamTraining;
      const retainedTraining = train && { ...train, offseason: undefined,
        days: Object.fromEntries(Object.entries(train.days ?? {}).filter(([day]) => Number(day) >= openingDay - MATCH_DAY)),
        individual: Object.fromEntries(Object.entries(train.individual ?? {}).filter(([day]) => Number(day) >= openingDay - MATCH_DAY)) };
      const nextBoard = boardFinal
        ? startBoardEmployment(next.team, next.season, clubSeasonGames(leagueForRules(next.history.competitionRulesId), next.history, next.team.id, next.season),
          boardFinal, next.history.clubBudgetVersion === 1 ? getSigningWageLimit(next.team, replacementWageLimit(next.history, next.team)) : undefined)
        : undefined;
      const nextHistory = { ...next.history, teamTraining: retainedTraining, boardEmployment: nextBoard,
        ...(boardFinal ? { boardReviews: [...(next.history.boardReviews ?? []), { clubId: selectedTeam.id, clubName: selectedTeam.name,
          season: currentSeason, review: boardFinal.review, wins: boardFinal.wins, targetWins: boardFinal.targetWins, ledger: boardFinal.ledger }] } : {}) };
      setCareerHistory(boardFinal?.outOfWork ? nextHistory : openCampMediaCase(nextHistory, next.team, next.season,
        dutyLead(next.routine.department, 'training').member.name));
      setTrainingMonth(undefined);
      setTrainingSelectedDate(undefined);
      setSelectedTeamState(next.team);
      setRotationPlan(normaliseRotation(next.team, rotation));
      setRoutine(next.routine);
      setResults([]);
      setPlayoffResults([]);
      setLatestConditionReport([]);
      setLatestDevelopmentReport([]);
      setSimKeyEvent('Next My Game');
      setActiveView('Dashboard');
      setSimNotice(next.leagueMovement ? selectedTeam.name + (next.leagueMovement.to === 'IBL' ? ' were promoted to ' : ' were relegated to ')
        + competitions[next.leagueMovement.to].title + '. Same club, new fixtures.' : `Season ${next.season} is ready. New staff candidates are available.`);
    });
  }

  function handleSimulateToKeyEvent() {
    if (simKeyEvent === 'Next My Game') handleSimulateToNextMyGame();
    else if (simKeyEvent === 'Season End') handleSimulateSeasonEnd();
    else handleSimulateRestOfSeason();
  }

  function handleSimulatePlayoffStage() {
    if (outstanding.length > 0) return;
    const stage = pendingPlayoffs;
    if (!stage.length) return;
    runSimAction(() => {
      const batch = simulateFixturesBatch(stage, createBatchState());
      setPlayoffResults([...playoffResults, ...batch.batchResults]);
      commitBatchState(batch.state);
    });
  }


  const cupCalendarLimit = cupEnabled && regularCupWindow.length<outstanding.length
    ? (argentineCup ? (cupNext[0]?.day??Infinity)-1 : fixtureDays.get(seasonFixtures.filter(f=>f.round===17).at(-1)?.id??'')) : undefined;
  const latestAdvanceDate = careerPhase === 'Regular Season' && nextFixture && boardFixtureDate !== undefined
    ? cupCheckpoint?undefined:cupCalendarLimit!==undefined&&lastRegular!==undefined?Math.min(lastRegular,cupCalendarLimit):lastRegular
    : careerPhase === 'Offseason' && !boardFinal?.outOfWork ? offseasonBlock?.end : undefined;

  async function advanceCalendar(target: number) {
    if(cupCheckpoint){setActiveView('Argentine cup');return;}
    if (simulationLock.current || pendingMatch || employment?.outOfWork || latestAdvanceDate === undefined
      || !Number.isSafeInteger(target) || target <= trainingToday || target > latestAdvanceDate) return;
    if (careerPhase === 'Offseason') {
      const work = offseasonWork(target - 1);
      if (work) {
        setSelectedTeamState(work.team);
        setCareerHistory(work.history);
        setCalendarNotice(`Reached ${fixtureDate(target, true)}. Offseason training before this date is complete.`);
      }
      return;
    }
    const decisions: CalendarDecision[] = [];
    for (const [meeting, label] of [[nextBoardMeeting, 'Board meeting'], [upcomingBriefing, 'Governor briefing']] as const) {
      if (!meeting || (meeting.fixtureId === nextFixture?.id && meeting.day < routine.day)) continue;
      const day = fixtureDays.get(meeting.fixtureId);
      const dates = trainingFixtureWindows.get(meeting.fixtureId);
      if (day !== undefined && dates) decisions.push({
        day: calendarPrepDate(meeting.day, day, MATCH_DAY, dates),
        fixtureId: meeting.fixtureId, slot: meeting.day, label,
      });
    }
    const plan = planCalendarAdvance({ today: trainingToday, target, lastDay: latestAdvanceDate, fixtures: regularCupWindow,
      dateFor: fixture => fixtureDays.get(fixture.id), decisions });
    if (!plan) return;
    simulationLock.current = true;
    setIsSimulating(true);
    setCalendarNotice(null);
    let state = createBatchState(plan.games.length > 0);
    const regular = [...results];
    try {
      for (const [offset, fixture] of plan.games.entries()) {
        if (offset % 24 === 0) await new Promise<void>(resolve => window.setTimeout(resolve, 0));
        const batch = simulateFixturesBatch([fixture], state);
        regular.push(...batch.batchResults);
        state = batch.state;
      }
      const simulated = new Set(plan.games.map(fixture => fixture.id));
      const next = futureClubFixtures.find(fixture => !simulated.has(fixture.id) && (!cupEnabled||regularCupWindow.some(f=>f.id===fixture.id)));
      const fixtureDay = next && fixtureDays.get(next.id);
      const dates = next && trainingFixtureWindows.get(next.id);
      if (plan.undated || !next || fixtureDay === undefined || !dates) {
        setCalendarNotice('Stopped at the last confirmed fixture. No unconfirmed dates were advanced.');
        return;
      }
      const limit = plan.decision?.fixtureId === next.id ? plan.decision.slot : MATCH_DAY;
      const dateAt = (slot: number) => calendarPrepDate(slot, fixtureDay, MATCH_DAY, dates);
      while (state.routine.day < Math.min(limit, MATCH_DAY) && dateAt(state.routine.day + 1) <= plan.halt) {
        const prepared = runDatedPrepStep({team:state.managedTeam,routine:state.routine,manualFocus:trainingFocus,
          clearDays:fixtureTurnarounds.get(next.id),recoveryFixture:recoveryFor(next.id),dates,plan:detailedTraining,log:state.trainingLog});
        state = {...state,managedTeam:prepared.team,routine:prepared.routine,trainingLog:prepared.log};
      }
      const reached = dateAt(state.routine.day);
      const games = regular.length - results.length;
      const suffix = games ? ` ${games} game${games === 1 ? '' : 's'} simulated.` : '';
      setCalendarNotice(plan.decision?.fixtureId === next.id && state.routine.day === limit
        ? `Stopped on ${fixtureDate(reached, true)}: ${plan.decision.label} needs your attention.${suffix}`
        : `${reached === target ? 'Reached' : 'Advanced to'} ${fixtureDate(reached, true)}.${suffix}${reached !== target ? ' This league advances in scheduled preparation steps.' : ''}`);
    } catch {
      setCalendarNotice('Calendar simulation stopped early. Results from completed games were kept.');
    } finally {
      setResults(regular);
      commitBatchState(state);
      setIsSimulating(false);
      simulationLock.current = false;
    }
  }

  const advanceCalendarPanel = latestAdvanceDate !== undefined && !employment?.outOfWork && <CalendarAdvance
    today={trainingToday} latest={latestAdvanceDate} busy={isSimulating} notice={calendarNotice}
    arenaOpening={arena.site.project?.stage === 'building' ? arena.site.project.deadline : undefined}
    offseason={careerPhase === 'Offseason'} onAdvance={day => { void advanceCalendar(day); }}/>;

  const dashboardPages: DashboardPage[] = ['Match day',...(firstWeekOnDashboard?['Opening lineup' as const]:[]),
    ...(advanceCalendarPanel?['Advance date' as const]:[]),'Routine','Club status','Tasks',...(latestResult?['Form' as const]:[]),'Standings','Kits'];
  const openingPageAvailable = Boolean(firstWeekOnDashboard);
  const datePageAvailable = Boolean(advanceCalendarPanel);
  const formPageAvailable = Boolean(latestResult);
  useEffect(()=>{
    if(pagedDashboard&&((dashboardPage==='Opening lineup'&&!openingPageAvailable)||
      (dashboardPage==='Advance date'&&!datePageAvailable)||(dashboardPage==='Form'&&!formPageAvailable)))setDashboardPage('Match day');
  },[pagedDashboard,dashboardPage,openingPageAvailable,datePageAvailable,formPageAvailable]);
  const saveStatus = savingCareer ? <p className="saving-note" role="status">Saving career…</p> : saveWarning && (
    <article className="panel save-status" role={saveWarning.unsaved ? 'alert' : 'status'}>
      <strong>{saveWarning.message}</strong>
      {saveWarning.unsaved && <>
        <p>{savedAt ? `Last confirmed ${desktopBridge() ? 'save' : 'browser save'}: ${new Date(savedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : desktopBridge() ? 'No confirmed save for this session.' : 'No confirmed browser save for this session.'}</p>
        <button className="secondary-action" onClick={() => handleExportSave()}>Export Current Career</button>
      </>}
    </article>
  );

  if (activeView === 'Landing') {
    const next = nextFixture ?? nextPlayoffFixture;
    const opponentId = next && (next.homeTeamId === selectedTeam.id ? next.awayTeamId : next.homeTeamId);
    const rival = effectiveTeams.find(team => team.id === opponentId);
    let resumeDetail: string | undefined;
    if (pendingMatch) {
      const { home, away, firstHalf } = pendingMatch.match;
      const clock = pendingMatch.live && liveTime(pendingMatch.live);
      const period = clock ? clock.finished ? 'Final' : livePeriodLabel(clock.index, pendingMatch.live?.rules) : 'Half-time';
      resumeDetail = `${period} · ${home.team.shortName} ${clock?.home ?? firstHalf.homeScore}–${clock?.away ?? firstHalf.awayScore} ${away.team.shortName}`;
    } else if (next && rival && !employment?.outOfWork) {
      const location = next.neutralVenue || next.homeTeamId === selectedTeam.id ? 'vs' : 'at';
      resumeDetail = `Next ${location} ${rival.shortName}` + (boardFixtureDate !== undefined ? ' · ' + fixtureDate(boardFixtureDate) : '');
    }
    return <LandingScreen initialPage={titlePage} fromSetup={titleFromSetup.current}
      current={hasCareer ? { team: selectedTeam, season: currentSeason, resumeDetail,
        practice: { rotation, grade: arena.site.grade, fittings: fittedWith(arena.levels, 0) },
        record: userStanding?.played ? `${userStanding.wins}–${userStanding.losses}` : undefined,
        phase: pendingMatch ? 'Paused match' : careerPhase, savedAt: saveWarning?.unsaved ? null : savedAt,
        saving: savingCareer, warning: saveWarning?.message } : null}
      activeName={activeCareerName} activeId={activeSlot.current?.id} storageNotice={launchNotice ?? undefined}
      teamName={(save) => save.selectedTeamState?.id === save.selectedTeamId ? save.selectedTeamState.name : getTeam(save.selectedTeamId).name}
      onContinue={() => resumeCareer()} onNewCareer={beginClubSetup}
      onLoad={loadFromMenu} onOpenNamed={openNamedFromMenu} onCopyCurrent={copyCurrentFromMenu}
      onActiveRename={setActiveCareerName} onExport={(save) => handleExportSave(save ? encodeLocalSeasonSave(save) : currentSaveRaw.current)}
      presentation={presentation} onPresentation={setPresentation}
      display={displayDensity} onDisplay={setDisplayDensity} motion={motionMode} onMotion={setMotionMode}
      focus={focusMode} onFocus={setFocusMode} />;
  }

  if (activeView === 'Manager Setup') {
    return <ManagerSetupScreen profile={setupProfile} done={profile=>{setSetupProfile(profile);setActiveView('Team Select');}} back={()=>openMainMenu()}/>;
  }

  if (activeView === 'Team Select') {
    const offerLeague = offerTeam ? leagueForClub(offerTeam.id) : setupLeague;
    return (
      <CurrencyContext.Provider value={presentation.currency}>
      <main className="gm-setup-page" data-club-offer-open={offerTeam ? true : undefined}
        style={offerTeam ? clubThemeProperties(offerTeam) : undefined}>
        <div className="gm-setup-bar">
          <button className="secondary-action" disabled={setupSaving} data-controller-back={offerTeam ? undefined : true} onClick={() => openMainMenu()}>Back to main menu</button>
          {!offerTeam&&<button className="secondary-action" disabled={setupSaving} onClick={()=>setActiveView('Manager Setup')}>Edit manager profile</button>}
          <label className="gm-difficulty-choice">Career difficulty <select aria-label="Career difficulty" value={setupDifficulty} disabled={setupSaving}
            onChange={event=>setSetupDifficulty(careerDifficulty(event.target.value))}>
            {careerDifficulties.map(level=><option key={level}>{level}</option>)}
          </select><small>{difficultyDescriptions[setupDifficulty]} No rating or luck bonuses.</small></label>
          <ControllerHints back primary={offerTeam && rosterPageCapacity > 0 && ['TV','Console'].includes(displayDensity) ? 'Focus accept' : undefined} />
          <ReportIssueButton screen="Team selection" />
          {hasCareer && <p className="muted">Accepting a job creates a separate career.</p>}
          {setupError && <p role="alert">{setupError}</p>}
        </div>
        {offerTeam ? <ClubOfferScreen key={offerTeam.id} team={offerTeam} profile={setupProfile} onProfileChange={setSetupProfile} rules={competitions[offerLeague].id} pageCapacity={['TV','Console'].includes(displayDensity)?rosterPageCapacity:0} saving={setupSaving}
          boardBrief={startBoardEmployment(offerTeam, 1,
            fixturesForLeague(offerLeague, 1).filter(f => f.homeTeamId === offerTeam.id || f.awayTeamId === offerTeam.id).length,
            undefined, openingClubBudget(offerTeam, competitions[offerLeague].id).limit)}
          accept={(openingRoutine, name, profile) => { void confirmNewClub(offerTeam, openingRoutine, name,profile); }}
          back={() => { setReturnClubId(offerTeam.id); setSetupError(null); setOfferTeam(null); }} /> : null}
        <div className="career-market-layout" hidden={Boolean(offerTeam)}>
          <TeamSelectScreen consoleMode={displayDensity === 'Console'} leagueName={setupLeague} selectedTeamId={competitions[setupLeague].teams[0].id}
            chooseLeague={key => { setSetupLeague(key); setReturnClubId(null); setReturnToCustom(false); }}
            teams={competitions[setupLeague].teams} onSelectTeam={handleSelectTeam}
            onCreateCustomTeam={handleCreateCustomTeam} returnFocusClubId={returnClubId} returnToCustom={returnToCustom} />
        </div>
      </main>
      </CurrencyContext.Provider>
    );
  }

  if (employment?.outOfWork) {
    return <CurrencyContext.Provider value={currency.code}><EmploymentJobCentre board={employment} teams={effectiveTeams} formerClub={selectedTeam.name} nextSeason={currentSeason}
      league={competitions[leagueName].title}
      vacancies={boardJobCandidates(employment, effectiveTeams).map(vacancy => {
        const club = effectiveTeams.find(team => team.id === vacancy.clubId);
        return { ...vacancy, budget: club && club.roster.length >= MIN_ROSTER_SIZE ? appointmentOffer(club).budget : undefined };
      })} onApply={handleApplyBoardJob}
      onAccept={handleAcceptBoardJob} onMenu={() => openMainMenu()} onExport={() => handleExportSave()} /></CurrencyContext.Provider>;
  }

  const arenaBooking = arena.booking?.fixtureId === pendingMatch?.fixtureId && arena.booking?.season === currentSeason ? arena.booking : undefined;
  const arenaLine = pendingMatch && !pendingMatch.playoff && !pendingMatch.match.neutralVenue && pendingMatch.match.home.team.id === selectedTeam.id
    ? <><p className="muted">{pendingMatch.gate && 'Attendance ' + pendingMatch.gate.attendance.toLocaleString() + ' / '}{arenaCapacity(selectedTeam, leagueName, arena.levels.seating,arena.site.extraSeats).toLocaleString()} seats{arenaBooking && ' · ' + arenaEvents[arenaBooking.event].name}</p>{arenaBooking && isThemeNight(arenaBooking.event) && <div className="arena-theme-night" style={{ borderColor:themeNights[arenaBooking.event].accent }}><strong>{arenaEvents[arenaBooking.event].name}</strong><span>{selectedTeam.name}</span></div>}<ArenaInterior levels={arena.levels}/></> : null;
  if (pendingMatch?.live) {
    const { match, live } = pendingMatch;
    return <PartnerDealsContext.Provider value={partnerDeals}><main className="content-area halftime-screen live-coaching-page club-branded" style={clubThemeProperties(selectedTeam)}>
      <div className="live-match-workspace">
      <ClubCalendar calendar={calendar} compact />
      <div className="hd-match-header-actions"><button className="secondary-action" onClick={() => openMainMenu()}>Main menu</button><ReportIssueButton screen="Live match" /></div>
      {saveStatus}
      {arenaLine}
      <LiveCoachingScreen match={match} live={live} onTick={handleLiveTick} onFinal={handleLiveFinal}
        onWorkload={(plan) => {
          const current=livePendingRef.current;
          if(!current?.live || current.fixtureId!==pendingMatch.fixtureId || liveTime(current.live).finished) return;
          const next={...current,live:setLiveWorkload(current.match,current.live,plan)};
          livePendingRef.current=next;
          setPendingMatch(next);
        }}
        onFive={(five) => {
          const current=livePendingRef.current;
          if(!current?.live || current.fixtureId!==pendingMatch.fixtureId || liveTime(current.live).finished) return;
          const next={...current,live:setLiveFive(current.match,current.live,five)};
          livePendingRef.current=next;
          setPendingMatch(next);
        }}
        onTimeout={(action: TimeoutControl, revealed: boolean) => {
          const current=livePendingRef.current;
          if(!current?.live || current.fixtureId!==pendingMatch.fixtureId || simulationLock.current) return;
          const nextLive=controlLiveTimeout(current.match,current.live,action,revealed);
          if(nextLive===current.live)return;
          const next={...current,live:nextLive};
          livePendingRef.current=next;
          setPendingMatch(next);
        }}
        onTeamTalk={(period: number, tone: IntervalTone) => {
          const current = livePendingRef.current;
          if (!current?.live || current.fixtureId !== pendingMatch.fixtureId || simulationLock.current) return;
          const nextLive = setIntervalTalk(current.match, current.live, period, tone, careerHistory.gmCommunications);
          if (nextLive === current.live) return;
          const next = {...current, live: nextLive};
          livePendingRef.current = next;
          setPendingMatch(next);
        }}
        onTactics={(tactics) => {
          const current=livePendingRef.current;
          if(!current?.live || current.fixtureId!==pendingMatch.fixtureId || liveTime(current.live).finished) return;
          const next={...current,live:{...current.live,tactics}};
          livePendingRef.current=next;
          setPendingMatch(next);
        }}
        exportSave={handleExportSave} reducedMotion={motionMode === 'Reduced'}
        sound={presentation.sound} onSound={sound => setPresentation(current => ({ ...current, sound }))} />
      </div>
      <ControllerPromptBar primary="Play / Pause" />
    </main></PartnerDealsContext.Provider>;
  }

  if (pendingMatch) {
    const { home, away } = pendingMatch.match;
    const mySide = home.team.id === selectedTeam.id ? home : away;
    return (
      <main className="content-area halftime-screen half-time-page club-branded" style={{ ...clubThemeProperties(selectedTeam),
        ...(pendingMatch.match.neutralVenue ? {} : venueArt(pendingMatch.match.presentation?.grade)) }}>
        <ControllerPromptBar />
        <div className="half-time-bar">
          <ClubCalendar calendar={calendar} compact />
          <button className="secondary-action" onClick={() => openMainMenu()}>Main menu</button>
          <button className="secondary-action" onClick={() => handleExportSave()}>Export Save</button>
          <ReportIssueButton screen="Half-time" />
        </div>
        {saveStatus}
        <HalfTimeScreen match={pendingMatch.match} clubId={selectedTeam.id} pace={mySide.tactics.pace} venue={arenaLine} busy={isSimulating}
          stage={(isArgentineCupFixture(pendingMatch.fixtureId)?'Argentine Cup':pendingMatch.playoff ? isPlayInGame(pendingMatch) ? 'Play-In' : 'Playoffs' : 'Regular season') + (pendingMatch.match.neutralVenue ? ' · Neutral court' : '')}
          actionRef={halftimeActionRef} onPlay={pace => handleFinishPending(pace)} />
      </main>
    );
  }

  function jumpToMatchDay(event: MouseEvent<HTMLAnchorElement>) {
    if (pagedDashboard) { event.preventDefault(); goToMatchDay(); return; }
    if (scrollToMatchDay()) event.preventDefault();
  }

  /** Bring the Dashboard's match-day card into view and give it focus. */
  function scrollToMatchDay() {
    const content = dashboardContent.current;
    const matchDay = content?.querySelector<HTMLElement>('#match-day');
    if (!content || !matchDay) return false;
    const clearance = parseFloat(getComputedStyle(content).getPropertyValue('--gm-calendar-clearance')) || 0;
    const target = matchDayScrollTop(matchDay.getBoundingClientRect().top, window.scrollY, clearance);
    matchDay.focus({ preventScroll: true });
    window.scrollTo({ top: pagedDashboard ? 0 : target, behavior: 'instant' });
    return true;
  }

  function goToMatchDay() {
    if (activeView === 'Dashboard') {
      if(pagedDashboard && dashboardPage!=='Match day'){ matchDayJump.current=true;setDashboardPage('Match day');return; }
      scrollToMatchDay(); return;
    }
    matchDayJump.current = true;
    setActiveView('Dashboard');
  }

  /** Open Board & Finance at the meeting that is due. */
  function goToMeeting() {
    meetingJump.current = true;
    setActiveView('Board & Finance');
  }

  const continueKind = nextContinueStep({
    outOfWork: Boolean(employment?.outOfWork), matchPending: Boolean(pendingMatch),
    hasFixture: Boolean(nextFixture), hasPlayoffFixture: Boolean(nextPlayoffFixture), matchDay: routine.day >= MATCH_DAY,
    meetingDue: boardMeetingDue || briefingDue, regularGamesLeft: outstanding.length, championDecided: Boolean(champion), view: activeView,
  });
  const tomorrow = calendar.days[1];
  const continueAction: ContinueAction | null = cupCheckpoint&&!pendingMatch&&!employment?.outOfWork
    ? {label:cupDue?'Go to Argentine Cup':'Go to cup checkpoint',detail:cupDue?'Cup fixtures are separate from the league.':'Finish earlier regular-season fixtures first.',onPress:()=>setActiveView('Argentine cup'),disabled:isSimulating}
    : continueKind === 'advance' ? {
    label: calendarMode === 'weekly' ? 'Advance One Day' : 'Advance Prep Slot', disabled: isSimulating, onPress: () => handleAdvanceDay(),
    detail: tomorrow ? `Next: ${tomorrow.date !== undefined ? fixtureDate(tomorrow.date) : tomorrow.weekday} · ${tomorrow.label}` : undefined,
  } : continueKind === 'meeting' ? (briefingDue
    ? { label: 'Go to governor briefing', detail: `Briefing due now · ${governorFor(selectedTeam.id).name}`, onPress: goToMeeting }
    : { label: 'Go to board meeting', detail: `Meeting due now · ${nextBoardMeeting ? directorFor(selectedTeam.id, nextBoardMeeting.role).name : 'Board'}`, onPress: goToMeeting })
    : continueKind === 'match-day' ? { label: 'Go to match day', detail: `Match day · ${calendar.days[0]?.label ?? 'Next fixture'}`, onPress: goToMatchDay }
    : continueKind === 'playoff-game' ? { label: 'Go to playoff game', detail: 'Playoff game day', onPress: () => setActiveView('Playoffs') }
    : continueKind === 'finish-league' ? { label: 'Finish league games', detail: 'Your games are done. Play out the other fixtures.', disabled: isSimulating, onPress: handleSimulateRestOfSeason }
    : continueKind === 'playoffs' ? { label: 'Go to playoffs', detail: 'Regular season complete', onPress: () => setActiveView('Playoffs') }
    : continueKind === 'summary' ? { label: championId === selectedTeam.id ? 'Lift the trophy' : 'Go to season summary', detail: 'Season complete', onPress: () => setActiveView('Summary') }
    : null;

  const fixtureInfo = activeView === 'Dashboard' && nextFixture ? fixtureArenaInfo(nextFixture) : undefined;
  const scheduleView = careerPhase === 'Playoffs' ? 'Playoffs' : 'Schedule';
  const renderArenaOperations = () => <ArenaOperationsPanel key={selectedTeam.id} team={selectedTeam} league={leagueName} arena={arena} season={currentSeason} today={arenaDay} confidence={boardConfidence}
            fixture={nextArenaFixture} opponent={nextArenaFixture && getTeam(nextArenaFixture.awayTeamId, effectiveTeams).name}
            market={sponsorMarket} locked={isSimulating || Boolean(pendingMatch)} update={change => {
              if (simulationLock.current || pendingMatch) return;
              setCareerHistory(h => {
                const previous = venueAt(h.arenas?.[selectedTeam.id] ?? openingArena(),selectedTeam,leagueName,arenaDay);
                const updated = change(previous);
                return updated === previous ? h : { ...h, arenas: { ...h.arenas, [selectedTeam.id]: updated } };
              });
            }}/>;
  const renderAcademy = () => <BritishAcademy pathway={academyPathway(leagueName)}
          academy={clubAcademy(careerHistory)} team={selectedTeam}
          season={currentSeason} wageLimit={replacementWageLimit(careerHistory, selectedTeam)} department={routine.department}
          blocked={isSimulating || Boolean(pendingMatch || champion)}
          onGuardianReview={(id, plan, lead) => {
            if (simulationLock.current || pendingMatch || champion) return;
            setCareerHistory(previous => {
              const academy = clubAcademy(previous);
              const updated = reviewAcademyGuardian(academy, selectedTeam, id, currentSeason, plan, lead, routine.department);
              return updated === academy ? previous : { ...previous, britishAcademy: updated };
            });
          }}
          onScout={(id, scoutId) => {
            if (simulationLock.current || pendingMatch || champion) return;
            setCareerHistory(previous => ({ ...previous, britishAcademy: scoutAcademyProspect(
              clubAcademy(previous), id, scoutId, routine.department) }));
          }}
          onPromote={(id) => {
            if (simulationLock.current || pendingMatch || champion) return;
            const change = promoteAcademyProspect(clubAcademy(careerHistory),
              selectedTeam, id, currentSeason, replacementWageLimit(careerHistory, selectedTeam));
            if (!change) return;
            setSelectedTeamState(change.team);
            setRotationPlan(normaliseRotation(change.team, rotation));
            setCareerHistory(recordFanMove({ ...careerHistory, britishAcademy: change.academy }, selectedTeam, change.team, id, currentSeason));
          }} />;
  return (
    <CurrencyContext.Provider value={currency.code}>
    <PartnerDealsContext.Provider value={partnerDeals}>
    <WorldPlayerProvider viewportCapacity={rosterPageCapacity} context={tradeContext} market={market} recruitmentFor={recruitmentFor} publicGames={{season:currentSeason,league:results,playoffs:playoffResults}}>
    <main className={`app-shell club-branded${sidebarCollapsed ? " sidebar-is-collapsed" : ""}`} style={clubThemeProperties(selectedTeam)} data-paged-dashboard={pagedDashboard || undefined} data-paged-recruitment={pagedRecruitment || undefined} data-paged-office={pagedOffice || undefined} data-paged-inbox={pagedInbox || undefined} data-paged-staff={pagedStaff || undefined} data-paged-cup={pagedCup||undefined} data-arena={leagueName === 'BSBL' ? 'domestic' : undefined} data-custom-brand={selectedTeam.brand ? "true" : undefined}>
      {titleToast && <aside className="gm-title-celebration-toast" role="status" aria-live="polite"><strong>{titleToast}</strong></aside>}
      {nablProgress && <div className="nabl-sim-overlay" role="status" aria-live="polite"><strong>Simulating</strong><span>{nablProgress}</span></div>}
      {isSimulating&&!nablProgress&&<div className="gm-sim-status" role="status" aria-live="polite"><span aria-hidden="true" className="gm-sim-spinner"/>Simulating games…</div>}
      {activeView === 'Dashboard' && !nablProgress && <a className="match-day-skip" href="#match-day" onClick={jumpToMatchDay}>Skip to match day</a>}
      <ControllerPromptBar />
      <aside className={`sidebar${mobileNavOpen ? ' mobile-nav-is-open' : ''}`} inert={Boolean(nablProgress)}
        onKeyDown={(event) => { if (event.key === 'Escape' && mobileNavOpen) closeMobileNav(); }}>
        <div className="gm-sidebar-controls">
          <button ref={mobileNavToggle} type="button" className="gm-mobile-menu" aria-controls="gm-sidebar-nav"
            aria-expanded={mobileNavOpen} onClick={() => setMobileNavOpen(!mobileNavOpen)}>
            <Menu size={18} aria-hidden="true" />{mobileNavOpen ? 'Close menu' : 'Career menu'}
          </button>
          <GMDashboardSettings presentation={presentation} onPresentation={setPresentation} display={displayDensity} focus={focusMode} motion={motionMode}
            onDisplay={setDisplayDensity} onFocus={setFocusMode} onMotion={setMotionMode}
            save={{ savedAt, onExport: () => handleExportSave(), onLoad: () => openMainMenu('load') }} />
          <CareerGuide screen={activeView} isNabl={isNabl} hasAplCup={cupEnabled} offered={guideOffered} onDismiss={() => {
            setGuidePreference('dismissed'); setGuideOffered(false);
          }} onNavigate={screen => {
            closeMobileNav(); setRecruitmentLead(undefined);
            if (screen === 'Dressing room') setTalkTarget(undefined);
            if (screen === 'Transfer market') setMarketLink(undefined);
            setActiveView(screen);
          }}/>
          <button className="sidebar-collapse-toggle" type="button" aria-controls="gm-sidebar-nav" aria-expanded={!sidebarCollapsed}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={() => {
              const next = !sidebarCollapsed;
              setSidebarCollapsed(next);
              writeSidebarCollapsed(next);
            }}><span aria-hidden="true">{sidebarCollapsed ? '›' : '‹'}</span></button>
        </div>

        <nav className="sidebar-nav" id="gm-sidebar-nav" aria-label="Main navigation">
          <button className="nav-item" aria-label="Main menu" onClick={() => openMainMenu()}><House size={16} aria-hidden="true" /><span className="nav-label">Main menu</span></button>
          {navGroups.map(group => <div className="gm-nav-group" role="group" aria-label={group.name} key={group.name} data-group-collapsed={boundedNavigation ? viewportNavGroup!==group.name : collapsedGroups.includes(group.name)}>
            <button type="button" className="gm-nav-group-label gm-nav-group-toggle" aria-expanded={boundedNavigation ? viewportNavGroup===group.name : !collapsedGroups.includes(group.name)}
              onClick={()=>boundedNavigation?setViewportNavGroup(previous=>previous===group.name?null:group.name):setCollapsedGroups(previous=>toggleSidebarGroup(previous,group.name))}>
              <span>{group.name}</span><span className="gm-nav-group-arrow" aria-hidden="true">⌄</span>
            </button>
            {group.items.filter(item => (isNabl || !['College Basketball', 'Draft Room'].includes(item.label)) && (item.label!=='Argentine cup'||cupEnabled)).map(item => {
              const Icon = item.icon;
              const isActive = activeView === item.label;
              return (
                <button
                  className={isActive ? 'nav-item active' : 'nav-item'}
                  data-controller-dashboard={item.label === 'Dashboard' && !isActive ? true : undefined}
                  disabled={!item.enabled}
                  aria-label={item.label}
                  aria-current={isActive ? 'page' : undefined}
                  key={item.label}
                  onClick={() => { if (item.enabled) { closeMobileNav(); setRecruitmentLead(undefined); if (item.label === 'Dressing room') setTalkTarget(undefined); if (item.label === 'Transfer market') setMarketLink(undefined); setActiveView(item.label as ActiveView); } }}
                >
                  <Icon size={16} />
                  <span className="nav-label">{item.label}</span>
                  {!item.enabled && <span className="soon-pill">Soon</span>}
                </button>
              );
            })}
          </div>)}
        </nav>
        <details className="sidebar-quick-help">
          <summary>Quick help</summary>
          <div className="assistant-notes">
            <div className="assistant-note"><strong>OVR</strong><span>Current player level right now.</span></div>
            <div className="assistant-note"><strong>POT</strong><span>Projected ceiling with development.</span></div>
            <div className="assistant-note"><strong>Board Confidence</strong><span>Low confidence increases pressure and risk.</span></div>
          </div>
        </details>
      </aside>

      <section className="content-area" ref={dashboardContent} inert={Boolean(nablProgress)}>
        <header className="hero-card gm-club-header" data-compact={activeView !== 'Dashboard' || pagedDashboard || undefined} data-venue-grade={arena.site.grade} style={venueArt(arena.site.grade, activeView)}>
          <TeamLogo club={selectedTeam} teamId={selectedTeam.id} teamName={selectedTeam.name}
            logoSrc={selectedTeam.logoUrl ?? selectedTeam.miniLogoUrl} size={64} decorative />
          <div className="gm-club-title">
            <h2 className="club-identity-heading"><ClubWordmark team={selectedTeam} /></h2>
            <p className="gm-league-caption"><LeagueMark league={leagueName} size={17} />{competitions[leagueName].title}{isNabl && ` · ${getNablClub(selectedTeam.id)?.conference}`} · {selectedTeam.nation} · {careerDifficulty(careerHistory.difficulty)}</p>
          </div>
          {userStanding && <dl className="gm-club-record">
            <div><dt title="Wins and losses">Record</dt><dd>{userStanding.wins}–{userStanding.losses}</dd></div>
          </dl>}
          <GMPhone reportScreen={activeView} onOpenTransfers={openTransferMarket} onOpenTalk={openTalk} homeRef={phoneHome} messages={messages} history={careerHistory} team={selectedTeam} games={[...results, ...playoffResults]} replayTeams={effectiveTeams}
            staff={departmentMembers(routine.department)} clock={phoneClock} dayLabel={calendarMode === 'weekly' ? WEEK_DAYS[routine.day] : calendar.days[0]?.weekday ?? 'Fixture prep'}
            market={market} collegeSeed={collegeSeed} worldProgress={results.length / seasonFixtures.length}
            onOpenRecruitment={(name) => {
              setRecruitmentLead(previous => ({ name, visit: (previous?.visit ?? 0) + 1 }));
              setActiveView('Free Agents');
            }}
            onOpenCollege={isNabl ? () => setActiveView('College Basketball') : undefined}
            onResolveRivalry={(a,b,method)=>setCareerHistory(previous=>resolveRivalry(previous, selectedTeam, a,b,method,
              Math.max(0,...departmentMembers(routine.department).filter(s=>s.role==='Assistant Coach'||s.role==='Development Coach').map(s=>s.evaluation)),currentSeason,phoneClock.clubGamesPlayed))}
            onOpenTrade={() => setActiveView('Trade Centre')}
            tradeConversation={tradeThread} onTradeAction={handleTradeAction}
            onOpenContract={() => setActiveView('Contract Offers')}
            onOpenStaff={() => setActiveView('Staff')}
            onOpenInbox={() => setActiveView('Inbox')}
            onVerifyMedia={() => setCareerHistory((history) => verifyMediaCase(history, phoneClock))}
            onMediaReply={(reply) => setCareerHistory((history) => resolveMediaCase(history, selectedTeam, phoneClock, reply))}
            onYouthReview={handleYouthReview}
            onContact={(id,topic)=>{
              const next=startGMContact(careerHistory, selectedTeam, routine.department,phoneClock,id,topic);
              if(next){setCareerHistory(next.history);setSelectedTeamState(next.team);}
            }}
            onRead={(ids) => setCareerHistory((history) => ids.reduce(readGMMessage, history))}
            onReply={(message, choice) => {
              if (message.id.startsWith('recurring:')) {
                const next = replyToRecurring({history:careerHistory,team:selectedTeam,department:routine.department,
                  tactics,rotation,market,clock:phoneClock,busy:Boolean(pendingMatch)||simulationLock.current},message.id,choice);
                if (next) { setCareerHistory(next.history); setSelectedTeamState(next.team); if(next.tactics!==tactics)setTactics(next.tactics); }
                return;
              }
              const next = replyToGMMessage(careerHistory, selectedTeam, message, choice, phoneClock);
              if (next) { setCareerHistory(next.history); setSelectedTeamState(next.team); }
            }} />
        </header>
        <ClubCalendar calendar={calendar} condensed={activeView !== 'Dashboard' || pagedDashboard}
          currentShortcut={activeView === scheduleView ? 'schedule' : activeView === 'Staff' ? 'staff' : undefined}
          openStaff={() => setActiveView('Staff')} openSchedule={() => setActiveView(scheduleView)}
          action={continueAction && <ContinueDock action={continueAction} />} />
        {saveStatus}
        <div className="gm-career-view" data-office={!['Dashboard', 'Results', 'Playoffs'].includes(activeView) || undefined} ref={careerView} onFocusCapture={event => { lastViewControl.current = event.target; }}>
        {activeView === 'GM Office' && <GMOffice team={selectedTeam} clubs={effectiveTeams} league={leagueName} season={currentSeason}
          profile={readManagerProfile(careerHistory.managerProfile)} profileLocked={Boolean(pendingMatch)||isSimulating}
          onProfileCreate={handleCreateManagerProfile} onProfileAllocate={handleAllocateManagerPoint}
          bounded={pagedOffice} confidence={clubConfidence(selectedTeam,careerHistory,currentSeason,[...results,...playoffResults],boardConfidence)}
          grade={arena.site.grade} site={arena.site} today={arenaDay} balance={arena.balance} champions={careerHistory.champions} celebrations={titleCelebrations(careerHistory)} championId={champion?.standing.teamId}
          last={latestResult} next={opponent ?? (nextPlayoffFixture ? getTeam(nextPlayoffFixture.homeTeamId === selectedTeam.id
            ? nextPlayoffFixture.awayTeamId : nextPlayoffFixture.homeTeamId, effectiveTeams) : undefined)}
          playoff={scheduleView === 'Playoffs'} navigate={setActiveView} phone={button => phoneHome.current?.(button)}
          matchDay={nextPlayoffFixture ? () => setActiveView('Playoffs') : goToMatchDay} />}
        {pagedDashboard && <nav className="viewport-sections dashboard-sections" aria-label="Dashboard sections">
          {dashboardPages.map(page=>
            <button key={page} type="button" className="option-button" aria-pressed={dashboardPage===page} onClick={()=>setDashboardPage(page)}>{page}{page==='Tasks'&&managerTasks.length>0? ` (${managerTasks.length})`:''}</button>)}
        </nav>}
        {dashboardShows('Opening lineup') && firstWeekOnDashboard && nextHomeTeam && nextAwayTeam && (
          <details className="panel gm-first-week-guide" open={pagedDashboard || undefined}>
            <summary data-opening-decision={weekChoice ? undefined : true}>
              <span className="gm-decision-icon" aria-hidden="true">{weekChoice ? <Check /> : <ClipboardList />}</span>
              <span className="gm-decision-title">{weekChoice ? 'Opening lineup · plan saved' : 'Set your opening lineup'}</span>
              <span className="gm-decision-context">{firstFixture.neutralVenue ? 'Neutral court' : nextHomeTeam.id === selectedTeam.id ? 'Home' : 'Away'} · {nextHomeTeam.id === selectedTeam.id ? nextAwayTeam.name : nextHomeTeam.name}</span>
              <ChevronDown className="gm-decision-disclosure" aria-hidden="true" size={18} />
            </summary>
            <FirstWeekPanel fixtureId={firstFixture.id} team={preparedTeam} mode={calendarMode}
              opponent={nextHomeTeam.id === selectedTeam.id ? nextAwayTeam : nextHomeTeam} choice={weekChoice}
              plan={previewLineup} move={suggestedProspectMove(preparedTeam, resolveLineup(preparedTeam, rotation, { ...routine, lineup: 'manager' }))} disabled={isSimulating}
              choose={(choice)=>{chooseFirstWeek(choice);if(pagedDashboard&&choice.choice==='skip')setDashboardPage('Match day');}} openStaff={() => setActiveView('Staff')}
              play={() => handlePlayToHalftime(false, true)} quick={() => { handleSimulateToNextMyGame(); setActiveView('Results'); }} />
          </details>
        )}
        {dashboardShows('Advance date') && advanceCalendarPanel}
        {dashboardShows('Match day') && cupCheckpoint && cupWorkbench()}
        {dashboardShows('Match day') && !cupCheckpoint && (
          <MatchDayPanel
            currentRound={currentRound}
            remainingRegularGames={outstanding.length}
            championName={champion?.standing.teamName ?? null}
            openPlayoffs={() => setActiveView('Playoffs')}
            openSummary={() => setActiveView('Summary')}
            finishSeason={handleSimulateSeasonEnd}
            handleSimulateCurrentRound={handleSimulateCurrentRound}
            handleSimulateNextFixture={handleSimulateToNextMyGame}
            handlePlayToHalftime={() => handlePlayToHalftime()}
            handleLiveCoaching={() => handlePlayToHalftime(false, true)}
            handleSimulateRestOfSeason={handleSimulateRestOfSeason}
            handleSimulateToKeyEvent={handleSimulateToKeyEvent}
            isSimulating={isSimulating}
            nextAwayTeam={nextAwayTeam}
            nextFixture={nextFixture}
            nextGameLabel={boardFixtureDate !== undefined && calendar.days[0]?.date === boardFixtureDate ? "Game day" : boardFixtureDate !== undefined ? `Next game · ${fixtureDate(boardFixtureDate, true)}` : "Next game"}
            nextHomeTeam={nextHomeTeam}
            pairing={nextFixture && nextHomeTeam && nextAwayTeam && <FixturePairing fixture={nextFixture}
              {...fixtureInfo} day={boardFixtureDate} home={nextHomeTeam} away={nextAwayTeam} league={leagueName}
              standings={standings} results={results} totalRounds={totalRounds} />}
            briefing={nextFixture && nextHomeTeam && nextAwayTeam && <FixtureBriefing fixture={nextFixture}
              {...fixtureInfo}
              day={boardFixtureDate} home={nextHomeTeam} away={nextAwayTeam} standings={standings} results={results} />}
            openTactics={() => setActiveView('Tactics')}
            opponentTurnaround={opponentTurnaround}
            opponentName={opponent?.name}
            nextMatchupLabel={nextMatchupLabel}
            nextMatchupOdds={nextMatchupOdds}
            tactics={tactics}
            simKeyEvent={simKeyEvent}
            simNotice={simNotice}
            setSimKeyEvent={setSimKeyEvent}
            leagueName={leagueName}
            hasRivalBids={hasRivalBids} openFreeAgents={() => setActiveView('Free Agents')}
          />
        )}
        {dashboardShows('Routine') && (() => {
          const sessionLabel = routine.day === MATCH_DAY ? 'Match day' : PRACTICE_SLOTS.some(({ day }) => day === routine.day) ? wording.practiceSession : clearDays === 0 ? 'No passive rest' : wording.recoverySession;
          const daysToGame = nextFixture ? MATCH_DAY - routine.day : null;
          const stepUnit = calendar.mode === 'fixture' ? 'prep slot' : 'day';
          const handsOn = routine.training === 'manager' && routine.lineup === 'manager';
          const delegated = routine.training === 'staff' && routine.lineup === 'staff';
          return <article className="panel gm-today" aria-label="Manager routine">
            <div className="gm-today-head">
              <div>
                <p className="eyebrow">Today · {calendar.position}</p>
                <h3>{preparationDue ? sessionLabel : 'No fixture scheduled'}</h3>
                {preparationDue && <p className="muted">{wording.defaultFocus(FOCUS_LABELS[trainingFocus])}{daysToGame !== null && daysToGame > 0 ? ` · ${daysToGame} ${stepUnit}${daysToGame === 1 ? '' : 's'} to tip-off` : ''}
                  </p>}
              </div>
            </div>
            {briefingDue &&
              <button className="primary-action gm-today-event" onClick={goToMeeting}>Open governor briefing</button>}
            {boardMeetingDue && <button className="primary-action gm-today-event" onClick={goToMeeting}>Open board meeting</button>}
            {shortTurnaround && <div className="assistant-note gm-today-alert" aria-label="Short turnaround">
              <strong>{clearDays === 0 ? 'Back-to-back' : `${clearDays} clear day${clearDays === 1 ? '' : 's'} before tip-off`}</strong>
              <span>Heavy minutes carry higher injury risk on short rest. {routine.lineup === 'staff' && !routine.overrides?.lineup
                ? 'Your lineup coach gives more weight to fatigue.' : 'Your planned rotation stays in your control.'}</span>
              <button className="secondary-action" onClick={() => setActiveView('Staff')}>View projected fatigue and minutes</button>
            </div>}
            <div className="gm-today-grid">
              <section className="gm-today-block" aria-label={wording.owners}>
                <h4>{wording.owners}</h4>
                <div className="gm-segmented" role="group" aria-label="Management style">
                  <button type="button" className="option-button" aria-pressed={handsOn} onClick={() => setRoutine((current) => setDecisionOwners(current, { training: 'manager', lineup: 'manager' }))}>Hands-on</button>
                  <button type="button" className="option-button" aria-pressed={delegated} onClick={() => setRoutine((current) => setDecisionOwners(current, { training: 'staff', lineup: 'staff' }))}>Delegate to staff</button>
                </div>
                <div className="gm-today-leads">
                  <label>Training lead <select value={routine.training} onChange={(e) => setRoutine(setDecisionOwners(routine, { training: e.target.value === 'staff' ? 'staff' : 'manager' }))}>
                    <option value="manager">Manager</option><option value="staff">{dutyLead(routine.department, 'training').member.name}</option>
                  </select></label>
                  <label>Lineup lead <select value={routine.lineup} onChange={(e) => setRoutine(setDecisionOwners(routine, { lineup: e.target.value === 'staff' ? 'staff' : 'manager' }))}>
                    <option value="manager">Manager</option><option value="staff">{dutyLead(routine.department, 'lineup').member.name}</option>
                  </select></label>
                </div>
                {routine.overrides?.lineup && <p className="muted">Your rotation will be used for the next game only.</p>}
              </section>
              <section className="gm-today-block" aria-label={wording.practice}>
                <h4>{wording.practice}</h4>
                {preparationDue && detailedThisFixture && <p className="muted">Team training uses the dated calendar.</p>}
                {preparationDue && !detailedThisFixture && (
                  <fieldset>
                    <legend>Practice plan</legend>
                    {recoveryFixture && <p>Workload planner: unfinished slots are set to Recovery for this fixture.</p>}
                    {PRACTICE_SLOTS.map(({ slot, day }) => {
                      const label = practiceSlotLabel(slot, calendarMode);
                      const done = routine.completed.find((entry) => entry.slot === slot);
                      if (routine.day > day) {
                        return <p key={slot}><strong>{label} complete:</strong> {done ? describePractice(done) : 'No session details were recorded in this older save.'}</p>;
                      }
                      if (recoveryFixture) return <p key={slot}><strong>{label}:</strong> Recovery</p>;
                      if (routine.training === 'staff') {
                        return <p key={slot}><strong>{label}:</strong> {routine.overrides?.practice?.[slot] ? 'Your one-off choice' : 'Training coach currently recommends'}: {FOCUS_LABELS[resolveTraining(selectedTeam, routine, trainingFocus, slot)]}.</p>;
                      }
                      return (
                        <label key={slot}>{label} practice <select value={routine.planned[slot] ?? ''}
                          onChange={(event) => {
                            const value = event.target.value;
                            setRoutine((current) => planPractice(current, slot, isFocus(value) ? value : null));
                          }}>
                          <option value="">{wording.useDefault}</option>
                          {(Object.keys(FOCUS_LABELS) as TrainingFocus[]).map((focus) => <option value={focus} key={focus}>{FOCUS_LABELS[focus]}</option>)}
                        </select></label>
                      );
                    })}
                  </fieldset>
                )}
                {!preparationDue && <p className="muted">Practice resumes with the next fixture.</p>}
              </section>
            </div>
            <div className="gm-today-links">
              <button className="secondary-action" onClick={() => setActiveView('Staff')}>Review staff plans</button>
              {preparationDue && detailedThisFixture
                ? <button className="secondary-action" onClick={() => setActiveView('Training')}>Open training calendar</button>
                : <button className="secondary-action" onClick={() => setActiveView('Training')}>Manage individual training</button>}
              {selectedTeam.roster.some((player) => player.injury?.medical) &&
                <button className="secondary-action" onClick={() => setActiveView('Training')}>Open Medical Room</button>}
            </div>
          </article>;
        })()}

        {dashboardShows('Club status') && openingCampResult && results.length === 0 && <article className="panel" aria-label="Offseason camp result">
          <h3>Offseason camp result</h3>
          <p>{openingCampResult.playerName}: {openingCampResult.status === 'no-show' ? 'did not attend.'
            : openingCampResult.changes.some(change => change.after !== change.before) ? 'skill improvements recorded.' : 'attended; no rating gain.'}</p>
          <button className="secondary-action" onClick={() => setActiveView('Development')}>Review camp results</button>
        </article>}

        {dashboardShows('Club status') && firstWeekResult && weekChoice && (
          <button className="secondary-action" onClick={() => setActiveView('Results')}>Review Your First Match</button>
        )}
        {activeView === 'Dashboard' && (
          <DashboardView
            page={pagedDashboard?dashboardPage:undefined}
            capacity={rosterPageCapacity}
            boardConfidence={boardConfidence}
            boardReview={employment && !employment.outOfWork ? employment.review : undefined}
            developmentReady={developmentReady}
            latestResult={latestResult}
            results={results}
            playoffResults={playoffResults}
            teams={effectiveTeams}
            navigate={view => view === 'Dressing room' && requests.length ? openTalk(requests[0])
              : view === 'Transfer market' ? openTransferMarket(transfers.bids[0]?.playerId) : setActiveView(view)}
            selectedTeam={selectedTeam}
            tiredCount={tiredCount}
            injuredCount={injuredCount}
            standings={standings}
            managerTasks={managerTasks}
            seasonObjective={seasonObjective}
            objectiveProgress={objectiveProgress}
            userStanding={userStanding}
          />
        )}
        {activeView === 'Dashboard' && <div hidden={!dashboardShows('Kits')}><ManagedKits key={selectedTeam.id} team={selectedTeam} confirmedKit={confirmedKit} onSave={kit => setSelectedTeamState(team => ({ ...team, kit }))} /></div>}
        {activeView === 'Inbox' && (
          <InboxScreen key={selectedTeam.id} pageCapacity={pagedInbox ? rosterPageCapacity : 0}
            transferDecisions={<TransferDecisions pageCapacity={pagedInbox ? rosterPageCapacity : 0} context={tradeContext} book={transfers} onReview={id => {
              const read = messages.filter(message => id ? message.transferLink === id : message.agentOffer).map(message => message.id);
              setCareerHistory(previous => read.reduce(readGMMessage, previous));
              openTransferMarket(id);
            }} />}
            boardConfidence={boardConfidence}
            currentRound={currentRound}
            latestConditionReport={latestConditionReport}
            latestDevelopmentReport={latestDevelopmentReport}
            latestResult={latestResult}
            sponsorRequests={offersFor(arena.partners, sponsorMarket).map(offer => ({ id: offer.id, line:
              sponsorNegotiations(arena.partners,sponsorMarket).some(row=>row.offer.id===offer.id&&row.reply)
                ? 'Negotiation reply: '+requestLine(offer)+' Review the updated terms.' : requestLine(offer) }))}
            nextAwayTeam={nextAwayTeam}
            nextHomeTeam={nextHomeTeam}
            selectedTeam={selectedTeam}
            standings={standings}
            userStanding={userStanding}
            focusMode={focusMode}
            onNavigate={(view) => setActiveView(view)}
          />
        )}

        {activeView === 'Dressing room' && <DressingRoom
          key={selectedTeam.id} team={selectedTeam} history={careerHistory} room={room}
          selectedId={talkTarget} onSelect={setTalkTarget} blocked={Boolean(pendingMatch) || isSimulating} canPlay={preparationDue}
          onYouthReview={handleYouthReview} onTalk={handlePlayerTalk} onStyleTalk={handlePlayerStyleTalk} assignedRoles={tactics.playerRoles} onTactics={() => setActiveView('Tactics')} onContracts={() => setActiveView('Contracts')}
          onMarket={tradeWindowOpen(tradeContext) ? openTransferMarket : undefined}
          onTrade={tradeWindowOpen(tradeContext) ? id => {
            setTradePrefill({ outgoingId: id, incomingId: '', rivalId: '', offerNumber: 0 });
            setActiveView('Trade Centre');
          } : undefined} />}
        {activeView === 'Roster' && <RosterScreen room={{ requests, onTalk: openTalk, onTransfer: tradeWindowOpen(tradeContext) ? openTransferMarket : undefined, blocked: Boolean(pendingMatch) }}
          key={selectedTeam.id} team={selectedTeam} results={results} onChangePlayerPosition={handleChangePlayerPosition}
          pageCapacity={rosterPageCapacity} onBackToDashboard={()=>setActiveView('Dashboard')}
          academy={renderAcademy()}
          titles={clubTitles(selectedTeam, careerHistory.champions)}
          profileData={{ season: currentSeason, leagueResults: results, communications: careerHistory.gmCommunications,
            playoffResults: playInEnabled ? playoffResults.filter((game) => !isPlayInGame(game)) : playoffResults,
            playInResults: playInEnabled ? playoffResults.filter(isPlayInGame) : undefined, archive: careerHistory.resultArchive,
            teamNames: new Map(effectiveTeams.map((team) => [team.id, team.name])), rotation, playerRoles: tactics.playerRoles,
            openTactics: () => setActiveView('Tactics') }}
        />}
        {activeView === 'Development' && <DevelopmentScreen latestDevelopmentReport={latestDevelopmentReport} team={selectedTeam} history={careerHistory} season={currentSeason} department={routine.department} />}
        {activeView === 'Contracts' && <ContractsScreen onTransfer={tradeWindowOpen(tradeContext) ? openTransferMarket : undefined} onTalk={openTalk} history={careerHistory} onOpenMarket={() => setActiveView('Free Agents')}
          team={selectedTeam} season={currentSeason} leagueResults={results} playoffResults={playoffResults}
          previousSeason={careerHistory.resultArchive.find(({ seasonNumber }) => seasonNumber === currentSeason - 1)}
          onReleasePlayer={handleReleasePlayer} onRenewContract={handleRenewContract} matchInProgress={Boolean(pendingMatch)}
        />}
        {activeView === 'Draft Room' && isNabl && <NablDraftScreen key={currentSeason} programs={collegePrograms} season={currentSeason}
          lotteryWeights={nablLotteryWeights(careerHistory, currentSeason)}
          proFinished={Boolean(champion)} collegeFinished={collegeDraftFinished} state={draftState} managedId={selectedTeam.id}
          clubNames={new Map(effectiveTeams.map(club=>[club.id,club.name]))} clubs={effectiveTeams} reports={collegeState.reports}
          scouts={recruitmentScouts(routine.department).map(({id,name})=>({id,name}))} onScout={(playerId,scoutId)=>{if(!draftState)return;const prospect=draftState.prospects.find(p=>p.player.id===playerId&&!draftState.selections.some(x=>x.playerId===playerId));if(!prospect||isSimulating||simulationLock.current)return;setCareerHistory(history=>({...history,collegeBasketball:reportDraftProspect(collegeSeasonFor(history.collegeBasketball,collegeYear),prospect,scoutId,routine.department,selectedTeam.roster)}));}}
          archive={careerHistory.nablDraftArchive ?? []} rights={careerHistory.nablRookieRights ?? []}
          canClaim={selectedTeam.roster.length < NABL_ROSTER_LIMIT && returningTeam(selectedTeam).roster.length < NABL_ROSTER_LIMIT} busy={isSimulating} notice={draftNotice}
          onStart={() => {
            if (!champion || draftState || simulationLock.current) return;
            const draft = startDraft({ season:currentSeason, seed:rngSeed, portraits:careerHistory.portraitCohort, standings, regularResults:results,
              playoffResults, collegeSeason:careerHistory.collegeBasketball, previousDrafts:careerHistory.nablDraftArchive,
              lotteryWeights:nablLotteryWeights(careerHistory,currentSeason) });
            if (draft) {
              setDraftNotice(null);
              setCareerHistory(history=>({...history,nablDraft:advanceDraft(draft,selectedTeam.id,effectiveTeams)}));
            } else setDraftNotice('The draft could not open. Both competitions need their completed results and a valid prospect class.');
          }}
          onPick={(id) => setCareerHistory(history=>history.nablDraft
            ? {...history,nablDraft:advanceDraft(history.nablDraft,selectedTeam.id,effectiveTeams,id)} : history)}
          onAuto={() => {
            if (!draftState || !window.confirm('Let the computer make all remaining selections, including yours?')) return;
            setCareerHistory(history=>history.nablDraft?{...history,nablDraft:advanceDraft(history.nablDraft,'',effectiveTeams)}:history);
          }}
          onClaim={(id) => {
            if (simulationLock.current || pendingMatch) return;
            const signed=claimRookie(careerHistory,selectedTeam,id,currentSeason);
            if(signed){setSelectedTeamState(signed.team);setCareerHistory(signed.history);}
          }}
          openCollege={()=>setActiveView('College Basketball')} />}
        {activeView === 'College Basketball' && isNabl && <CollegeScreen key={collegeYear} currentProSeason={currentSeason}
          teams={collegePrograms} schedule={collegeSchedule} state={collegeState} previous={careerHistory.lastCollegeBasketball}
          department={routine.department} busy={isSimulating} notice={collegeNotice}
          startCurrent={() => setCareerHistory(history => {
            const recap = recapCollegeSeason(history.collegeBasketball);
            if (!recap || recap.season >= currentSeason || simulationLock.current) return history;
            return { ...history, lastCollegeBasketball: recap, collegeBasketball: undefined };
          })}
          advance={(finish) => { void advanceCollege(finish); }}
          watch={(id) => setCareerHistory(history => ({ ...history,
            collegeBasketball: toggleCollegeWatch(collegeSeasonFor(history.collegeBasketball, collegeYear), id, collegePrograms) }))}
          scout={(candidate, scoutId) => setCareerHistory(history => ({ ...history, collegeBasketball:
            reportCollegeProspect(collegeSeasonFor(history.collegeBasketball, collegeYear), candidate, scoutId, routine.department, selectedTeam.roster) }))} />}
        {activeView === 'Free Agents' && <FreeAgentsScreen viewportCapacity={rosterPageCapacity} key={recruitmentLead?.visit ?? 0} initialQuery={recruitmentLead?.name}
          market={market} league={leagueName} team={offseasonRoster?.team ?? selectedTeam} history={careerHistory.resultArchive} approvedWageLimit={replacementWageLimit(careerHistory,selectedTeam)}
          decisions={careerHistory.marketDecisions ?? []} matchInProgress={Boolean(pendingMatch) || isSimulating}
          nextSeason={offseasonRoster ? currentSeason + 1 : undefined} activeNegotiationId={activeNegotiationId}
          publicGames={{ season: currentSeason, league: results, playoffs: playoffResults }}
          onOpenOffers={(id) => { setContractTargetId(id); setActiveView('Contract Offers'); }}
          recruitment={recruitmentFor(market)}
        >
          {renderAcademy()}
        </FreeAgentsScreen>}
        {activeView === 'Contract Offers' && <ContractOffers context={contractContext} initialPlayerId={contractTargetId}
          onSubmit={(id, terms) => {
            if (simulationLock.current) return;
            const next = makeContractOffer(contractContext, id, terms);
            if (next) setCareerHistory(next);
          }}
          onWithdraw={() => setCareerHistory((history) => history.contractOffer && !history.contractOffer.closed
            ? { ...history, contractOffer: { ...history.contractOffer, closed: 'withdrawn' } } : history)}
          onConfirm={() => {
            if (simulationLock.current) return;
            const next = confirmContractOffer(contractContext);
            const active = careerHistory.contractOffer;
            if (next && active) {
              setSelectedTeamState(next.team);
              setCareerHistory(recordFanMove(next.history, selectedTeam, next.team, active.playerId, currentSeason));
              if (!contractContext.offseason) setRotationPlan(updateRotationMinutes(next.team, rotation, active.playerId, active.terms.promisedMinutes));
            }
          }} />}
        {activeView === 'Transfer market' && <TransferMarket context={tradeContext} pageCapacity={pagedRecruitment ? rosterPageCapacity : 0}
          recruitmentFor={recruitmentFor} publicGames={{ season: currentSeason, league: results, playoffs: playoffResults }}
          regional={{ department: routine.department, today: trainingToday, onBook: bookRegionalScout }}
          key={selectedTeam.id + '-' + (marketLink?.visit ?? 0)} initialPlayer={marketLink?.playerId}
          onSwaps={() => { setTradePrefill(undefined); setActiveView('Trade Centre'); }}
          onTactics={() => setActiveView('Tactics')} onStaff={() => setActiveView('Staff')}
          onAction={action => {
            if (simulationLock.current) return null;
            const next = applyTransfer(tradeContext, action);
            if (!next) return null;
            setCareerHistory(next.history);
            if (next.team !== selectedTeam) {
              setSelectedTeamState(next.team);
              const arrival = next.team.roster.find(p => !selectedTeam.roster.some(row => p.id === row.id));
              setRotationPlan(arrival?.contract?.promisedMinutes
                ? updateRotationMinutes(next.team, rotation, arrival.id, arrival.contract.promisedMinutes)
                : normaliseRotation(next.team, rotation));
            }
            return next;
          }} />}
        {activeView === 'Trade Centre' && <TradeCentre context={tradeContext} onMarket={() => openTransferMarket()}
          key={tradePrefill ? `counter-${tradePrefill.offerNumber}` : 'trade-centre'}
          prefill={tradePrefill && (tradePrefill.offerNumber === careerHistory.clubTradeOffer?.number
            || tradePrefill.offerNumber === 0 && requests.includes(tradePrefill.outgoingId)) ? tradePrefill : undefined}
          conversation={tradeThread}
          onScout={(number) => handleTradeAction('request-scout', number)}
          onMedical={(number) => handleTradeAction('request-medical', number)}
          onOffer={(terms) => {
            if (simulationLock.current) return;
            const next = submitClubTrade(tradeContext, terms);
            if (next) { setCareerHistory(next); setTradePrefill(undefined); }
          }}
          onWithdraw={(number) => handleTradeAction('withdraw', number)}
          onConfirm={(number) => handleTradeAction('confirm', number)} />}
        {activeView === 'Board & Finance' && <>
          <BoardFinanceScreen boardConfidence={boardConfidence} employment={employment}
            careerState={{ currentSeason, careerPhase, careerHistory }} onReviewContracts={() => setActiveView('Contracts')}
            tradeWindow={boardTradeWindowClosed ? 'closed' : tradeContext.busy ? 'busy' : 'open'}
            onTransfers={() => openTransferMarket()} onReviewTrades={() => setActiveView('Trade Centre')} selectedTeam={selectedTeam} standings={standings} userStanding={userStanding}
            matchday={<MatchdayFinancePanel history={careerHistory} season={currentSeason} team={selectedTeam}
            options={nextTicketFixture ? ticketOptions.flatMap(price => {
              const venue = venueAt(arena,selectedTeam,leagueName,fixtureDays.get(nextTicketFixture.id) ?? arenaDay);
              const gate = runGate(nextTicketFixture, currentSeason, selectedTeam, getTeam(nextTicketFixture.awayTeamId, effectiveTeams), price,
                venue.levels.seating, venue.site.extraSeats, leagueName, recentGateForm(results, selectedTeam.id), bookedTheme(venue,nextTicketFixture,currentSeason,selectedTeam,leagueName));
              return gate ? [gate] : [];
            }) : []}
            forecast={price => {
              if (!nextTicketFixture) return undefined;
              const venue = venueAt(arena,selectedTeam,leagueName,fixtureDays.get(nextTicketFixture.id) ?? arenaDay);
              return runGate(nextTicketFixture,currentSeason,selectedTeam,getTeam(nextTicketFixture.awayTeamId,effectiveTeams),price,
                venue.levels.seating,venue.site.extraSeats,leagueName,recentGateForm(results,selectedTeam.id), bookedTheme(venue,nextTicketFixture,currentSeason,selectedTeam,leagueName));
            }} currentPrice={confirmedTicketPrice} locked={isSimulating || Boolean(pendingMatch)}
            onPrice={(fixtureId: string, price: TicketPrice) => {
              if (simulationLock.current || pendingMatch) return;
              setCareerHistory(history => confirmTicketPrice(history, nextTicketFixture, currentSeason, selectedTeam.id, fixtureId, price));
            }} />}>
          <button className="secondary-action" type="button" onClick={()=>{setArenaSection('arena');setActiveView('Arena Management');}}>Open Arena Management</button>
          {renderArenaOperations()}
          {activeGovernor && briefingEvidence && <GovernorBriefingPanel key={selectedTeam.id} clubId={selectedTeam.id} office={activeGovernor}
            season={currentSeason} choices={briefingSlots} activeFixtureId={nextFixture?.id} day={routine.day}
            busy={isSimulating||Boolean(pendingMatch)} detailed={detailedThisFixture}
            trainingLead={dutyLead(routine.department,'training').member.name} evidence={briefingEvidence}
            onBook={handleBookGovernor} onResolve={handleGovernorBriefing} />}
          {!isNabl && employment && !employment.outOfWork && meetingEvidence &&
            <BoardDirectorsPanel key={selectedTeam.id} clubId={selectedTeam.id} office={activeDirectorOffice} season={currentSeason}
              day={routine.day} fixtureId={nextFixture?.id} slots={boardMeetingSlots} weekly={calendarMode === 'weekly'} detailed={detailedThisFixture}
              trainingLead={dutyLead(routine.department,'training').member.name} evidence={meetingEvidence}
              busy={isSimulating||Boolean(pendingMatch)} book={handleBookBoardMeeting} resolve={handleAdvanceDay} />}
          <SponsorLockup owner={selectedTeam.id} label="Club partner" />
          </BoardFinanceScreen>
          <FanConsultationPanel history={careerHistory} season={currentSeason}
            onSave={(plan) => setCareerHistory((history) => saveFanConsultation(history, plan, currentSeason))} />
        </>}
        {activeView === 'Arena Management' && <>
          <div className="screen-heading"><div><p className="eyebrow">Club facilities and identity</p><h3>Arena Management</h3><p className="muted">Plan facilities, construction projects, event nights and club kits.</p></div></div>
          <div className="action-row" role="group" aria-label="Arena Management tabs">
            <button type="button" aria-pressed={arenaSection==='arena'} onClick={()=>setArenaSection('arena')}>Arena &amp; facilities</button>
            <button type="button" aria-pressed={arenaSection==='kits'} onClick={()=>setArenaSection('kits')}>Club kits</button>
          </div>
          {arenaSection==='arena'?renderArenaOperations():<ManagedKits key={selectedTeam.id} team={selectedTeam} confirmedKit={confirmedKit} onSave={kit=>{
            if(!simulationLock.current&&!pendingMatch)setSelectedTeamState(team=>({...team,kit}));
          }}/>}
        </>}
        {activeView === 'Staff' && (<>
          <StaffScreen pageCapacity={pagedStaff ? rosterPageCapacity : 0} key={selectedTeam.id} history={careerHistory} team={selectedTeam} routine={routine} onChange={setRoutine} currentSeason={currentSeason} season={currentSeason+Number(Boolean(champion))}
            blocked={isSimulating||Boolean(pendingMatch)}
            employedElsewhere={formerClubHireIds(careerHistory, selectedTeam.id, currentSeason)}>
            <WorkloadPlanner team={selectedTeam} fixtures={fixturesToPlan} initialFixtureId={workloadFixtureFocus}
              plans={workloadPlans?.limits ?? {}} results={[...results, ...playoffResults]}
              nextProjection={nextFixture && preparedForOdds ? { id: nextFixture.id, team: preparedForOdds.team,
                focus: preparedForOdds.routine.completed.at(-1)?.focus ?? 'Balanced' } : undefined}
              recoveryPlans={Object.fromEntries((Array.isArray(workloadPlans?.recovery) ? workloadPlans.recovery : []).map(id => [id, 'recovery' as const]))}
              onPlan={(id, plan) => changeWorkload(id, plan)} onRecovery={(id, mode) => changeWorkload(id, undefined, mode)} />
            <StaffControlPanel team={selectedTeam} routine={routine} rotation={rotation} mode={calendarMode}
              trainingFocus={trainingFocus} preparationDue={preparationDue} clearDays={clearDays} recoveryFixture={recoveryFixture}
              datedPreparedTeam={detailedThisFixture ? preparedForOdds?.team : undefined}
              hasWorkloadPlan={Boolean(nextFixture && workloadPlans?.limits?.[nextFixture.id])} onChange={setRoutine}
              openTactics={() => setActiveView('Tactics')} />
          </StaffScreen>
        </>)}
        {activeView === 'Tactics' && (
          <>
          <TacticsScreen
            rules={rules}
            team={selectedTeam}
            tactics={tactics}
            rotationPlan={rotation}
            playCoach={coachPlayProfile(routine.department)}
            onRotationChange={setRotationPlan}
            onTacticsChange={setTactics}
          />
          </>
        )}
        {activeView === 'Schedule' && advanceCalendarPanel}
        {activeView === 'Schedule' && (
          <ScheduleScreen fixtureArenaInfo={fixtureArenaInfo}
            currentRound={currentRound}
            fixtures={scheduleFixtures}
            standings={standings}
            focusMode={focusMode}
            results={results}
            selectedTeamId={selectedTeam.id}
            teams={effectiveTeams}
            totalRounds={totalRounds}
            leagueName={leagueName}
            season={currentSeason}
            today={trainingToday}
            calendarEvents={calendarEvents} calendarActivities={calendarActivities} calendarUndated={calendarUndated}
            onOpenArgentineCup={cupEnabled ? ()=>setActiveView('Argentine cup') : undefined}
            onPlanTraining={openTrainingDay}
            onPlanFixture={(id) => { setWorkloadFixtureFocus(id); setActiveView('Staff'); }}
          />
        )}
        {activeView === 'Results' && firstWeekResult && weekChoice && (
          <FirstWeekReview team={selectedTeam} decision={weekChoice} game={firstWeekResult}
            openTactics={() => setActiveView('Tactics')}
            finish={() => chooseFirstWeek({ ...weekChoice, reviewed: true })} />
        )}
        {activeView === 'Results' && (
          <ReplayLibrary teams={effectiveTeams} former={careerHistory.formerManagedClubs} season={currentSeason}
            regular={results} postseason={playoffResults} archive={careerHistory.replayArchive} />
        )}
        {activeView === 'Results' && (
          <MatchResultScreen
            clubBook={clubBook} history={careerHistory} season={currentSeason}
            onPressReply={(game, line) => {
              if (game !== latestResult || simulationLock.current) return;
              const other = effectiveTeams.find(t => t.id === (game.homeTeamId === selectedTeam.id ? game.awayTeamId : game.homeTeamId));
              if (!other) return;
              const next = takeQuestion(careerHistory, currentSeason, selectedTeam, other, game, clubBook, line);
              if (!next) return;
              const update = playoffResults.includes(game) ? setPlayoffResults : setResults;
              update(games => games.map(g => g === game ? next.game : g));
              setCareerHistory(next.history);
            }}
            reportDepartment={routine.department}
            openStaff={() => setActiveView('Staff')}
            requestReview={(game, staffIds) => {
              const replace = (matches: SimulatedGameResult[]) => matches.map((result) =>
                result === game ? requestMatchReview(result, selectedTeam.id, routine.department, staffIds) : result);
              if (playoffResults.includes(game)) setPlayoffResults(replace);
              else setResults(replace);
            }}
            latestLiveResult={[...results, ...playoffResults].reverse().find((game) => game.liveReplay && (game.homeTeamId === selectedTeam.id || game.awayTeamId === selectedTeam.id)) ?? null}
            latestConditionReport={latestConditionReport}
            latestResult={latestResult}
            results={results}
            selectedTeamId={selectedTeam.id}
            teams={effectiveTeams}
            focusMode={focusMode}
            openTactics={() => setActiveView('Tactics')}
          />
        )}
        {activeView === 'Argentine cup' && cupEnabled && cupWorkbench()}
        {activeView === 'League' && <LeagueScreen
            league={leagueName}
            teams={effectiveTeams}
            gamesPlayed={results.length}
            standings={standings}
            groups={leagueTableGroups(leagueName, standings, conferenceTables)}
            totalGames={seasonFixtures.length}
            userTeamId={selectedTeam.id}
            focusMode={focusMode}
            rollover={careerHistory.rivalRollover}
            usesBSBLRules={usesBSBLRules}
          >
            {iberianTier && <IberianPyramidPanel membership={iberianPyramid} currentTier={iberianTier}
              managedId={selectedTeam.id} clubs={mergeTeamState(iberianClubs, selectedTeam)} latest={careerHistory.iberianLastMovement} />}
          </LeagueScreen>}
        {isNabl && (activeView === 'League' || activeView === 'Summary' && champion) &&
          <NablCouncilPanel key={currentSeason} history={careerHistory} season={currentSeason} complete={Boolean(champion)}
            busy={isSimulating || Boolean(pendingMatch)} clubNames={new Map(effectiveTeams.map(club => [club.id, club.name]))}
            clubId={selectedTeam.id} onOpenBriefing={()=>setActiveView('Board & Finance')} onSubmit={handleCouncilVote} />}
        {activeView === 'League' && <LeagueLeadersPanel results={results} standings={standings} userTeamId={selectedTeam.id} />}
        {activeView === 'League' && <LeagueGovernancePanel key={leagueName} league={leagueName} />}
        {activeView === 'Playoffs' && <PlayoffsScreen
            league={leagueName}
            ready={outstanding.length === 0}
            gamesPlayed={results.length}
            totalGames={seasonFixtures.length}
            standings={standings}
            groups={leagueTableGroups(leagueName, standings, conferenceTables)}
            view={playoffView()}
            userTeamId={selectedTeam.id}
            teams={effectiveTeams}
            intro={leagueName === 'IB2' ? 'The regular-season winner takes the first promotion spot. The Final Four winner takes the second.' : undefined}
            simulateLabel={post ? 'Simulate Next Playoff Games' : undefined}
            onSimulate={handleSimulatePlayoffStage}
            onPlayMyGame={userInNextPlayoffGame ? () => handlePlayToHalftime(true) : undefined}
            onCoachLive={userInNextPlayoffGame ? () => handlePlayToHalftime(true, true) : undefined}
          />}
        {activeView === 'Training' && <>
          {!(detailedTraining?.enabled && (detailedThisFixture || champion)) && <TrainingScreen team={selectedTeam} trainingFocus={trainingFocus} routine={routine} preparationDue={preparationDue} mode={calendarMode}
            onTrainingFocusChange={setTrainingFocus} onIndividualPlan={(plan) => setRoutine((current) => planIndividualTraining(current, plan))} />}
          {trainingMonthData && <TeamTrainingCalendar calendar={trainingMonthData} mode={calendarMode}
            initialDay={trainingSelectedDate} busy={isSimulating} enabled={Boolean(detailedTraining?.enabled)} repeatingPreset={detailedTraining?.recurring}
            coachName={dutyLead(routine.department, 'training').member.name}
            coaches={session => teamTrainingCoachChoices(routine.department, session)}
            reports={detailedTrainingLog} players={selectedTeam.roster} onAssignPlayer={assignIndividualTraining}
            offseason={Boolean(champion && offseasonBlock)}
            onAdvanceOffseason={champion && offseasonBlock && detailedTraining?.enabled && offseasonThrough < offseasonBlock.end
              ? advanceOffseasonTraining : undefined}
            onNavigate={direction => { setTrainingMonth(chosenTrainingMonth + direction); setTrainingSelectedDate(undefined); }}
            onCurrent={() => { setTrainingMonth(currentTrainingMonth); setTrainingSelectedDate(trainingToday); }}
            onEdit={editTrainingBlock} onClear={(day) => {
              if (simulationLock.current || !canEditTraining(day)) return;
              setCareerHistory(previous => ({ ...previous, teamTraining: setIndividualDay(setTrainingDay(previous.teamTraining, day, {}), day, {}) }));
            }}
            onApplyPreset={applyCalendarPreset}
            onStopRepeat={() => setCareerHistory(previous => previous.teamTraining
              ? { ...previous, teamTraining: { ...previous.teamTraining, recurring: undefined } } : previous)}
            onUseWeekly={() => setCareerHistory(previous => previous.teamTraining
              ? { ...previous, teamTraining: { ...previous.teamTraining, enabled: false } } : previous)}
          />}
          <MedicalRoom team={selectedTeam} department={routine.department} history={careerHistory} season={currentSeason}
            onAction={(playerId, staffId, action) => {
              if (pendingMatch || simulationLock.current) return;
              const next = medicalAction(careerHistory, selectedTeam, {
                playerId, staffId, department: routine.department, season: currentSeason, gamesPlayed: phoneClock.clubGamesPlayed, action,
              });
              if (next) { setSelectedTeamState(next.team); setCareerHistory(next.history); }
            }} />

        </>}
        {activeView === 'Analytics' && (
          <AnalyticsScreen regular={results} postseason={playoffResults} teams={effectiveTeams} userTeamId={selectedTeam.id} />
        )}
        {activeView === 'Summary' && (
          <>
            {trophyNight()}
            {boardFinal && <BoardEmploymentPanel board={boardFinal} clubName={selectedTeam.name} reputation={reputationForecast()} />}
            {offseasonRoster && !boardFinal?.outOfWork && <OffseasonDevelopment team={selectedTeam} season={currentSeason}
              history={careerHistory} department={routine.department}
              choose={(plan) => setCareerHistory((history) => ({ ...history, offseasonCamp: plan }))} />}
            {offseasonRoster && <article className="panel" aria-label="Offseason">
              <p className="eyebrow">Season {currentSeason} complete</p>
              <h3>Offseason</h3>
              <p>Expiring deals end when you start the next season. Extensions and offseason signings begin then at their full term.</p>
              {iberianTier && <p><strong>League movement:</strong> The two tiers exchange clubs when you close this season.{' '}
                {leagueName === 'IBL' && standings.slice(-2).some(row => row.teamId === selectedTeam.id) ? 'Your club will go down to IB2.'
                  : leagueName === 'IB2' && iberianPromotion(standings, playoffResults).promoted.includes(selectedTeam.id) ? 'Your club has earned promotion to IBL.' : ''}</p>}
              <p><strong>New intake:</strong> Prospects are available in Free Agents. New staff and eligible former players appear after rollover.</p>
              {offseasonRoster.retiring.length > 0 && <p><strong>Retiring:</strong> {offseasonRoster.retiring.map(({ name }) => name).join(', ')}.</p>}
              <p><strong>Next season:</strong> {projectedSquadSize} {projectedSquadSize === 1 ? 'player' : 'players'}{isNabl ? ' including signed draft selections where there is roster space' : ' in the projected opening squad'}.</p>
              {offseasonRoster.departing.length > 0 && <p><strong>Leaving without a renewal:</strong> {offseasonRoster.departing.map((player) => player.name).join(', ')}.</p>}
              {!boardFinal?.outOfWork && nextRosterShortage > 0 && <p role="status">Renew or sign {nextRosterShortage} more {nextRosterShortage === 1 ? 'player' : 'players'} to reach the {MIN_ROSTER_SIZE}-player minimum.</p>}
              {draftPending&&<p role="status">Finish the draft you started before opening the next season.</p>}
              <div className="page-actions">
                <button className="secondary-action" onClick={() => setActiveView('Training')}>Plan offseason training</button>
                <button className="secondary-action" onClick={() => setActiveView('Contracts')}>Review Contracts</button>
                <button className="secondary-action" onClick={() => setActiveView('Free Agents')}>Find Free Agents</button>
                {isNabl&&<button className="secondary-action" onClick={()=>setActiveView('Draft Room')}>Open Draft Room</button>}
                <button className="primary-action" disabled={isSimulating || (!boardFinal?.outOfWork && nextRosterShortage > 0) || draftPending} onClick={handleStartNextSeason}>{boardFinal?.outOfWork ? 'Archive season & open job centre' : `Start Season ${currentSeason + 1}`}</button>
              </div>
            </article>}
            <ClubRecordBook team={selectedTeam} teams={effectiveTeams} book={clubBook} history={careerHistory} />
            <CareerHistoryPanel history={careerHistory} teamId={selectedTeam.id} />
            <SeasonSummaryScreen
              gamesPlayed={results.length}
              results={results}
              playoffResults={playoffResults}
              standings={goalStandings}
              teams={effectiveTeams}
              totalGames={seasonFixtures.length}
              userTeamId={selectedTeam.id}
              titles={{ archived: careerHistory.champions, season: currentSeason }}
              bracket={post ? { league: leagueName, cutoff: nationalKey ? nationalCut(nationalKey) : playInEnabled ? 10 : 8, field: leagueName === 'IB2' ? goalStandings.slice(1,9) : nationalKey === 'JPL' ? nationalPlayoffField(nationalKey, goalStandings) : undefined, playIn: playInEnabled, champion: post.champion, qualified: post.series.some((series) => !series.label.startsWith('Play-In') && [series.home, series.away].some((seed) => seed.standing.teamId === selectedTeam.id)) } : undefined}
            />
          </>
        )}
        {activeView !== 'Dashboard' && <HardwoodSignature />}
        </div>
      </section>
    </main>
    </WorldPlayerProvider>
    </PartnerDealsContext.Provider>
    </CurrencyContext.Provider>
  );
}

function mergeTeamState(teamList: Team[], managedTeam: Team) {
  return teamList.map((team) => (team.id === managedTeam.id ? managedTeam : team));
}

type MatchDayPanelProps = {
  currentRound: number;
  remainingRegularGames: number;
  championName: string | null;
  openPlayoffs: () => void;
  openSummary: () => void;
  finishSeason: () => void;
  handleSimulateCurrentRound: () => void;
  handleSimulateNextFixture: () => void;
  handlePlayToHalftime: () => void;
  handleLiveCoaching: () => void;
  handleSimulateRestOfSeason: () => void;
  handleSimulateToKeyEvent: () => void;
  isSimulating: boolean;
  nextAwayTeam: Team | null;
  nextFixture: Fixture | undefined;
  nextGameLabel: string;
  nextHomeTeam: Team | null;
  opponentName?: string;
  opponentTurnaround?: string;
  briefing: ReactNode;
  pairing: ReactNode;
  openTactics: () => void;
  nextMatchupLabel: string | null;
  nextMatchupOdds: string | null;
  tactics: TacticalSettings;
  simKeyEvent: SimKeyEvent;
  simNotice: string | null;
  setSimKeyEvent: (event: SimKeyEvent) => void;
  leagueName: string;
  hasRivalBids: boolean;
  openFreeAgents: () => void;
};

function HardwoodSignature() {
  return <div className="gm-game-signature">
    <img src={`${import.meta.env.BASE_URL}art/hardwood-dynasty-mini.webp`} alt="Hardwood Champions" />
  </div>;
}

function MatchDayPanel({
  currentRound, remainingRegularGames, championName, openPlayoffs, openSummary, finishSeason,
  handleSimulateCurrentRound, handleSimulateNextFixture, handlePlayToHalftime, handleLiveCoaching, handleSimulateRestOfSeason,
  handleSimulateToKeyEvent, isSimulating, nextAwayTeam, nextFixture, nextHomeTeam, nextMatchupLabel,
  nextMatchupOdds, opponentName, opponentTurnaround, briefing, pairing, openTactics, tactics, simKeyEvent, simNotice, setSimKeyEvent, nextGameLabel,
  leagueName, hasRivalBids, openFreeAgents,
}: MatchDayPanelProps) {
  return (
    <article id="match-day" className="panel match-day-panel" aria-labelledby="match-day-label" tabIndex={-1}>
      <p id="match-day-label" className="eyebrow">{nextFixture ? nextGameLabel : "Games"}</p>
      {simNotice && <p className="match-day-notice" role="status">{simNotice}</p>}
      {nextFixture && nextHomeTeam && nextAwayTeam ? (
        <>
          <div className="match-day-header">
            {pairing}
          </div>
          {hasRivalBids && <p className="match-day-offer">
            Unanswered rival offers can close at tip-off. <button type="button" className="option-button" onClick={openFreeAgents}>Review Rival Offers</button>
          </p>}
          <div className="match-day-actions">
            <button className="primary-action" disabled={isSimulating} onClick={handleLiveCoaching}><Play fill="currentColor" aria-hidden="true" /> Coach Live</button>
            <button className="secondary-action" disabled={isSimulating} onClick={handlePlayToHalftime}><Timer aria-hidden="true" /> Sim to Half-Time</button>
            <button className="secondary-action" disabled={isSimulating} onClick={handleSimulateNextFixture}><FastForward aria-hidden="true" /> Quick Sim My Next Game</button>
            <div className="tactics-summary-row">
              {opponentTurnaround && <span aria-label="Opponent schedule">{opponentName}: {opponentTurnaround}</span>}
              <span>{tactics.pace} pace</span><span>{tactics.offensiveFocus}</span><span>{tactics.defensiveStyle}</span>
            </div>
          </div>
          <div className="match-day-footer">
            <details className="briefing-disclosure">
              <summary>Scout this matchup</summary>
              {briefing}
              <div className="briefing-actions"><button type="button" className="secondary-action" onClick={openTactics}>Adjust game tactics</button></div>
            </details>
            <details className="match-day-shortcuts">
              <summary>Simulation shortcuts</summary>
              <div className="option-row">
                <label>Simulate to <select aria-label="Select simulation target" value={simKeyEvent} onChange={(event) => setSimKeyEvent(event.target.value as SimKeyEvent)}>
                  {(['Next My Game', 'Playoffs Start', 'Season End'] as const).map((option) => <option key={option}>{option}</option>)}
                </select></label>
                <button className="secondary-action" disabled={isSimulating} onClick={handleSimulateToKeyEvent}>Simulate To Key Event</button>
              </div>
              <p className="muted">{SIM_KEY_EVENT_HINTS[simKeyEvent]}</p>
              <div className="option-row">
                <button className="secondary-action" disabled={isSimulating} onClick={handleSimulateCurrentRound}>Simulate Round {currentRound}</button>
                <button className="secondary-action" disabled={isSimulating} onClick={handleSimulateRestOfSeason}>Finish Regular Season</button>
              </div>
              {nextMatchupOdds && <p className="muted">{nextMatchupLabel ? `${nextMatchupLabel} · ` : ''}{nextMatchupOdds} · Rotation estimate, not calibrated to the match engine.</p>}
            </details>
            <SponsorLockup owner={nextFixture.neutralVenue ? leagueName : nextHomeTeam.id} label="Presented by" />
            <HardwoodSignature />
          </div>
        </>
      ) : (
        <>
          <h2>{championName ? 'Season complete' : remainingRegularGames ? 'Your regular-season games are complete' : 'Regular season complete'}</h2>
          {hasRivalBids && <button className="option-button" onClick={openFreeAgents}>Review Rival Offers</button>}
          {remainingRegularGames > 0 ? (
            <button className="secondary-action" disabled={isSimulating} onClick={handleSimulateRestOfSeason}>Finish Remaining League Games</button>
          ) : championName ? (
            <><p>{championName} won the {leagueName}.</p><button className="primary-action" onClick={openSummary}>Open Season Summary</button></>
          ) : (
            <><button className="primary-action" onClick={openPlayoffs}>Open Playoffs</button>
              <button className="secondary-action" disabled={isSimulating} onClick={finishSeason}>Simulate To Season End</button></>
          )}
          <HardwoodSignature />
        </>
      )}
    </article>
  );
}

type DashboardPage = 'Match day' | 'Opening lineup' | 'Advance date' | 'Routine' | 'Club status' | 'Tasks' | 'Form' | 'Standings' | 'Kits';

type ManagerTask = { view: 'Transfer market' | 'Dressing room' | 'Training' | 'Tactics' | 'Development' | 'Contracts' | 'Board & Finance'; text: string };

type DashboardViewProps = {
  page?: DashboardPage;
  capacity: number;
  teams: Team[];
  playoffResults: SimulatedGameResult[];
  navigate: (view: ActiveView) => void;
  boardConfidence: number;
  boardReview?: string;
  developmentReady: number;
  latestResult: SimulatedGameResult | null;
  results: SimulatedGameResult[];
  selectedTeam: Team;
  tiredCount: number;
  injuredCount: number;
  standings: ReturnType<typeof calculateStandings>;
  managerTasks: ManagerTask[];
  seasonObjective: { title: string; targetRank: number; summary: string };
  objectiveProgress: number;
  userStanding: ReturnType<typeof calculateStandings>[number] | undefined;
};

function DashboardView({
  page,capacity,teams, playoffResults, navigate,
  boardConfidence,
  boardReview,
  developmentReady,
  latestResult,
  results,
  selectedTeam,
  tiredCount,
  injuredCount,
  standings,
  managerTasks,
  seasonObjective,
  objectiveProgress,
  userStanding,
}: DashboardViewProps) {
  const position = standings.findIndex((standing) => standing.teamId === selectedTeam.id) + 1;
  const squad = selectedTeam.roster.length;
  const available = selectedTeam.roster.filter((player) => !player.injury).length;
  const record = `${userStanding?.wins ?? 0}–${userStanding?.losses ?? 0}`;
  const boardMood = describeBoardMood(boardConfidence, boardReview);
  const [standingPage,setStandingPage]=useState(0);
  const [taskPage,setTaskPage]=useState(0);
  const listing=pageWindow(standings.length,standingPage,capacity*2);
  const tasks=pageWindow(managerTasks.length,taskPage,capacity);
  if(page&&!['Club status','Tasks','Form','Standings'].includes(page))return null;
  return (
    <section className="dashboard-grid gm-dashboard">
      {(!page||page==='Club status')&&<>
      <article className="panel stat-panel">
        <p className="eyebrow">League position</p>
        <strong>{position && userStanding?.played ? getOrdinalPosition(position) : 'Unranked'}</strong>
        <span className="muted">{userStanding?.played ? `${record} after ${userStanding.played} game${userStanding.played === 1 ? '' : 's'}` : results.length ? `${record} · Live standings` : 'Awaiting first game'}</span>
      </article>

      <article className="panel stat-panel">
        <p className="eyebrow">Board confidence</p>
        <strong>{boardConfidence}%</strong>
        <span className={boardMood.tone}>{boardMood.label}</span>
      </article>

      <article className="panel stat-panel">
        <p className="eyebrow">Squad availability</p>
        <strong>{available}/{squad}</strong>
        <span className="muted">{injuredCount} injured · {tiredCount} tired · {developmentReady} near growth</span>
      </article>

      </>}
      {(!page||page==='Tasks')&&<article className="panel wide-panel gm-dashboard-tasks">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Manager tasks</p>
            <h3>Recommended next moves</h3>
          </div>
          <span className="chip">{managerTasks.length ? `${managerTasks.length} to do` : 'All clear'}</span>
        </div>
        {managerTasks.length ? <ul className="gm-task-list">
          {(page?managerTasks.slice(tasks.start,tasks.end):managerTasks).map(({text, view}) => <li key={text}>
            <button type="button" onClick={() => navigate(view)}>{text}<span>{view} ›</span></button>
          </li>)}
        </ul> : <p className="muted">No urgent tasks. Keep momentum and monitor fatigue.</p>}
        {page&&<ViewportPages label="Tasks" total={managerTasks.length} page={tasks.page} size={capacity} onPage={setTaskPage}/>}
      </article>}

      {(!page||page==='Club status')&&<article className="panel wide-panel gm-dashboard-objective">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Season objective</p>
            <h3>{seasonObjective.title}</h3>
          </div>
          <span className="chip">{Math.round(objectiveProgress)}%</span>
        </div>
        <p className="muted">{seasonObjective.summary}</p>
        <div className="meter-cell" aria-label={`Objective progress ${Math.round(objectiveProgress)} percent`}>
          <div className="meter-track">
            <div className="meter-fill" style={{ width: `${Math.max(0, Math.min(100, objectiveProgress))}%` }} />
          </div>
        </div>
      </article>}

      {(!page||page==='Form')&&latestResult && <ClubForm team={selectedTeam} teams={teams} matches={[...results, ...playoffResults]}
        openResults={() => navigate('Results')} />}

      {(!page||page==='Standings')&&<article className="panel wide-panel gm-dashboard-standings league-table-panel" data-solo={latestResult ? undefined : 'true'}>
        <h2>League standings</h2>
        <StatsTable label="League standings" columns={['Rank', 'Team', 'P', 'W', 'L', 'PCT', '+/-']}>
          {(page?standings.slice(listing.start,listing.end):standings).map((team, index) => <tr key={team.teamId} aria-current={team.teamId === selectedTeam.id || undefined}>
            <td>{team.played ? index + 1 + (page?listing.start:0) : '—'}</td><th scope="row"><span className="club-cell"><ClubMark standing={team} teams={teams} size={22} />{team.teamName}</span></th>
            <td>{team.played}</td><td>{team.wins}</td><td>{team.losses}</td><td>{team.winPercentage.toFixed(3)}</td>
            <td>{team.pointDifference > 0 ? `+${team.pointDifference}` : team.pointDifference}</td>
          </tr>)}
        </StatsTable>
        {page&&<ViewportPages label="Teams" total={standings.length} page={listing.page} size={capacity*2} onPage={setStandingPage}/>}
      </article>}
    </section>
  );
}

function getTeam(teamId: string, teamList: Team[] = allStockClubs): Team {
  const team = teamList.find((candidate) => candidate.id === teamId);

  if (!team) {
    throw new Error(`Team not found: ${teamId}`);
  }

  return team;
}

function getOrdinalPosition(position: number) {
  if (position <= 0) return '—';

  const suffix = position % 10 === 1 && position !== 11
    ? 'st'
    : position % 10 === 2 && position !== 12
      ? 'nd'
      : position % 10 === 3 && position !== 13
        ? 'rd'
        : 'th';

  return `${position}${suffix}`;
}

function getObjectiveProgress(
  standings: ReturnType<typeof calculateStandings>,
  selectedTeamId: string,
  targetRank: number,
) {
  const teamIndex = standings.findIndex((standing) => standing.teamId === selectedTeamId);
  if (teamIndex === -1 || !standings[teamIndex].played) return 0;

  const rank = teamIndex + 1;
  if (rank <= targetRank) return 100;

  const distance = rank - targetRank;
  return Math.max(0, 100 - distance * 15);
}
