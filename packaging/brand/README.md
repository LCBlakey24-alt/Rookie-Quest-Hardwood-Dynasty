# Hardwood Dynasty library artwork

| Asset | Placement |
| --- | --- |
| library-capsule-600x900.png | Portrait Steam library capsule |
| library-hero-3840x1240.jpg | Steam library hero with space for the separate title logo |
| library-logo-1280x720.png | Transparent library title overlay |
| library-square-1024.png | Square library tile and source for platform-specific exports |

The macOS ICNS is in this folder. The official logo files are in `public/branding/hardwood-dynasty`; image copies of the crowned basketball are in `public/art`. The desktop ICO contains 16, 24, 32, 48, 64, 128 and 256 pixel versions. The web manifest uses the 192 and 512 pixel square PNGs. The square master can be adapted to a console storefront's current submission template.

The ICNS, the ICO and the web manifest PNGs carry the speed-stripes crowned basketball approved on 16 December 2026.

The capsule, the square tile and the title overlay carry the speed-stripes logo. `node packaging/brand/make-library-art.cjs` re-makes them: it places `public/branding/hardwood-dynasty/hardwood-dynasty-logo.svg` unchanged over a crop of the hero photograph (transparent for the overlay) and darkens only the photograph. It needs Playwright with Chromium, which is not a project dependency. The layouts are drafts until the owner approves them for a store page. The hero has no logo. See [the brand note](../../docs/BRAND.md).
