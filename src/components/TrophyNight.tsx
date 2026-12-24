import { useEffect, useState, type CSSProperties } from 'react';
import { RotateCcw } from 'lucide-react';
import { playMatchSounds } from '../audio/sound';
import { competitions, type LeagueKey } from '../data/competitions';
import type { FinalsMvp, TitleStep } from '../game/trophyNight';
import type { PlayoffSeed } from '../game/playoffs';
import type { Player, Standing, Team } from '../types/basketball';
import { CrystalAward } from './CrystalAward';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { venueArt } from './venueArt';
import '../styles/trophy-night.css';

// The hall cheers a title once. Coming back to the page later in the same session stays quiet.
const cheered = new Set<string>();
const strips = Array.from({ length: 44 }, (_, i) => i);
const cheer = () => playMatchSounds([{ sound: 'buzzer', volume: .7 }, { sound: 'cheer', volume: 1, delay: .35 }, { sound: 'cheer', volume: .8, delay: 2.1 }]);
const ordinal = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const average = (total: number, games: number) => (total / games).toFixed(1);

export function TrophyNight({ career, league, season, club, champion, winner, titles, grade, run, mvp, mine, table, promoted }: {
  career: string; league: LeagueKey; season: number;
  /** The club being managed, the champions and their all-time titles including this one. */
  club: Team; champion: PlayoffSeed; winner?: Team; titles: number;
  /** The champions' hall, their road to the title and the best player of the final. */
  grade?: number; run: TitleStep[]; mvp?: FinalsMvp;
  /** The managed club's own postseason and its place in the final table. */
  mine: TitleStep[]; table: Standing[]; promoted: boolean;
}) {
  const won = champion.standing.teamId === club.id;
  const party = won || promoted;
  const [play, setPlay] = useState(0);
  const once = `${career}:${season}:${club.id}`;
  useEffect(() => {
    if (!party || cheered.has(once)) return;
    cheered.add(once);
    cheer();
  }, [party, once]);
  const player: Pick<Player, 'id' | 'name' | 'position' | 'age' | 'appearance'> | undefined = mvp
    && winner?.roster.find(({ id }) => id === mvp.line.playerId);
  const last = mine.at(-1);
  const place = table.findIndex(({ teamId }) => teamId === club.id) + 1;
  const name = champion.standing.teamName;
  const yours = won ? undefined
    : promoted ? `${club.name} are going up too, by winning the promotion playoffs.`
    : last ? `${club.name} went out in the ${last.round}, ${last.score[0]}–${last.score[1]} to ${last.opponent.teamName}.`
    : place ? `${club.name} finished ${ordinal(place)} and did not reach the playoffs.` : undefined;
  return <section className="trophy-night" data-party={party || undefined} aria-labelledby="trophy-night-title"
    style={{ ...venueArt(grade), '--strip-a': club.primaryColor, '--strip-b': club.secondaryColor } as CSSProperties}>
    {party && <div className="trophy-streamers" key={play} aria-hidden="true">
      {strips.map((i) => <i key={i} style={{ '--x': `${(i * 37 + 11) % 100}%`, '--wait': `${(i * 13) % 27 / 10}s`, '--fall': `${3.4 + (i * 7) % 19 / 10}s`,
        '--turn': `${(i % 2 ? 1 : -1) * (320 + (i * 53) % 400)}deg`, '--sway': `${(i * 29) % 90 - 45}px` } as CSSProperties} />)}
    </div>}
    <div className="trophy-prize"><CrystalAward className="trophy-crystal" />
      <TeamLogo teamId={champion.standing.teamId} club={winner} teamName={name} size={84} decorative /></div>
    <div className="trophy-copy">
      <p className="eyebrow">{competitions[league].title} · Season {season}</p>
      <h2 id="trophy-night-title">{won ? 'Champions!' : name}</h2>
      <p className="trophy-line">{won ? `${name} lift the trophy. ` : 'Champions. '}
        {titles === 1 ? 'It is the first title in the club’s history.' : `It is the club’s ${ordinal(titles)} title.`}
        {league === 'IB2' && ' They finished top of the table and go straight up to the IBL.'}</p>
      {yours && <p>{yours}</p>}
      {mvp && <div className="trophy-mvp">
        {player && <PlayerPortrait player={player} team={winner} decorative compact />}
        <p><span className="eyebrow">Finals MVP</span><strong>{mvp.line.playerName}</strong>
          <span>{mvp.games === 1 ? `${mvp.points} points, ${mvp.rebounds} rebounds and ${mvp.assists} assists in the final`
            : `${average(mvp.points, mvp.games)} points, ${average(mvp.rebounds, mvp.games)} rebounds and ${average(mvp.assists, mvp.games)} assists over ${mvp.games} games`}</span></p>
      </div>}
      {party && <button type="button" className="secondary-action" onClick={() => { setPlay((n) => n + 1); cheer(); }}>
        <RotateCcw size={16} aria-hidden="true" />Celebrate again</button>}
    </div>
    {run.length > 0 && <div className="trophy-road">
      <h3>{won ? 'Your road to the title' : 'Their road to the title'}</h3>
      <ol>{run.map((step) => <li key={step.round + step.opponent.teamId}>
        <span>{step.round}</span><strong>{step.opponent.teamName}</strong>
        <b>{step.score[0]}–{step.score[1]}</b>
      </li>)}</ol>
    </div>}
  </section>;
}
