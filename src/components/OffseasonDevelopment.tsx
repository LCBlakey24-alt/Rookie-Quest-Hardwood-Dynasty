import { useCurrency } from './useCurrency';
import { budgetForCamp, campBaseline, campCandidates, campPersonality, campProviders, campSkillCap, campSkills, clubCampCoach,
  providerFocus, type CampPlan, type CampProviderId, type CampSkill } from '../game/developmentCamps';
import type { StaffDepartment } from '../game/staffDepartment';
import type { CareerHistory } from '../types/careerSave';
import { calendarModeFor } from '../game/competitionRules';
import { routineWording } from '../game/routineWording';
import type { Team } from '../types/basketball';

export function OffseasonDevelopment({ team, season, history, department, choose }: {
  team: Team; season: number; history: CareerHistory; department?: StaffDepartment; choose: (plan?: CampPlan) => void;
}) {
  const { compact: formatMoney } = useCurrency();
  const saved = history.offseasonCamp?.season === season ? history.offseasonCamp : undefined;
  const providerId = saved?.provider && Object.hasOwn(campProviders, saved.provider) ? saved.provider : saved ? 'club' : '';
  const selected = providerId ? campProviders[providerId] : undefined;
  const players = campCandidates(team);
  const player = players.find((row) => row.id === saved?.playerId);
  const focus = providerId ? providerFocus(providerId, saved?.focus ?? ['weakHand']) : [];
  const balance = budgetForCamp(history, season);
  const valid = Boolean(selected && balance >= selected.fee && player && focus.some((key) => campSkillCap(player, key) > 0));
  const coach = clubCampCoach(department);

  return <fieldset className="panel offseason-development">
    <legend>Individual development</legend>
    <p>Development fund: <strong>{formatMoney(balance)}</strong>. Unspent money carries forward. One camp place.</p>
    <label htmlFor="gm-camp-provider">Offseason plan</label>{' '}
    <select id="gm-camp-provider" value={providerId} onChange={(event) => {
      const provider = event.target.value as CampProviderId | '';
      choose(provider ? { season, provider, playerId: player?.id ?? '', focus: saved?.focus ?? ['weakHand'] } : undefined);
    }}>
      <option value="">Rest · no camp</option>
      {(Object.keys(campProviders) as CampProviderId[]).map((id) => (
        <option key={id} value={id} disabled={campProviders[id].fee > balance}>
          {campProviders[id].label} · {id === 'club' ? 'no extra fee' : formatMoney(campProviders[id].fee)}
        </option>
      ))}
    </select>
    {providerId && selected ? <>
      <p>
        {providerId === 'club' ? coach.name : selected.label} · <strong>{campBaseline(providerId, department)}% baseline per focus</strong> if attended.
        {' '}Player fit, age and a broader workload change the result. No improvement is guaranteed, and the report will show actual before/after ratings and fatigue.
      </p>
      <p>
        {selected.fee ? `${formatMoney(selected.fee)} charged when the season advances, even for a no-show.` : 'No additional fee for club staff.'}
        {' '}{routineWording(calendarModeFor(history.competitionRulesId)).campCost(selected.fatigue)}
      </p>
      <p><label htmlFor="gm-camp-player">Player</label>{' '}
        <select id="gm-camp-player" value={player?.id ?? ''} onChange={(event) =>
          choose({ season, provider: providerId, playerId: event.target.value, focus: saved?.focus ?? ['weakHand'] })}>
          <option value="">Choose a returning player</option>
          {players.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
        </select>
      </p>
      {player && <p><strong>{player.name}:</strong> {campPersonality(player)}.
        {campPersonality(player) === 'Protects their time off' ? ' Higher risk of skipping and a morale cost, particularly away from the club.' : ''}</p>}
      {providerId === 'club' ? <fieldset className="camp-focus-options">
        <legend>Choose up to three skills</legend>
        {Object.entries(campSkills).map(([id, label]) => {
          const key = id as CampSkill;
          const on = focus.includes(key);
          const overlaps = (key === 'weakHand' && focus.includes('handle')) || (key === 'handle' && focus.includes('weakHand'));
          return <label key={key}>
            <input type="checkbox" checked={on} disabled={!on && (overlaps || focus.length >= 3 || (player && campSkillCap(player, key) === 0))}
              onChange={() => choose({ season, provider: providerId, playerId: player?.id ?? '',
                focus: on ? focus.filter((item) => item !== key) : [...focus, key] })} /> {label}
          </label>;
        })}
      </fieldset> : <p>Fixed focus: {focus.map((key) => campSkills[key]).join(', ')}.</p>}
      {valid ? <p role="status">Booking selected. Starting the next season settles the camp once.</p>
        : <p role="status">No valid booking. Without an eligible player and focus, the club rests and pays nothing.</p>}
    </> : <p>Rest adds no camp fatigue or cost, and no camp skill gains.</p>}
  </fieldset>;
}
