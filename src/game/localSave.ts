import { normaliseRivalVenueLedger } from './rivalVenueDevelopment';
import { readManagerProfile } from './managerProfile';
import { normaliseLastReputation, normaliseReputations } from './clubReputation';
import { currentClubIdentity } from './legacyClubIdentity';
import { normaliseRecordingArchive, restoreSeasonResults } from './replayArchive';
import { validArena } from './arenaOperations';
import { normalisePartners } from './sponsorDeals';
import { packBrowserSave, unpackBrowserSave } from './savePacking';
import { gameStorage } from './gameStorage';
import { restorePendingMatch, type PendingMatch } from './managedMatch';
import { isArgentineCupFixture, pendingArgentineCupFixtures, readArgentineCupArchive } from './argentineCup';
import type { TrainingFocus } from '../components/TrainingScreen';
import { normaliseRoutine, type ManagerRoutine } from './managerRoutine';
import { defaultTactics, type TacticalSettings } from './tactics';
import type { SimulatedGameResult } from './simulateGame';
import type { PlayerConditionChange, PlayerDevelopmentChange, RotationPlan, Team } from '../types/basketball';
import { createEmptyCareerHistory, type CareerHistory, type CareerPhase } from '../types/careerSave';

const SAVE_KEY = 'hoop-dynasty-manager-save-v1';
const SAVE_BACKUP_KEY = 'hoop-dynasty-manager-save-v1-backup';
export const SAVE_VERSION = 12;
const DEFAULT_TEAM_ID = 'bristol-breakers';
const DEFAULT_TRAINING_FOCUS: TrainingFocus = 'Balanced';
const DEFAULT_CAREER_PHASE: CareerPhase = 'Regular Season';

export type LocalSeasonSave = {
  version: number;
  currentSeason: number;
  careerPhase: CareerPhase;
  careerHistory: CareerHistory;
  rngSeed: number;
  rngCalls: number;
  playoffResults: SimulatedGameResult[];
  results: SimulatedGameResult[];
  selectedTeamId: string;
  selectedTeamState: Team | null;
  rotationPlan: RotationPlan | null;
  latestConditionReport: PlayerConditionChange[];
  latestDevelopmentReport: PlayerDevelopmentChange[];
  tactics: TacticalSettings;
  savedAt: string;
  trainingFocus: TrainingFocus;
  managerRoutine: ManagerRoutine;
  pendingMatch: PendingMatch | null;
};

export type LocalSeasonSaveMeta = {
  savedAt: string;
  teamId: string;
  version: number;
  resultsCount: number;
  bytes: number;
};

export type LocalSeasonCareerFields = {
  currentSeason?: number;
  careerPhase?: CareerPhase;
  careerHistory?: CareerHistory;
};

export function loadLocalSeasonSave(): LocalSeasonSave | null {
  try {
    const rawSave = gameStorage().getItem(SAVE_KEY);
    if (!rawSave) return null;

    return decodeLocalSeasonSave(rawSave);
  } catch {
    return null;
  }
}

