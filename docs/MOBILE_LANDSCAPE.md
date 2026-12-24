# Hardwood Champions on a sideways phone

The mobile browser build supports both orientations. On a short, touch-first landscape screen (up to 1000 CSS px wide and 540 CSS px tall), the Career menu collapses just like the portrait mobile layout. Opening the menu or a detailed report still allows vertical scrolling; no screen is cut off merely to avoid scrollbars. The live scoreboard, controls and court use tighter spacing, with touch targets at least 44 CSS px high. Decorative bench artwork may be hidden on short landscape views but lineup and substitution controls remain accessible.

Do not lock orientation, disable pinch zoom or set the phone viewport to a desktop resolution. The same career is preserved when the phone is rotated. Large accessibility text sizes retain their existing more spacious match layout and visible report content. Mouse-driven desktop and TV layouts retain their own behavior.

## Acceptance
Browser emulation is a layout check, not proof of device graphics performance. Test rotated Android touch at 915×412 and 844×390 CSS px, including menu navigation, rotation back to portrait and back again, Coach Live/2D playback, match controls and tactic selections. Test real hardware separately on the S25 Ultra, low-powered Android/WebView and iOS. For 3D, the browser must support WebGL 2; use the 2D fallback on unsupported or slow devices rather than changing the match simulation.
