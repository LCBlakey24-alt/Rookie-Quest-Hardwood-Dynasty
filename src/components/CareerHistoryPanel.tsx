import { useState, type ReactNode } from 'react';
import { managedClubForSeason } from '../game/careerRollover';
import { leagueForRules } from '../data/competitions';
import { NABL_RULES } from '../game/competitionRules';
import { SeasonStatLine } from './SeasonStatLine';
import type { ArchivedGame, CareerHistory } from '../types/careerSave';

export function CareerHistoryPanel({ history, teamId }: { history: CareerHistory; teamId: string }) {
  const record = history.managerRecord;
  if (!history.champions.length) return null;

  return (
    <article className="panel season-summary-panel">
      <p className="eyebrow">Manager history</p>
      <h3>Past seasons</h3>
      <p>{record.seasonsCompleted} archived · {record.regularSeasonWins}–{record.regularSeasonLosses} league · {record.playoffWins}–{record.playoffLosses} playoffs{record.playInWins !== undefined && ` · ${record.playInWins}–${record.playInLosses ?? 0} Play-In`} · {record.championships} {record.championships === 1 ? 'title' : 'titles'}</p>
      {[...history.champions].reverse().map((champion) => {
        const table = history.standingsArchive.find((entry) => entry.seasonNumber === champion.seasonNumber)?.standings ?? [];
        const games = history.resultArchive.find((entry) => entry.seasonNumber === champion.seasonNumber);
        const managedId = managedClubForSeason(history, champion.seasonNumber, teamId);
        const position = table.findIndex((row) => row.teamId === managedId);
        const club = table[position];
        const name = (id: string) => table.find(({ teamId: rowId }) => rowId === id)?.teamName ?? id;
        const showScores = (list: ArchivedGame[]) => list.map((game, i) => (
          <li key={game.fixtureId ?? `${game.homeTeamId}-${game.awayTeamId}-${i}`}>
            {name(game.homeTeamId)} {game.homeScore}–{game.awayScore} {name(game.awayTeamId)}{game.neutralVenue && ' · Neutral court'}
          </li>
        ));
        return (
          <ArchivedSeason key={champion.seasonNumber}
            summary={<>Season {champion.seasonNumber} · {club && <>{club.teamName} · </>}
              {games?.competitionRulesId && <>{leagueForRules(games.competitionRulesId)} · </>}
              {club && <>{club.wins}–{club.losses}, placed {position + 1}{games?.competitionRulesId === NABL_RULES.id && ` of ${table.length} overall`} · </>}{champion.championTeamName} won the title</>}>
            {history.retiredPlayers?.filter(({ season }) => season === champion.seasonNumber).map((entry) => <p key={entry.playerId}>
              <strong>{entry.name}</strong> retired at {entry.age}.{entry.staffRole ? ` Entered the staff market as a ${entry.staffRole}.` : ''}
            </p>)}
            {champion.runnerUpTeamName && <p>Runner-up: {champion.runnerUpTeamName}</p>}
            <details>
              <summary>Final standings</summary>
              <ol>{table.map((row) => <li key={row.teamId}>{row.teamName}: {row.wins}–{row.losses}</li>)}</ol>
            </details>
            {games?.managedClubPlayers ? (
              <details>
                <summary>Squad performance</summary>
                {(games.playInResults ? ['league', 'playIn', 'playoffs'] as const : ['league', 'playoffs'] as const).map((stage) => {
                  const managed = games.managedClubPlayers?.[stage]?.filter((row) => row.teamId === managedId) ?? [];
                  return <section key={stage} aria-label={stage === 'league' ? 'Archived league performance' : stage === 'playIn' ? 'Archived Play-In performance' : 'Archived playoff performance'}>
                    <h4>{stage === 'league' ? 'League' : stage === 'playIn' ? 'Play-In' : 'Playoffs'}</h4>
                    {managed.length
                      ? <ul>{managed.map((row) => <li key={row.playerId}><strong>{row.playerName}:</strong> <SeasonStatLine row={row} /></li>)}</ul>
                      : <p>No player minutes were recorded for this stage.</p>}
                  </section>;
                })}
              </details>
            ) : <p>This season was archived before individual stats were saved.</p>}
            {games && (
              <>
                <details>
                  <summary>Regular-season scores ({games.regularSeasonResults.length})</summary>
                  <ul>{showScores(games.regularSeasonResults)}</ul>
                </details>
                {Boolean(games.playInResults?.length) && <details>
                  <summary>Play-In scores ({games.playInResults!.length})</summary>
                  <ul>{showScores(games.playInResults!)}</ul>
                </details>}
                <details>
                  <summary>Playoff scores ({games.playoffResults.length})</summary>
                  <ul>{showScores(games.playoffResults)}</ul>
                </details>
              </>
            )}
          </ArchivedSeason>
        );
      })}
    </article>
  );
}

/** A long career keeps every season here. Each season's tables and scores are drawn only while it
 *  is open, so the page stays light after dozens of seasons (the soak test reached ~5,000 elements). */
function ArchivedSeason({ summary, children }: { summary: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary>{summary}</summary>
    {open && children}
  </details>;
}