export function makeLocalSeasonSave(
  results: SimulatedGameResult[],
  tactics: TacticalSettings,
  playoffResults: SimulatedGameResult[] = [],
  selectedTeamId: string = DEFAULT_TEAM_ID,
  trainingFocus: TrainingFocus = 'Balanced',
  rotationPlan: RotationPlan | null = null,
  selectedTeamState: Team | null = null,
  latestConditionReport: PlayerConditionChange[] = [],
  latestDevelopmentReport: PlayerDevelopmentChange[] = [],
  rngSeed: number = 0,
  rngCalls: number = 0,
  careerFields: LocalSeasonCareerFields = {},
  managerRoutine?: ManagerRoutine,
  pendingMatch: PendingMatch | null = null,
) {
  const existingCareerFields = careerFields.currentSeason && isCareerPhase(careerFields.careerPhase) && isCareerHistory(careerFields.careerHistory)
    ? { currentSeason: careerFields.currentSeason, careerPhase: careerFields.careerPhase, careerHistory: careerFields.careerHistory }
    : readExistingCareerFields();
  const save: LocalSeasonSave = {
    version: SAVE_VERSION,
    currentSeason: normaliseSeasonNumber(careerFields.currentSeason ?? existingCareerFields.currentSeason),
    careerPhase: isCareerPhase(careerFields.careerPhase) ? careerFields.careerPhase : existingCareerFields.careerPhase,
    careerHistory: isCareerHistory(careerFields.careerHistory) ? careerFields.careerHistory : existingCareerFields.careerHistory,
    rngSeed,
    rngCalls,
    playoffResults,
    results,
    selectedTeamId,
    selectedTeamState,
    rotationPlan,
    latestConditionReport,
    latestDevelopmentReport,
    tactics,
    savedAt: new Date().toISOString(),
    trainingFocus,
    managerRoutine: normaliseRoutine(managerRoutine),
    pendingMatch,
  };

  return save;
}

export function saveLocalSeason(...args: Parameters<typeof makeLocalSeasonSave>) {
  return writeLocalSeason(makeLocalSeasonSave(...args));
}

export function writeLocalSeason(save: LocalSeasonSave) {
  const encoded = encodeLocalSeasonSave(save);
  const stored = packBrowserSave(encoded);
  let existing: string | null;
  try {
    existing = gameStorage().getItem(SAVE_KEY);
    gameStorage().setItem(SAVE_KEY, stored);
  } catch (error) {
    return { save, encoded, primary: 'failed' as const, backup: 'unchanged' as const,
      reason: error instanceof DOMException && error.name === 'QuotaExceededError' ? 'storage full' : 'storage unavailable' };
  }
  // Do not replace a valid backup with missing or malformed primary data.
  if (!existing || existing === stored || !decodeLocalSeasonSave(existing)) {
    return { save, encoded, primary: 'saved' as const, backup: 'unchanged' as const };
  }
  try {
    gameStorage().setItem(SAVE_BACKUP_KEY, packBrowserSave(existing));
    return { save, encoded, primary: 'saved' as const, backup: 'updated' as const };
  } catch {
    return { save, encoded, primary: 'saved' as const, backup: 'failed' as const };
  }
}

export function clearLocalSeasonSave() {
  try {
    gameStorage().removeItem(SAVE_KEY);
    gameStorage().removeItem(SAVE_BACKUP_KEY);
    return true;
  } catch {
    return false;
  }
}

const inMemoryPreferences = new Map<string, string>();

export function readLocalPreference(key: string) {
  if (inMemoryPreferences.has(key)) return inMemoryPreferences.get(key) ?? null;
  try { return gameStorage().getItem(key); } catch { return null; }
}

export function writeLocalPreference(key: string, value: string) {
  inMemoryPreferences.set(key, value);
  try { gameStorage().setItem(key, value); } catch { /* Keep the in-session preference. */ }
}

export function encodeLocalSeasonSave(save: LocalSeasonSave) {
  const assets: string[] = [];
  const seen = new Map<string, number>();
  const data = JSON.stringify(save, (key, value: unknown) => {
    if (!isCrestField(key) || typeof value !== 'string' || !value.startsWith('data:image/')) return value;
    let index = seen.get(value);
    if (index === undefined) {
      index = assets.length;
      seen.set(value, index);
      assets.push(value);
    }
    return { crestAsset: index };
  });
  return assets.length ? data.slice(0, -1) + ',"crestAssets":' + JSON.stringify(assets) + '}' : data;
}

function isCrestField(key: string) {
  return key === 'logoUrl' || key === 'miniLogoUrl';
}

