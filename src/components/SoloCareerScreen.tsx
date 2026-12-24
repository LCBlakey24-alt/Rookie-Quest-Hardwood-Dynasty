import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, ChevronLeft } from 'lucide-react';
import { competitions, leagueKeys, showOpeningNames, type LeagueKey } from '../data/competitions';
import { clubThemeProperties } from '../game/clubTheme';
import { fixtureDate, scheduledRoundDay } from '../game/fixtureCalendar';
import { offensiveRoles, skillLabels, type OffensiveRole } from '../game/playerSkills';
import { generateSeed } from '../game/rng';
import { permanentPractices, readSoloCareers, startSoloFixture, finishSoloFixture, saveSoloCareer, signSoloOffer, soloDevelopment, soloSeasonNumber, soloTrainingWindow, xpPerLevel, soloDrills, soloFixtures, soloPlayer, soloPositions,
  type SoloCareer, type SoloDrill } from '../game/soloCareer';
import type { Position, Team } from '../types/basketball';
import { HeadshotGallery } from './HeadshotGallery';
import { bankAppearance, originalHeadshots } from '../game/careerPortraits';
import { SoloJournal } from './SoloJournal';
import { soloAchievements } from '../game/achievements';
import { awardAchievements } from '../game/achievementStore';
import { SoloForm } from './SoloForm';
import { SoloDevelopment } from './SoloDevelopment';
import { SoloOffseason, SoloCareerHistory, SoloGameLog } from './SoloOffseason';
import { ClubKits } from './ClubKits';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import '../styles/solo-career.css';

function PlayerCard({ team, name, number, face, position, id, age }: {
  team: Team; name: string; number: string; face: number; position: Position; id: string; age: number;
}) {
  return <aside className="solo-card" aria-label="Player identity">
    <div className="solo-card-top"><TeamLogo club={team} teamId={team.id} teamName={team.name} size={40} decorative />
      <strong>{team.name}</strong></div>
    <div className="solo-portrait"><span aria-hidden="true">{number}</span>
      <PlayerPortrait player={{ name, id, age, appearance: face < originalHeadshots ? undefined : bankAppearance(face) }} team={team} mediaFace={face < originalHeadshots ? face : undefined} /></div>
    <div className="solo-name"><small>#{number} · {position}</small><strong>{name || 'Your rookie'}</strong></div>
  </aside>;
}

function DevelopmentLink({ career }: { career: SoloCareer }) {
  const { xp, level, spendable: points, maxed } = soloDevelopment(career);
  const { remaining, phase, xp: reward } = soloTrainingWindow(career);
  const progress = xp % xpPerLevel;
  const action = maxed ? 'All attributes at 99'
    : career.halftime ? 'Training resumes after the game'
    : points ? `Review ${points} skill ${points === 1 ? 'point' : 'points'}`
    : remaining ? `${phase === 'season' ? 'Start workout' : 'Open training camp'} · +${reward} XP`
    : 'Review attributes';
  return <a className="solo-training-link" href="#solo-development" aria-label="Open player development" aria-describedby="solo-training-action">
    <div><strong>Player level {level}</strong><span>{xpPerLevel - progress} XP to level {level + 1}</span></div>
    <progress aria-hidden="true" max={xpPerLevel} value={progress}/>
    <div id="solo-training-action">{action}<ArrowDown size={16} aria-hidden/></div>
  </a>;
}

