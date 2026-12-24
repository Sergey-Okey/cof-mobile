This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## COF Mobile design rule (mandatory for every UI/UX change)

Follow [COF Mobile · Open UI design standard](docs/OPEN_UI_DESIGN.md). The reference source is [21ar/open-ui](https://github.com/21ar/open-ui), pinned to 9cb21bdeb84792eefdb07a08a99145890113c048. Open UI is an interaction reference archive, not a component package: adapt the observed behavior natively and use COF's own design system, assets and theme. Do not copy entire foreign screens or silently redesign an approved screen.

Before implementing a visual or interaction change: choose a specific Open UI reference and an alternative constraint case, read its DESIGN.md and inspect relevant states/frames when available. Specify states, persistent layout anchors, commit/cancel and focus, motion, contrast and accessibility. If a reference is unavailable, state that explicitly rather than inventing its behavior. Map the reference to existing shared components and tokens in constants/theme.ts. Use native Expo/RN, Reanimated and existing compatible libraries; never introduce a WebView to reproduce a mobile screen.

**Non-negotiable COF rules:** no full-width backdrop, dark matte, opaque fill or extra backing under Header or the Timi composer. The user explicitly requested Telegram-style actual clear material on the bounded header islands and the rounded composer itself; use real iOS Liquid Glass only for these scoped surfaces, with a transparent fallback and no additional backing or decorative rim. Every native tab scrolls behind the common Header/navigation; Timi also scrolls behind its composer. Reserve measured heights as content padding rather than cutting off the viewport. Keep pushed-screen back headers as bounded, transparent overlay islands. Do not add unsolicited gradients, dark masks, edge highlights or duplicate optical layers. Only the approved Timi composer perimeter and existing auth effects retain their intended gradients. The sphere uses thin tag-colored data graph threads, not an edge gradient. Threads are soft quadratic curves driven by the existing spring, with clearance-limited curvature and exact endpoints. Threads join only immediate neighboring sphere points within the same tag; never bridge over another dot or cross threads in the visible projection. During free particle flight, bounce off the measured rounded bounds of both actual Header islands and the Timi composer, not the transparent container or its gap. Use native built-in effects or reusable approved primitives, not one-off layers. Keep the approved nav/tab layout, task square/habit circle distinction, content order, touch areas, light/dark theme and keyboard behavior. Prefer existing components before adding a new one.

**Approved baseline (24 Dec 2026):** the user confirmed the current native layout is correct. Freeze the transparent stacking geometry: real full-scene scrolling under Header and input/navigation, measured content insets, topmost bounded hit targets, no opaque backing or artificially clipped scroll areas, full-canvas Timi sphere and actual circular resting geometry. Do not revert to reserved header slots, clipped feed stages, duplicate material planes, or black masks. This is a mandatory invariant, not a suggestion. The theme-matched clear Liquid Glass tint is exactly 70% opacity (30% transparent pigment), use the dedicated lifted neutral glass tone in dark mode (never use the dark page/surface color directly), configured centrally in glassPolicy.ts; do not lower whole-view alpha, change the panel's form, spacing, motion, existing accent gradient or other screen design when tuning the pigment. Only a later explicit user decision may alter this approved baseline.

Every UI change must pass the design gate (npm run design:check), lint and typecheck, plus manual interaction review at narrow/wide sizes, in both themes, with keyboard/gesture interruption and reduced motion where applicable. A browser preview is not proof of actual iOS glass or touch behavior. Report referenced codes, changed files, checks and unverified device cases. Do not claim completion for a visual problem still reported by the user.

**Scroll policy:** every native scrollable region must explicitly set both showsVerticalScrollIndicator={false} and showsHorizontalScrollIndicator={false}. Never display a scrollbar or disable scrolling as a substitute. Clip panel contents only at the physical rounded outer boundary; keep internal scroll viewport flush with that boundary and put breathing room in content insets.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
