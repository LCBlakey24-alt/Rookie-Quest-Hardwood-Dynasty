import { pageWindow } from '../singleScreen';
import { ViewportPages } from './ViewportPages';
import { ManagerProfileSetup } from './ManagerProfilePanel';
import { type ManagerProfile } from '../game/managerProfile';
import { useCurrency } from './useCurrency';
import { startingGrade, venueClasses, arenaBoard } from '../game/arenaDevelopment';
import { openingArena, arenaCapacity } from '../game/arenaOperations';
import { transferFinances } from '../game/transferBook';
import { transferAsk } from '../game/transferAgents';
import { scoutingAllowance } from '../game/regionalScouting';
import { createEmptyCareerHistory } from '../types/careerSave';
import { ownerPriorityFor } from '../game/ownerPriority';
import { startingClubForecast } from '../game/startingClubForecast';
import { venueArt, venueImage } from './venueArt';
import { ClubWordmark } from './ClubWordmark';
import { openingClubBudget } from '../game/clubBudgets';
import { BSBL_RULES, calendarModeFor, type CompetitionRulesId } from '../game/competitionRules';
import { routineWording } from '../game/routineWording';
import type { BoardEmployment } from '../game/boardEmployment';
import { ClubKits } from './ClubKits';
import { clubThemeProperties } from '../game/clubTheme';
import { useLayoutEffect, useRef, useState } from 'react';
import { clubOffer, managementPresets, startingManagement, type ManagementPreset } from '../game/clubOffer';
import type { ManagerRoutine } from '../game/managerRoutine';
import { dutyLead } from '../game/staffDepartment';
import type { Team } from '../types/basketball';
import { TeamLogo } from './TeamLogo';
import { PlayerPortrait, PlayerPortraitName } from './PlayerPortrait';
import { LeagueMark } from './LeagueIdentity';
import { clubCulture } from '../data/clubCulture';
import { leagueForRules } from '../data/competitions';
import '../styles/club-offer.css';

