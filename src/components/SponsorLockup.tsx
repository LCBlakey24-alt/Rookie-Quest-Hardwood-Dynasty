import { sponsorFor } from '../data/sponsors';
import { useHeld } from './partnerDeals';

export function SponsorLockup({ owner, label }: { owner: string; label: string }) {
  // A club leads with the company it signed for its kit.
  const { front, badge, leg } = useHeld(owner), { name, artwork } = sponsorFor(owner, front ?? badge ?? leg);
  return <div className="sponsor-lockup">
    <small>{label}</small>
    <img src={artwork} width="136" height="38" alt={name} />
  </div>;
}
