import { Award, LockKeyhole } from 'lucide-react';
import { abilityBadges, badgeStatus, type AbilityBadge } from '../game/playerBadges';
import { teamTrainingSkillLabels } from '../game/teamTrainingEffects';
import type { Player } from '../types/basketball';
import './player-ability-badges.css';

export function PlayerAbilityBadges({ player }: {player:Player}) {
  return <section className="gm-ability-badges" aria-label="Special ability badges">
    <p>Earn specialist badges through relevant training improvements and demonstrated match performance. Their small effects apply only in the right situation, never as extra overall ratings.</p>
    <div className="gm-ability-grid">
      {(Object.keys(abilityBadges) as AbilityBadge[]).map(key=>{
        const def=abilityBadges[key], status=badgeStatus(player,key);
        return <article className="gm-profile-card gm-ability-card" key={key} data-earned={status.earned}>
          <h3>{status.earned?<Award size={21} aria-hidden="true"/>:<LockKeyhole size={18} aria-hidden="true"/>}{def.name}</h3>
          <p><strong>{status.earned?'Earned':'In development'}</strong> · {def.evidence}</p>
          <progress value={status.evidence} max={def.target} aria-label={def.name+' progress'}/>
          <p>{status.evidence} / {def.target} · {status.trained?'Training requirement met':'Improve one targeted training skill'}</p>
          {!status.trained&&<p className="muted">{def.training.map(skill=>teamTrainingSkillLabels[skill]).join(' · ')}</p>}
          <p className="gm-ability-effect">{def.effect}</p>
        </article>
      })}
    </div>
  </section>;
}
