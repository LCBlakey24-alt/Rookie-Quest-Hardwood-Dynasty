import { staffMarketRows } from '../game/staffMarket';
import { StaffOverview } from './StaffOverview';
import { StaffDirectory } from './StaffDirectory';
import type { CareerHistory } from '../types/careerSave';
import { useCurrency } from './useCurrency';
import { StaffOutfitCollection } from './StaffGarment';
import { reviewStyles, staffReviewStyle } from '../game/staffTemperament';
import { reportStaffSnapshot, resolveReportLead } from '../game/postgameStaff';
import { useRef, useState, type ReactNode } from 'react';
import { StaffOfferPanel } from './StaffOfferPanel';
import { StaffMarket } from './StaffMarket';
import { StaffPortrait } from './StaffPortrait';
import { StaffRatingsPanel } from './StaffRatingsPanel';
import {
  calculateStaffBudget,
  calculateUsedStaffBudget,
  createStaffOpinion,
  getStaffTaskQuality,
  type StaffMember,
} from '../game/staffManagement';
import { departmentMembers, dutyLead, hireStaff, releaseStaff, staffBriefForTeam, candidatesForDepartment, employedStaffCandidates, normaliseDepartment } from '../game/staffDepartment';
import { confirmStaffOffer, staffRenewalCandidate, submitStaffOffer } from '../game/staffOffers';
import type { ManagerRoutine } from '../game/managerRoutine';
import type { Team } from '../types/basketball';

type StaffScreenProps = {
  team: Team;
  routine: ManagerRoutine;
  onChange: (update: (current: ManagerRoutine) => ManagerRoutine) => void;
  children: ReactNode;
  season: number;
  currentSeason: number;
  blocked?: boolean;
  employedElsewhere?: ReadonlySet<string>;
  history: CareerHistory;
  pageCapacity?:number;
};

