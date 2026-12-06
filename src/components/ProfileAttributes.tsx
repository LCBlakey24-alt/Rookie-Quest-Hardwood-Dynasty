import { canDunk, rimFinishingRatings, rimFinishLabels } from '../game/rimFinishing';
import { heightFeetInches, physicalProfile } from '../game/physicalProfile';
import { useState } from 'react';
import { CourtDiagram, courtPositions } from './CourtDiagram';
import { courtBands, dribblingHandLabel, preferredHandShare, spotRatings, type SpotRatings } from '../game/courtSkills';
import { coreProfileRatings, profileAttributeGroups, profileAttributeLabels, ratingLenses, roleKeys, type RatingLens } from '../game/profileRatings';
import type { OffensiveRole, PlayerSkills } from '../game/playerSkills';
import type { Player } from '../types/basketball';

type AttributeView = 'Core ratings' | 'Finishing' | 'Measurements' | 'Court Map';
const views: readonly AttributeView[] = ['Core ratings', 'Finishing', 'Measurements', 'Court Map'];

export function ProfileAttributes({ player, ratings, currentRole }: { player: Player; ratings: PlayerSkills; currentRole: OffensiveRole }) {
  const [view, setView] = useState<AttributeView>('Core ratings');
  const [lens, setLens] = useState<RatingLens>('Current role');
  const [bandIndex, setBandIndex] = useState(3);
  const core = coreProfileRatings(player, ratings);
  const relevant = roleKeys(lens, currentRole);
  const handGap = Math.abs(core.leftHandle - core.rightHandle);


  return (
    <>
      <div className="gm-attribute-toolbar">
        <div className="gm-profile-switcher gm-attribute-switcher" role="group" aria-label="Attribute views">
          {views.map((option) => <button type="button" className="gm-profile-button" key={option}
            aria-pressed={option === view} onClick={() => setView(option)}>{option}</button>)}
        </div>
        {view === 'Core ratings' && <label>Role highlights
          <select value={lens} onChange={(event) => setLens(event.target.value as RatingLens)}>
            {ratingLenses.map((option) => <option value={option} key={option}>
              {option === 'Current role' && currentRole !== 'Automatic' ? `Current role: ${currentRole}` : option}
            </option>)}
          </select>
        </label>}
      </div>

      {view === 'Core ratings' ? (
        <>
          <div className="gm-attribute-intro">
            <p><strong>25 core ratings</strong> · Skills out of 100, not shooting percentages.</p>
            <p>{relevant.length > 0 ? <><span className="gm-key-example" aria-hidden="true">◆</span> Relevant to this role. Highlights don’t change tactics.</>
              : 'No role highlights applied.'}</p>
          </div>
          <div className="gm-core-ratings">
            {profileAttributeGroups.map(({ title, keys }) => (
              <section className="gm-profile-card gm-core-group" key={title}>
                <h3>{title}</h3>
                <dl className="gm-core-list">
                  {keys.map((key) => {
                    const roleKey = relevant.includes(key);
                    return <div className="gm-core-row" data-role-key={roleKey ? 'true' : undefined} key={key}>
                      <dt>{profileAttributeLabels[key]}{roleKey && <span className="gm-sr-only">, relevant to this role</span>}</dt>
                      <dd>{roleKey && <span className="gm-key-example" aria-hidden="true">◆</span>}{core[key]}</dd>
                    </div>;
                  })}
                </dl>
              </section>
            ))}
          </div>
          <p className="gm-profile-note gm-hand-note">
            <strong>{dribblingHandLabel(core.hand)}</strong>
            {' · '}{handGap}-point dribbling gap · {Math.round(100 * preferredHandShare(core.hand))}% preferred-hand use before pressure.
          </p>
          {player.lastDevelopmentCamp && <section className="gm-profile-note" aria-label="Most recent camp">
            <strong>After Season {player.lastDevelopmentCamp.season} · {player.lastDevelopmentCamp.provider}</strong>
            {player.lastDevelopmentCamp.status === 'no-show' ? <p>Did not attend. No skill gain.</p> :
              <ul>{player.lastDevelopmentCamp.changes.map(({ skill, label, before, after }) =>
                <li key={skill}>{label}: {before === after ? `${before} · no gain` : `${before} → ${after}`}</li>)}</ul>}
          </section>}
          {!player.lastDevelopmentCamp && player.lastHandCamp && <p className="gm-profile-note">
            <strong>After Season {player.lastHandCamp.season} · Weak-hand camp:</strong>{' '}
            {player.lastHandCamp.hand === 'left' ? 'Left' : 'Right'}-hand dribbling {player.lastHandCamp.before} → {player.lastHandCamp.after}.
          </p>}
        </>
      ) : view === 'Finishing' ? (
        <Finishing player={player} traits={core} finishing={ratings.finish} />
      ) : view === 'Measurements' ? (
        <Measurements measurements={physicalProfile(player, core)} />
      ) : (
        <CourtMap ratings={spotRatings(player, ratings)} bandIndex={bandIndex} setBandIndex={setBandIndex} />
      )}
    </>
  );
}

