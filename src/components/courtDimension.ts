import { readLocalPreference, writeLocalPreference } from '../game/localSave';

export type Dimension = '3d' | 'flat';
const preference = 'hardwood-court-dimension';
const answers = new Map<boolean, boolean>();

/** Whether this computer can draw the 3D court. `well` also asks for a real graphics card rather than one imitated in software. */
export function canDraw3D(well: boolean) {
  const known = answers.get(well);
  if (known !== undefined) return known;
  let able = false;
  try {
    const context = document.createElement('canvas').getContext('webgl2', { failIfMajorPerformanceCaveat: well });
    able = !!context;
    if (context && well) {
      // Browsers do not always own up to drawing in software, so look at the name of the driver too.
      const detail = context.getExtension('WEBGL_debug_renderer_info');
      const driver = String(context.getParameter(detail ? detail.UNMASKED_RENDERER_WEBGL : context.RENDERER));
      able = !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(driver);
    }
    // Browsers allow only a few live 3D pictures. Hand this one straight back.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* An old or locked-down browser keeps the flat court. */ }
  answers.set(well, able);
  return able;
}

// A failed graphics probe is cached only until the player explicitly retries.
export function retry3DCheck() {
  answers.clear();
  return canDraw3D(false);
}

/** The player's own choice, or undefined when they have never made one. */
export function chosenDimension(): Dimension | undefined {
  const saved = readLocalPreference(preference);
  return saved === '3d' || saved === 'flat' ? saved : undefined;
}
/** Which court is showing, and how to change it. `chosen` is false when 3D had to give up by itself. */
export type CourtQuality = { lite: boolean; setLite: (lite: boolean) => void };
export const savedLite = () => readLocalPreference('hardwood-3d-lite') === 'true';
export const saveLite = (lite: boolean) => writeLocalPreference('hardwood-3d-lite', String(lite));
export type CourtView = readonly [Dimension, (value: Dimension, chosen: boolean) => void, CourtQuality?];
export const chooseDimension = (value: Dimension) => writeLocalPreference(preference, value);

/** Without a choice: 3D on a computer that can draw it well, unless motion is reduced, where a flat diagram reads better. */
export function openingDimension(quiet: boolean): Dimension {
  const chosen = chosenDimension();
  if (chosen) return chosen === '3d' && canDraw3D(false) ? '3d' : 'flat';
  return !quiet && canDraw3D(true) ? '3d' : 'flat';
}