export function StaffScreen({ team, routine, onChange, children, employedElsewhere, season, currentSeason, blocked, history, pageCapacity=0 }: StaffScreenProps) {
  const { exact: money } = useCurrency();
  const [recruiting, setRecruiting] = useState(false);
  const [directory,setDirectory]=useState(false);
  const [overview,setOverview]=useState(false);
  const [recruitQuery,setRecruitQuery]=useState<string>();
  const recruitmentTab=useRef<HTMLButtonElement>(null);
  const [releaseId, setReleaseId] = useState<string | null>(null);
  const staff = departmentMembers(routine.department);
  const staffCandidates = candidatesForDepartment(routine.department);
  const employed = employedStaffCandidates(routine.department);
  const budget = calculateStaffBudget(team);
  const usedBudget = calculateUsedStaffBudget(staff);
  const budgetRemaining = Math.max(0, budget.annualBudget - usedBudget);
  const staffSlotsRemaining = Math.max(0, budget.maxStaffSlots - staff.length);
  const leadPlayer = [...team.roster].sort((a, b) => b.overall - a.overall)[0];
  const developmentPlayer = [...team.roster].sort((a, b) => b.potential - b.overall - (a.potential - a.overall))[0];
  const staffOpinions = leadPlayer ? staff.slice(0, 3).map((member) => createStaffOpinion(leadPlayer, member)) : [];
  const developmentOpinions = developmentPlayer ? staff.slice(0, 2).map((member) => createStaffOpinion(developmentPlayer, member)) : [];

  const [renewId,setRenewId]=useState<string>();
  const renewSeason=currentSeason+1;
  const renewalOffer=routine.department?.offer?.renewal && routine.department.offer.season===renewSeason
    ? routine.department.offer : undefined;
  const renewTarget=staffRenewalCandidate(routine.department,renewId??renewalOffer?.candidateId??'',renewSeason);
  const expiring=employed.filter(member=>routine.department?.contracts?.[member.id]?.endsAfter===currentSeason
    && !routine.department?.renewals?.[member.id]);

  const staffNavigation = <nav className="staff-market-nav" aria-label="Staff pages">
    <button type="button" className={!recruiting&&!directory&&!overview?'option-button active':'option-button'} aria-pressed={!recruiting&&!directory&&!overview} onClick={() => {setRecruiting(false);setDirectory(false);setOverview(false)}}>Club Staff</button>
    <button type="button" ref={recruitmentTab} className={recruiting ? 'option-button active' : 'option-button'} aria-pressed={recruiting&&!directory} onClick={() => {setRecruitQuery(undefined);setRecruiting(true);setDirectory(false);setOverview(false)}}>Staff Recruitment</button>
    <button type="button" className={directory?"option-button active":"option-button"} aria-pressed={directory} onClick={()=>{setDirectory(true);setRecruiting(false);setOverview(false)}}>All Staff</button>
    <button type="button" className={overview?'option-button active':'option-button'} aria-pressed={overview} onClick={()=>{setOverview(true);setDirectory(false);setRecruiting(false)}}>Staff Overview</button>
  </nav>;
  if(overview)return <section className="staff-screen">{staffNavigation}<StaffOverview team={team} department={routine.department} season={season} employedElsewhere={employedElsewhere} pageCapacity={pageCapacity} blocked={blocked} onRecruit={name=>{setRecruitQuery(name);setOverview(false);setRecruiting(true);requestAnimationFrame(()=>recruitmentTab.current?.focus({preventScroll:true}))}}/></section>;
  if(directory)return <section className="staff-screen">{staffNavigation}<StaffDirectory pageCapacity={pageCapacity} team={team} department={routine.department} history={history} season={season} onRecruit={()=>{setRecruitQuery(undefined);setDirectory(false);setRecruiting(true)}}/></section>;

  if (recruiting) return <section className="staff-screen">
    {staffNavigation}
    <StaffMarket key={recruitQuery??'staff-market'} initialQuery={recruitQuery} team={team} department={routine.department} employedElsewhere={employedElsewhere} season={season} blocked={blocked}
      onHire={(id) => onChange((current) => blocked ? current : ({ ...current, department: hireStaff(team, current.department, id, employedElsewhere, season) }))}
      onOffer={(id,terms)=>onChange(current=>{
        if (blocked) return current;
        const department=submitStaffOffer({team,department:current.department,season,employedElsewhere},id,terms);
        return department?{...current,department}:current;
      })}
      onConfirm={(offer)=>onChange(current=>{
        if (blocked) return current;
        const department=confirmStaffOffer({team,department:current.department,season,employedElsewhere},offer);
        return department?{...current,department}:current;
      })}
      onWithdraw={(id)=>onChange(current=>!blocked&&current.department?.offer?.candidateId===id
        ? {...current,department:normaliseDepartment({...current.department,offer:undefined})}:current)} />
  </section>;

  return (
    <section className="staff-screen">
      {staffNavigation}
      <div className="screen-heading">
        <div>
          <p className="eyebrow">Club Staff</p>
          <h3>{team.name} backroom team</h3>
          <p className="muted">Review your staff, delegate practice and lineups, and make the final call.</p>
        </div>
        <div className="staff-market-link"><span className="chip">{staff.length}/{budget.maxStaffSlots} staff slots</span>
          <a href="#staff-workload" className="secondary-action">Workload planner</a>
          <a href="#staff-ratings" className="secondary-action">Staff ratings &amp; role fit</a>
        </div>
      </div>

      <section className="roster-summary-grid">
        <SummaryCard label="Staff Budget" value={money(budget.annualBudget)} helper="Separate hiring allowance" />
        <SummaryCard label="Used Budget" value={money(usedBudget)} helper={usedBudget > budget.annualBudget ? `${money(usedBudget - budget.annualBudget)} over allowance` : `${money(budgetRemaining)} remaining`} />
        <SummaryCard label="Open Slots" value={staffSlotsRemaining.toString()} helper="Available staff posts" />
      </section>

      {expiring.length>0 && <p className="warning">Deals ending after Season {currentSeason}: {expiring.map(member=>member.name).join(', ')}.</p>}
      {renewTarget && <StaffOfferPanel key={renewTarget.id} team={team} department={routine.department} candidate={renewTarget}
        season={renewSeason} renewal blocked={Boolean(blocked)}
        offer={renewalOffer?.candidateId===renewTarget.id?renewalOffer:undefined}
        onSubmit={terms=>onChange(current=>{
          if (blocked) return current;
          const department=submitStaffOffer({team,department:current.department,season:renewSeason,renewal:true,employedElsewhere},renewTarget.id,terms);
          return department?{...current,department}:current;
        })}
        onConfirm={offer=>onChange(current=>{
          if (blocked) return current;
          const department=confirmStaffOffer({team,department:current.department,season:renewSeason,renewal:true,employedElsewhere},offer);
          return department?{...current,department}:current;
        })}
        onClose={()=>{setRenewId(undefined);onChange(current=>!blocked&&current.department?.offer?.renewal
          &&current.department.offer.candidateId===renewTarget.id
          ? {...current,department:normaliseDepartment({...current.department,offer:undefined})}:current);}} />}
      <article className="panel staff-panel">
        <div className="panel-header">
          <div>
            <p className="eyebrow">Current Staff</p>
            <h3>Backroom team</h3>
          </div>
          <span className="chip">{money(usedBudget)} wage cost</span>
        </div>
        <div className="staff-card-grid">
          {staff.map((member) => {
            const hire = employed.find(({ id }) => id === member.id);
            const contract = routine.department?.contracts?.[member.id];
            const renewal = routine.department?.renewals?.[member.id];
            const listed = staffCandidates.find(({ id }) => id === member.id)?.role;
            const duties = (['training', 'lineup'] as const).filter((duty) => dutyLead(routine.department, duty).member.id === member.id);
            const scout = (member.role === 'Head Scout' || member.role === 'International Scout' || member.role === 'Recruitment Scout')
              && (member.personality === 'Win Now' ? leadPlayer : developmentPlayer);
            const report = staffBriefForTeam(member, team) ?? (scout ? createStaffOpinion(scout, member).summary : undefined);
            return <StaffCard wage={money(member.salary)} team={team} member={member} key={member.id} summary={report} brief={hire?.description}
              duties={[
                ...duties.map((duty) => duty === 'training' ? 'Practice adviser' : 'Lineup adviser'),
                ...(resolveReportLead(routine.department, routine.reportLeadId)?.id === member.id ? ['Post-game report lead'] : []),
              ]}>
              {contract && <p className="muted">Contract: Season {contract.startsIn} through Season {contract.endsAfter}.
                {listed!==member.role && ` Primary profession: ${listed}.`}</p>}
              {renewal && <p className="muted">Renewal signed: {renewal.role}, {money(renewal.salary)}/year, Season {renewal.startsIn}–{renewal.endsAfter}.</p>}
              {hire && staffRenewalCandidate(routine.department,member.id,renewSeason)&&<button type="button" className="secondary-action"
                disabled={blocked} onClick={()=>{setRenewId(member.id);}}>Renew {member.name}</button>}
              {hire && (releaseId === member.id ? <>
                <p className="muted">Release this hire? Practice or lineup duties return to the starter staff. Recurring match reviews stop if this person writes them. {renewal && "Their signed renewal will also be cancelled."}</p>
                <button className="secondary-action" disabled={blocked} onClick={() => {
                  if(blocked)return;
                  onChange((current) => ({ ...current, department: releaseStaff(current.department, member.id),
                    ...(current.reportLeadId === member.id ? { reportLeadId: undefined } : {}) }));
                  setReleaseId(null);
                }}>Confirm release {member.name}</button>
                <button className="secondary-action" onClick={() => setReleaseId(null)}>Cancel release</button>
              </> : <button className="secondary-action" disabled={blocked} onClick={() => setReleaseId(member.id)}>Release {member.name}</button>)}
            </StaffCard>;
          })}
        </div>
      </article>

      {children}

      <StaffOutfitCollection team={team}/>
      <StaffRatingsPanel members={staff} available={staffMarketRows(team,routine.department,{season,employedElsewhere}).map(row=>row.candidate)} />

      <section className="result-grid">
        <article className="panel staff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Lead Player Debate</p>
              <h3>{leadPlayer?.name ?? 'No player selected'}</h3>
            </div>
            <span className="chip">Staff opinions</span>
          </div>
          <div className="staff-opinion-list">
            {staffOpinions.map((opinion) => (
              <OpinionCard key={`${opinion.staffId}-${opinion.playerId}`} opinion={opinion} />
            ))}
          </div>
        </article>

        <article className="panel staff-panel">
          <div className="panel-header">
            <div>
              <p className="eyebrow">Development Debate</p>
              <h3>{developmentPlayer?.name ?? 'No prospect selected'}</h3>
            </div>
            <span className="chip">Pathway planning</span>
          </div>
          <div className="staff-opinion-list">
            {developmentOpinions.map((opinion) => (
              <OpinionCard key={`${opinion.staffId}-${opinion.playerId}`} opinion={opinion} />
            ))}
          </div>
        </article>
      </section>

    </section>
  );
}

