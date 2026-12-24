import type { Standing, Team } from '../types/basketball';
import { TeamLogo } from './TeamLogo';

/** A club's small badge in a table or list where its name already stands beside it. */
export function ClubMark({ standing, teams, size = 24 }: { standing: Pick<Standing, 'teamId' | 'teamName'>; teams?: Team[]; size?: number }) {
  const club = teams?.find(({ id }) => id === standing.teamId);
  return <TeamLogo club={club} teamId={standing.teamId} teamName={standing.teamName} logoSrc={club?.miniLogoUrl ?? club?.logoUrl} size={size} decorative />;
}
