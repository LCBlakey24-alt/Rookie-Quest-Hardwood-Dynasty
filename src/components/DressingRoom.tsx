import { adultAtRecordedSeason,privatePlayerContactAllowed,type YouthReviewTopic } from '../game/youthContactPolicy';
import { YouthReviewActions } from './YouthReviewActions';
import { useRef, useState } from 'react';
import { ArrowRight, HeartHandshake, MessagesSquare, Target, Users } from 'lucide-react';
import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';
import { activePair, canPair, otherMember, playerPersonality, playerTrust, roleTarget, talkCooldown,
  type RoomState, type TalkAction } from '../game/dressingRoom';
import { PlayerPortrait } from './PlayerPortrait';
import { offensiveRoles, resolvedRole, registeredOffensivePreference, preferenceMismatchCost, type OffensiveRole } from '../game/playerSkills';
import { offensiveFitReport, preferenceLabel, roleFitEvidence, persuasionApproaches, type StyleApproach } from '../game/playerRoleFit';
import { TeamLogo } from './TeamLogo';
import './dressing-room.css';

type Props = {
  team: Team; history: CareerHistory; room: RoomState; selectedId?: string; onSelect: (id: string) => void; blocked: boolean; canPlay: boolean;
  onStyleTalk: (id:string,target:OffensiveRole,approach:StyleApproach,serial:number)=>void;
  assignedRoles?: Record<string,OffensiveRole>;
  onTalk: (id: string, action: TalkAction, serial: number, partner?: string) => void;
  onYouthReview?: (id:string,topic:YouthReviewTopic)=>void;
  onContracts: () => void; onTactics: () => void; onTrade?: (id: string) => void; onMarket?: (id: string) => void;
};
const signed = (value: number) => value > 0 ? '+' + value : String(value);
const average = (values: number[]) => Number((values.reduce((n, v) => n + v, 0) / values.length).toFixed(1));
const games = (n: number) => n + (n === 1 ? ' game' : ' games');

export function DressingRoom(props: Props) {
  const { room, selectedId: id, onSelect: select, team } = props;
  const requested = team.roster.filter(p => room.players[p.id]?.request);
  const focused = team.roster.find(p => p.id === id) ?? requested[0]
    ?? team.roster.find(p => room.players[p.id]?.pledge) ?? team.roster[0];
  if (!focused) return null;
  const pending = team.roster.filter(p => room.players[p.id]?.pledge).length;
  const status = (p: Player) => room.players[p.id]?.request ? 'Transfer request'
    : room.players[p.id]?.pledge ? 'Role review' : activePair(room, p.id) ? 'Partnered' : playerPersonality(p).name;
  return <section className="room-page">
    <div className="screen-heading">
      <div><p className="eyebrow">Squad · Season {room.season}</p><h2>Dressing room</h2></div>
      <div className="room-summary"><span><b>{requested.length}</b> Transfer requests</span><span><b>{pending}</b> Role reviews</span>
        <span><b>{room.pairs.filter(p => p.games < 3).length}</b> Active partnerships</span></div>
    </div>
    <div className="room-layout">
      <aside aria-label="Team directory" className="room-directory">
        <h3>Players <span>{team.roster.length}</span></h3>
        {team.roster.map(p => <button type="button" key={p.id} aria-pressed={focused.id === p.id}
          aria-label={(privatePlayerContactAllowed(p)?'Meet ':'Review protected contact: ') + p.name} onClick={() => select(p.id)}>
          <PlayerPortrait team={team} player={p} decorative compact />
          <span>{p.name}<small data-urgent={room.players[p.id]?.request || undefined}>{status(p)}</small></span>
          <b>{p.position}</b>
        </button>)}
      </aside>
      <label className="room-switch">Meet with
        <select value={focused.id} onChange={e => select(e.target.value)}>
          {team.roster.map(p => <option key={p.id} value={p.id}>{p.name} · {status(p)}</option>)}
        </select>
      </label>
      <Meeting {...props} key={focused.id} player={focused} />
    </div>
  </section>;
}