function SummaryCard({ label, value, helper }: { label: string; value: string; helper: string }) {
  return (
    <article className="panel roster-summary-card">
      <p className="eyebrow">{label}</p>
      <strong>{value}</strong>
      <span className="muted">{helper}</span>
    </article>
  );
}

function StaffCard({ member, team, wage, summary, brief, duties, children }: {
  member: StaffMember; team: Team; wage: string; summary?: string; brief?: string; duties: string[]; children?: ReactNode;
}) {
  const style = staffReviewStyle(member.id);
  const bestTask = [...member.assignedTasks].sort((a, b) => getStaffTaskQuality(member, b) - getStaffTaskQuality(member, a))[0];

  return (
    <div className="staff-card">
      <div className="staff-card-header">
        <div className="staff-card-identity">
          <StaffPortrait member={member} team={team} />
          <div>
            <strong>{member.name}</strong>
            <span>{member.role} · {member.personality}</span>
          </div>
        </div>
        <em>{wage}</em>
      </div>
      <details>
        <summary>Review style: {style}</summary>
        <p>{reviewStyles[style].strength} {reviewStyles[style].tradeoff}</p>
      </details>
      <div className="staff-skill-strip">
        <SkillPill label="Review" value={reportStaffSnapshot(member).review} />
        <SkillPill label="Eval" value={member.evaluation} />
        <SkillPill label="Dev" value={member.development} />
        <SkillPill label="Tact" value={member.tacticalKnowledge} />
        <SkillPill label="Scout" value={member.scouting} />
        <SkillPill label="Medical" value={member.medical} />
        <SkillPill label="Analytics" value={member.analytics} />
        <SkillPill label="Negotiation" value={member.negotiation} />
      </div>
      {brief && <p className="muted">{brief}</p>}
      {bestTask && <p className="muted">Strongest speciality: {bestTask}</p>}
      {duties.length > 0 && <p className="muted">Assigned: {duties.join(' · ')}</p>}
      {summary && <p>{summary}</p>}
      {children}

    </div>
  );
}

function SkillPill({ label, value }: { label: string; value: number }) {
  return (
    <span className="staff-skill-pill">
      {label} <strong>{value}</strong>
    </span>
  );
}

function OpinionCard({ opinion }: { opinion: ReturnType<typeof createStaffOpinion> }) {
  return (
    <div className="staff-opinion-card">
      <div className="staff-opinion-header">
        <strong>{opinion.staffName}</strong>
        <span>{opinion.role} · {opinion.confidence}% confidence</span>
      </div>
      <p>{opinion.summary}</p>
      <span className="muted">Action: {opinion.recommendedAction}</span>
      <div className="staff-skill-strip">
        <SkillPill label="CA" value={opinion.perceivedCurrentAbility} />
        <SkillPill label="PA" value={opinion.perceivedPotential} />
      </div>
      {opinion.riskFlags.length > 0 && <span className="warning">Risks: {opinion.riskFlags.join(' · ')}</span>}
    </div>
  );
}