export function ClubOfferScreen({ team, saving, accept, back, profile, onProfileChange, boardBrief, rules = BSBL_RULES.id, pageCapacity = 0 }: {
  team: Team;
  profile: ManagerProfile;
  onProfileChange:(profile:ManagerProfile)=>void;
  boardBrief?: BoardEmployment;
  rules?: CompetitionRulesId;
  saving: boolean;
  pageCapacity?: number;
  accept: (routine: ManagerRoutine, name: string, profile:ManagerProfile) => void;
  back: () => void;
}) {
  const [name, setName] = useState(team.name);
  const [preset, setPreset] = useState<ManagementPreset>('hands-on');
  const [squadOpen, setSquadOpen] = useState(false);
  const [reviewer, setReviewer] = useState('');
  const sections = ['Overview', 'Budget', 'Squad', 'Responsibilities', 'Arena', 'Kits'] as const;
  const [section, setSection] = useState<typeof sections[number]>('Overview');
  const [rosterPage, setRosterPage] = useState(0);
  const bounded = pageCapacity > 0;
  const rosterSize = pageCapacity * 3;
  const rosterRange = pageWindow(team.roster.length, rosterPage, rosterSize);
  const title = useRef<HTMLHeadingElement>(null);
  const offer = clubOffer(team);
  const culture = clubCulture(team);
  const budget = openingClubBudget(team, rules);
  const league = leagueForRules(rules);
  const { exact: money } = useCurrency(league);
  const forecast = startingClubForecast(league, team.id);
  const arena = openingArena();
  const grade = startingGrade(team, league);
  const transfer = transferFinances({moves:[],season:1},team);
  const scouting = scoutingAllowance(team,createEmptyCareerHistory(),1);
  const feeMarket = league !== 'NABL';
  const rosterEstimate = feeMarket ? team.roster.reduce((sum,player)=>sum+transferAsk(player,team,'permanent'),0):undefined;
  const prospect = offer.prospect;
  const featuredPlayers = [...offer.keyPlayers];
  if (prospect && !featuredPlayers.some(player => player.id === prospect.id)) featuredPlayers.push(prospect);
  const routine = startingManagement(preset, reviewer || null, team.id);
  const trainingLead = dutyLead(routine.department, 'training').member;
  const lineupLead = dutyLead(routine.department, 'lineup').member;

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="gm-job club-branded club-offer" aria-label="Club offer" data-offer-paged={bounded||undefined} data-offer-section={bounded?section:undefined} data-arena={league === 'BSBL' ? 'domestic' : undefined} style={clubThemeProperties(team)}>
      <header className="offer-masthead" style={venueArt(startingGrade(team, league))}>
        <div className="offer-club-lockup">
          <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={136} decorative />
          <div>
            <p className="offer-competition"><LeagueMark league={league} size={24} />{league} · GM job offer</p>
            <h1 ref={title} tabIndex={-1} className="club-identity-title"><ClubWordmark team={team} /></h1>
            <p className="offer-location">{team.city}, {team.nation} · {team.playStyle} basketball</p>
            <p className="offer-location">Club reputation {team.reputation}/100 · League {forecast.leagueReputation}/100 · Predicted {forecast.rank ?? '—'}/{forecast.total}</p>
          </div>
        </div>
        <div className="offer-objective">
          <h2>{boardBrief?.academyGoal ? "Board objectives" : "Board objective"}</h2>
          {boardBrief ? <>
            <strong>{boardBrief.targetWins} wins</strong>
            <p>From {boardBrief.totalGames} regular-season games.</p>
            {boardBrief.academyGoal && <p><b>Academy:</b> Promote one player.</p>}
          </> : <>
            <strong>Top {offer.ownerObjective.targetRank} finish</strong>
            <p>{offer.ownerObjective.title} · {offer.ownerObjective.summary}</p>
          </>}
        </div>
      </header>
      {bounded && <nav className="viewport-sections offer-sections" aria-label="Club offer sections">
        {sections.map(page => <button type="button" key={page} className="option-button"
          aria-pressed={page === section} disabled={saving} onClick={()=>setSection(page)}>{page}</button>)}
      </nav>}
      <div className="offer-columns">
        <div className="offer-club-brief" hidden={bounded&&section==='Responsibilities'}>
          <section className="offer-panel" aria-label="Opening budget" hidden={bounded&&!['Overview','Budget'].includes(section)}>
            <h2>Opening budget</h2>
            <dl className="offer-allowances">
              <div><dt>Room for new wages</dt><dd>{money(budget.room)} <small>/ yr</small></dd></div>
              <div><dt>Staff hiring budget left</dt><dd>{money(offer.staffHeadroom)}</dd></div>
              <div><dt>Opening arena fund</dt><dd>{money(arena.balance)}</dd></div>
            </dl>
            <details className="offer-disclosure" hidden={bounded&&section==='Overview'} open={bounded?section==='Budget':undefined}><summary>Budget breakdown</summary>
              <p className="offer-board-source"><strong>{arenaBoard(team,league)}</strong> · Priority: {ownerPriorityFor(team.id)}</p>
              <dl className="gm-job-list">
                <div><dt>Annual player budget</dt><dd>{money(budget.limit)}</dd></div>
                <div><dt>Already committed</dt><dd>{money(budget.payroll)} / yr</dd></div>
                {boardBrief && <>
                  <div><dt>Board wage target</dt><dd>{money(boardBrief.wageBudget)}</dd></div>
                  <div><dt>Room before the board’s wage target</dt><dd>{money(Math.max(0, Math.min(budget.limit, boardBrief.wageBudget) - budget.payroll))} / yr</dd></div>
                </>}
                <div><dt>Staff wages / allowance</dt><dd>{money(offer.staffWages)} / {money(offer.staffBudget.annualBudget)}</dd></div>
                <div><dt>Open staff posts</dt><dd>{Math.max(0, offer.staffBudget.maxStaffSlots - offer.currentStaff.length)} of {offer.staffBudget.maxStaffSlots}</dd></div>
                {feeMarket&&<div><dt>Transfer fee allocation</dt><dd>{money(transfer.allocation)}</dd></div>}
                <div><dt>Scouting trip allowance</dt><dd>{money(scouting.limit)}</dd></div>
                {rosterEstimate!==undefined&&<div><dt>Estimated squad asking fees</dt><dd>{money(rosterEstimate)}</dd></div>}
              </dl>
              <p className="offer-note">Player and staff wages, venue cash, transfer fees and scouting trips have separate budgets. Signings depend on league rules, space and agreement. Squad asking fees are an estimate, not a club valuation or guaranteed sale proceeds.</p>
            </details>
          </section>
          <section className="offer-panel" aria-label="Squad in focus" hidden={bounded&&section!=='Squad'}>
            <h2>Squad in focus</h2>
            <ul className="offer-players">
              {featuredPlayers.map(player => <li key={player.id}>
                <PlayerPortrait player={player} team={team} decorative />
                <div><strong>{player.name}</strong><span>{player.position} · {player.age} years old</span>{prospect?.id === player.id && <span>Development watch · Projected potential: {player.potential}</span>}</div>
                <div className="offer-rating"><b>{player.overall} <small>OVR</small></b></div>
              </li>)}
            </ul>
            {bounded ? <><h2>Full squad ({team.roster.length})</h2>
              <ul className="offer-roster">{team.roster.slice(rosterRange.start,rosterRange.end).map(player=><li key={player.id}>
                <PlayerPortraitName player={player} team={team} position />
              </li>)}</ul>
              <ViewportPages label="Squad players" total={team.roster.length} page={rosterRange.page} size={rosterSize} onPage={setRosterPage}/>
            </> : <details className="offer-disclosure" onToggle={event => setSquadOpen(event.currentTarget.open)}>
              <summary>Full squad ({team.roster.length})</summary>
              {squadOpen && <ul className="offer-roster">{team.roster.map(player => <li key={player.id}>
                <PlayerPortraitName player={player} team={team} position />
              </li>)}</ul>}
            </details>}
            {!bounded && culture && <details className="offer-disclosure"><summary>Home court · {culture.arena}</summary>
              <p>{culture.tradition} · {venueClasses[grade].name} · {arenaCapacity(team,league,arena.levels.seating).toLocaleString()} seats.</p><img className="offer-venue-image" src={venueImage(grade)} alt={venueClasses[grade].name+' court concept'}/>
            </details>}
            {!bounded && <details className="club-kit-preview offer-disclosure"><summary>Home, away &amp; alternate kits</summary><ClubKits team={team} league={league} /></details>}
          </section>
          {bounded&&section==='Arena'&&<section className="offer-panel" aria-label="Home court">
            <h2>Home court · {culture?.arena??team.city}</h2>
            <div className="offer-venue-preview">
              <img src={venueImage(grade)} alt={venueClasses[grade].name+' court concept'} />
              <div><h3>{venueClasses[grade].name}</h3>
                <dl className="gm-job-list">
                  <div><dt>Seating capacity</dt><dd>{arenaCapacity(team,league,arena.levels.seating).toLocaleString()}</dd></div>
                  <div><dt>Opening arena fund</dt><dd>{money(arena.balance)}</dd></div>
                </dl>
                <p>{culture?.tradition??'Your club’s home venue.'}</p>
                <p className="offer-note">Venue artwork represents its starting tier. Facility upgrades require funds and board approval.</p>
              </div>
            </div>
          </section>}
          {bounded&&section==='Kits'&&<section className="offer-panel offer-kits" aria-label="Home, away and alternate kits">
            <h2>Home, away &amp; alternate kits</h2><ClubKits team={team} league={league}/>
          </section>}
        </div>
        <section className="offer-panel offer-routine" aria-label="Management responsibilities" hidden={bounded&&!['Overview','Responsibilities'].includes(section)}>
          {(!bounded||section==='Responsibilities')&&<>
          <fieldset className="gm-job-controls">
            <legend>{routineWording(calendarModeFor(rules)).calls}</legend>
            {managementPresets.map(choice => <label key={choice.id}>
              <input type="radio" name="management-preset" value={choice.id} checked={preset === choice.id} onChange={() => setPreset(choice.id)} />
              <span><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            </label>)}
          </fieldset>
          <p className="offer-owners">Training · <strong>{routine.training === 'manager' ? 'You' : trainingLead.name}</strong><br />Lineup · <strong>{routine.lineup === 'manager' ? 'You' : lineupLead.name}</strong></p>
          <label className="gm-job-reviewer">Recurring post-match review
            <select value={reviewer} onChange={(event) => setReviewer(event.target.value)}>
              <option value="">No recurring review</option>
              {offer.currentStaff.map((staff) => <option value={staff.id} key={staff.id}>{staff.name} · {staff.role}</option>)}
            </select>
          </label>
          <p className="offer-note">You can change these responsibilities in Staff.</p>
          </>}
          {(!bounded||section==='Overview')&&<>
          {bounded&&<h2>Manager &amp; career</h2>}
          <ManagerProfileSetup profile={profile} onChange={onProfileChange} disabled={saving}/>
          <label className="gm-career-name">Career name <input maxLength={60} value={name} disabled={saving} onChange={(event) => setName(event.target.value)} /></label>
          </>}
        </section>
      </div>
      <div className="offer-signature">
        <button className="primary-action" data-controller-primary={bounded?true:undefined} disabled={saving} onClick={() => accept(routine, name, profile)}>{saving ? 'Creating career…' : 'Accept job'}</button>
        <div className="offer-signature-info">
          <button className="secondary-action" disabled={saving} data-controller-back onClick={back}>Back to clubs</button>
          <p className="offer-note">The optional first-week guide is available after you accept.</p>
        </div>
      </div>
    </section>
  );
}