function Meeting({ team, player: p, room, history, onTalk, onStyleTalk, assignedRoles, blocked, canPlay, onContracts, onTactics, onTrade, onMarket,onYouthReview }: Props & {player: Player}) {
  const profile = playerPersonality(p);
  const row = room.players[p.id];
  const minutes = row?.recent ?? [];
  const pledge = row?.pledge;
  const target = pledge?.target ?? roleTarget(p);
  const cooldown = talkCooldown(room, p.id);
  const request = row?.request;
  const trust = playerTrust(history, p.id);
  const pair = activePair(room, p.id);
  const partner = pair && team.roster.find(x => x.id === otherMember(pair, p.id));
  const eligible = team.roster.filter(m => canPair(room, p, m));
  const [partnerId, setPartner] = useState('');
  const mate = eligible.find(x => x.id === partnerId) ?? eligible[0];
  const entries = room.events.filter(e => adultAtRecordedSeason(p,room.season,e.season)&&(e.playerId === p.id || e.partnerId === p.id));
  const direct = entries.find(e => e.playerId === p.id);
  const canMove = request && onTrade && !p.loan && !p.nextSeasonContract && p.contract?.yearsRemaining !== 0;
  const inactive = !canPlay || Boolean(p.injury) || p.contract?.yearsRemaining === 0;
  const say = pledge ? 'We agreed on my role. Let’s see how the next few games go.'
    : request ? 'I’ve asked for a move. It’ll take a real change in my minutes to convince me to stay.'
    : direct?.body ?? profile.voice;
  const historyEntries = entries.filter(e => e.body !== say);
  const act = (kind: TalkAction) => onTalk(p.id, kind, room.serial, kind === 'paired' ? mate?.id : undefined);
  if(!privatePlayerContactAllowed(p))return <article className="room-meeting" aria-label={'Protected contact: '+p.name}>
    <h3>{p.name} · supervised review</h3>
    <YouthReviewActions history={history} playerId={p.id} clubId={team.id} season={room.season} onReview={!blocked&&onYouthReview?topic=>onYouthReview(p.id,topic):undefined}/>
    <div className="room-links"><button type="button" onClick={onTactics}>Open Tactics <ArrowRight size={15}/></button><button type="button" onClick={onContracts}>Review contracts <ArrowRight size={15}/></button></div>
   </article>;
  return <article className="room-meeting" aria-label={'One-to-one with ' + p.name}>
    <div className="room-hero">
      <div className="room-emblem"><TeamLogo club={team} teamId={team.id} teamName={team.name} size={190} decorative /></div>
      <div className="room-photo"><PlayerPortrait player={p} team={team} cutout /></div>
      <div className="room-bio">
        <p className="eyebrow">{p.position} &nbsp; / &nbsp; {p.role} &nbsp; / &nbsp; Age {p.age}</p>
        <h3>{p.name}</h3>
        <strong>{profile.name}</strong>
        <p>{profile.description}</p>
      </div>
    </div>
    <dl className="room-numbers">
      <div><dt>Trust in you</dt><dd>{signed(trust)}</dd></div>
      <div><dt>Morale</dt><dd>{p.morale}<small> / 99</small></dd></div>
      <div><dt>{minutes.length ? 'Last ' + games(minutes.length) : 'Minutes per game'}</dt><dd>{minutes.length ? average(minutes) : '—'}<small>{minutes.length ? ' MPG' : ''}</small></dd></div>
      <div><dt>{p.contract?.promisedMinutes ? 'Contract role' : 'Role target'}</dt><dd>{target}<small> MPG</small></dd></div>
    </dl>
    <section className="room-talk">
      <div className="room-heading"><MessagesSquare size={18}/><h4>{request ? 'Transfer request' : 'One-to-one'}</h4></div>
      <div aria-live="polite">
        <blockquote>“{say}”</blockquote>
        {direct && (direct.morale !== 0 || direct.trust !== 0) && <p className="room-delta">{direct.subject} · {signed(direct.trust)} trust · {signed(direct.morale)} morale</p>}
      </div>
      {blocked ? <p>Finish the current game before making a commitment.</p> : <>
        {pledge ? <div className="room-progress">
          <strong>Role review · {pledge.minutes.length} of 3 games</strong>
          <div className="room-slots">{[0, 1, 2].map(i => <span key={i} data-done={pledge.minutes[i] !== undefined}>
            Game {i + 1} &nbsp; {pledge.minutes[i] === undefined ? '—' : Number(pledge.minutes[i].toFixed(1)) + ' min'}</span>)}</div>
          <p>Target of {target} MPG across three games when fit. {pledge.minutes.length ? 'Current average is ' + average(pledge.minutes) + ' MPG.' : 'Injuries pause the count.'}
            {request && ' Meet it to withdraw the request.'}</p>
        </div> : cooldown ? <p>Next conversation in {games(cooldown)}.</p> : <>
          {request && <p>{request === 'broken' ? 'You missed the agreed minutes.' : 'A long spell without enough court time led to this request.'} Renewals are on hold. Meet a three-game target to rebuild trust.</p>}
          <div className="room-actions">
            {!request && <>
              <button type="button" onClick={() => act('check-in')}><HeartHandshake size={18}/>Offer support</button>
              <button type="button" onClick={() => act('challenge')}><Target size={18}/>Challenge player</button>
            </>}
            <button type="button" disabled={inactive} onClick={() => act('pledge')}><MessagesSquare size={18}/>Promise {target} MPG</button>
          </div>
          <p className="room-hint">{inactive ? p.injury ? 'Wait for medical clearance before promising minutes.'
            : 'Playing-time reviews open when a game is scheduled.' : 'Your promise covers the next three games when the player is fit. A missed target can lead to a transfer request. Set minutes in Tactics.'}</p>
        </>}
        <div className="room-links">
          {onMarket && !p.loan && !p.nextSeasonContract && <button type="button" onClick={() => onMarket(p.id)}>Review offers <ArrowRight size={15}/></button>}
          {canMove && <button type="button" onClick={() => onTrade(p.id)}>Explore trade <ArrowRight size={15}/></button>}
          <button type="button" onClick={onTactics}>Open Tactics <ArrowRight size={15}/></button>
          <button type="button" onClick={onContracts}>Review contracts <ArrowRight size={15}/></button>
        </div>
        {request && !canMove && <p className="room-hint">A trade is unavailable. You can review the contract and release rules or rebuild the player’s trust on court.</p>}
      </>}
    </section>
    <PlayStyleDiscussion player={p} assigned={assignedRoles?.[p.id]} blocked={blocked||Boolean(pledge||request||cooldown)||p.contract?.yearsRemaining===0}
      wait={cooldown} room={room} onTalk={onStyleTalk} />
    <section className="room-pair">
      <div className="room-heading"><Users size={18}/><h4>Teammate partnership</h4></div>
      {partner && pair ? <div className="room-partner"><PlayerPortrait player={partner} team={team} compact decorative />
        <div><strong>{partner.name} · {pair.games} of 3 games</strong><p>{pair.shared} of 2 qualifying games together</p></div></div>
        : mate && !inactive && !blocked ? <div className="room-pick">
          <select aria-label="Choose a teammate" value={mate.id} onChange={e => setPartner(e.target.value)}>
            {eligible.map(m => <option key={m.id} value={m.id}>{m.name} · {m.position}</option>)}
          </select>
          <button type="button" onClick={() => act('paired')}>Pair players</button>
        </div> : <p>No new partnerships available right now.</p>}
      <p className="room-hint">Give both players at least five minutes each in two of their next three games together to improve morale and trust. Only games when both are fit count.</p>
      {room.pairs.filter(x => x.games === 3 && (x.a === p.id || x.b === p.id)).reverse().slice(0, 3).map(x =>
        <p className="room-link-result" key={x.season + otherMember(x, p.id)}>{team.roster.find(m => m.id === otherMember(x, p.id))?.name} · {x.shared >= 2 ? 'Strong link' : 'Still developing'} · Season {x.season}</p>)}
    </section>
    {historyEntries.length > 0 && <section className="room-history"><h4>Recent conversations</h4>
      {historyEntries.slice(0, 5).map(e => <div key={e.id}>
        <small>Season {e.season} · {e.game ? 'After game ' + e.game : 'Preseason'}</small>
        <strong>{e.subject}</strong>
        <p>{e.partnerId === p.id ? 'With ' + (team.roster.find(x => x.id === e.playerId)?.name ?? 'a former teammate') : e.body}</p>
      </div>)}</section>}
  </article>;
}


