import { ownerPriorityFor } from '../game/ownerPriority';
import { venueImage } from './venueArt';
import { useState } from 'react';
import type { Arena } from '../game/arenaOperations';
import { arenaBoard, arenaTerms, proposalTerms, projectTerms, supportFacilities, supportKeys, type SupportFacility, changeVenueProject, confidenceReason, fundsReason, planningBoard, venueClasses, type Delivery, type VenueSite } from '../game/arenaDevelopment';
import { fixtureDate } from '../game/fixtureCalendar';
import type { LeagueKey } from '../data/competitions';
import type { Team } from '../types/basketball';

export function VenueProjectPanel({ arena, site, team, league, today, confidence, locked, money, update }: {
  arena: Arena; site: VenueSite; team: Team; league: LeagueKey; today: number; confidence: number; locked: boolean;
  money: (n: number) => string; update: (change: (a: Arena) => Arena) => void;
}) {
  const [delivery, choose] = useState<Delivery>('phased');
  const [accessPlan, setAccessPlan] = useState(true);
  const [extras,setExtras] = useState<SupportFacility[]>([]);
  const priority = ownerPriorityFor(team.id);
  const current = venueClasses[site.grade];
  const project = site.project;
  const retrofit = project?.retrofit === true;
  const target = retrofit ? site.grade : site.grade+1;
  const next = venueClasses[target];
  const availableRetrofits = supportKeys.some(k => supportFacilities[k].grade <= site.grade && site.support?.[k] === undefined);
  const eligible = supportKeys.filter(k => supportFacilities[k].grade <= target && site.support?.[k] === undefined);
  const selected = extras.filter(k => eligible.includes(k));
  const terms = next && (project && project.stage !== 'discussion' ? projectTerms(project) : proposalTerms(target,delivery,selected,priority,retrofit));
  const act = (action: Parameters<typeof changeVenueProject>[1]) => update(a => changeVenueProject(a, action, today, confidence, delivery, accessPlan, { facilities:selected, priority }));
  const date = (day: number) => fixtureDate(day,true);
  return <section className="venue-project" aria-label="Arena development">
    <p>{date(today)} · {arenaBoard(team,league)}</p>
    {site.opened && <p>{current.name} opened on {date(site.opened)}.</p>}
    {next ? <><img className="venue-project-photo" src={venueImage(target)} alt={next.name + ' concept'}/><h3>{retrofit ? 'Support facility renovation · ' + current.name : current.name + ' → ' + next.name}</h3>
      {retrofit ? <p>Fit-out at the existing arena. Seating capacity and venue grade stay unchanged.</p> : <p>Upgrade cap: level {current.cap} → {next.cap} · {next.seats.toLocaleString()} additional permanent seats</p>}
      {!project && <button disabled={locked} onClick={() => act('discuss')}>Meet the venue director</button>}
      {project?.stage === 'discussion' && <><h4>Planning meeting</h4>
        <p>The venue director and building contractor can keep the current court open. {retrofit ? 'Room-by-room phasing adds 14 days to fit-out; quoted room costs stay the same.' : 'A phased build costs less and takes eight extra weeks.'}</p>
        <label>Construction proposal <select value={delivery} onChange={e=>choose(e.target.value as Delivery)}>
          <option value="phased">Phased build</option><option value="standard">Single-phase build</option></select></label>
        {delivery === 'standard' && <label><input type="checkbox" checked={accessPlan} onChange={e=>setAccessPlan(e.target.checked)}/>Include a separate matchday entrance in the site plan</label>}
        <p>{planningBoard(team)} requires safe public access during works. {delivery === 'phased' ? 'Phasing keeps one entrance open throughout.' : 'The contractor can include a separate entrance in the quoted price.'}</p>
        <fieldset><legend>Optional training and club facilities</legend>
          {supportKeys.filter(k => site.support?.[k] === undefined).map(k => <label key={k}>
            <input type="checkbox" checked={selected.includes(k)} disabled={!eligible.includes(k)} onChange={event => setExtras(old => event.target.checked ? [...old,k] : old.filter(v => v !== k))}/>
            {supportFacilities[k].name} · {eligible.includes(k) ? money(supportFacilities[k].cost) + ' · +' + supportFacilities[k].days + ' days' : 'Requires ' + venueClasses[supportFacilities[k].grade].name}
          </label>)}
        </fieldset>
        <p>{!retrofit && <>Base arena fit-out contribution: {money(arenaTerms(target,delivery).cost)}. </>} Owner priority: {priority}. Additional facilities are completed when construction opens; no separate performance bonus yet. Prices are illustrative club fit-out contributions, not verified construction quotes.</p>
        <p>Quoted price {money(terms.cost)} · Build time {terms.days} days · Board confidence required {terms.confidence}% (current {confidence}%)</p>
        <button disabled={locked || (retrofit && !selected.length)} onClick={() => act('submit')}>Submit for board approval</button></>}
      {project?.quote && project.stage !== 'discussion' && <div><h4>Submitted facility contract</h4>
        <p>Owner priority: {project.quote.priority} · {money(project.quote.cost)} · {project.quote.days} construction days</p>
        <ul>{!retrofit && <li>Base arena fit-out contribution · {money(arenaTerms(project.target,project.delivery).cost)}</li>}{project.quote.facilities.map(k => <li key={k}>{supportFacilities[k].name} · {money(supportFacilities[k].cost)} · +{supportFacilities[k].days} days</li>)}</ul>
      </div>}
      {project?.stage === 'review' && <p role="status">Proposal under review. Club board decision due {date(project.deadline-7)}. Local planning decision due {date(project.deadline)}.</p>}
      {project?.stage === 'planning' && <p role="status">Club board approved. {planningBoard(team)} is reviewing the site plan until {date(project.deadline)}.</p>}
      {project?.stage === 'declined' && <p role="status">Proposal declined. {project.decision === 'access' ? planningBoard(team) + ' requires a separate matchday entrance for a single-contract build.' : project.decision === 'funds' ? fundsReason : confidenceReason} Close the proposal to negotiate again.</p>}
      {project?.stage === 'approved' && <><h4>Approved construction contract</h4><p>Cleared by the club board and {planningBoard(team)}.</p>
        <p>{retrofit ? money(Math.floor(terms.cost/2)) + ' deposit; ' + money(terms.cost-Math.floor(terms.cost/2)) + ' reserved for opening (total ' + money(terms.cost) + ')' : money(terms.cost) + ' payable on signing'} · {terms.days} days to build · Opening if signed today {date(today+terms.days)}</p>
        <button disabled={locked || arena.balance < terms.cost} onClick={() => act('sign')}>Sign construction contract</button>
        {arena.balance < terms.cost && <p>{money(terms.cost-arena.balance)} more needed to sign.</p>}</>}
      {project?.stage === 'building' && <><h4>Under construction</h4>
        <progress aria-label="Construction progress" max={terms.days} value={Math.max(0,terms.days - (project.deadline-today))}/>
        <p>{retrofit ? money(Math.floor(terms.cost/2)) + ' deposit paid; remaining ' + money(terms.cost-Math.floor(terms.cost/2)) + ' ring-fenced until opening' : money(terms.cost) + ' paid'} · {project.deadline-today} days remaining · Opens {date(project.deadline)}. Current equipment limits apply until opening.</p></>}
      {project && project.stage !== 'building' && <button disabled={locked} onClick={() => act('withdraw')}>{project.stage === 'declined' ? 'Close proposal' : 'Withdraw proposal'}</button>}
    </> : <><h3>{current.name}</h3><p>The arena supports level 10 in every section.</p></>}
    {!project && availableRetrofits && <button disabled={locked} onClick={() => act('discuss-retrofit')}>Plan standalone support renovation</button>}
  </section>;
}
