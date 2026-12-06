import { playerSkills } from '../game/playerSkills';
import { openingDecisionRead, type FirstWeekChoice } from '../game/firstWeek';
import type { RotationPlan, Team } from '../types/basketball';
import type { SimulatedGameResult } from '../game/simulateGame';

export function FirstWeekPanel({ fixtureId, team, opponent, choice, move, plan, disabled, choose, openStaff, play, quick }: {
  fixtureId: string; team: Team; opponent: Team; choice?: FirstWeekChoice; move: FirstWeekChoice['move'] | null; plan: RotationPlan;
  disabled: boolean; choose: (choice: FirstWeekChoice) => void; openStaff: () => void; play: () => void; quick: () => void;
}) {
  const proposed = move && team.roster.find(({ id }) => id === move.playerId);
  const donor = move && team.roster.find(({ id }) => id === move.fromId);
  const prospectSkill = proposed ? playerSkills(proposed) : undefined;
  const donorSkill = donor ? playerSkills(donor) : undefined;
  const current = choice?.fixtureId === fixtureId ? choice : undefined;
  const selected = (mode: FirstWeekChoice['choice']) => current?.choice === mode;
  const chosen = team.roster.find(({ id }) => id === current?.move?.playerId);
  const planned = plan.find(({ playerId }) => playerId === chosen?.id)?.minutes;
  return <article className="panel" aria-labelledby="first-week-title">
    <div className="panel-header">
      <div>
        <p className="eyebrow">First week · optional guide</p>
        <h3 id="first-week-title">Make your first lineup call</h3>
      </div>
      <button className="secondary-action" disabled={disabled} onClick={() => choose({ fixtureId, choice: 'skip' })}>Skip First-Week Guide</button>
    </div>
    <p>Your opener is against {opponent.name}. Pick one thing to watch in the game, then check the box score before you make a bigger change.</p>
    <div className="option-row">
      <button className="option-button" disabled={disabled} aria-pressed={selected('manager')} onClick={() => choose({ fixtureId, choice: 'manager' })}>Keep My Rotation</button>
      <button className="option-button" disabled={disabled} aria-pressed={selected('staff')} onClick={() => choose({ fixtureId, choice: 'staff' })}>Let Staff Pick the Lineup</button>
      {move && proposed && donor && <button className="option-button" disabled={disabled} aria-pressed={selected('prospect')}
        onClick={() => choose({ fixtureId, choice: 'prospect', move })}>Give {proposed.name} Six More Minutes</button>}
    </div>
    {proposed && donor && <p className="muted">The prospect plan shifts six minutes from {donor.name} to {proposed.name}. It’s one game, not a permanent change.</p>}
    {proposed && donor && prospectSkill && donorSkill && <p className="muted">Compare {proposed.name} to {donor.name}: rim finishing {prospectSkill.finish} vs {donorSkill.finish}; rim protection {prospectSkill.protect} vs {donorSkill.protect}.</p>}
    {current && <p role="status"><strong>Opening plan saved.</strong> {current.choice === 'staff' ? 'Staff sets the opening lineup.'
      : current.choice === 'prospect' && chosen ? `${chosen.name}: ${planned ?? 0} planned minutes. Live substitutions can change that.`
        : 'Your own saved rotation is used for the opener.'}</p>}
    <div className="option-row">
      <button className="secondary-action" onClick={openStaff}>Plan This Week’s Practice</button>
      {current && <>
        <button className="primary-action" disabled={disabled} onClick={play}>Coach the Opener</button>
        <button className="secondary-action" disabled={disabled} onClick={quick}>Quick Sim the Opener</button>
      </>}
    </div>
  </article>;
}

export function FirstWeekReview({ team, game, decision, openTactics, finish }: {
  team: Team; game: SimulatedGameResult; decision: FirstWeekChoice; openTactics: () => void; finish: () => void;
}) {
  const { ours, theirs, player, donor, starters } = openingDecisionRead(game, team.id, decision);
  const planned = team.roster.find(({ id }) => id === decision.move?.playerId);
  return <article className="panel" aria-labelledby="opener-review">
    <p className="eyebrow">First week · post-game</p>
    <h3 id="opener-review">What did your first decision show?</h3>
    <p>{team.name} {ours > theirs ? 'won' : 'lost'} {ours}–{theirs}.</p>
    {decision.choice === 'prospect' ? <p>{player
      ? `${player.playerName} played ${player.minutes} minutes and scored ${player.points} points.${donor ? ` ${donor.playerName} played ${donor.minutes} minutes.` : ''}`
      : `${planned?.name ?? 'The prospect'} did not have a recorded box-score line. Review availability and your substitutions before trying again.`}</p>
      : starters.length > 0 && <p><strong>Actual starters:</strong> {starters.join(', ')}.</p>}
    <p className="muted">Pick one comparison for game two: whether your bench minutes give you the scoring or stops you wanted. One result doesn’t prove what caused it.</p>
    <div className="option-row">
      <button className="primary-action" onClick={openTactics}>Review the Rotation</button>
      <button className="secondary-action" onClick={finish}>Finish First Week</button>
    </div>
  </article>;
}
