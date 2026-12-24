# Match audio: current and next steps

The game already has four audio tracks and recorded effects in public/audio (authorized existing
assets). Earlier builds selected no music when a match was pending. The match scene now reuses
two existing tracks at a lower relative level under crowd and game effects, controlled by
the main music slider and a separate optional match music switch. Existing global mute,
background-window mute and effect/crowd sliders remain respected.

No new audio files are created in this change. Later add approved sound effects (shoe squeaks,
ball bounces, net/rim variations, whistles and crowd swells), and recordings of neutral
broadcast commentary with event-based timing. Example commentary categories: contested shot,
excellent defensive stop, fast break, lead change, quarter end, substitution and final score.
Use sparsity, priority and cooldown; never play before an event is shown or fabricate a player
name/event. Separate commentary level and mute. Use the Sound plugin for new recordings/music
unless the user has provided cleared, authorized existing files. Do not recreate protected tracks.
