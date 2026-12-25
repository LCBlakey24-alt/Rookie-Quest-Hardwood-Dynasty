# Arena camera fitting and recorded replay access (candidate)

This is fictional in-game spending from the club arena fund, not a real purchase
or construction quotation. Under Arena Management → Permanent facilities →
Broadcast cameras, each package shows the currently installed and proposed angles,
venue limit, in-game cost and installation time. The existing 5,400-unit progressive
camera cost stays the same; camera-only purchases now require a seven-day board
review and signing. Low confidence or insufficient funding can halt the contract.
Signing pays once, then installation takes the quoted game days. Nothing unlocks
before installation; old saves with existing camera levels keep those investments.
Other facilities retain their present purchase route.

| Installed level | Cumulative new angle / capability | Minimum venue |
|---|---|---|
| 1 | Main sideline wide | Sports hall |
| 2 | Baseline corner | Sports hall |
| 3 | Courtside tight shot | Sports hall |
| 4 | Basket-side stations and director using these recorded views | Community arena |
| 5 | Reverse sideline | Community arena |
| 6 | Mounting and production infrastructure, no new angle | Regional arena |
| 7 | Backboard view | Regional arena |
| 8 | Production infrastructure, no new angle | Major arena |
| 9 | Overhead rig | Major arena |
| 10 | Championship production package, no new angle | Championship arena |

The physical layout draws on [FIBA's venue design guide](https://www.venueguide.fiba.basketball/vanue-design)
and the [NBA's example of alternative virtual broadcast angles](https://www.nba.com/news/virtual-reality-broadcasts-offer-different-view-western-conference-finals).
These references inform fictional choices, not licensed broadcast graphics or
a claim of regulatory approval. The simulation's fixed cameras reconstruct
recorded events in the virtual hall; there is no real-world video capture.

Every new match presentation stores a versioned camera entitlement from its
home venue and installed level as of that fixture date. Away matches use the
host's own equipment; neutral/unknown venues give only a basic main feed.
Older records use their historical fitting receipt, or a basic feed if none
is known. In replay, the selector and renderer both reject unavailable views,
including a stale preference. A new installation does not change an older
recording's entitlement. The 2D tactical diagram remains an explicit analytical
view, distinct from a physical 3D overhead rig. Live analysis may still use
the freely reconstructed camera views. Reverse sideline and backboard are
separate positions, not renamed copies of the main camera.

The camera fitting count influences the existing virtual hall render. Exact
model-by-model mounting, broadcaster-specific ownership/contract entitlements,
camera production staffing, press views and broadcast graphics remain future
work. No real broadcasters, sponsors, licensed brands or external services
are connected by this candidate.