export function SoloCareerScreen({ back }: { back: () => void }) {
  const [career, setCareer] = useState<SoloCareer>();
  const [slots, setSlots] = useState<SoloCareer[]>([]);
  const [unreadable, setUnreadable] = useState(0);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [number, setNumber] = useState('11');
  const [face, setFace] = useState(0);
  const [editingFace, setEditingFace] = useState<number>();
  const [position, setPosition] = useState<Position>('PG');
  const [league, setLeague] = useState<LeagueKey>('BSBL');
  const [clubId, setClubId] = useState(competitions.BSBL.teams[0].id);
  const [drill, setDrill] = useState<SoloDrill>('finish');
  const [role, setRole] = useState<OffensiveRole>('Automatic');
  const [error, setError] = useState('');
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!career) {
      try {
        const saved = readSoloCareers();
        setSlots(saved.careers);
        setUnreadable(saved.unreadable);
      } catch { setError('Player saves are unavailable in this browser.'); }
    }
  }, [career]);
  const activeId = career?.id;
  useEffect(() => { if (career) awardAchievements(soloAchievements(career)); }, [career]);
  function persist(next: SoloCareer) {
    try {
      saveSoloCareer(next, career);
      showOpeningNames(next.openingNames,next.talentBalance);
      setCareer(next); setEditingFace(undefined); setError('');
      return true;
    } catch (e) {
      setError(e instanceof Error && e.message.includes('elsewhere') ? e.message : 'Could not save this career. Check browser storage and try again.');
      return false;
    }
  }
  const competition = competitions[career?.league ?? league];
  const team = competition.teams.find(t => t.id === (career?.clubId ?? clubId))!;
  const breakState = career?.halftime;
  const player = career && soloPlayer(career, breakState?.drill);
  const half = breakState?.match.firstHalf;
  const homeAtBreak = breakState?.match.home.team.id === team.id;
  const halfLine = (homeAtBreak ? half?.homeBoxScore : half?.awayBoxScore)?.find(p => p.playerId === player?.id);
  const fixtures = career ? soloFixtures(career) : [];
  const season = career ? soloSeasonNumber(career) : 1;
  const gameCount = career?.games.length ?? 0;
  const next = fixtures[gameCount];
  const stage = !career ? 'create' : career.halftime ? 'halftime' : next ? 'locker' : 'complete';
  useEffect(() => { heading.current?.focus(); }, [activeId, stage]);
  const opponentOf = (homeId: string, awayId: string) => competition.teams.find(t => t.id === (homeId === team.id ? awayId : homeId))!;
  const rival = next && opponentOf(next.homeTeamId, next.awayTeamId);
  const day = next && career && scheduledRoundDay(career.league, season, next.round);
  const earned = player?.skills?.[drill] ?? 0;
  const practiceFull = soloDrills.every(skill => player?.skills?.[skill] === 99);
  const uses = career?.progression === 2 ? soloDevelopment(career).practices[drill] ?? 0 : undefined;
  function leaveLocker() {
    setCareer(undefined); setCreating(false); setEditingFace(undefined); setError(''); setRole('Automatic'); setDrill('finish');
  }
  return <main className="solo-screen" style={clubThemeProperties(team)}>
    <div className={career ? "solo-wrap solo-locker" : "solo-wrap"}>
      <button className="solo-back" data-controller-back onClick={career ? leaveLocker : back}><ChevronLeft size={16}/>
        {career ? 'Player careers' : 'Back to main menu'}</button>
      <header className={'solo-heading' + (career ? ' solo-home-banner' : '')}><div><p>{career ? team.name + ' · ' + career.league : 'Solo player career'}</p>
        <h1 ref={heading} tabIndex={-1}>{career ? (breakState ? 'Halftime' : next ? 'Locker room' : season === 1 ? 'Rookie season complete' : `Season ${season} complete`) : slots.length ? 'Player careers' : 'Create a rookie'}</h1>
        {career && <div className="solo-home-strip" aria-label="Career dashboard"><span>Season <b>{season}</b></span>
          <span>Overall <b>{player!.overall}</b></span>
          <span>Career high <b>{Math.max(0,...career.games.map(g=>g.points),...(career.history ?? []).map(y=>y.games.reduce((best,g)=>Math.max(best,g.points),0)))} PTS</b></span>
          <a className="journal-shortcut" href="#solo-journal">Career journal <ArrowDown size={14} aria-hidden/></a>
          </div>}
        </div>
        {career && <DevelopmentLink career={career}/>}
      </header>
      {error && <p role="alert">{error}</p>}
      {!career && unreadable > 0 && <p role="alert">{unreadable === 1 ? 'One player save' : `${unreadable} player saves`} could not be opened. The original data remains in storage.</p>}
      {!career && slots.length > 0 && <section className="solo-saves" aria-label="Saved player careers"><h2>Continue a player</h2>
        <div className="solo-slot-list">{slots.map(c => {
          const club = competitions[c.league].teams.find(t => t.id === c.clubId)!;
          return <button key={c.id} style={clubThemeProperties(club)} onClick={() => { showOpeningNames(c.openingNames,c.talentBalance); setCareer(c); setRole(c.halftime?.role ?? 'Automatic'); setError(''); }}>
            <PlayerPortrait player={{ id:'solo-'+c.id, name:c.name, age:18 + soloSeasonNumber(c), appearance:c.face < originalHeadshots ? undefined : bankAppearance(c.face) }} team={club} compact decorative
              mediaFace={c.face < originalHeadshots ? c.face : undefined}/>
            <span><strong>{c.name}</strong><span>{club.name} · Season {soloSeasonNumber(c)} · {c.league} · {c.games.length} games</span></span>
            <ArrowRight size={18}/></button>;
        })}</div><button className="solo-new-slot" onClick={() => setCreating(!creating)}>{creating ? 'Close rookie creator' : 'Create another rookie'}</button></section>}
      {(career || !slots.length || creating) && <div className="solo-grid">
        <div className="solo-identity-column"><PlayerCard team={team} age={player?.age ?? 19} id={player?.id ?? 'rookie-preview'} name={career?.name ?? name} number={career?.number ?? number}
          position={career?.position ?? position} face={editingFace ?? career?.face ?? face}/>
          {career && !breakState && (editingFace === undefined ? <button className="solo-edit-face" onClick={() => setEditingFace(career.face)}>Change headshot</button> :
            <section className="solo-photo-editor" aria-label="Edit career portrait">
              <HeadshotGallery face={editingFace} choose={setEditingFace}/>
              <div><button className="solo-edit-face" onClick={() => { if (persist({ ...career, face:editingFace })) setEditingFace(undefined); }}>Save headshot</button>
              <button className="solo-edit-face" onClick={() => setEditingFace(undefined)}>Cancel</button></div>
            </section>)}</div>
        {!career ? <form className="solo-panel solo-create" onSubmit={e => {
          e.preventDefault();
          if (!name.trim() || !/^\d{1,2}$/.test(number)) return;
          const seed = generateSeed();
          persist({ version: 1, progression: 2, openingNames: 2, talentBalance: 1, id: Date.now().toString(36) + '-' + seed.toString(36), seed, name: name.trim(),
            number, face, position, league, clubId, games: [] });
        }}>
          {slots.length > 0 && <h2>Create a rookie</h2>}
          <p className="muted">Player career preview: train, choose your role and play a season from the locker room.</p>
          <label>Player name (required)<input aria-label="Player name" required maxLength={40} value={name} onChange={e => setName(e.target.value)} autoComplete="off" /></label>
          <div className="solo-fields"><label>Position<select aria-label="Position" value={position} onChange={e => setPosition(e.target.value as Position)}>
            {soloPositions.map(p => <option key={p}>{p}</option>)}</select></label>
          <label>Jersey number<input required inputMode="numeric" pattern="[0-9]{1,2}" maxLength={2} value={number} onChange={e => setNumber(e.target.value)} /></label></div>
          <HeadshotGallery face={face} choose={setFace}/>
          <div className="solo-fields"><label>League<select aria-label="League" value={league} onChange={e => {
            const key = e.target.value as LeagueKey; setLeague(key); setClubId(competitions[key].teams[0].id);
          }}>{leagueKeys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}</select></label>
          <label>Club<select aria-label="Club" value={clubId} onChange={e => setClubId(e.target.value)}>{competition.teams.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label></div>
          {!name.trim() && <p className="muted">Enter a player name to start your career.</p>}
          {name.trim() && !/^\d{1,2}$/.test(number) && <p className="muted">Enter a one- or two-digit jersey number.</p>}
          <button className="solo-primary" disabled={!name.trim() || !/^\d{1,2}$/.test(number)}>Sign rookie contract <ArrowRight size={17}/></button>
        </form> : <section className="solo-panel solo-match">
          <h2>Season {season} · Age {player!.age}</h2><dl className="solo-stats">
            <div><dt>Games played</dt><dd>{gameCount}/{fixtures.length}</dd></div>
            <div><dt>Minutes / game</dt><dd>{gameCount ? (career.games.reduce((n,g) => n + g.minutes, 0) / gameCount).toFixed(1) : '—'}</dd></div>
            <div><dt>Points per game</dt><dd>{gameCount ? (career.games.reduce((n,g) => n + g.points, 0) / gameCount).toFixed(1) : '—'}</dd></div>
          </dl>
          {career && !next && <dl className="solo-stats solo-season-totals">
            <div><dt>Season points</dt><dd>{career.games.reduce((n, g) => n + g.points, 0)}</dd></div>
            <div><dt>Rebounds</dt><dd>{career.games.reduce((n, g) => n + g.rebounds, 0)}</dd></div>
            <div><dt>Assists</dt><dd>{career.games.reduce((n, g) => n + g.assists, 0)}</dd></div>
          </dl>}
          {next && rival && <section className="solo-fixture"><p>{breakState ? 'In progress' : 'Next fixture'} · {next.neutralVenue ? 'Neutral court' : next.homeTeamId === team.id ? 'Home' : 'Away'}</p>
            <div><TeamLogo club={rival} teamId={rival.id} teamName={rival.name} size={42} decorative/><h2>{rival.name}</h2></div>
            <small>{day !== undefined && fixtureDate(day, true)} · Round {next.round}</small></section>}
          {half && <section className="solo-half" aria-label="Halftime score">
            <strong>{team.shortName} {homeAtBreak ? half.homeScore : half.awayScore}–{homeAtBreak ? half.awayScore : half.homeScore} {rival?.shortName}</strong>
            <span>{halfLine?.points ?? 0} PTS · {halfLine?.rebounds ?? 0} REB · {halfLine?.assists ?? 0} AST · {halfLine?.minutes ?? 0} MIN</span>
          </section>}
          {next && <div className="solo-prep">{!half && !practiceFull && <><label>Practice focus<select aria-label="Practice focus" value={drill} onChange={e => setDrill(e.target.value as SoloDrill)}>
            {soloDrills.map(k => <option key={k} value={k}>{skillLabels[k]}</option>)}</select></label>
            <small>{earned === 99 ? 'This skill is at 99. Choose another practice focus to improve.' :
              `${skillLabels[drill]} after practice · ${earned} → ${earned + 1}`}
            {uses !== undefined && earned < 99 && <><br/>{uses < permanentPractices
              ? `Permanent gain ${uses + 1} of ${permanentPractices} for this skill`
              : 'Game boost only. Use an individual workout for a permanent gain.'}</>}</small></>}
            {!half && practiceFull && <small>All five practice skills are at 99.</small>}
            <label>Your offensive role<select aria-label="Your offensive role" value={role} onChange={e => setRole(e.target.value as OffensiveRole)}>
              {offensiveRoles.map(r => <option key={r}>{r}</option>)}</select></label>
            {half ? <button className="solo-primary" onClick={() => persist(finishSoloFixture(career, role))}>Play second half <ArrowRight size={17}/></button>
              : <div className="solo-game-actions"><button className="solo-primary" onClick={() => persist(startSoloFixture(career, drill, role))}>Play to halftime <ArrowRight size={17}/></button>
                <button className="solo-quick" onClick={() => persist(finishSoloFixture(startSoloFixture(career, drill, role), role))}>{practiceFull ? 'Simulate fixture' : 'Train & simulate fixture'}</button></div>}</div>}
          {!next && <a href="#solo-offers" className="solo-primary">Review contract offers <ArrowDown size={17} aria-hidden/></a>}
        </section>}
        {career && <SoloForm career={career} fixtures={fixtures}/>}
      </div>}
      {career && <SoloJournal key={'journal-' + career.id} career={career} save={persist}/>}
      {career && <SoloDevelopment key={career.id} career={career} save={persist}/>}
      {career && !next && <SoloOffseason career={career} sign={club => persist(signSoloOffer(career, club))}/>}
      {(career || !slots.length || creating) && <details className="solo-detail"><summary>Your uniforms</summary><ClubKits team={team} player={career ?? { name: name.trim() || team.shortName, number: number || '0' }}/></details>}
        {career && career.games.length > 0 && <details className="solo-detail"><summary>Season game log</summary>
          <SoloGameLog entry={career} year={season}/></details>}
      {career && <SoloCareerHistory career={career}/>}
    </div>
  </main>;
}
