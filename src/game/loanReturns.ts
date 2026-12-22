import type { Player, Team } from '../types/basketball';
import type { CareerHistory } from '../types/careerSave';

/** A loan temporarily changes the role and minutes, never the underlying salary or term. */
function parentPlayer(player: Player): Player {
  const { loan, plannedMinutes: _minutes, ...rest } = player;
  if (!loan) return player;
  const contract = player.contract && { ...player.contract };
  if (contract) {
    if (loan.parentMinutes === undefined) delete contract.promisedMinutes;
    else contract.promisedMinutes = loan.parentMinutes;
  }
  return { ...rest, role: loan.parentRole ?? player.role, contract };
}

/** Managed clubs retain their original contracts. Other clubs' outstanding
 * loans are registered on the managed roster. Both directions must be
 * reconciled at once, before ageing, retirement, recruitment and the draft. */
export function returningTeam(team: Team, _history?: CareerHistory, managed?: Team): Team {
  const owned = team.roster.filter(p => !p.loan);
  const returns = managed && managed.id !== team.id
    ? managed.roster.filter(p => p.loan?.parentId === team.id).map(parentPlayer)
    : Array.isArray(team.loanedOut) ? team.loanedOut : [];
  if (!returns.length && owned.length === team.roster.length && !team.loanedOut) return team;
  const ids = new Set(owned.map(p => p.id));
  for (const player of returns) {
    if (!player?.id || ids.has(player.id)) continue;
    ids.add(player.id);
    owned.push(player);
  }
  const { loanedOut: _loans, ...club } = team;
  return { ...club, roster: owned };
}
