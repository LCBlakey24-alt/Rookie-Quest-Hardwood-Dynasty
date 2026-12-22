import { UniformImage } from './UniformImage';
import { leagueForClub, type LeagueKey } from '../data/competitions';
import { sponsorPlacement } from '../game/kitPlacement';
import { sponsorFor } from '../data/sponsors';
import { resolveClubCrest } from '../game/resolveClubCrest';
import { clubCrestImage } from '../game/clubCrests';
import { clubTypeface } from '../game/clubTheme';
import { useId, useState, useRef } from 'react';
import {
  clubStrip,
  kitPatterns,
  kitSides,
  type KitPattern,
  type KitSide,
  type KitTeam,
} from '../game/clubVisuals';

export const kitMotifs: Record<KitPattern, string> = {
  plain: '',
  fade: 'M0 66H100V100H0Z',
  terrace: 'M0 78H20V69H40V61H60V69H80V78H100V100H0Z',
  spindle: 'M0 25 50 75 100 25V33L50 83 0 33Z',
  breakwater: 'M-8 31 3 16l110 64-14 17Z',
  crown: 'M0 36H100V55H0Z',
  pillars: 'M16 8H27V100H16ZM73 8H84V100H73Z',
  flare: 'M0 18 50 55 100 18V31L50 70 0 31Z',
  rivets: 'M0 9 12 9 36 100H25ZM88 9H100L75 100H64Z',
  herald: 'M50 0H100V100H50Z',
  bolt: 'M63 -10 33 46H55L33 100 74 36H54L78-10Z',
  outlaw: 'M19 4H22V100H19ZM34 4H37V100H34ZM49 4H52V100H49ZM64 4H67V100H64ZM79 4H82V100H79Z',
  fox: 'M0 1H100V31L50 42 0 31Z',
  tide: 'M0 53C31 25 57 76 100 46V65C69 85 32 49 0 71Z',
  dragon: 'M-8 73 105 14V29L-8 89ZM-8 94 105 35V43L-8 101Z',
  glacier: 'M39 3H61V100H39Z',
};

// Place the club's simplified mark as a sewn patch. A custom upload keeps its own colours.
export const makerMark = 'M0 7 6 0h10l-4 4H8L5 7Zm9 1 4-4h6l-4 4 4 4h-6Z';

export function shirtEmblem(team: KitTeam) {
  const saved = team.miniLogoUrl ?? team.logoUrl;
  const source = resolveClubCrest(team.id, team, saved, 'small') ?? clubCrestImage(team, 'small');
  return <image href={source} width="24" height="24" />;
}


