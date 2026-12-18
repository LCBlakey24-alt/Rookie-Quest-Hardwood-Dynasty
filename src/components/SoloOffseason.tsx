import { useMemo, useState } from 'react';
import { competitions } from '../data/competitions';
import { skillLabels } from '../game/playerSkills';
import { clubThemeProperties } from '../game/clubTheme';
import { seasonClubFixtures, soloOffers, soloSeasonNumber, soloTrainingWindow, type SoloCareer, type SoloSeason } from '../game/soloCareer';
import { ClubWordmark } from './ClubWordmark';
import { TeamLogo } from './TeamLogo';

export function SoloOffseason({ career, sign }: { career: SoloCareer; sign: (clubId: string) => void }) {
  const offers = useMemo(() => soloOffers(career), [career]);
  const { remaining } = soloTrainingWindow(career);
  return <section id="solo-offers" tabIndex={-1} className="solo-offseason" aria-labelledby="solo-contract-title">
    <header><p>Season {soloSeasonNumber(career) + 1}</p><h2 id="solo-contract-title">Contract offers</h2>
      <span>Compare your projected opening-night role and minutes. Sign one offer to start the next regular season.</span>
      {remaining > 0 && <div><a href="#solo-development">Return to camp</a> · Signing ends camp with {remaining} unused {remaining === 1 ? 'session' : 'sessions'}.</div>}
    </header>
    <div className="solo-offer-grid">{offers.map(({ team, league, kind, starter, minutes }) =>
      <article key={team.id} className="solo-offer" style={clubThemeProperties(team)}>
        <div className="solo-offer-label"><strong>{kind}</strong><span>{league}</span></div>
        <div className="solo-offer-club"><TeamLogo club={team} teamId={team.id} teamName={team.name} size={54} decorative />
          <h3><ClubWordmark team={team} /></h3></div>
        <dl><div><dt>Projected role</dt><dd>{starter ? 'Starter' : 'Off the bench'}</dd></div>
          <div><dt>Minutes per game</dt><dd>{minutes}</dd></div>
          <div><dt>Playing style</dt><dd>{team.playStyle}</dd></div></dl>
        <button type="button" className="solo-quick" aria-label={`Sign with ${team.name}`} onClick={() => sign(team.id)}>Sign contract</button>
      </article>)}</div>
  </section>;
}

export function SoloGameLog({ entry, year }: { entry: SoloSeason; year: number }) {
  const fixtures = seasonClubFixtures(entry, year);
  const league = competitions[entry.league];
  return <ol className="solo-log" reversed>{entry.games.map((g, i) => {
    const f = fixtures[i];
    const home = f.homeTeamId === entry.clubId;
    const opponent = league.teams.find(t => t.id === (home ? f.awayTeamId : f.homeTeamId))!;
    const ours = home ? g.homeScore : g.awayScore;
    const theirs = home ? g.awayScore : g.homeScore;
    return <li key={g.fixtureId}><strong>{ours > theirs ? 'W' : 'L'} {ours}–{theirs}</strong>
      <span>{f.neutralVenue || home ? 'vs' : 'at'} {opponent.name}</span>
      <small>{g.minutes} MIN · {g.points} PTS · {g.rebounds} REB · {g.assists} AST</small></li>;
  }).reverse()}</ol>;
}

function ArchivedSeason({ entry, year }: { entry: SoloSeason; year: number }) {
  const [open, setOpen] = useState(false);
  const team = competitions[entry.league].teams.find(t => t.id === entry.clubId)!;
  const total = (stat: 'points' | 'rebounds' | 'assists') => entry.games.reduce((sum, g) => sum + g[stat], 0);
  return <details className="solo-detail" onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Season {year} · {team.name} · {entry.league}</summary>
    {open && <>
      <dl className="solo-stats"><div><dt>Games</dt><dd>{entry.games.length}</dd></div>
        <div><dt>Points</dt><dd>{total('points')}</dd></div><div><dt>Rebounds</dt><dd>{total('rebounds')}</dd></div>
        <div><dt>Assists</dt><dd>{total('assists')}</dd></div></dl>
      {entry.workouts?.length ? <p>Individual workouts · {entry.workouts.filter(w => w.fixtureId !== undefined).length}
        {entry.workouts.some(w => w.fixtureId === undefined) && <> · Offseason camp · {entry.workouts.filter(w => w.fixtureId === undefined).map(w => skillLabels[w.skill]).join(', ')}</>}</p> : null}
      <SoloGameLog entry={entry} year={year}/>
    </>}
  </details>;
}

export function SoloCareerHistory({ career }: { career: SoloCareer }) {
  if (!career.history?.length) return null;
  return <section className="solo-history" aria-label="Career history">
    <h2>Career history</h2>
    {career.history.map((entry, index) => <ArchivedSeason key={index} entry={entry} year={index + 1}/>).reverse()}
  </section>;
}
