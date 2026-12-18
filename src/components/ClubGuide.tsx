import { useState } from 'react';
import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import { clubCulture } from '../data/clubCulture';
import { allStockClubs } from '../data/competitions';
import { clubThemeProperties } from '../game/clubTheme';
import { kitSides } from '../game/clubVisuals';
import type { Team } from '../types/basketball';
import { ClubWordmark } from './ClubWordmark';
import { TeamLogo } from './TeamLogo';
import { KitThumbnail } from './UniformImage';
import '../styles/club-guide.css';

function ClubProfile({ team }: { team: Team }) {
  // An expansion club can reuse a franchise slot in a completely different city.
  const stock = allStockClubs.find(club => club.id === team.id);
  const culture = stock && stock.city !== team.city ? undefined : clubCulture(team.id);
  const colours = [team.primaryColor, team.secondaryColor, team.tertiaryColor].filter(Boolean).join(', ');

  return <div className="club-guide-profile">
    <div className="club-guide-crest">
      <TeamLogo club={team} teamId={team.id} teamName={team.name} logoSrc={team.logoUrl} size={136} decorative />
      <span className="club-guide-colours" role="img" aria-label={'Club colours ' + colours} title={colours} />
    </div>
    <h3 className="club-identity-title"><ClubWordmark team={team} /></h3>
    <div className="club-guide-stands">
      <strong><MapPin aria-hidden size={16} />{culture?.arena ?? team.city}</strong>
      <p>{culture?.tradition ?? team.playStyle}</p>
    </div>
    <div className="club-guide-kits">
      {kitSides.map(side => <figure key={side}>
        <KitThumbnail team={team} side={side} />
        <figcaption>{side === 'alternate' ? 'Third' : side}</figcaption>
      </figure>)}
    </div>
  </div>;
}

export function ClubGuide({ teams, userTeamId }: { teams: readonly Team[]; userTeamId: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState(userTeamId);
  if (!teams.length) return null;

  const index = Math.max(0, teams.findIndex(team => team.id === selected));
  const team = teams[index];
  const step = (delta: number) => setSelected(teams[(index + delta + teams.length) % teams.length].id);
  return <details className="panel club-guide" aria-label="Club guide" onToggle={event => setOpen(event.currentTarget.open)}>
    <summary>Club guide <span aria-hidden>{teams.length} clubs</span></summary>
    {open && <div className="club-branded" style={clubThemeProperties(team)}>
      <div className="club-guide-toolbar">
        <div className="club-guide-picker">
          <button type="button" onClick={() => step(-1)} aria-label="Previous club" disabled={teams.length < 2}><ChevronLeft aria-hidden size={19} /></button>
          <select aria-label="Choose club" value={team.id} onChange={event => setSelected(event.target.value)}>
            {teams.map(club => <option key={club.id} value={club.id}>{club.name}{club.id === userTeamId && ' · Your club'}</option>)}
          </select>
          <button type="button" onClick={() => step(1)} aria-label="Next club" disabled={teams.length < 2}><ChevronRight aria-hidden size={19} /></button>
        </div>
        <span>{team.nation} · Founded {team.foundedYear}</span>
      </div>
      <div aria-live="polite" aria-atomic="true"><ClubProfile key={team.id} team={team} /></div>
    </div>}
  </details>;
}