function Finishing({ player, finishing, traits }: {
  player: Player; finishing: number; traits: ReturnType<typeof coreProfileRatings>;
}) {
  const body = physicalProfile(player, traits);
  const ratings = rimFinishingRatings(player, finishing, traits, body);
  const dunks = ['standingDunk', 'drivingDunk', 'contactDunk'] as const;
  const layups = ['standingLayup', 'drivingLayup', 'contactLayup'] as const;
  return <>
    <div className="gm-attribute-intro"><p>At-rim skill ratings out of 100, not shot percentages.</p></div>
    <div className="gm-core-ratings" aria-label="At-rim finishing ratings">
      <section className="gm-profile-card gm-core-group">
        <h3>Dunks</h3><dl className="gm-core-list">{dunks.map((finish) => (
          <div className="gm-core-row" key={finish}>
            <dt>{rimFinishLabels[finish]}{!canDunk(body, finish) && <small className="muted"> · Below reach</small>}</dt>
            <dd>{ratings[finish]}</dd>
          </div>
        ))}</dl>
      </section>
      <section className="gm-profile-card gm-core-group">
        <h3>Layups</h3><dl className="gm-core-list">{layups.map((finish) => (
          <div className="gm-core-row" key={finish}><dt>{rimFinishLabels[finish]}</dt><dd>{ratings[finish]}</dd></div>
        ))}</dl>
      </section>
    </div>
  </>;
}

function Measurements({ measurements: m }: { measurements: ReturnType<typeof physicalProfile> }) {
  const groups = [
    { title: 'Frame', rows: [
      ['Height', `${heightFeetInches(m.height)} · ${m.height} cm`], ['Weight', `${m.weight} kg`],
      ['Wingspan', `${m.wingspan} cm`], ['Standing reach', `${m.reach} cm`], ['Hand span', `${m.handSpan} cm`],
    ] },
    { title: 'Jump tests', rows: [
      ['Standing vertical', `${m.standingJump} cm`], ['Running vertical', `${m.approachJump} cm`],
      ['Max reach, standing jump', `${m.reach + m.standingJump} cm`], ['Max reach, running jump', `${m.reach + m.approachJump} cm`],
    ] },
    { title: 'Strength tests', rows: [
      ['Bench press, 5 reps', `${m.benchFive} kg`], ['Leg strength', `${m.legStrength} / 100`],
    ] },
  ];
  return <div className="gm-core-ratings" aria-label="Physical measurements">
    {groups.map(({ title, rows }) => <section className="gm-profile-card gm-core-group" key={title}>
      <h3>{title}</h3>
      <dl className="gm-core-list">{rows.map(([label, value]) => <div className="gm-core-row" key={label}>
        <dt>{label}</dt><dd>{value}</dd>
      </div>)}</dl>
    </section>)}
  </div>;
}

function CourtMap({ ratings, bandIndex, setBandIndex }: { ratings: SpotRatings; bandIndex: number; setBandIndex: (index: number) => void }) {
  const band = courtBands[bandIndex];
  return (
    <section className="gm-profile-card gm-court-view" aria-label="Court Map">
      <div className="gm-court-heading">
        <div>
          <p className="gm-profile-kicker">18 shot locations</p>
          <h3>Where they score</h3>
        </div>
        <div className="gm-profile-switcher gm-attribute-switcher" role="group" aria-label="Shot areas">
          {courtBands.map(({ label }, index) => <button type="button" className="gm-profile-button" key={label}
            aria-pressed={index === bandIndex} onClick={() => setBandIndex(index)}>{label}</button>)}
        </div>
      </div>
      <div className="gm-court-layout">
        <CourtDiagram>
          {band.spots.map(({ id }) => {
            const [x, y] = courtPositions[id];
            return <g key={id} className="gm-court-marker">
              <circle cx={x} cy={y} r="22" />
              <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central">{ratings[id]}</text>
            </g>;
          })}
        </CourtDiagram>
        <div className="gm-court-readout">
          <h4>{band.label}</h4>
          <dl className="gm-core-list">
            {band.spots.map(({ id, label }) => <div key={id} className="gm-core-row">
              <dt>{label}</dt><dd>{ratings[id]}</dd>
            </div>)}
          </dl>
          <p>Left and right are from the shooter’s view. These are ratings, not recorded shot percentages.</p>
        </div>
      </div>
    </section>
  );
}
