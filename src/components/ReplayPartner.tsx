import { sponsorFor, type SponsorId } from '../data/sponsors';

/** What a replay opens with once a company has bought every one of them. */
export function ReplayPartnerCard({ sponsor }: { sponsor: SponsorId }) {
  const { name, artwork } = sponsorFor('', sponsor);
  return <span className="replay-partner-card"><span>This replay is brought to you by</span><img src={artwork} alt={name} width="392" height="98" /></span>;
}
