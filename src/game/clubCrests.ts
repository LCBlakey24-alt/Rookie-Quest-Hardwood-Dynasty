// Original two-tone silhouettes. The cut-outs survive at standings and scorebug size.
import { worldIdentities } from '../data/worldIdentity';
import { varsityMark } from './varsityMark';
import { blend, contrast } from './clubTheme';
import { seededDrawKey } from './competitionRules';
import type { Team } from '../types/basketball';

type Insignia = { names: string; body: string; detail?: string };
const insignias: Record<string, Insignia> = {
  furnace: { names: 'Foundry|Forge|Forgefront|Forges|Forjadores|Kiln|Lumbres|Talleres', body: 'M3 14h5l1-8h4l1 8h2l1-10h4l1 10h1l6-4v15H3z', detail: 'M9 23a7 7 0 0 1 14 0h-4a3 3 0 0 0-6 0z' },
  sentinel: { names: 'Sentinels|Centinelas|Watch|Vigías|Gárgolas|Garrison|Guardians', body: 'M4 11 14 3h6l8 8-1 12-7 6-2-12 7-4-9 1-9-1 7 4-2 12-8-7z', detail: 'm13 8 3-4 3 4-3 4z' },
  switchback: { names: 'Switchbacks|Caminantes|Wayfarers', body: 'm2 24 14-9-8-2 17-9h6L17 12l9 3-17 12H2z', detail: 'm3 9 8-5h6L7 10z' },
  stone: { names: 'Keystones|Marble|Granite|Canteros|Amber|Azulejos|Crest|Stonebreakers|Salinas', body: 'm2 11 7-7h14l7 7-14 18z', detail: 'M3 11h26v2H3zm6-5h2l5 14 5-14h2l-7 20z' },
  wind: { names: 'Northwind|Gales|Tramuntana|Alisios|Poniente|Fogline|Bruma|Mirage', body: 'M1 13h13L27 4h5l-8 11H11l-5 4H1zm5 9h13l10-6-7 10H3z', detail: 'm3 7 12-3-3 5H1z' },
  railhawk: { names: 'Railhawks', body: 'M1 9 17 12l6-7 8 3-7 4-3 8-11 7 4-8-12-4 9 1z', detail: 'm0 4 17 5-2 2L5 8zm20 5 4-2-1 3z' },
  rivet: { names: 'Riveters|Aceros|Cuchillas|Martillos', body: 'm4 7 9-5 15 11-7 7-6-5L7 29l-5-4 10-13z', detail: 'm15 7 4-1 6 5-3 2z' },
  summit: { names: 'Apex|Summit|Cumbres|Picos|Neveros|Timberline', body: 'm1 27 9-17 4 5 6-13 11 25z', detail: 'm20 10-4 8 4-2 4 3zM9 19l-3 5h8z' },
  harbour: { names: 'Harborlights|Harbour|Pharos|Beacons|Atalayas|Embarcaderos', body: 'm11 8 5-5 5 5v3h-1l2 13h4l3 3H3l3-3h4l2-13h-1z', detail: 'M14 9h4v3h-4zm-7 0L1 7v5zm18 0 6-2v5z' },
  wing: { names: 'Flight|Aviators|Gliders|Halcones|Vencejos|Kestrels|Foxfire|Falcons', body: 'm1 7 18 2 12-6-6 10-11 1 8 2-6 5-7-2 4 4-4 5z', detail: 'm4 9 11 3-1 2-8-2z' },
  crown: { names: 'Crown', body: 'm2 8 8 5 6-10 6 10 8-5-5 16H7zm6 18h16l-2 3H10z', detail: 'm13 16 3-4 3 4-3 4z' },
  tide: { names: 'Riptide|Breakwater|Mareas|Ripple|Gulf|Current|Isar|Confluence|Termas|Straits', body: 'M1 23C6 18 8 6 18 5c6-1 10 2 12 7-5-2-9 0-10 3-1 3 3 4 10 2-4 6-9 9-16 8-5-1-8-3-13-2z', detail: 'M5 27q6-3 12 0 6 2 11-1-4 5-12 4-6-3-11-1z' },
  comet: { names: 'Comets', body: 'M2 23 19 5a9 9 0 1 1 10 14L14 27l4-7-13 9 7-10z', detail: 'M20 9a5 5 0 1 1 7 7c1-4-1-7-7-7z' },
  district: { names: 'District|Monuments|Spire|Torres|Bastión|Palisade|Gárgola|Garrison Tower', body: 'M2 28v-9l7-4v10h2V8l6-6 4 7v16h2V13l7 4v11z', detail: 'M15 10h2v12h-2z' },
  frost: { names: 'Frost', body: 'm16 1 4 8-2 5 6-5 6 2-6 4-5 1 8 2 4 6-9-1-5-5 2 8-3 5-4-7 2-6-6 5-7-1 6-6 6-1-10-2-2-6 9 1 5 5-2-7z' },
  rider: { names: 'Outriders|Dunes|Canyons', body: 'm2 26 8-9 1-7 7-7-1 5 7-6 1 6 6 6-3 4-7-2-6 12H5l6-7z', detail: 'm20 11 5-1-2 3z' },
  trees: { names: 'Evergreens|Redwoods|Oaks|Cepas', body: 'm13 2 6 10h-4l7 8h-5l7 6h-9v4h-4v-4H1l7-6H3l7-8H6z', detail: 'm21 6 5 8h-3l6 7h-4l6 5h-5l-5-8 2-1-4-6z' },
  pick: { names: 'Goldrush|Stonecutters', body: 'M1 13q5-12 17-9l11 7-12-2-1 3-9 17-5-3 11-17q-6-1-12 4z', detail: 'm22 17 6 2 3 5-8 3-4-5z' },
  neon: { names: 'Neon|Relámpagos|Thunderheads', body: 'M20 1 4 17h10l-5 14L30 12H19l7-11z', detail: 'M3 7h8l-3 3H0z' },
  windmill: { names: 'Crosswinds|Aceñas|Helix|Cyclones|Spindles|Silk', body: 'M15 14 7 7l5-6 6 11zm4 0 8-8 5 6-11 6zm0 6 7 6-5 6-5-11zm-6-2-8 8-5-6 11-6z', detail: 'M13 16a3 3 0 1 1 6 0 3 3 0 1 1-6 0z' },
  launch: { names: 'Launch|Orbit|Halos', body: 'M7 23C11 13 19 7 30 3c-2 11-10 20-20 23l2-6z', detail: 'M19 13a2.5 2.5 0 1 1 5 0 2.5 2.5 0 0 1-5 0zM3 27l4-7 2 5-5 5zm2-12 6-3-4 5z' },
  bluff: { names: 'Bluff|Ceniza', body: 'M2 9h20l8 6-7 3-3 7-11 4 2-7-7-3z', detail: 'm5 12 16 1 3 2-15 1z' },
  brass: { names: 'Brass|Signal', body: 'm4 15 12-2L27 4v20l-11-6-3 1v5c0 6-11 8-11 0v-6l3-1v6c0 3 4 2 4-1v-4l-5 1z', detail: 'm25 12-5 3 5 2z' },
  mission: { names: 'Alamos|Arches|Porticoes|Patios|Bridge', body: 'M1 27v-8h3v-5h3l2-7 4 3 3-7 4 7 4-3 2 7h3v5h2v8H20v-6a4 4 0 0 0-8 0v6z', detail: 'M14 13h4v3h-4z' },
  compass: { names: 'Meridian|Meridians|Navigators|Voyagers|Wayfinders|Pioneers|Arqueros', body: 'M15 2h2v5a10 10 0 0 1 9 9h5v2h-5a10 10 0 0 1-9 9v4h-2v-4a10 10 0 0 1-9-9H2v-2h4a10 10 0 0 1 9-9zm1 8a7 7 0 1 0 0 14 7 7 0 0 0 0-14z', detail: 'm22 11-4 8-8 4 4-8z' },
  mosaic: { names: 'Mosaic', body: 'm16 2 6 6-6 6-6-6zM8 10l6 6-6 6-6-6zm16 0 6 6-6 6-6-6zm-8 8 6 6-6 6-6-6z' },
  freight: { names: 'Freight|Transit|Taller', body: 'M3 10 21 4l8 8-1 10-18 4-7-6zm4 2 6 5 11-3-4-5z', detail: 'm3 26 8 2 17-4-3 4-16 3z' },
  anchor: { names: 'Anchors|Dársenas|Astilleros', body: 'M12 8a4 4 0 1 1 8 0 4 4 0 0 1-2 4v3h6v3h-6v7c3-1 5-2 7-5l-2-1 7-5-1 9-2-1c-2 5-7 6-11 9-4-3-9-4-12-9l-2 1-1-9 7 5-2 1c2 3 5 4 8 5v-7H8v-3h6v-3a4 4 0 0 1-2-4zm4-2a2 2 0 1 0 .1 0z' },
  arc: { names: 'Arc|Vigía', body: 'M2 26C0 15 10 4 23 4h7l-5 6C13 8 7 16 6 26zm8-1c2-7 6-11 13-12l-3 5c-3 1-6 4-7 7z', detail: 'm22 21 5-4 3 4-5 5z' },
  dragon: { names: 'Dragons', body: 'm2 5 9 3 7-6-1 5 9-1-3 4 8 4-4 5-8-2-5 4v8l-8-6-3-7 3-4z', detail: 'm16 11 6 1-4 2z' },
};
const byName = new Map(Object.entries(insignias).flatMap(([key, value]) => value.names.split('|').map(name => [name.toLowerCase(), key] as const)));

