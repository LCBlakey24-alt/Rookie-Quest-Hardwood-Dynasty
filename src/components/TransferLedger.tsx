import { useState } from 'react';
import { ArrowRight, Dumbbell, Timer } from 'lucide-react';
import { competitions, leagueKeys } from '../data/competitions';
import { transferFinances, type TransferMove } from '../game/transferBook';
import { loanTraining } from '../game/loanDevelopment';
import { dealLeague, member, type TransferDesk } from '../game/transferRegistry';
import { publicBoxScoreStints, type PublicRecruitmentGames } from '../game/publicRecruitment';
import type { ArchivedPlayerStint } from '../types/careerSave';
import { PlayerPortrait } from './PlayerPortrait';
import { TeamLogo } from './TeamLogo';
import { useCurrency } from './useCurrency';

const sections = ['All deals', 'My club', 'Loans only', 'Other clubs'] as const;

function LoanProgress({ desk, move, stint }: {
  desk: TransferDesk; move: TransferMove; stint?: ArchivedPlayerStint;
}) {
  const current = move.season === desk.season;
  const parent = move.from === desk.clubId;
  const original = current && parent && desk.context.team.loanedOut?.find(p => p.id === move.playerId);
  const training = original && !stint ? loanTraining(original, move, desk.context.clock.clubGamesPlayed) : undefined;
  const record = current ? stint : move.loanReport;
  const sessions = training?.sessions ?? move.loanReport?.sessions;
  const gain = parent ? training?.development ?? move.loanReport?.development : undefined;
  const average = record?.games ? record.minutes / record.games : 0;
  return <>
    <p className="market-parent">{current ? 'Returns at season end to ' : 'Returned to '}{move.fromName}</p>
    {sessions !== undefined ? <div className="loan-performance">
      <span><Dumbbell size={15}/> Host training · {sessions}{training && ' / ' + training.total} sessions</span>
      {training && <progress aria-label={'Training at ' + move.toName} max={training.total} value={sessions} />}
    </div> : record?.games ? <div className="loan-performance">
      <span><Timer size={16}/>{record.games} {record.games === 1 ? 'game' : 'games'} · {average.toFixed(1)} min · {(record.points / record.games).toFixed(1)} pts per game</span>
      {current && <span className={average < move.minutes ? 'under' : 'ahead'}>
        {average < move.minutes ? 'Below' : 'Meeting'} {move.minutes} min target
      </span>}
    </div> : current && <p>No recorded appearances at {move.toName}.</p>}
    {gain !== undefined && <p>+{gain} development points {current ? 'earned for return' : 'on return'}</p>}
  </>;
}

export function DealLog({ desk, publicGames }: { desk: TransferDesk; publicGames: PublicRecruitmentGames }) {
  const { exact } = useCurrency();
  const [filter, choose] = useState<typeof sections[number]>('All deals');
  const [league, setLeague] = useState('');
  const [season, setSeason] = useState('');
  const involved = (m: TransferMove) => m.from === desk.clubId || m.to === desk.clubId;
  const active = (m: TransferMove) => m.kind === 'loan' && m.season === desk.season && involved(m);
  // Active loans stay at the top while the rest of the window plays out.
  const moves = [...desk.moves].reverse().sort((a,b) => Number(active(b)) - Number(active(a)));
  const loans = moves.filter(active);
  const { received, paid } = transferFinances(desk, desk.context.team);
  const stints = loans.length ? publicBoxScoreStints([...publicGames.league, ...publicGames.playoffs],
    new Set(loans.map(m => m.playerId))) : [];
  const seasons = Array.from(new Set(moves.map(m => m.season))).sort((a, b) => b - a);
  const filtered = moves.map(m => ({ m, from: dealLeague(desk, m, 'from'), to: dealLeague(desk, m, 'to') }))
    .filter(({ m, from, to }) => (!league || from === league || to === league) && (!season || String(m.season) === season)
      && (filter === 'My club' ? involved(m) : filter === 'Other clubs' ? !involved(m)
        : filter === 'Loans only' ? m.kind === 'loan' && involved(m) : true));
  const narrowed = !!league || !!season || filter !== 'All deals';
  function clear() { setSeason(''); setLeague(''); choose('All deals'); }
  return <section className="market-log" aria-label="Transfer history">
    <div className="market-ledger">
      <div><small>Fees received · S{desk.season}</small><b>{exact(received)}</b></div>
      <div><small>Fees paid · S{desk.season}</small><b>{exact(paid)}</b></div>
      <div><small>Active loans</small><b>{loans.length}</b></div>
    </div>
    <div className="market-log-heading">
      <p>The receiving club pays the full wage. Loans end before the new season begins.</p>
      {moves.length > 0 && <div role="group" aria-label="Filter deals">
        {sections.map(name => <button type="button" key={name} aria-pressed={filter === name}
          onClick={() => name === 'All deals' ? clear() : choose(name)}>{name}</button>)}
      </div>}
      {moves.length > 0 && <div className="market-archive">
        <label>League
          <select aria-label="Deal league" value={league} onChange={event => setLeague(event.target.value)}>
            <option value="">All leagues</option>
            {leagueKeys.map(key => <option key={key} value={key}>{key} · {competitions[key].region}</option>)}
          </select>
        </label>
        {seasons.length > 1 && <label>Season
          <select aria-label="Deal season" value={season} onChange={event => setSeason(event.target.value)}>
            <option value="">All seasons</option>
            {seasons.map(year => <option key={year} value={year}>Season {year}</option>)}
          </select>
        </label>}
        <small role="status">{filtered.length} of {moves.length} {moves.length === 1 ? 'deal' : 'deals'}</small>
        {narrowed && <button type="button" onClick={clear}>Clear filters</button>}
      </div>}
    </div>
    {filtered.length ? filtered.map(({ m, from, to }) => {
      const other = member(desk, m.from === desk.clubId ? m.to : m.from);
      const borrower = active(m) && member(desk, m.to)?.club;
      const player = borrower && borrower.roster.find(p => p.id === m.playerId);
      const stint = stints.find(s => s.playerId === m.playerId && s.teamId === m.to);
      const type = m.from === desk.clubId ? 'Outgoing' : m.to === desk.clubId ? 'Incoming' : 'Rival signing';
      return <article key={m.season + '-' + m.playerId} className={active(m) ? 'market-active-loan' : ''}>
        {player && borrower ? <PlayerPortrait player={player} team={borrower} compact decorative/> :
          <TeamLogo club={other?.club} teamId={other?.club.id} teamName={other?.club.name ?? m.fromName} size={46} decorative/>}
        <div><small>Season {m.season} · {m.game === 0 ? 'Opening week' : 'After game ' + m.game} · {type} · {m.kind === 'loan' ? 'Loan' : 'Transfer'}</small>
          <h4>{m.playerName}</h4>
          <p className="deal-direction"><span>{m.fromName}{from && <small> · {from}</small>}</span>
            <ArrowRight aria-label="to" size={16}/> <span>{m.toName}{to && <small> · {to}</small>}</span></p>
          {m.kind === 'loan' && involved(m) && <LoanProgress move={m} desk={desk} stint={stint}/>}
        </div>
        <div className="market-amount"><b>{exact(m.fee)}</b>
          {involved(m) && <small>{exact(m.annualWage)} / year · {m.minutes} min/game</small>}
        </div>
      </article>;
    }) : <p>{moves.length ? 'No deals match this filter.' : 'No completed transfers yet. Confirmed deals appear here for three seasons.'}</p>}
  </section>;
}
