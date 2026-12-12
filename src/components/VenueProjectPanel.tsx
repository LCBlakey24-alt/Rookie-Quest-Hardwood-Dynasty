import { useState } from 'react';
import type { Arena } from '../game/arenaOperations';
import { arenaBoard, arenaTerms, changeVenueProject, confidenceReason, fundsReason, planningBoard, venueClasses, type Delivery, type VenueSite } from '../game/arenaDevelopment';
import { fixtureDate } from '../game/fixtureCalendar';
import type { LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';

export function VenueProjectPanel({ arena, site, team, league, today, confidence, locked, money, update }: {
  arena: Arena; site: VenueSite; team: Team; league: LeagueKey; today: number; confidence: number; locked: boolean;
  money: (n: number) => string; update: (change: (a: Arena) => Arena) => void;
}) {
  const [delivery, choose] = useState<Delivery>('phased');
  const [accessPlan, setAccessPlan] = useState(true);
  const current = venueClasses[site.grade];
  const next = venueClasses[site.grade + 1];
  const project = site.project;
  const terms = next && arenaTerms(site.grade+1,project?.stage === 'discussion' ? delivery : project?.delivery ?? delivery);
  const act = (action: Parameters<typeof changeVenueProject>[1]) => update(a => changeVenueProject(a, action, today, confidence, delivery, accessPlan));
  const date = (day: number) => fixtureDate(day,true);
  return <section className="venue-project" aria-label="Arena development">
    <p>{date(today)} · {arenaBoard(team,league)}</p>
    {site.opened && <p>{current.name} opened on {date(site.opened)}.</p>}
    {next ? <><img className="venue-project-photo" src={import.meta.env.BASE_URL+'art/arena-interior/seating-'+next.cap+'.webp'} alt={next.name + ' seating concept'}/><h3>{current.name} → {next.name}</h3>
      <p>Equipment limit {current.cap} → {next.cap} · {next.seats.toLocaleString()} additional permanent seats</p>
      {!project && <button disabled={locked} onClick={() => act('discuss')}>Meet the venue director</button>}
      {project?.stage === 'discussion' && <><h4>Planning meeting</h4>
        <p>The venue director and building contractor can keep the current court open. A phased build costs less and takes eight extra weeks.</p>
        <label>Construction proposal <select value={delivery} onChange={e=>choose(e.target.value as Delivery)}>
          <option value="phased">Phased construction</option><option value="standard">Single contract</option></select></label>
        {delivery === 'standard' && <label><input type="checkbox" checked={accessPlan} onChange={e=>setAccessPlan(e.target.checked)}/>Include a separate matchday entrance in the site plan</label>}
        <p>{planningBoard(team)} requires safe public access during works. {delivery === 'phased' ? 'Phasing keeps one entrance open throughout.' : 'The contractor can include a separate entrance in the quoted price.'}</p>
        <p>Quoted price {money(terms.cost)} · Build time {terms.days} days · Board confidence required {terms.confidence}% (current {confidence}%)</p>
        <button disabled={locked} onClick={() => act('submit')}>Submit for board approval</button></>}
      {project?.stage === 'review' && <p role="status">Proposal under review. Club board decision due {date(project.deadline-7)}. Local planning decision due {date(project.deadline)}.</p>}
      {project?.stage === 'planning' && <p role="status">Club board approved. {planningBoard(team)} is reviewing the site plan until {date(project.deadline)}.</p>}
      {project?.stage === 'declined' && <p role="status">Proposal declined. {project.decision === 'access' ? planningBoard(team) + ' requires a separate matchday entrance for a single-contract build.' : project.decision === 'funds' ? fundsReason : confidenceReason} Close the proposal to negotiate again.</p>}
      {project?.stage === 'approved' && <><h4>Approved construction contract</h4><p>Cleared by the club board and {planningBoard(team)}.</p>
        <p>{money(terms.cost)} payable on signing · {terms.days} days to build · Opening if signed today {date(today+terms.days)}</p>
        <button disabled={locked || arena.balance < terms.cost} onClick={() => act('sign')}>Sign construction contract</button>
        {arena.balance < terms.cost && <p>{money(terms.cost-arena.balance)} more needed to sign.</p>}</>}
      {project?.stage === 'building' && <><h4>Under construction</h4>
        <progress aria-label="Construction progress" max={terms.days} value={Math.max(0,terms.days - (project.deadline-today))}/>
        <p>{money(terms.cost)} paid · {project.deadline-today} days remaining · Opens {date(project.deadline)}. Current equipment limits apply until opening.</p></>}
      {project && project.stage !== 'building' && <button disabled={locked} onClick={() => act('withdraw')}>{project.stage === 'declined' ? 'Close proposal' : 'Withdraw proposal'}</button>}
    </> : <><h3>{current.name}</h3><p>The arena supports level 10 in every section.</p></>}
  </section>;
}
