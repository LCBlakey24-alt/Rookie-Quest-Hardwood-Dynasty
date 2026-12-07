import { ClubWordmark } from './ClubWordmark';
import { budgetMoney, openingClubBudget } from '../game/clubBudgets';
import { BSBL_RULES, type CompetitionRulesId } from '../game/competitionRules';
import type { BoardEmployment } from '../game/boardEmployment';
import { ClubKits } from './ClubKits';
import { clubThemeProperties } from '../game/clubTheme';
import { useLayoutEffect, useRef, useState } from 'react';
import { clubOffer, managementPresets, startingManagement, type ManagementPreset } from '../game/clubOffer';
import type { ManagerRoutine } from '../game/managerRoutine';
import { dutyLead } from '../game/staffDepartment';
import type { Team } from '../types/basketball';
import { TeamLogo } from './TeamLogo';

export function ClubOfferScreen({ team, saving, accept, back, boardBrief, rules = BSBL_RULES.id }: {
  team: Team;
  boardBrief?: BoardEmployment;
  rules?: CompetitionRulesId;
  saving: boolean;
  accept: (routine: ManagerRoutine, name: string) => void;
  back: () => void;
}) {
  const [name, setName] = useState(team.name);
  const [preset, setPreset] = useState<ManagementPreset>('hands-on');
  const [reviewer, setReviewer] = useState('');
  const title = useRef<HTMLHeadingElement>(null);
  const offer = clubOffer(team);
  const money = (value: number) => budgetMoney(value, rules !== BSBL_RULES.id);
  const budget = openingClubBudget(team, rules);
  const trainingLead = dutyLead(undefined, 'training').member;
  const lineupLead = dutyLead(undefined, 'lineup').member;
  const routine = startingManagement(preset, reviewer || null);

  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="gm-job club-branded" aria-label="Club offer" style={clubThemeProperties(team)}>
      <header className="gm-job-heading">
        <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={64} decorative />
        <div>
          <p className="eyebrow club-eyebrow">GM career · Club offer</p>
          <h1 ref={title} tabIndex={-1} className="club-identity-title"><ClubWordmark team={team} /></h1>
          <p className="muted">{team.city}, {team.nation} · {team.playStyle} basketball</p>
        </div>
      </header>
      <details className="panel club-kit-preview"><summary>Home, away &amp; alternate kits</summary><ClubKits team={team} /></details>
      <div className="gm-job-grid">
        <article className="panel gm-job-card">
          <h2>Board and budget</h2>
          {boardBrief
            ? <p><strong>Board brief:</strong> {boardBrief.targetWins} wins from {boardBrief.totalGames} regular-season games.
              Separate board wage target {money(boardBrief.wageBudget)}.{boardBrief.academyGoal && ' Promote one academy player.'}</p>
            : <><p><strong>{offer.ownerObjective.title}</strong> · Target: top {offer.ownerObjective.targetRank} in the regular season.</p>
              <p className="muted">{offer.ownerObjective.summary}</p></>}
          <dl className="gm-job-list">
            <div><dt>Annual player budget</dt><dd>{money(budget.limit)}</dd></div>
            <div><dt>Already committed</dt><dd>{money(budget.payroll)} / yr</dd></div>
            <div><dt>Room for new wages</dt><dd>{money(budget.room)} / yr</dd></div>
            {boardBrief && <div><dt>Room before the board’s wage target</dt><dd>{money(Math.max(0, Math.min(budget.limit, boardBrief.wageBudget) - budget.payroll))} / yr</dd></div>}
            <div><dt>Staff wages / allowance</dt><dd>{money(offer.staffWages)} / {money(offer.staffBudget.annualBudget)}</dd></div>
            <div><dt>Staff hiring budget left</dt><dd>{money(offer.staffHeadroom)}</dd></div>
            <div><dt>Open staff posts</dt><dd>{Math.max(0, offer.staffBudget.maxStaffSlots - offer.currentStaff.length)}</dd></div>
          </dl>
          <p className="muted">Wage room is not cash. Roster limits and player agreement still apply. Staff has a separate allowance.</p>
        </article>
        <article className="panel gm-job-card">
          <h2>Who you’re taking over</h2>
          <ul>
            {offer.keyPlayers.map((player) => <li key={player.id}><strong>{player.name}</strong> · {player.position} · {player.overall} OVR</li>)}
          </ul>
          {offer.prospect && <p><strong>Development watch:</strong> {offer.prospect.name}, {offer.prospect.overall} OVR / {offer.prospect.potential} POT</p>}
          <fieldset className="gm-job-controls">
            <legend>Who makes the weekly calls?</legend>
            {managementPresets.map((choice) => <label key={choice.id}>
              <input type="radio" name="management-preset" value={choice.id} checked={preset === choice.id} onChange={() => setPreset(choice.id)} />
              <span><strong>{choice.label}</strong><small>{choice.detail}</small></span>
            </label>)}
          </fieldset>
          <p className="muted">Training: {routine.training === 'manager' ? 'You' : trainingLead.name} · Lineup: {routine.lineup === 'manager' ? 'You' : lineupLead.name}.</p>
          <label className="gm-job-reviewer">Recurring post-match review
            <select value={reviewer} onChange={(event) => setReviewer(event.target.value)}>
              <option value="">No recurring review</option>
              {offer.currentStaff.map((staff) => <option value={staff.id} key={staff.id}>{staff.name} · {staff.role}</option>)}
            </select>
          </label>
        </article>
      </div>
      <div className="gm-job-footer">
        <p className="muted">You can change these responsibilities in Staff. The optional first-week guide is available after you accept.</p>
        <label className="gm-career-name">Career name <input maxLength={60} value={name} disabled={saving} onChange={(event) => setName(event.target.value)} /></label>
        <button className="primary-action" disabled={saving} onClick={() => accept(routine, name)}>{saving ? 'Creating career…' : 'Accept job'}</button>
        <button className="secondary-action" disabled={saving} data-controller-back onClick={back}>Back to clubs</button>
      </div>
    </section>
  );
}
