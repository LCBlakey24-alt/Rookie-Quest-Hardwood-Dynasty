import { useRef, useState } from 'react';
import { Newspaper, ShieldCheck } from 'lucide-react';
import { mediaDate, type MediaCase, type MediaReply } from '../game/gmMedia';
import type { CalendarMode } from '../game/managerRoutine';
import type { WorldNews } from '../game/worldNews';

export function GMNews({ item, available, mode, onVerify, onReply }: {
  item?: MediaCase; available: boolean; mode?: CalendarMode; onVerify: () => void; onReply: (reply: MediaReply) => void;
}) {
  const [tab, setTab] = useState<'Social post' | 'News article'>('Social post');
  const update = useRef<HTMLParagraphElement>(null);
  if (!item) return <><h3>News</h3><p className="gm-phone-muted">No club stories yet.</p></>;
  const decision = item.decision;

  return <>
    <h3>Club news</h3>
    <p className="gm-phone-muted">{mediaDate(item, mode)}</p>
    <div className="gm-text-filters" role="group" aria-label="Media source">
      {(['Social post', 'News article'] as const).map((source) =>
        <button key={source} type="button" aria-pressed={tab === source} onClick={() => setTab(source)}>{source}</button>)}
    </div>
    {tab === 'Social post' ? <article className="gm-media-card" aria-label="Social post from Baseline Watch">
      <header><strong>Baseline Watch</strong><small> @baselinewatch · Fan account</small></header>
      <p>“Told this was taken on camp day. Missed camp to train somewhere else?”</p>
      <figure>
        <img src={`${import.meta.env.BASE_URL}club-news/late-gym.svg`} width={700} height={290} alt="Cropped illustration of a sports bag outside a gym. No person or date is visible." />
        <figcaption>Reposted image · Original date not shown</figcaption>
      </figure>
      <p className="gm-phone-muted">This post names {item.playerName}. The claim is unverified.</p>
    </article> : <article className="gm-media-card" aria-label="Article from The Courtside Ledger">
      <header><Newspaper size={16} aria-hidden="true" /><strong>The Courtside Ledger</strong></header>
      {decision?.reply === 'correction' ? <>
        <h4>Updated: gym photo predates camp</h4>
        <p>The club supplied the original date. The image does not show where {item.playerName} was on camp day. The missed session is a separate matter.</p>
      </> : <>
        <h4>Missed camp prompts questions after photo circulates</h4>
        <p>A fan post claims {item.playerName} trained elsewhere. The Ledger has not independently established when the photo was taken.</p>
        <p className="gm-phone-muted">No public response from the club.</p>
      </>}
    </article>}
    <div className="gm-media-actions">
      {item.verified && <p className="gm-media-verified" ref={!decision ? update : undefined} tabIndex={-1}>
        <ShieldCheck size={16} aria-hidden="true" /> <span><strong>{item.staffName} checked the original:</strong> the image was taken at the club’s open gym the week before camp. The player did miss camp, but the photo doesn’t show where they were that day.</span>
      </p>}
      {decision ? <p className="gm-media-verified" ref={update} tabIndex={-1} role="status">
        {decision.reply === 'private' ? 'Handled privately. The player appreciated being asked before the club commented.'
          : decision.reply === 'correction' ? 'The Ledger printed the correction. The player was unhappy about being named in the club statement.'
            : 'No public comment or private conversation. No change to trust.'}
        {decision.trust !== 0 ? ` Trust ${decision.trust > 0 ? '+' : ''}${decision.trust}.` : ''}
      </p> : <>
        {!item.verified && <button type="button" className="gm-media-verify" onClick={() => {
          onVerify(); requestAnimationFrame(() => update.current?.focus());
        }}>Ask {item.staffName} to check the original</button>}
        <div className="gm-chat-choices" role="group" aria-label="Decide how to respond">
          {available && <>
            <button type="button" onClick={() => respond('private')}>Speak to {item.playerName} privately</button>
            <button type="button" disabled={!item.verified} onClick={() => respond('correction')}>Ask the club to publish a correction</button>
          </>}
          <button type="button" onClick={() => respond('none')}>Leave it alone</button>
        </div>
      </>}
    </div>
  </>;

  function respond(reply: MediaReply) {
    onReply(reply);
    if (reply === 'correction') setTab('News article');
    requestAnimationFrame(() => update.current?.focus({ preventScroll: false }));
  }
}

