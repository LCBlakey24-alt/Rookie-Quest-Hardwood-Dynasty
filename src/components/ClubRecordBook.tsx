import { useState } from 'react';
import { BookOpen, ChevronDown } from 'lucide-react';
import type { Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import type { ClubBook } from '../game/clubStory';
import { pressNotes } from '../game/postgamePress';
import { TeamLogo } from './TeamLogo';
import '../styles/club-story.css';

const tabs = ['Rivalries', 'Milestones', 'Press archive'] as const;
type Tab = typeof tabs[number];
function MeetingLine({ game }: { game: ClubBook['meetings'][number] }) {
  return <span className="story-match"><small>S{game.season} · {game.stage} · {game.venue}</small>
    <b data-win={game.won}>{game.won ? 'W' : 'L'} {game.scored}–{game.conceded}</b></span>;
}

export function ClubRecordBook({ team, teams, book, history }: {
  team: Team; teams: Team[]; book: ClubBook; history: CareerHistory;
}) {
  const [tab, setTab] = useState<Tab>('Rivalries');
  const [selected, setSelected] = useState('');
  const [page, setPage] = useState(0);
  const rival = book.series.find(s => s.id === selected) ?? book.series[0];
  const opponent = teams.find(t => t.id === rival?.id);
  const notes = pressNotes(history).filter(note => note.clubId === team.id);
  if (!book.meetings.length) return null;
  const latest = book.meetings.at(-1)!;
  const biggest = book.biggest;
  return <details className="panel club-record-book">
    <summary><BookOpen size={22} aria-hidden="true"/><span>Club record book
      <small>{team.name} · {book.wins}W {book.meetings.length - book.wins}L · Under your management</small></span>
      <ChevronDown className="club-more" aria-hidden="true"/></summary>
    <div className="story-tabs" role="group" aria-label="Club record book sections">
      {tabs.map(label => <button key={label} onClick={() => setTab(label)} aria-pressed={tab === label}>{label}</button>)}
    </div>
    {tab === 'Rivalries' && <div className="story-series">
      <div>
        <label>Opponent<select value={rival.id} onChange={e => { setSelected(e.target.value); setPage(0); }}>
          {book.series.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select></label>
        <div className="story-identity">
          {opponent && <TeamLogo club={opponent} teamId={opponent.id} teamName={opponent.name} decorative size={78}/>}
          <div><p className="story-label">{rival.title}</p>
            <h3>{rival.name}</h3>
            <strong>{rival.wins} {rival.wins === 1 ? 'win' : 'wins'} · {rival.losses} {rival.losses === 1 ? 'loss' : 'losses'}</strong></div>
        </div>
        <p>{rival.games.length} {rival.games.length === 1 ? 'meeting' : 'meetings'} · {rival.close} decided by three points or fewer · {rival.knockouts} postseason {rival.knockouts === 1 ? 'game' : 'games'}</p>
      </div>
      <div>
        <p className="story-label">Meeting history · {team.shortName} score first</p>
        <ol>{rival.games.slice().reverse().slice(page * 5, page * 5 + 5).map((game, i) =>
          <li key={i}><MeetingLine game={game}/></li>)}</ol>
        {rival.games.length > 5 && <div className="story-paging">
          <button disabled={!page} onClick={() => setPage(page - 1)}>Newer</button>
          <button disabled={page * 5 + 5 >= rival.games.length} onClick={() => setPage(page + 1)}>Older</button>
        </div>}
      </div>
    </div>}
    {tab === 'Milestones' && <div className="story-series">
      <div>
        <p className="story-label">Longest winning streak</p>
        <h3>{book.best} {book.best === 1 ? 'game' : 'games'}</h3>
        <p>Current run · {book.streak} {book.streak === 1 ? 'win' : 'wins'}</p>
        {biggest && <><p className="story-label">Largest win</p>
          <h3>+{biggest.scored - biggest.conceded} vs {biggest.name}</h3>
          <MeetingLine game={biggest}/></>}
      </div>
      <div><p className="story-label">Club milestones</p>
        {book.landmarks.length ? <ol>{book.landmarks.slice().reverse().map(({ label, meeting }) =>
          <li key={label}><strong>{label} · {meeting.name}</strong><MeetingLine game={meeting}/></li>)}</ol>
          : <p>No wins yet. Last game against {latest.name} ended {latest.scored}–{latest.conceded}.</p>}
      </div>
    </div>}
    {tab === 'Press archive' && <div className="story-quotes">
      {notes.length ? notes.map(n => <details key={n.id}>
        <summary>Season {n.season} · Game {n.game} · {n.opponent} · {n.score}</summary>
        <h3>{n.question}</h3><blockquote>“{n.quote}”</blockquote>
        {n.reaction && <p>{n.reaction.playerName} · Trust {n.reaction.change > 0 ? '+' : ''}{n.reaction.change}</p>}
      </details>) : <p>Take a question in Results to save your latest 24 interviews here.</p>}
    </div>}
  </details>;
}