export function ClubKits({
  team,
  player,
  selection,
  league,
}: {
  team: KitTeam;
  player?: { name: string; number: string };
  selection?: { id: string; onChange: (id: string) => void };
  league?: LeagueKey;
}) {
  const id = useId();
  const [view, setView] = useState<'front' | 'back'>('front');
  const [previewId, setPreviewId] = useState('');
  const playerId = selection?.id ?? previewId;
  const member = player ?? team.roster?.find((p) => p.id === playerId) ?? team.roster?.[0];
  const [expanded, setExpanded] = useState<KitSide>('home');
  const dialog = useRef<HTMLDialogElement>(null);
  const front = view === 'front';
  const placement = sponsorPlacement[league ?? leagueForClub(team.id)];
  const sponsor = team.kit?.sponsor === 'none' ? null : sponsorFor(team.id, team.kit?.sponsor);
  const emblem = shirtEmblem(team);
  const number =
    player?.number ?? (member && 'id' in member ? team.kit?.squadNumbers?.[member.id] : undefined) ?? '24';
  return (
    <div className="club-kit-studio">
      <div className="club-kit-perspective" role="group" aria-label="Kit view">
        {(['front', 'back'] as const).map((v) => (
          <button
            className="option-button"
            type="button"
            key={v}
            aria-pressed={view === v}
            onClick={() => setView(v)}
          >
            {v === 'front' ? 'Front' : 'Back'}
          </button>
        ))}
        {!front && !player && Boolean(team.roster?.length) && (
          <label className="kit-player-picker">
            Preview surname
            <select
              value={member && 'id' in member ? member.id : ''}
              onChange={(e) => (selection?.onChange ?? setPreviewId)(e.target.value)}
            >
              {team.roster?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="club-kits" role="group" aria-label={team.name + ' kits'}>
        {kitSides.map((side) => {
          const k = clubStrip(team, side);
          const plate = id + side;
          const name = side[0].toUpperCase() + side.slice(1);
          const word = (
            front ? k.wordmark : (member?.name.trim().split(/\s+/u).at(-1) ?? team.shortName)
          ).toUpperCase();
          const face = clubTypeface(team.id, k.font ? { base: '', font: k.font } : team.brand);
          const tailored =
            team.id === 'bristol-breakers' &&
            team.name === 'Bristol Breakers' &&
            k.pattern === 'breakwater' &&
            !k.font;
          const style = {
            fontFamily: '"' + face.family + '", sans-serif',
            fontWeight: face.weight,
            letterSpacing: face.tracking,
          };
          const partner =
            placement === 'badge'
              ? { x: 77, y: 108, w: 21, h: 17 }
              : placement === 'leg'
                ? { x: 153, y: 539, w: 64, h: 16 }
                : { x: 102, y: 266, w: 76, h: 19 };
          return (
            <figure
              key={side}
              data-team-id={team.id}
              data-kit-body={k.body}
              data-pattern={k.pattern}
              data-tailored-kit={tailored ? 'bristol' : undefined}
            >
              <svg
                viewBox="0 0 280 640"
                width="140"
                height="320"
                role="img"
                aria-label={name + ' kit: ' + kitPatterns[k.pattern] + ', ' + view + ' view'}
              >
                <defs>
                  <g id={plate}>
                    <UniformImage team={team} side={side} view={view} />
                  </g>
                  <path id={plate + '-arc'} d="M53 103 Q140 68 227 103" />
                </defs>
                <g id={plate + '-finished'}>
                  <svg
                    width="280"
                    height="347"
                    viewBox="0 0 280 347"
                    data-kit-garment="jersey"
                    stroke={k.trim}
                  >
                    <use href={'#' + plate} />
                  </svg>
                  <svg
                    y="347"
                    width="280"
                    height="293"
                    viewBox="0 347 280 293"
                    data-kit-garment="shorts"
                    stroke={k.trim}
                  >
                    <use href={'#' + plate} />
                  </svg>
                  {front && (
                    <g data-layer="crest" transform="translate(178 101)">
                      {emblem}
                    </g>
                  )}
                  {front && (
                    <g data-layer="crest" transform="translate(51 535) scale(1.08)">
                      {tailored && <g data-kit-woven-patch="">
                        <rect x="-2" y="-2" width="28" height="28" rx="3" fill={k.body} stroke={k.text} strokeWidth=".6" />
                        <rect width="24" height="24" rx="2" fill="none" stroke={k.trim} strokeWidth=".7" strokeDasharray="1.8 1.4" />
                      </g>}
                      {emblem}
                    </g>
                  )}
                  {front && team.kit?.maker !== 'none' && (
                    <path
                      data-layer="manufacturer"
                      transform="translate(78 96)"
                      fill={k.text}
                      d={makerMark}
                    />
                  )}
                  {front && sponsor && (
                    <svg
                      data-layer="sponsor"
                      data-placement={placement}
                      x={partner.x}
                      y={partner.y}
                      width={partner.w}
                      height={partner.h}
                      viewBox={placement === 'badge' ? '0 0 48 49' : '0 0 196 49'}
                      overflow="hidden"
                    >
                      {k.text === '#030405' && <rect width={placement === 'badge' ? 48 : 196} height="49" rx="4" fill="#121923" opacity=".88" />}
                      <image href={sponsor.artwork} width="196" height="49" />
                    </svg>
                  )}
                  <text
                    className="kit-lettering kit-wordmark"
                    data-layer="wordmark"
                    x={tailored && !front ? undefined : 140}
                    y={front ? 161 : 102}
                    style={
                      tailored && !front ? { fontFamily: 'Bristol Kit Serati', fontStyle: 'italic' } : style
                    }
                    textAnchor="middle"
                    fontSize={front ? 28 : 25}
                    fill={k.text}
                    stroke={k.body}
                    strokeWidth="2"
                    paintOrder="stroke"
                    textLength={word.length > 7 ? 144 : undefined}
                    lengthAdjust="spacingAndGlyphs"
                  >
                    {tailored && !front ? (
                      <textPath href={'#' + plate + '-arc'} startOffset="50%">
                        {word}
                      </textPath>
                    ) : (
                      word
                    )}
                  </text>
                  <text
                    className="kit-lettering kit-number"
                    data-layer="number"
                    x="140"
                    y={front ? 237 : 224}
                    textAnchor="middle"
                    style={tailored ? { fontFamily: 'Bristol Kit Fulbo' } : style}
                    fontSize={front ? 66 : 92}
                    stroke={k.outline}
                    strokeWidth="3"
                    fill={k.number}
                    paintOrder="stroke"
                  >
                    {number}
                  </text>
                </g>
              </svg>
              <figcaption>
                <strong>{name}</strong>
                <span aria-hidden="true" className="kit-swatches">
                  {[k.body, k.motif, k.trim].map((c, i) => (
                    <i key={i} style={{ backgroundColor: c }} />
                  ))}
                </span>
                <button
                  type="button"
                  className="kit-inspect"
                  aria-label={'Inspect ' + name.toLowerCase() + ' uniform'}
                  onClick={() => {
                    setExpanded(side);
                    dialog.current?.showModal();
                  }}
                >
                  Inspect
                </button>
              </figcaption>
            </figure>
          );
        })}
      </div>
      <dialog ref={dialog} className="kit-lightbox" aria-label="Uniform inspection">
        <header>
          <h3>
            {team.name} · {expanded === 'alternate' ? 'Third' : expanded === 'home' ? 'Home' : 'Away'}
          </h3>
          <button type="button" className="option-button" onClick={() => dialog.current?.close()}>
            Close
          </button>
        </header>
        <svg
          viewBox="0 0 280 640"
          width="280"
          height="640"
          role="img"
          aria-label={team.name + ' ' + expanded + ' ' + view}
        >
          <use href={'#' + id + expanded + '-finished'} />
        </svg>
        <button type="button" className="option-button" onClick={() => setView(front ? 'back' : 'front')}>
          {front ? 'Show back' : 'Show front'}
        </button>
      </dialog>
    </div>
  );
}
