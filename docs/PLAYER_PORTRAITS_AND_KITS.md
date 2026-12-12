# Portraits and club kits

Player profiles draw a small illustrated portrait from local vector layers. Season intakes get a versioned appearance seed from the career seed and player ID. The appearance seed lives on the player record: reloading, aging, developing or changing clubs does not reroll it. Stock players and older saves derive a consistent fallback from their ID. No extra match RNG, network requests or portrait image files are required.

Portrait features have independent seeded choices for skin tone, face shape, hairstyle, hair colour, facial hair, eyes, eyebrows, nose and mouth. Visual traits do not affect abilities. Keep the version-1 assets and recipe available when adding a new art style so older saved players don't unexpectedly change. Later, these same choices could drive a 3D rig or exported portrait without changing their identity.

## Photographic studio portraits

Career players carry a version-2 appearance: `{ version: 2, seed, detailSeed }`, plus an optional `reserve` index for an untouched original. Twenty-four photographic plates live in `public/art/portraits/reserve/` (full height 660 px, with 144 px thumbnails in `compact/`). A generated face starts from one plate, stamps donor eyes, nose and mouth from that plate's registered feature atlas, and then inverse-warps the whole photograph by seeded anatomy offsets, entirely offline in a canvas. The recipe is derived from the saved seeds at render time, so the recipe maths for an existing appearance must never change — a saved player's face has to come out identical in every session.

Eye donors never bring their brows: every plate is registered so brows end about 0.17 pupil spacings above the eye line, and the renderer fades the donor patch in across that bare skin (`BROW_CLEARANCE`/`LID_TOP` in `studioRenderer.ts`). That keeps the base photograph's own brows, in its own hair colour, on every face.

Each plate ships two donor variants per feature in `NN-features.webp`, and one more in `NN-features2.webp`. The third donors are only cast for careers whose portrait cohort carries `faces: 3` — set when a new career starts. Resumed careers keep the cohort they were saved with, so established faces never redraw; their renders never even fetch the `-features2` atlases.

To add more plates (or a dedicated set for another body of faces, such as staff): add the photographs, mark their landmarks in `scripts/portrait-landmarks.json`, run `scripts/portrait_studio.py` to cut the plates and two-variant atlases and write `src/data/studioGeometry.json`, then `scripts/portrait_studio_extra.py` for the third-donor atlases and `scripts/portrait_eye_retouch.py` to clear known donor hair locks. `test/career-portrait-assets.test.mjs` checks every shipped file's container and dimensions.

Retired players keep their saved faces when they join the staff. Other staff cards pair initials with an outfit for their current job. In **Staff → Club Staff → Staff outfits**, the GM can inspect the coaching polo, performance quarter-zip, scouting vest and front-office blazer. Each garment uses a bundled grayscale textile master with club dye, trim and crest applied separately. Unsigned candidates wear neutral garments. The wardrobe is derived from the current contract role and club identity on load. [Bristol staff outfit preview](art/staff-outfits.webp)

## Club strips

Open **Club kits** on the GM dashboard to inspect the home, away and alternate strips. Select **Edit kits**, choose a strip, then set its shirt and shorts colour, trim, pattern, chest text, wordmark font, number colour and outline. **Save kits** applies the design to this career. The custom-club setup uses the same editor before the job offer. The full-height preview shows both garments from the front or back.

Stock British home fronts use the nickname and away fronts use the city. The twelve club fonts are bundled with the game. Each strip inherits the club face unless it has its own lettering choice. The alternate defaults to the secondary club colour. Old saves still use their existing home and away design fields. A saved per-strip choice overrides only that strip.

The GM interface derives readable accents and dark surfaces from the club palette. Kit previews render the chosen colours. Text warns when a number is difficult to read or the home and away colours are similar. The optional automatic number colour chooses a light or dark ink. On roster portraits, the home jersey follows the club’s kit and the face follows the player’s saved appearance.

The offline production catalogue, team inventory, studio contrast results and league contact sheets are in [the uniform production report](uniforms/README.md).
