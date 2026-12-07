# Portraits and club kits

Player profiles draw a small illustrated portrait from local vector layers. Season intakes get a versioned appearance seed from the career seed and player ID. The appearance seed lives on the player record: reloading, aging, developing or changing clubs does not reroll it. Stock players and older saves derive a consistent fallback from their ID. No extra match RNG, network requests or portrait image files are required.

Portrait features have independent seeded choices for skin tone, face shape, hairstyle, hair colour, facial hair, eyes, eyebrows, nose and mouth. Visual traits do not affect abilities. Keep the version-1 assets and recipe available when adding a new art style so older saved players don't unexpectedly change. Later, these same choices could drive a 3D rig or exported portrait without changing their identity.

## Club strips

Open **Club kits** on the GM dashboard to inspect the home, away and alternate strips. Select **Edit kits**, choose a strip, then set its shirt and shorts colour, trim, pattern, chest text, wordmark font, number colour and outline. **Save kits** applies the design to this career. The custom-club setup uses the same editor before the job offer. The full-height preview shows both garments from the front or back.

Stock British home fronts use the nickname and away fronts use the city. The twelve club fonts are bundled with the game. Each strip inherits the club face unless it has its own lettering choice. The alternate defaults to the secondary club colour. Old saves still use their existing home and away design fields. A saved per-strip choice overrides only that strip.

The GM interface derives readable accents and dark surfaces from the club palette. Kit previews render the chosen colours. Text warns when a number is difficult to read or the home and away colours are similar. The optional automatic number colour chooses a light or dark ink. On roster portraits, the home jersey follows the club’s kit and the face follows the player’s saved appearance.
