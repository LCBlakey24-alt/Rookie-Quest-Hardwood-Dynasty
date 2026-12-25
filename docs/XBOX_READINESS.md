# Hardwood Champions: Xbox Series X|S readiness

Scope: the existing GM game, fictional clubs, ordinary keyboard/mouse and Gamepad API on the web and Windows desktop. This document does not announce an Xbox release, promise a date or claim certification. The current TypeScript/React/Vite + Three.js renderer and Electron wrapper are not a native Xbox console package. Public documentation does not establish that Electron or a general-purpose webview is a supported native Xbox runtime. Choose the supported rendering/runtime strategy with the ID@Xbox team before a costly port, and prove a small real console executable first.

## Implemented candidate: deliberate controller input and navigation

- Any connected standard-mapped pad can claim this single-manager UI with a fresh deliberate press after neutral. Idle pads and analogue drift cannot take ownership; other pads do not change an active manager's inputs.
- The active controller disconnects: if controller prompts are active, a playing live match pauses even when another pad remains attached. Subsequent input requires neutral followed by a new press. Window focus loss also disarms held controls. Reconnecting must never accept a held confirmation, accidentally sign a transfer, advance a date, or resume play.
- LB takes the manager to the current sidebar page, or its visible group toggle if collapsed. B returns to Dashboard even if the Front office group is folded; only the explicit safe Dashboard navigation action gets this exception, not hidden purchase controls. Keyboard text editing and pointer/normal navigation are unchanged.
- `test/controller-session.test.mjs` covers controller ownership, deadzone, disconnect/reconnect same slot, focus loss, invalid mapping and held-confirm prevention. `test/browser/xbox_controller_safety.py` exercises the real web entry point at 720p and 1080p using simulated standard-mapped pads; CI runs it. Record physical Xbox controller and native hardware results separately. Browser automation is not native platform certification.

## Next acceptance gates

1. **Portable game:** maintain existing seeded simulation and versioned standalone save data. Keep web/Electron storage and online identity separate from the future Xbox adapter. No save-schema changes or forced sign-ins to test this input slice. Preserve separate game accounts; define platform identity binding and cross-progress rules before exposing any native account links. Confirm current requirements, including per-user save ownership, sign-out, suspend/resume, offline/cloud conflicts and termination during write. Do not assume browser localStorage or Electron file IPC works on Xbox.
2. **Controller/TV UI:** all normal GM actions, named saves, scouting filters, market offers, training, club improvements, reports and match selection must work end to end with a real controller. Verify 720p/1080p/4K and physical TV distance; use a title-safe layout and configurable sizing/contrast, not a hard-coded web margin as certification proof. Keep match the primary view, no essential mouse hover, avoid scrolling where possible. Check keyboard, pointer and touch remain usable.
3. **Device and graphics:** register/enrol in ID@Xbox and obtain the appropriate GDK access; assess supported runtime choices, choose one, prove a single match with input, native rendering, stable frame pacing and local save on actual Series S and Series X. Keep optional 3D disabled/fallback where needed. Profile startup, CPU/GPU and memory; keep the deterministic league simulation independent of presentation. Build against a supported GDK/toolchain and produce the Xbox console XVC package, not the Windows PC MSIXVC or .exe.
4. **Native responsibilities:** approved platform sign-in/user selection, input disconnect, accessibility, save/restore and lifecycle tests; network/recovery and playtest account safety. Configure game-specific Microsoft Store metadata and identifiers through Partner Center only with the registered studio. Use official APIs, not fabricated browser shims. Certify native integrations and comply with applicable XR requirements, including input and save responsibilities. Consult current gated requirements once onboarded.
5. **Private playtest before launch:** use actual Xbox console build to run invited playtests, collect voluntary feedback and only necessary telemetry, document release/signoff. After retail publication, Partner Center sample redemption codes may be available under current promotional-code policy. Playtest review codes are a distinct mechanism. No paid code order or store submission without approval.
6. **Ringmaster reuse:** extract proven platform-agnostic controller-session behavior, accessibility and lifecycle contracts, fixture/test harness design and native adapter interfaces into a reusable module only after both games have compatible semantics. Ringmaster still requires independent rendering, saves and certification testing.

Official public references (24 Dec 2026):
- [Xbox Series X|S development](https://docs.xbox.com/paths/series-xs/overview)
- [Xbox managed package tutorial](https://docs.xbox.com/publishing/game-publishing/tutorial-xbox-managed/how-to-create-a-package)
- [XR-052](https://docs.xbox.com/publishing/certification/fma/xr-052) and [XR-115](https://docs.xbox.com/publishing/certification/fma/xr-115) — consult the current authoritative requirements rather than treating these web tests as proof of XR compliance.
- [Xbox December developer update](https://news.xbox.com/en-us/2026/12/02/making-easier-build-and-ship-games-xbox/)
- [Promotional codes](https://docs.xbox.com/publishing/game-publishing/publishing-processes/managed-creators/publishing-processes-promo-codes)

### Dialog cancellation regression (25 December 2026)

Controller B and Menu now request the same cancellable close operation as keyboard Escape,
rather than directly hiding a native dialog. Player and staff profile cancellation clears
the owning component state and returns focus to the original row, permitting immediate
reopen. A report's cancel handler discards unsent evidence and refuses to dismiss an
in-flight submission; required match decisions remain protected. The actual browser
test `test/browser/controller_dialog_safety.py` covers both profile types, repeated
B/Menu use, receipt pending and evidence discard at 720p and 1080p. This does not validate
a native console runtime or physical controller.
