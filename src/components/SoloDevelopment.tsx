import { useState } from 'react';
import { skillLabels, type Skill } from '../game/playerSkills';
import { campSessions, pointsPerLevel, soloDevelopment, soloPlayer, soloTrainingWindow, trainSoloSkill, upgradeSoloSkill,
  xpPerLevel, type SoloCareer } from '../game/soloCareer';

const groups: { label: string; skills: Skill[] }[] = [
  { label: 'Scoring', skills: ['finish', 'paint', 'mid', 'corner', 'above', 'freeThrow'] },
  { label: 'Playmaking', skills: ['handle', 'pass'] },
  { label: 'Defence & rebounding', skills: ['perimeter', 'protect', 'offensiveBoard', 'defensiveBoard'] },
];

export function SoloDevelopment({ career, save }: { career: SoloCareer; save: (next: SoloCareer) => boolean }) {
  const [selected, setSelected] = useState<Skill>('handle');
  const [receipt, setReceipt] = useState<{ career: SoloCareer; text: string }>();
  const development = soloDevelopment(career);
  const window = soloTrainingWindow(career);
  const skills = soloPlayer(career).skills!;
  const progress = development.xp % xpPerLevel;
  const camp = window.phase === 'offseason';
  const capped = skills[selected]! >= 99;
  const label = skillLabels[selected];
  function apply(next: SoloCareer, source: string) {
    if (next === career || !save(next)) return;
    const updated = soloDevelopment(next);
    const levelUp = updated.level > development.level ? ` Level ${updated.level} reached. +${pointsPerLevel} skill points.` : '';
    setReceipt({ career: next, text: `${source} · ${label} ${skills[selected]} → ${soloPlayer(next).skills![selected]}.${levelUp}` });
  }
  return <section id="solo-development" tabIndex={-1} className="solo-development" aria-labelledby="solo-dev-title">
    <header>
      <div><p>Player development</p><h2 id="solo-dev-title">{camp ? 'Offseason training camp' : 'In-season training'}</h2></div>
      <div className="solo-level-meter" aria-live="polite">
        <strong>Level {development.level}</strong><span>{progress} / {xpPerLevel} XP</span>
        <progress aria-label="Progress to next level" max={xpPerLevel} value={progress}/>
      </div>
    </header>
    <div className="solo-dev-grid">
      <div className="solo-skill-board" aria-label="Player attributes">
        {groups.map(group => <fieldset key={group.label}><legend>{group.label}</legend>
          {group.skills.map(skill => <button type="button" aria-pressed={selected === skill} key={skill}
            aria-label={`Select ${skillLabels[skill]}, rating ${skills[skill]}`} onClick={() => setSelected(skill)}>
            <span>{skillLabels[skill]}</span><b>{skills[skill]}</b></button>)}
        </fieldset>)}
      </div>
      <div className="solo-workout">
        <h3>{label}</h3>
        <p>{camp ? `${window.remaining} of ${campSessions} camp sessions left before signing.` :
          career.halftime ? 'Training reopens after the final buzzer.' :
          window.remaining ? 'One individual workout available before tip-off.' : 'Workout complete for this fixture.'}</p>
        <button className="solo-primary" type="button" disabled={!!career.halftime || !window.remaining || capped}
          onClick={() => apply(trainSoloSkill(career, selected, window.key), `Training +${window.xp} XP`)}>
          {camp ? 'Complete camp session' : 'Complete workout'}</button>
        <small>{capped ? 'Maximum rating reached. Choose another skill to train.' :
          `+${Math.min(window.gain, 99 - skills[selected]!)} ${label.toLowerCase()} · +${window.xp} XP`}</small>
        <div className="solo-attribute-points"><strong>{development.points} skill {development.points === 1 ? 'point' : 'points'} available</strong>
          <button className="solo-quick" type="button" disabled={!!career.halftime || !development.points || capped}
            onClick={() => apply(upgradeSoloSkill(career, selected), 'Skill point spent')}>Spend 1 point</button>
          {!capped && <small>1 point raises {label.toLowerCase()} by 1.</small>}
        </div>
        <p className="solo-dev-receipt" role="status">{receipt?.career === career ? receipt.text : ''}</p>
      </div>
    </div>
    <footer>Earn 25 XP per game plus up to 15 XP from points, rebounds and assists. Every {xpPerLevel} XP earns a level and {pointsPerLevel} skill points. Overall rises by 1 per level up to 88.</footer>
  </section>;
}
