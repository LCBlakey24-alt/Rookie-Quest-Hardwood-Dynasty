import { useCurrency } from './useCurrency';
import { roomImage, venueArt, venueImage } from './venueArt';
import { VenueProjectPanel } from './VenueProjectPanel';
import { PartnersPanel } from './PartnersPanel';
import { cameraTerms, changeCameraProject, captureCameras, recordedCameraChoices } from '../game/broadcastEquipment';
import { fixtureDate } from '../game/fixtureCalendar';
import { supportFacilities, supportKeys, venueClasses, type VenueSite } from '../game/arenaDevelopment';
import { useState } from 'react';
import type { LeagueKey } from '../data/competitions';
import { clubArena } from '../data/clubCulture';
import type { Team, Fixture } from '../types/basketball';
import { arenaCapacity, bookArenaNight, concessionRate, events, facilities, facilityKeys, facilityPrice, installFacility, nightlyValue,
  type Arena, type ArenaEvent, type Facility } from '../game/arenaOperations';
import type { Market } from '../game/sponsorDeals';
import '../styles/arena-operations.css';

const art = (name: string) => import.meta.env.BASE_URL + 'art/arena-interior/' + name + '.webp';
const incomeLabels = { cameras: 'broadcast rights', court: 'floor sponsorship', baskets: 'stanchion sponsorship', lighting: 'energy savings' };

