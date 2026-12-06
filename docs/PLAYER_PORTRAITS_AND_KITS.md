# Portraits and club kits

Player profiles draw a small illustrated portrait from local vector layers. Season intakes get a versioned appearance seed from the career seed and player ID. The appearance seed lives on the player record: reloading, aging, developing or changing clubs does not reroll it. Stock players and older saves derive a consistent fallback from their ID. No extra match RNG, network requests or portrait image files are required.

Portrait features have independent seeded choices for skin tone, face shape, hairstyle, hair colour, facial hair, eyes, eyebrows, nose and mouth. Visual traits do not affect abilities. Keep the version-1 assets and recipe available when adding a new art style so older saved players don't unexpectedly change. Later, these same choices could drive a 3D rig or exported portrait without changing their identity.

Each stock club has a named kit pattern and a contrasting default away body colour. The player's jersey uses the current club strip and is not a face layer. Open Home & away kits on a club offer or the GM dashboard to see the shirt and shorts. The custom-club editor lets a GM select a pattern, set home and trim colours using the club inputs, and choose the away colour separately. The kit definition is previewed live, transferred to the offer, and saved only on acceptance. This is a template editor, not a freehand kit painter, and the preview is not yet used in a 3D match.

## Presentation pass

The same portrait appears as a small roster thumbnail and a larger profile headshot, with per-style hair texture and layered skin/jersey shading. The kit preview has front/back views, template number 24, club lettering, piping and fabric details. Front/back is a view control, not a persistent kit setting; the selected kit and portrait seed are unchanged by the polish.

## Stock league art audit

- The early preview printed three-letter codes across the front for every team. Stock home fronts now use the team nickname and away fronts the city, in exactly the club's existing headline font. Back previews still show the club code and a sample number; they do not pretend to be personalised jerseys. Longer names are fitted inside the chest area.
- The previous away default used one hard luminosity cutoff. Some medium-bright home colours were close to the light default. Stock away defaults now use whichever light or dark fabric gives stronger separation. If contrast would hide a motif or piping, they get a readable fallback without changing the club palette. Explicit custom away colours remain as saved.
- Shorts and piping are clipped to the garment shape; collar and waistband seams now follow the silhouette. New portrait details are independently derived from the existing seed, so skin, hairstyle and facial-hair choices are unchanged.
- Future custom editor scope: separately editable home and away body/pattern/trim, a constrained club-font picker, fitted front/back text and clash feedback, all previewed before saving. No new controls are added in the stock art review.

The preview uses a longer shorts silhouette with a lower hem and matching full-length side panels. The display frame grows with the garment, rather than shrinking the shirt to fit. This applies to both kit sides and the custom-kit preview.

## Custom club palette and lettering

Base is the colour of large GM surfaces. Primary is the raw home shirt colour and the source of the active GM accent. Secondary supplies the home motif and a header tint; tertiary supplies kit piping. The GM theme preserves the chosen colours but derives a dark canvas and a readable accent when needed. A pale base does not turn the whole application white. Body text, warning colours and stat formatting stay neutral.

The club font comes from the twelve packaged headline families and applies to headings, the jersey wordmark and the jersey digits. The editor previews the GM theme and the kit immediately. The home and away fronts can use different patterns and chest text, and the digits can have different colours. Number outlines support Auto, None and Custom colour. An unreadable number or outline is adjusted in the rendered kit and flagged in preview; the actual choice remains in the save. Low home/away contrast displays a warning rather than blocking the edit. Returning from the club offer keeps the draft in the editor; only accepting creates or replaces a career.