export function GMWorldNews({ news, onOpenRecruitment, onOpenCollege, disputes, onResolveRivalry }: {
  news: WorldNews;
  onOpenRecruitment?: (name: string) => void;
  onOpenCollege?: () => void;
  disputes?: import('../game/worldSocial').PlayerRivalry[];
  onResolveRivalry?: (a:string,b:string,method:'manager'|'staff') => void;
}) {
  const { scoreboard, movements, marketLeads, collegeLeads, council, transfers, stories } = news;
  return <section aria-label="World news">
    <h3>World news</h3>
    {!stories?.length && !transfers?.length && !scoreboard.length && !movements.length && !marketLeads.length && !collegeLeads.length && !council &&
      <p>No international reports or recorded scouting leads yet.</p>}
    {disputes?.length ? <article className="gm-media-card" aria-label="Club relationship concerns"><h4>Club relationship concerns</h4>
      {disputes.map(r=><div key={r.a+':'+r.b}><strong>{r.aName} · {r.bName}</strong><p>Tension {r.intensity}/5 · May affect team morale and transfer interest.</p>
        {onResolveRivalry&&r.intensity>1&&<div className="gm-text-filters"><button type="button" onClick={()=>onResolveRivalry(r.a,r.b,'manager')}>Handle personally</button><button type="button" onClick={()=>onResolveRivalry(r.a,r.b,'staff')}>Delegate to coach</button></div>}</div>)}</article>:null}
    {stories?.length ? <div className="gm-world-stories" aria-label="World stories and social posts">{stories.map(s=><article className="gm-media-card" key={s.id}>
      <small>Season {s.season} · {s.kind==='rumour'?'Insider report · Unconfirmed':s.kind==='official'?'Official club social post':s.kind==='opinion'?'Analyst opinion':s.kind==='social'?'Player social post':s.kind==='inquiry'?'Unresolved league inquiry':s.kind==='performance'?'Recorded performance':'Club and league news'}</small>
      <h4>{s.title}</h4><strong>{s.author}</strong><p>{s.body}</p>{s.reply&&<blockquote><strong>{s.reply.author} replied</strong><p>{s.reply.body}</p></blockquote>}</article>)}</div>:null}
    {council && <article className="gm-media-card" aria-label="Confirmed league decision">
      <h4>NABL lottery trial {council.passed ? 'approved' : 'rejected'}</h4>
      <p>Season {council.season} vote: {council.yes} for, {council.no} against. Season {council.effectiveSeason} will use {council.passed ? 'equal lottery weights' : 'standard weighted entries'}.</p>
    </article>}
    {transfers && transfers.length > 0 && <article className="gm-media-card" aria-label="Confirmed transfers">
      <h4>Confirmed transfers</h4>
      <ul>{transfers.map(row => <li key={row.id}>
        <small>Season {row.season} · {row.loan ? 'Season loan' : 'Permanent signing'}</small><br/>
        <strong>{row.player}</strong> · {row.from} → {row.to}
      </li>)}</ul>
    </article>}
    {scoreboard.length > 0 && <article className="gm-media-card" aria-label="Selected results from other leagues">
      <h4>Selected results from other leagues</h4>
      <p>Only selected simulated games are shown. These scores do not change saved league tables or career records.</p>
      <ul>{scoreboard.map(row => <li key={row.league + row.id}>
        <small>{row.competition} · {row.region} · Season {row.season}, Round {row.round}</small><br />
        {row.home} <strong>{row.homeScore}–{row.awayScore}</strong> {row.away}
      </li>)}</ul>
    </article>}
    {movements.length > 0 && <article className="gm-media-card" aria-label="Confirmed league movement">
      <h4>Confirmed league movement</h4>
      <ul>{movements.map(row => <li key={row.id}>
        <strong>{row.club}</strong> · {row.direction} to {row.destination} for Season {row.season}
      </li>)}</ul>
    </article>}
    {marketLeads.length > 0 && <article className="gm-media-card" aria-label="International scouting leads">
      <h4>International scouting leads</h4>
      <p>These players are listed in your current market. Offers still need to meet your club and league rules.</p>
      <ul>{marketLeads.map(row => <li key={row.id}><strong>{row.name}</strong> ·{' '}
        {row.departure === 'Expired' ? 'Contract expired at' : 'Released by'} {row.formerClub} ({row.location}){row.season ? ` · Season ${row.season}` : ''}.
        {onOpenRecruitment && <button type="button" className="gm-media-verify"
          onClick={() => onOpenRecruitment(row.name)} aria-label={`Find ${row.name} in Free Agents`}>Find in Free Agents</button>}
      </li>)}</ul>
    </article>}
    {collegeLeads.length > 0 && <article className="gm-media-card" aria-label="College scouting notes">
      <h4>College scouting notes</h4>
      <p>Standouts from the latest recorded college game. These are scouting leads, not free agents or draft clearance.</p>
      <ul>{collegeLeads.map(row => <li key={row.id}><strong>{row.name}</strong> · {row.school} · Season {row.season} ·{' '}
        {row.points} pts · {row.rebounds} reb · {row.assists} ast</li>)}</ul>
      {onOpenCollege && <button type="button" className="gm-media-verify" onClick={onOpenCollege}>Open College Basketball</button>}
    </article>}
  </section>;
}