function PlayStyleDiscussion({player,assigned,blocked,wait,room,onTalk}:{
  player:Player; assigned?:OffensiveRole; blocked:boolean;wait:number;room:RoomState;onTalk:Props['onStyleTalk']
}){
  const report=offensiveFitReport(player),actual=resolvedRole(player,assigned,true);
  const [tab,setTab]=useState<'fit'|'discussion'>('fit');
  const dialog=useRef<HTMLDialogElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const alternatives=report.ratings.filter(row=>row.role!==report.preferred);
  const [wanted,setWanted]=useState<OffensiveRole>(alternatives[0].role);
  const target=alternatives.find(row=>row.role===wanted)??alternatives[0];
  const difference=target.fit-report.ratings.find(row=>row.role===report.preferred)!.fit;
  const last=room.events.find(event=>event.kind==='style-review'&&event.playerId===player.id);
  const friction=preferenceMismatchCost(player,assigned);
  return <section className="room-play-style" aria-label="Offensive play style">
    <button ref={trigger} type="button" aria-label="Discuss offensive play style" onClick={()=>{setTab('fit');dialog.current?.showModal()}}>
      Preferred style · {preferenceLabel(report.preferred)} · Role fit
    </button>
    <dialog ref={dialog} onClose={()=>trigger.current?.focus({preventScroll:true})} className="room-style-dialog" aria-labelledby="room-style-heading">
      <header><h3 id="room-style-heading">Offensive play style · {player.name}</h3></header>
      <nav className="room-style-tabs" aria-label="Play style sections">
        <button type="button" aria-pressed={tab==='fit'} onClick={()=>setTab('fit')}>Role fit</button>
        <button type="button" aria-pressed={tab==='discussion'} onClick={()=>setTab('discussion')}>Discussion</button>
      </nav>
      <div className="room-style-content">
      {tab==='fit'?<>
      <div className="room-style-summary">
        <p><strong>Player prefers:</strong> {preferenceLabel(report.preferred)} · <strong>Current assignment:</strong> {preferenceLabel(actual)}</p>
        <p><strong>Strongest estimated fit:</strong> {preferenceLabel(report.best.role)} ({Math.round(report.best.fit)}/99).
          {report.mismatch?' Actual ratings suggest a different role from the player’s preference.':' Several approaches may still work.'}</p>
        {friction>0&&<p className="room-style-warning">Your assigned role conflicts with this player's specialist preference. Unfamiliar execution has a small shot/ball-handling cost in future fixtures.</p>}
        {!registeredOffensivePreference(player)&&<p>This player follows the existing profile unless they agree to a different preference.</p>}
      </div>
      <div className="room-style-ratings" aria-label="Estimated role fit">
        {report.ratings.map(({role,fit})=><div key={role}><span>{preferenceLabel(role)}</span><b>{Math.round(fit)}/99</b></div>)}
      </div>
      <p className="room-hint">Role fit is a coaching estimate, not a guarantee. Automatic respects the agreed preference in future managed fixtures; manual assignments remain your choice.</p>
      </>:<>
      {last&&<p role="status"><strong>{last.subject}</strong> · {signed(last.trust)} trust · {signed(last.morale)} morale. {last.body}</p>}
      <p>Discuss fit without rewriting ability or formation. The player may refuse; even a logical change can carry relationship costs.</p>
      <label>Propose a style<select aria-label="Proposed offensive style" value={target.role} disabled={blocked} onChange={e=>setWanted(e.target.value as OffensiveRole)}>
        {offensiveRoles.filter(role=>role!==report.preferred).map(role=><option key={role} value={role}>{preferenceLabel(role)}</option>)}
      </select></label>
      <p>Estimated fit {difference>=0?'+':''}{Math.round(difference)} points versus current preference; key strengths: {roleFitEvidence(player,target.role).map(row=>`${row.label} ${row.rating}`).join(' · ')}.</p>
      {blocked?<p>{wait? `Next conversation in ${games(wait)}.`:'Resolve existing commitments or finish the current match before discussing style.'}</p>:<div className="room-style-actions">
        {(Object.keys(persuasionApproaches) as StyleApproach[]).map(approach=><div key={approach}>
          <button type="button" onClick={()=>onTalk(player.id,target.role,approach,room.serial)}>{persuasionApproaches[approach].label}</button>
          <p>{persuasionApproaches[approach].description}</p>
        </div>)}
      </div>}
      </>}
      </div>
      <footer><button type="button" onClick={()=>dialog.current?.close()}>Close style discussion</button></footer>
    </dialog>
  </section>;
}