export function decodeLocalSeasonSave(raw: string) {
  try {
    const parsed = JSON.parse(unpackBrowserSave(raw)) as Partial<LocalSeasonSave> & { crestAssets?: unknown[] };
    if (!parsed || typeof parsed !== 'object') return null;
    if (Array.isArray(parsed.crestAssets)) {
      const assets = parsed.crestAssets;
      delete parsed.crestAssets;
      const resolve = (node: unknown) => {
        if (!node || typeof node !== 'object') return;
        for (const [key, value] of Object.entries(node)) {
          if (isCrestField(key) && value && typeof value === 'object' && 'crestAsset' in value) {
            const index = value.crestAsset;
            const asset = typeof index === 'number' && Number.isInteger(index) && index >= 0 ? assets[index] : undefined;
            if (typeof asset !== 'string' || !asset.startsWith('data:image/')) throw new Error('Invalid crest asset');
            (node as Record<string, unknown>)[key] = asset;
          } else resolve(value);
        }
      };
      resolve(parsed);
    }
    return migrateSave(parsed);
  } catch {
    return null;
  }
}

/** Read a menu slot without writing, re-dating or rotating either save. */
export function readCareerSlot(slot: 'current' | 'backup') {
  try {
    const raw = gameStorage().getItem(slot === 'current' ? SAVE_KEY : SAVE_BACKUP_KEY);
    if (!raw) return { state: 'empty' as const };
    const save = decodeLocalSeasonSave(raw);
    return save ? { state: 'ready' as const, save } : { state: 'invalid' as const };
  } catch {
    return { state: 'unavailable' as const };
  }
}

/** Explicit swaps first protect a valid current career. Do not update the in-memory
 * club unless the new primary is stored. A corrupt primary never replaces a good backup. */
export function replaceLocalCareer(save: LocalSeasonSave) {
  const encoded = encodeLocalSeasonSave(save);
  const stored = packBrowserSave(encoded);
  try {
    const current = gameStorage().getItem(SAVE_KEY);
    const backup = gameStorage().getItem(SAVE_BACKUP_KEY);
    if (current === stored) return { ok: true as const, encoded };
    const protect = Boolean(current && decodeLocalSeasonSave(current));
    if (protect && current !== backup) {
      try {
        gameStorage().setItem(SAVE_BACKUP_KEY, packBrowserSave(current!));
      } catch {
        return { ok: false as const, message: 'Could not protect the current save. Nothing was replaced. Check browser storage before trying again.' };
      }
    }
    try {
      gameStorage().setItem(SAVE_KEY, stored);
    } catch {
      if (protect && current !== backup) {
        try {
          if (backup === null) gameStorage().removeItem(SAVE_BACKUP_KEY);
          else gameStorage().setItem(SAVE_BACKUP_KEY, backup);
        } catch {
          return { ok: false as const, message: 'The current career was preserved, but the previous backup could not be restored.' };
        }
      }
      return { ok: false as const, message: 'Could not write the new save. The current career was not replaced.' };
    }
    return { ok: true as const, encoded };
  } catch {
    return { ok: false as const, message: 'Browser storage is unavailable. No career was replaced.' };
  }
}

export function importLocalSeasonSave(rawSave: string) {
  const migrated = decodeLocalSeasonSave(rawSave);
  if (!migrated) return null;
  try {
    // Keep this API for existing consumers. The app imports into memory, then autosaves.
    gameStorage().setItem(SAVE_KEY, packBrowserSave(encodeLocalSeasonSave(migrated)));
    return migrated;
  } catch {
    return null;
  }
}

export function restoreBackupLocalSeasonSave() {
  try {
    const backupRaw = gameStorage().getItem(SAVE_BACKUP_KEY);
    if (!backupRaw) return null;

    const migratedSave = decodeLocalSeasonSave(backupRaw);
    if (!migratedSave) return null;

    gameStorage().setItem(SAVE_KEY, packBrowserSave(encodeLocalSeasonSave(migratedSave)));
    return migratedSave;
  } catch {
    return null;
  }
}

