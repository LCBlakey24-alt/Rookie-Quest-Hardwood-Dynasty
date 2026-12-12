import { sponsorFor } from '../data/sponsors';

export function SponsorLockup({ owner, label }: { owner: string; label: string }) {
  const { name, artwork } = sponsorFor(owner);
  return <div className="sponsor-lockup">
    <small>{label}</small>
    <img src={artwork} width="136" height="38" alt={name} />
  </div>;
}