const outlines = [
  'M16 5h64l7 9v37c0 19-17 31-39 41C26 82 9 70 9 51V14z',
  'M48 4 84 14l4 31c1 18-18 34-40 47C26 80 7 63 8 45l4-31z',
  'M24 6h48l18 20v37L48 92 6 63V26z',
  'M48 4 86 24v47L48 92 10 71V24z',
  'M16 7h64v54L62 81l-14 9-14-9-18-20z',
  'M48 5a42 42 0 1 1 0 84 42 42 0 0 1 0-84z',
  'M12 11 48 4l36 7v40c0 13-7 24-17 30l-19 9-19-9c-10-6-17-17-17-30z',
  'M25 5h46l16 17-4 43-35 26L13 65 9 22z',
];

export type CrestClub = Pick<Team, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor'> & Partial<Pick<Team, 'tertiaryColor'>>;
export type CrestVariant = 'badge' | 'small' | 'mono';

function pigment(raw: string, fallback: string) {
  return /^#[0-9a-f]{6}$/i.test(raw) ? raw : fallback;
}

const clubCodes = new Map(Object.values(worldIdentities).map(([name, code]) => [name, code]));

export function clubInsignia(name: string) {
  const nickname = name.replace(/ College$/, '').trim().split(/\s+/).at(-1)?.toLowerCase() ?? '';
  return byName.get(nickname) ?? (clubCodes.has(name) ? 'varsity' : undefined);
}

