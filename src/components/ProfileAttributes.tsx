import { useState } from 'react';
import { courtBands, preferredHandShare, spotRatings, type SpotRatings } from '../game/courtSkills';
import { derivePlayerRatingBreakdown } from '../game/playerRatingBreakdown';
import { coreProfileRatings, profileAttributeGroups, profileAttributeLabels, ratingLenses, roleKeys, type RatingLens } from '../game/profileRatings';
import type { OffensiveRole, PlayerSkills } from '../game/playerSkills';
import type { Player } from '../types/basketball';

type AttributeView = 'Core ratings' | 'Court Map';
const views: readonly AttributeView[] = ['Core ratings', 'Court Map'];

export function ProfileAttributes({ player, ratings, currentRole }: { player: Player; ratings: PlayerSkills; currentRole: OffensiveRole }) {
  const [view, setView] = useState<AttributeView>('Core ratings');
  const [lens, setLens] = useState<RatingLens>('Current role');
  const [bandIndex, setBandIndex] = useState(3);
  const core = coreProfileRatings(player, ratings);
  const relevant = roleKeys(lens, currentRole);
  const handGap = Math.abs(core.leftHandle - core.rightHandle);
  const mental = derivePlayerRatingBreakdown(player).mentality.ratings;
  const estimateLabels = { composure: 'Composure', leadership: 'Leadership', workRate: 'Work rate', consistency: 'Consistency', coachability: 'Coachability' };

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
            <strong>{core.hand.dominant === 'left' ? 'Left' : 'Right'}-hand dominant</strong>
            {' · '}{handGap}-point dribbling gap · {Math.round(100 * preferredHandShare(core.hand))}% preferred-hand tendency before pressure.
            {handGap >= 16 ? ' A good press can steer them onto the weaker hand.' : ''}
          </p>
          <details className="gm-profile-card gm-estimates">
            <summary>Scouting estimates: mentality</summary>
            <p>These estimates are not separate match-engine inputs.</p>
            <dl className="gm-core-list">
              {(Object.keys(mental) as (keyof typeof mental)[]).map((key) => <div className="gm-core-row" key={key}>
                <dt>{estimateLabels[key]}</dt><dd>{mental[key]}</dd>
              </div>)}
            </dl>
          </details>
        </>
      ) : (
        <CourtMap ratings={spotRatings(player, ratings)} bandIndex={bandIndex} setBandIndex={setBandIndex} />
      )}
    </>
  );
}

const positions: Record<keyof SpotRatings, [number, number]> = {
  rimLeft: [251, 93], rimCentre: [320, 57], rimRight: [389, 93],
  paintLeftBlock: [220, 112], paintLeftLane: [265, 148], paintCentre: [320, 176], paintRightLane: [375, 148], paintRightBlock: [420, 112],
  midLeftBaseline: [116, 64], midLeftElbow: [226, 225], midCentre: [320, 301], midRightElbow: [414, 225], midRightBaseline: [524, 64],
  threeLeftCorner: [65, 59], threeLeftWing: [114, 269], threeTop: [320, 351], threeRightWing: [526, 269], threeRightCorner: [575, 59],
};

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
        <svg className="gm-court-diagram" viewBox="0 0 640 410" aria-hidden="true">
          <rect x="26" y="30" width="588" height="356" rx="3" className="gm-court-floor" />
          <rect x="218" y="30" width="204" height="196" className="gm-court-paint" />
          <path d="M85 30 V114 A235 235 0 0 0 555 114 V30 M258 226a62 62 0 0 0 124 0 M286 386a34 34 0 0 1 68 0 M296 59h48" className="gm-court-lines" />
          <circle cx="320" cy="76" r="11" className="gm-court-lines" />
          {band.spots.map(({ id }) => {
            const [x, y] = positions[id];
            return <g key={id} className="gm-court-marker">
              <circle cx={x} cy={y} r="22" />
              <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="central">{ratings[id]}</text>
            </g>;
          })}
        </svg>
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