export function getBackupLocalSeasonSaveMeta(): Pick<LocalSeasonSaveMeta, 'savedAt' | 'teamId'> | null {
  try {
    const backupRaw = gameStorage().getItem(SAVE_BACKUP_KEY);
    if (!backupRaw) return null;

    const migratedSave = decodeLocalSeasonSave(backupRaw);
    if (!migratedSave) return null;

    return {
      savedAt: migratedSave.savedAt,
      teamId: migratedSave.selectedTeamId,
    };
  } catch {
    return null;
  }
}

// Temporary compatibility bridge for App.tsx while the oversized app shell is being stabilised.
// The long-term fix is to import this helper directly when App.tsx is refactored.
if (typeof globalThis !== 'undefined') {
  globalThis.getBackupLocalSeasonSaveMeta = getBackupLocalSeasonSaveMeta;
}

function migrateSave(save: Partial<LocalSeasonSave>): LocalSeasonSave | null {
  if (!Array.isArray(save.results) || !save.tactics) return null;
  // Never silently discard a modern career's 40+ seasons of history. Legacy
  // saves are allowed to initialise their history; modern saves must carry it.
  // Refuse saves written by a newer game until a compatible migration exists.
  const sourceVersion = Number.isInteger(save.version) ? Number(save.version) : 0;
  if (sourceVersion > SAVE_VERSION) return null;
  if (sourceVersion >= SAVE_VERSION && !isCareerHistory(save.careerHistory)) return null;
  const history = isCareerHistory(save.careerHistory) ? save.careerHistory : createEmptyCareerHistory();
  const currentSeason = normaliseSeasonNumber(save.currentSeason);
  if(history.argentineCups!==undefined)history.argentineCups=readArgentineCupArchive(history.argentineCups).filter(c=>c.season<=currentSeason);
  if(history.argentineCupVersion!==1)delete history.argentineCupVersion;
  const currentCup=history.argentineCups?.find(c=>c.season===currentSeason);
  const pendingCup=isArgentineCupFixture(save.pendingMatch?.fixtureId);
  const cupFixture=pendingCup&&pendingArgentineCupFixtures(currentCup).find(f=>f.id===save.pendingMatch?.fixtureId);
  const validCupPending=!pendingCup||Boolean(history.argentineCupVersion===1&&cupFixture&&save.pendingMatch
    && !save.pendingMatch.playoff&&save.pendingMatch.match?.neutralVenue===true
    && save.pendingMatch.match?.competitionRulesId==='apl-world-v1'
    && save.pendingMatch.match?.home?.team?.id===cupFixture.homeTeamId&&save.pendingMatch.match?.away?.team?.id===cupFixture.awayTeamId);
  if(history.managerProfile!==undefined){
    const profile=readManagerProfile(history.managerProfile);
    if(profile && profile.startSeason<=currentSeason && profile.ledgerSeason<=currentSeason) history.managerProfile=profile;
    else delete history.managerProfile;
  }
  if (history.replayArchive !== undefined) {
    history.replayArchive = normaliseRecordingArchive(history.replayArchive, currentSeason);
  }
  if (history.formerManagedClubs) {
    history.formerManagedClubs = Object.fromEntries(Object.entries(history.formerManagedClubs)
      .map(([id, club]) => [id, currentClubIdentity(club)]));
  }
  if (history.clubReputation !== undefined) history.clubReputation = normaliseReputations(history.clubReputation);
  if (history.lastReputation !== undefined) history.lastReputation = normaliseLastReputation(history.lastReputation);
  if (history.rivalVenueDevelopment !== undefined) history.rivalVenueDevelopment = normaliseRivalVenueLedger(history.rivalVenueDevelopment,currentSeason-1);
  if (history.arenas) {
    history.arenas = Object.fromEntries(Object.entries(history.arenas).filter(([,arena]) => validArena(arena))
      .map(([id,arena]) => [id, arena.partners ? { ...arena, partners: normalisePartners(arena.partners) } : arena]));
  }

  return {
    version: SAVE_VERSION,
    currentSeason,
    careerPhase: isCareerPhase(save.careerPhase) ? save.careerPhase : DEFAULT_CAREER_PHASE,
    careerHistory: history,
    rngSeed: typeof save.rngSeed === 'number' ? save.rngSeed : 0,
    rngCalls: typeof save.rngCalls === 'number' ? save.rngCalls : 0,
    playoffResults: Array.isArray(save.playoffResults) ? restoreSeasonResults(save.playoffResults, currentSeason) : [],
    results: restoreSeasonResults(save.results, currentSeason),
    selectedTeamId: save.selectedTeamId ?? DEFAULT_TEAM_ID,
    selectedTeamState: isTeam(save.selectedTeamState) ? currentClubIdentity(save.selectedTeamState) : null,
    rotationPlan: Array.isArray(save.rotationPlan) ? save.rotationPlan as RotationPlan : null,
    latestConditionReport: Array.isArray(save.latestConditionReport) ? save.latestConditionReport as PlayerConditionChange[] : [],
    latestDevelopmentReport: Array.isArray(save.latestDevelopmentReport) ? save.latestDevelopmentReport as PlayerDevelopmentChange[] : [],
    tactics: { ...defaultTactics, ...save.tactics },
    savedAt: save.savedAt ?? new Date().toISOString(),
    trainingFocus: isTrainingFocus(save.trainingFocus) ? save.trainingFocus : DEFAULT_TRAINING_FOCUS,
    managerRoutine: normaliseRoutine(save.managerRoutine),
    pendingMatch: validCupPending?restorePendingMatch(save.pendingMatch, save.selectedTeamId ?? DEFAULT_TEAM_ID,
      save.pendingMatch?.playoff ? (Array.isArray(save.playoffResults) ? save.playoffResults : []) : save.results):null,
  };
}

