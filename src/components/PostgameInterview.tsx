import { ChevronDown, Mic2, MessageCircle } from 'lucide-react';
import { pressQuote, type PressLine } from '../game/broadcast';
import type { ClubBook } from '../game/clubStory';
import { reportClub, reportPlayer } from '../game/matchPresentation';
import { mediaProfile, pressBrief, pressNotes } from '../game/postgamePress';
import type { SimulatedGameResult } from '../game/simulateGame';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import '../styles/club-story.css';

const angles = { team: 'Give the squad credit', own: 'Take responsibility', work: 'Review the film', focus: 'Back the player' };
export function PostgameInterview({ book, history, season, team, opponent, game, onAnswer }: {
  book: ClubBook; history: CareerHistory; season: number; game: SimulatedGameResult;
  team: Team; opponent: Team; onAnswer: (line: PressLine) => void;
}) {
  const { player, answers, question, series } = pressBrief(game, team, opponent, book);
  const side = team.id === game.homeTeamId ? 'home' : 'away';
  const club = reportClub(team, game.presentation, side);
  const face = player && reportPlayer(team, player);
  const current = player && team.roster.find(p => p.id === player.playerId && p.name === player.playerName);
  const quote = pressQuote(game, team.id);
  const total = book.meetings.filter(m => m.season === season).length;
  const note = quote ? pressNotes(history).find(n => n.clubId === team.id && n.season === season && n.game === total) : undefined;
  const nature = current && mediaProfile(current.id);
  const scored = book.landmarks.at(-1);
  const milestone = scored && scored.meeting === book.meetings.at(-1) ? scored.label : undefined;
  return <details className="panel broadcast-press club-interview">
    <summary>
      <span className="club-mic"><Mic2 size={19} aria-hidden="true"/></span>
      <span>Press conference <small>Club TV · {quote ? 'On the record' : 'Take a question'}</small></span>
      {milestone && <span className="story-stamp">{milestone}</span>}
      <ChevronDown className="club-more" aria-hidden="true" />
    </summary>
    <div className="club-studio">
      <div className="studio-guest">
        <p className="story-label">Game {total} · {team.shortName} vs {opponent.shortName}</p>
        {face ? <PlayerPortrait player={face} team={club} cutout kitSide={game.kits?.[side] ?? 'home'} decorative /> :
          <TeamLogo teamName={team.name} teamId={team.id} club={club} size={100} decorative />}
        <div className="guest-line"><strong>{player?.playerName ?? team.name}</strong>
          {player && <span>{player.points} PTS · {player.rebounds} REB · {player.assists} AST</span>}</div>
        {nature && <div><b>{nature.label}</b><p>{nature.clue}</p></div>}
      </div>
      <div className="studio-question">
        <p className="story-label">{series.title} · {series.wins}W {series.losses}L</p>
        <h3>{note?.question ?? (quote ? 'Your postgame statement' : question)}</h3>
        {quote ? <div role="status">
          <blockquote>“{quote}”</blockquote>
          {note?.reaction && <p className="studio-response"><MessageCircle size={18} aria-hidden="true"/>
            {note.reaction.playerName} sent a text · Trust {note.reaction.change > 0 ? '+' : ''}{note.reaction.change}</p>}
        </div> : <>
          <p>{current ? 'Your answer goes on Club TV and can affect this player’s trust.' : 'Choose one answer for Club TV.'}</p>
          <div className="studio-choices">{answers.map(({ line, text }) => <div key={line}>
            <b>{line === 'focus' && !player ? 'Look ahead' : angles[line]}</b>
            <button type="button" onClick={e => {
              e.currentTarget.closest('details')?.querySelector('summary')?.focus({ preventScroll: true });
              onAnswer(line);
            }}>{text}</button></div>)}</div>
        </>}
      </div>
    </div>
  </details>;
}