export function ArenaOperationsPanel({ team, league, arena, season, fixture, opponent, locked, today, confidence, market, update }: {
  team: Team; league: LeagueKey; arena: Arena & { site: VenueSite }; today: number; confidence: number; season: number; fixture?: Fixture; opponent?: string; locked: boolean;
  market: Market; update: (change: (arena: Arena) => Arena) => void;
}) {
  const [key, setKey] = useState<Facility>('concessions');
  const [tier, setTier] = useState(Math.min(10, arena.levels.concessions + 1));
  const [tab, setTab] = useState<'facilities' | 'sponsors' | 'events' | 'development' | 'tour'>('facilities');
  const { exact: money } = useCurrency(league);
  const venue = venueClasses[arena.site.grade];
  const required = venueClasses.find(v => v.cap >= tier)!;
  const installed = arena.levels[key];
  const cost = facilityPrice(key, installed, tier);
  const cameraProject=arena.cameraProject;
  const currentCameraAngles=recordedCameraChoices(captureCameras(arena.site.grade,arena.levels.cameras),true);
  const exploredCameraAngles=recordedCameraChoices(captureCameras(arena.site.grade,tier),true);
  const quote=cameraProject?cameraTerms(cameraProject.from,cameraProject.to):cameraTerms(installed,tier);
  const cameraDate=(day:number)=>fixtureDate(day,true);
  const booking = arena.booking?.season === season ? arena.booking : undefined;
  const last = arena.last;
  const benefit = key === 'seating' ? arenaCapacity(team, league, tier, arena.site.extraSeats).toLocaleString() + ' seats available for each home game.'
    : key === 'concessions' ? money(concessionRate(tier)) + ' in concession income per attending fan.'
    : money(nightlyValue(key, tier)) + ' in ' + incomeLabels[key] + ' per home game.';
  return <section className="venue-office" aria-labelledby="venue-heading">
    <header style={venueArt(arena.site.grade)} data-venue-grade={arena.site.grade}><div><p>{clubArena(team)} · {league}</p><h2 id="venue-heading">Arena operations</h2><span>{venue.name} · Upgrade cap: level {venue.cap}</span></div>
      <dl><div><dt>Arena fund</dt><dd>{money(arena.balance)}</dd></div><div><dt>Capacity</dt><dd>{arenaCapacity(team,league,arena.levels.seating,arena.site.extraSeats).toLocaleString()}</dd></div></dl></header>
    <div className="venue-tabs">{(['facilities','sponsors','events','development','tour'] as const).map(t => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t === 'sponsors' ? 'Sponsors' : t === 'tour' ? 'Club tour' : t === 'development' ? 'Arena development' : t === 'events' ? 'Event nights' : 'Permanent facilities'}</button>)}</div>
    {tab === 'tour' ? <section className="venue-tour" aria-label="Club tour">
      <figure><img src={venueImage(arena.site.grade)} alt=""/><figcaption>{venue.name} · {team.name}</figcaption></figure>
      {([['office', 'Front office'], ['training', 'Training centre'], ['locker', 'Locker room']] as const).map(([room, title]) =>
        <figure key={room}><img src={roomImage(arena.site.grade, room)} alt=""/><figcaption>{title}{arena.site.support?.[room === 'training' ? 'gym' : room] !== undefined && <small> · Completed facility upgrade</small>}</figcaption></figure>)}
      <p>Room artwork illustrates the current venue grade. Recorded support upgrades: {supportKeys.filter(k => arena.site.support?.[k] !== undefined).map(k => supportFacilities[k].name).join(', ') || 'None recorded'}.</p>
    </section> : tab === 'sponsors' ? <PartnersPanel team={team} market={market} book={arena.partners} balance={arena.balance} locked={locked} money={money} update={update}/>
    : tab === 'facilities' ? <div className="venue-shop">
      <nav aria-label="Arena sections">{facilityKeys.map(k => <button key={k} aria-pressed={k === key} onClick={() => {
        setKey(k); setTier(Math.min(10, arena.levels[k]+1));
      }}>{facilities[k].name}<small>LV {arena.levels[k]}</small></button>)}</nav>
      <article className="venue-item"><img src={art(key + '-' + tier)} alt={facilities[key].tiers[tier-1]} />
        <div><label>Explore installation level<select value={tier} onChange={e => setTier(Number(e.target.value))}>
          {facilities[key].tiers.map((name,i) => <option value={i+1} key={name}>{i+1} · {name}{i+1 === installed ? ' · Installed' : i+1 > venue.cap ? ' · Locked' : ''}</option>)}</select></label>
          <h3>{facilities[key].tiers[tier-1]}</h3><p>{benefit}</p>
          {key==='cameras'?<div aria-label="Broadcast equipment" data-camera-project={cameraProject?.stage??'none'}>
            <p><strong>Installed replay angles:</strong> {currentCameraAngles.map(([,label])=>label).join(', ')}.</p>
            {tier>venue.cap?<p>Requires {required.name.toLowerCase()}. This venue cannot support that rig.</p>:tier>installed&&<p>After installation: {exploredCameraAngles.map(([,label])=>label).join(', ')}.</p>}
            {!cameraProject&&<><p>Board review: 7 days. Installation: {Math.max(0,quote.days)} days after signing. Fictional equipment cost {money(Math.max(0,quote.cost))}.</p>
              <button className="venue-buy" disabled={locked||tier>venue.cap||tier<=installed||quote.cost>arena.balance} onClick={()=>update(a=>changeCameraProject(a,'submit',tier,today,confidence))}>
                {tier>venue.cap?'Requires '+required.name.toLowerCase():tier<=installed?'Already installed':quote.cost>arena.balance?money(quote.cost-arena.balance)+' short':'Request board approval · '+money(quote.cost)}
              </button></>}
            {cameraProject&&<><p role="status">Level {cameraProject.to} · {cameraProject.stage==='review'?'Board decision '+cameraDate(cameraProject.deadline):cameraProject.stage==='approved'?'Approved; awaiting signature':cameraProject.stage==='declined'?'Declined: '+(cameraProject.decision==='confidence'?'board confidence too low':'insufficient arena fund'):'Installing; ready '+cameraDate(cameraProject.deadline)}.</p>
              {cameraProject.stage==='approved'&&<button className="venue-buy" disabled={locked||arena.balance<quote.cost} onClick={()=>update(a=>changeCameraProject(a,'sign',cameraProject.to,today,confidence))}>Sign camera installation · {money(quote.cost)}</button>}
              {cameraProject.stage!=='installing'&&<button disabled={locked} onClick={()=>update(a=>changeCameraProject(a,'withdraw',cameraProject.to,today,confidence))}>{cameraProject.stage==='declined'?'Close camera proposal':'Withdraw camera proposal'}</button>}
              {cameraProject.stage==='installing'&&<p>Paid once. Existing angles stay in use until the installation date; older recordings cannot gain the new angles.</p>}</>}
            <small>Camera packages are fictional game fittings. Replay access follows the home venue at the time of the match, not your club's current level.</small>
          </div>:<button className="venue-buy" disabled={locked || tier > venue.cap || tier <= installed || cost > arena.balance} onClick={() => update(a => installFacility(a,key,tier))}>
            {tier > venue.cap ? 'Requires ' + required.name.toLowerCase() : tier === installed ? 'Installed' : tier < installed ? 'Higher level installed'
              : cost > arena.balance ? money(cost - arena.balance) + ' short' : locked ? 'Upgrades currently paused' : 'Install for ' + money(cost)}</button>}</div>
      </article><p className="venue-note">Installations stay with the club across seasons. Prices include every level above your current installation. Home-game income replenishes the arena fund.</p>
    </div> : tab === 'development' ? <VenueProjectPanel arena={arena} site={arena.site} team={team} league={league} today={today} confidence={confidence} locked={locked} money={money} update={update}/> : <section className="venue-promotions"><p>{fixture ? 'Next regular-season home game · ' + opponent + ' · Round ' + fixture.round : 'No regular-season home games left to book.'}</p>
      <div>{(Object.keys(events) as ArenaEvent[]).map(id => <article key={id}><img src={art('event-'+id)} alt=""/>
        <h3>{events[id].name}</h3><p>{events[id].description}</p><button disabled={locked || !fixture || Boolean(booking) || events[id].cost > arena.balance || arena.site.grade < events[id].minGrade}
          onClick={() => update(a => bookArenaNight(a,fixture,season,team,id))}>{booking?.event === id ? 'Booked for this game'
            : booking ? 'Another event is booked' : !fixture ? 'No home game available'
              : arena.site.grade < events[id].minGrade ? 'Requires ' + venueClasses[events[id].minGrade].name.toLowerCase()
                : events[id].cost > arena.balance ? money(events[id].cost - arena.balance) + ' short'
                  : locked ? 'Bookings currently paused' : 'Book for ' + money(events[id].cost)}</button></article>)}</div>
      <p>One event per home game. The fee comes out now. Sales are revealed at the final buzzer and can fall short of the fee.</p></section>}
    {tab === 'events' && Boolean(arena.eventHistory?.length) && <details className="venue-history"><summary>Event results ({arena.eventHistory!.length})</summary>
      <ol>{arena.eventHistory!.slice().reverse().map(r => <li key={r.season + '/' + r.fixtureId}>
        Season {r.season} · {events[r.event!].name} · {money(r.returns)} sales · {money(r.returns-events[r.event!].cost)} profit
      </li>)}</ol></details>}
    {last && <footer aria-label="Last arena night"><strong>Last arena night</strong> · {last.attendance.toLocaleString()} fans · {money(last.operations)} facility income{last.partners ? ` · ${money(last.partners)} from sponsors` : ''}
      {last.event && <> · {events[last.event].name} · {money(last.returns)} sales · {money(last.returns-events[last.event].cost)} event profit</>}</footer>}
  </section>;
}
