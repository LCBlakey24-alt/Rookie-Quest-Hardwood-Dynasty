import { useState } from 'react';
import { skillLabels, type Skill } from '../game/playerSkills';
import { campSessions, pointsPerLevel, soloDevelopment, soloPlayer, soloTrainingWindow, soloUpgradeCost, trainSoloSkill, upgradeSoloSkill,
  workoutBlock, xpPerLevel, type SoloCareer } from '../game/soloCareer';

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
  const block = workoutBlock(career, development.workouts[selected] ?? 0);
  const step = block.completed + 1;
  const building = !camp && step < block.required;
  const capped = skills[selected]! >= 99;
  const label = skillLabels[selected];
  const price = soloUpgradeCost(career, selected);
  const cost = price === 1 ? '1 point' : `${price} points`;
  function apply(next: SoloCareer, source: string) {
    if (next === career || !save(next)) return;
    const updated = soloDevelopment(next);
    const awarded = Math.max(0, updated.spendable - development.spendable);
    const levelUp = updated.level > development.level ? ` Level ${updated.level} reached.` +
      (awarded ? ` +${awarded} skill ${awarded === 1 ? 'point' : 'points'}.` : '') : '';
    const rating = soloPlayer(next).skills![selected]!;
    const change = rating === skills[selected] ? `${step} of ${block.required} workouts toward ${rating + 1}` : `${skills[selected]} → ${rating}`;
    setReceipt({ career: next, text: `${source} · ${label} ${change}.${levelUp}` });
  }
  return <section id="solo-development" tabIndex={-1} className="solo-development" aria-labelledby="solo-dev-title">
    <header>
      <div><p>Player development</p><h2 id="solo-dev-title">{camp ? 'Offseason training camp' : 'In-season training'}</h2>
        <span>{development.nextOverallLevel
          ? `Overall ${development.overall} → ${development.overall + 1} at level ${development.nextOverallLevel} · ${(development.nextOverallLevel - 1) * xpPerLevel - development.xp} XP to go`
          : 'Overall 88 · Maximum reached'}</span>
      </div>
      <div className="solo-level-meter" aria-live="polite">
        <strong>Level {development.level}</strong><span>{progress} / {xpPerLevel} XP</span>
        <progress aria-label="Progress to next level" max={xpPerLevel} value={progress}/>
      </div>
    </header>
    <div className="solo-dev-grid">
      <div className="solo-skill-board" aria-label="Player attributes">
        {groups.map(group => <fieldset key={group.label}><legend>{group.label}</legend>
          {group.skills.map(skill => <button type="button" disabled={development.maxed} aria-pressed={!development.maxed && selected === skill} key={skill}
            aria-label={`${development.maxed ? '' : 'Select '}${skillLabels[skill]}, rating ${skills[skill]}`} onClick={() => setSelected(skill)}>
            <span>{skillLabels[skill]}</span><b>{skills[skill]}</b></button>)}
        </fieldset>)}
      </div>
      <div className="solo-workout">
        {development.maxed ? <>
          <h3>All attributes at 99</h3>
          <p>You’ve reached the maximum rating in every skill. Games still count toward your career XP and level.</p>
        </> : <>
          <h3>{label}</h3>
          <p>{camp ? `${window.remaining} of ${campSessions} camp sessions left before signing.` :
            career.halftime ? 'Training reopens after the final buzzer.' :
            window.remaining ? 'One individual workout available before tip-off.' : 'Workout complete for this fixture.'}</p>
          <button className="solo-primary" type="button" disabled={!!career.halftime || !window.remaining || capped}
            onClick={() => apply(trainSoloSkill(career, selected, window.key), `Training +${window.xp} XP`)}>
            {camp ? 'Complete camp session' : 'Complete workout'}</button>
          <small>{capped ? 'Maximum rating reached. Choose another skill to train.' :
            building ? `${block.completed} / ${block.required} workouts toward ${skills[selected]! + 1} · +${window.xp} XP per workout` :
            `+${Math.min(window.gain, 99 - skills[selected]!)} ${label.toLowerCase()} · +${window.xp} XP`}</small>
          <div className="solo-attribute-points"><strong>{development.spendable} skill {development.spendable === 1 ? 'point' : 'points'} available</strong>
            <button className="solo-quick" type="button" disabled={!!career.halftime || development.spendable < price || capped}
              onClick={() => apply(upgradeSoloSkill(career, selected), price === 1 ? 'Skill point spent' : `${price} skill points spent`)}>Spend {cost}</button>
            {!capped && <small>{skillLabels[selected]} {skills[selected]} → {skills[selected]! + 1} · {cost}</small>}
          </div>
        </>}
        <p className="solo-dev-receipt" role="status">{receipt?.career === career ? receipt.text : ''}</p>
      </div>
    </div>
    <footer>Earn 25 XP per game plus up to 15 XP from points, rebounds and assists. Every {xpPerLevel} XP earns a level and up to {pointsPerLevel} skill points while ratings can improve.{' '}
      {career.progression === 2 ? 'Each skill starts at one workout per +1. Every three gains add one workout to the cost. Paid upgrades follow the same steps separately. Camp gives up to +2.' : 'Overall rises by 1 per level up to 88.'}
    </footer>
  </section>;
}
