import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Crosshair, Medal, Star, Swords, Trophy } from 'lucide-react';
import { clubThemeProperties } from '../game/clubTheme';
import type { SoloCareer } from '../game/soloCareer';
import { journalDate, soloJournal, soloPeer, type CareerJournal } from '../game/soloJournal';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import '../styles/solo-journal.css';

const views = ['Stories', 'Rivals', 'Milestones'] as const;
const number = (n: number) => n.toLocaleString('en-GB');

export function SoloJournal({ career, save }: { career: SoloCareer; save: (career: SoloCareer) => boolean }) {
  const [view, setView] = useState<typeof views[number]>('Stories');
  const [failedSave, setFailedSave] = useState<SoloCareer>();
  const journal = useMemo(() => soloJournal(career), [career]);
  const { headline, character, year, latest } = journal;
  const target = journal.targets.find(t => t.stat === journal.tracking)!;
  return <section id="solo-journal" className="solo-journal" aria-label="Career journal" tabIndex={-1}>
    <header>
      <h2><BookOpen aria-hidden size={20}/> Career journal</h2>
      <div role="group" aria-label="Journal pages">{views.map(label =>
        <button key={label} aria-pressed={view === label} type="button" onClick={() => setView(label)}>{label}</button>)}</div>
    </header>
    {view === 'Stories' && <>
      <div className="journal-pair">
        <article className="journal-feature" data-photo={career.halftime || !career.games.length ? 'locker' : 'arena'}>
          <p className="journal-kicker"><Star size={15} aria-hidden/>{headline.label} · Season {year}</p>
          <h3>{headline.title}</h3>
          <p>{headline.text}</p>
        </article>
        <article className="journal-profile">
          <p className="journal-kicker">On-court personality</p>
          <h3>{character.title}</h3>
          <p>{character.text}</p>
          {latest && <button className="journal-link" type="button" onClick={() => setView('Rivals')}>
            <Swords size={16} aria-hidden/> Explore matchups <ArrowRight size={16} aria-hidden/>
          </button>}
        </article>
      </div>
      <button type="button" className="journal-track" onClick={() => setView('Milestones')}>
        <span><Crosshair size={18} aria-hidden/> Next milestone</span>
        <progress value={target.value} max={target.next} aria-label={`Career ${target.stat}`}/>
        <strong>{number(target.value)} / {number(target.next)} {target.next === 1 ? target.stat.slice(0, -1) : target.stat}</strong>
        <ArrowRight size={18} aria-hidden/>
      </button>
    </>}
    {view === 'Rivals' && <Rivalries career={career} journal={journal}/>}
    {view === 'Milestones' && <>
      <div className="journal-targets" role="group" aria-label="Track a career milestone">
        {journal.targets.map(({ stat, value, next }) => <button type="button" key={stat}
          aria-pressed={stat === journal.tracking} aria-label={`Track ${stat}`}
          onClick={() => { if (stat !== journal.tracking && !save({ ...career, tracked: stat })) setFailedSave(career); }}>
          <span>{stat}{stat === journal.tracking && <Check size={18} aria-hidden/>}</span>
          <strong>{number(value)} <small>/ {number(next)}</small></strong>
          <progress aria-hidden value={value} max={next}/>
        </button>)}
      </div>
      <p className="journal-target-note" role="status">
        {failedSave === career && <strong>Couldn’t save that change. </strong>}
        Tracking {target.stat} · {number(target.next - target.value)} to go. Choose a stat to follow it in Stories.
      </p>
      {journal.moments.length ? <ol className="journal-timeline" aria-label="Career milestones, latest first">
        {journal.moments.map(({ title, entry }, i) => <li key={title}>
          {i ? <Medal aria-hidden/> : <Trophy aria-hidden/>}
          <div><small>Season {entry.season} · {journalDate(entry.league, entry.season, entry.fixture)}</small>
            <h3>{title}</h3></div>
          <span>{entry.club.shortName} {entry.ours}–{entry.theirs} {entry.opponent.shortName}</span>
          <small>{entry.game.points} PTS · {entry.game.rebounds} REB · {entry.game.assists} AST</small>
        </li>)}
      </ol> : <p className="journal-empty">Your first completed game opens the milestone timeline.</p>}
    </>}
  </section>;
}

function Rivalries({ career, journal }: { career: SoloCareer; journal: CareerJournal }) {
  const [chosen, setChosen] = useState('');
  const record = journal.rivals.find(r => r.club.id === chosen) ?? journal.rivals[0];
  if (!record) return <div className="journal-empty">
    <h3>{journal.opponent?.name}</h3>
    <p>Your first result starts the series. Close finishes and traded wins bring a rivalry to the top.</p>
  </div>;
  const { club, meetings, wins, close, next } = record;
  const peer = soloPeer(record, career);
  const last = meetings.at(-1)!;
  const previous = journal.former.has(club.id) && club.id !== career.clubId;
  const heading = previous ? 'Former club' : meetings.length < 2 ? 'First meeting'
    : wins && wins < meetings.length ? 'Trading wins' : wins ? 'Unbeaten' : 'Chasing a first win';
  return <>
    <div className="journal-picker">
      <label>Opponent
        <select aria-label="Opponent" value={club.id} onChange={e => setChosen(e.target.value)}>
          {journal.rivals.map(r => <option key={r.club.id} value={r.club.id}>{r.club.name}</option>)}
        </select>
      </label>
      <span>{next ? `${journal.opponent?.id === club.id && career.halftime ? 'In progress' : 'Next meeting'} · ${journalDate(career.league, journal.year, next)}` : 'No further meeting scheduled this season'}</span>
    </div>
    <div className="journal-pair">
      <article className="journal-opponent" style={clubThemeProperties(club)}>
        <TeamLogo teamId={club.id} teamName={club.name} club={club} size={90} decorative/>
        <div>
          <p className="journal-kicker"><Swords size={16} aria-hidden/>{heading}</p>
          <h3>{club.name}</h3>
          <strong>{wins}W · {meetings.length - wins}L</strong>
          <p>{close ? `${close} decided by five points or fewer.` : 'No finishes within five points.'}</p>
        </div>
      </article>
      <article className="journal-profile journal-peer">
        {peer ? <>
          <PlayerPortrait player={{ ...peer.player, appearance: club.roster.find(p => p.id === peer.player.id)?.appearance }} team={club} decorative/>
          <div><p className="journal-kicker">{peer.games > 1 ? 'Position rival' : 'Position matchup'} · {peer.player.position}</p>
            <h3>{peer.player.name}</h3>
            <p>Scoring in {peer.games} recorded {peer.games === 1 ? 'meeting' : 'meetings'} at your position</p>
            <strong>You {peer.own} · {peer.player.name} {peer.theirs}</strong></div>
        </> : <div><p className="journal-kicker">Last meeting</p><h3>{last.win ? 'Win' : 'Loss'} · {last.ours}–{last.theirs}</h3>
          <p>{journalDate(last.league, last.season, last.fixture)} · {last.game.points} PTS · {last.game.rebounds} REB · {last.game.assists} AST</p>
        </div>}
      </article>
    </div>
    <ol className="journal-series" aria-label="Most recent meetings">
      {meetings.slice(-5).reverse().map(row => <li key={row.season + row.fixture.id}>
        <span>Season {row.season} · R{row.fixture.round}</span>
        <b data-win={row.win}>{row.win ? 'W' : 'L'} {row.ours}–{row.theirs}</b>
        <span>{row.game.points} PTS</span>
      </li>)}
    </ol>
  </>;
}
