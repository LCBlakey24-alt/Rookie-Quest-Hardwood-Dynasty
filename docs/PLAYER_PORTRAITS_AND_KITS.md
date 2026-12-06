# Portraits and club kits

Player profiles draw a small illustrated portrait from local vector layers. Season intakes get a versioned appearance seed from the career seed and player ID. The appearance seed lives on the player record: reloading, aging, developing or changing clubs does not reroll it. Stock players and older saves derive a consistent fallback from their ID. No extra match RNG, network requests or portrait image files are required.

Portrait features have independent seeded choices for skin tone, face shape, hairstyle, hair colour, facial hair, eyes, eyebrows, nose and mouth. Visual traits do not affect abilities. Keep the version-1 assets and recipe available when adding a new art style so older saved players don't unexpectedly change. Later, these same choices could drive a 3D rig or exported portrait without changing their identity.

Each stock club has a named kit pattern and a contrasting default away body colour. The player's jersey uses the current club strip and is not a face layer. Open Home & away kits on a club offer or the GM dashboard to see the shirt and shorts. The custom-club editor lets a GM select a pattern, set home and trim colours using the club inputs, and choose the away colour separately. The kit definition is previewed live, transferred to the offer, and saved only on acceptance. This is a template editor, not a freehand kit painter, and the preview is not yet used in a 3D match.

## Presentation pass

The same portrait appears as a small roster thumbnail and a larger profile headshot, with per-style hair texture and layered skin/jersey shading. The kit preview has front/back views, template number 24, club lettering, piping and fabric details. Front/back is a view control, not a persistent kit setting; the selected kit and portrait seed are unchanged by the polish.