const header = '<svg xmlns="http://www.w3.org/2000/svg" data-club-crest="1"';
export const clubCrestPrefix = 'data:image/svg+xml,' + encodeURIComponent(header);

// The orbital trail and clipped ball share the same silhouette from header to table.
function orlandoComet(variant: CrestVariant, field: string, ink: string, light: string) {
  const comet = 'M7 67c13-18 25-28 41-35 2-10 10-17 21-17 13 0 22 10 21 22-1 11-10 19-22 20C52 67 32 77 7 83l20-16L4 76l30-25z';
  const seam = 'M63 20c-4 5-6 10-6 16l-5 2c0-8 4-15 11-18Zm8 1c7 1 12 6 14 12-7-1-13-4-18-8Zm-8 9c5 5 12 8 21 9-2 7-9 12-17 12-4-6-5-13-4-21Zm-7 13 5-2c0 4 1 8 3 11l-12 6 4-7-27 14Z';
  if (variant === 'mono') return `<path d="${comet} ${seam}" fill-rule="evenodd" fill="#f4f4ed"/>`;
  const badge = variant === 'badge';
  return (badge ? `<path d="m48 4 36 12 7 24-9 29-34 23L9 72l-2-31 9-23Z" fill="${field}" stroke="${ink}" stroke-width="3"/><path d="M16 39 35 19l16-5-12 7z" fill="${ink}" opacity=".6"/>` : '') +
    `<path d="${comet}" fill="${ink}" stroke="${field}" stroke-width="4" stroke-linejoin="round"/><path d="${seam}" fill="${light}"/>` +
    (badge ? `<path d="m27 76 22-8-7 7 13-4-8 8-18 2Z" fill="${light}"/>` : '');
}