function readExistingCareerFields(): Required<LocalSeasonCareerFields> {
  try {
    const rawSave = gameStorage().getItem(SAVE_KEY);
    if (!rawSave) {
      return {
        currentSeason: 1,
        careerPhase: DEFAULT_CAREER_PHASE,
        careerHistory: createEmptyCareerHistory(),
      };
    }

    const parsedSave = JSON.parse(unpackBrowserSave(rawSave)) as Partial<LocalSeasonSave>;

    return {
      currentSeason: normaliseSeasonNumber(parsedSave.currentSeason),
      careerPhase: isCareerPhase(parsedSave.careerPhase) ? parsedSave.careerPhase : DEFAULT_CAREER_PHASE,
      careerHistory: isCareerHistory(parsedSave.careerHistory) ? parsedSave.careerHistory : createEmptyCareerHistory(),
    };
  } catch {
    return {
      currentSeason: 1,
      careerPhase: DEFAULT_CAREER_PHASE,
      careerHistory: createEmptyCareerHistory(),
    };
  }
}

function normaliseSeasonNumber(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 1 ? Math.floor(value) : 1;
}

function isTrainingFocus(value: unknown): value is TrainingFocus {
  return value === 'Balanced' || value === 'Offense' || value === 'Defense' || value === 'Conditioning';
}

function isCareerPhase(value: unknown): value is CareerPhase {
  return value === 'Preseason' || value === 'Regular Season' || value === 'Playoffs' || value === 'Offseason';
}

function isCareerHistory(value: unknown): value is CareerHistory {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CareerHistory>;

  return Array.isArray(candidate.champions)
    && Array.isArray(candidate.standingsArchive)
    && Array.isArray(candidate.resultArchive)
    && Boolean(candidate.managerRecord);
}

function isTeam(value: unknown): value is Team {
  return Boolean(value && typeof value === 'object' && 'id' in value && 'roster' in value && Array.isArray((value as Team).roster));
}