export function clubCrestImage(team: CrestClub, variant: CrestVariant = 'badge') {
  const motif = clubInsignia(team.name) ?? 'compass';
  const art = motif === 'varsity'
    ? { body: '', detail: 'M2 5H30L27 7H5ZM5 25H27L16 28Z' }
    : insignias[motif];
  const primary = pigment(team.primaryColor, '#4067a2');
  const secondary = pigment(team.secondaryColor, '#172132');
  const field = blend(secondary, '#0c131b', .52);
  let ink = primary;
  for (let step = 1; contrast(ink, field) < 3 && step <= 10; step++) ink = blend(primary, '#ffffff', step / 10);
  const light = blend(ink, '#ffffff', .82);
  if (team.id === 'nabl-orl' && motif === 'comet') {
    const xml = `${header} viewBox="0 0 96 96">${orlandoComet(variant, field, ink, light)}</svg>`;
    return 'data:image/svg+xml,' + encodeURIComponent(xml);
  }
  const frame = outlines[seededDrawKey(team.id, 'club-crest-frame-v1') % outlines.length];
  const code = team.shortName.replace(/[^A-Za-z0-9]/g, '').slice(0, 4).toUpperCase();
  const initials = motif === 'varsity' ? varsityMark(clubCodes.get(team.name)!, variant === 'mono' ? '#f4f4ed' : light) : '';
  let mark: string;
  if (variant === 'mono') {
    mark = initials + `<path d="${art.body} ${art.detail ?? ''}" fill-rule="evenodd" fill="#f4f4ed"/>`;
  } else {
    const full = variant === 'badge';
    const base = `<path d="${frame}" fill="${field}" stroke="${ink}" stroke-width="${full ? 4 : 7}"/>`;
    const icon = (initials || `<path d="${art.body}" fill-rule="evenodd" fill="${light}"/>`) +
      (art.detail ? `<path d="${art.detail}" fill-rule="evenodd" fill="${ink}"/>` : '');
    // Broad field division and an inset nameplate are reserved for the full crest.
    const division = full ? `<clipPath id="field"><path d="${frame}" transform="translate(3.8 3.8) scale(.92)"/></clipPath><g clip-path="url(#field)"><path d="M2 43 96 9v12L2 56Z" fill="${ink}" opacity=".22"/><path d="M2 58 96 24v2L2 60Z" fill="${ink}"/><path d="M1 71h94v22H1Z" fill="${ink}"/></g>` : '';
    const nameplate = full ? `<text x="48" y="81" fill="${contrast('#101923', ink) >= 4.5 ? '#101923' : '#fff'}" font-family="sans-serif" font-weight="900" font-size="11" letter-spacing="1.5" text-anchor="middle">${code}</text>` : '';
    mark = base + division + `<g transform="${full ? 'translate(18 8) scale(1.9)' : 'translate(13 12) scale(2.2)'}">${icon}</g>` + nameplate;
  }
  const xml = `${header} viewBox="${variant === 'mono' ? '0 0 32 32' : '0 0 96 96'}">${mark}</svg>`;
  return 'data:image/svg+xml,' + encodeURIComponent(xml);
}
