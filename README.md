# Jarvis AI

A local-first Windows 11 command hub with a glanceable HUD preview and an authenticated relay API. Jarvis keeps its calendar, chat memory, activity, ledger, projects, goals, contacts, device states and inbox in `.runtime/jarvis.db`.

## Open the workstation

Install Node.js 26 LTS (26.13 or later), then run this from PowerShell.

```powershell
.\launch-jarvis.ps1
```

The first launch installs the locked packages, builds the app, opens `http://127.0.0.1:4317`, and seeds a new database. Keep the terminal open while Jarvis is running. Press Ctrl+C to stop it. Use `-NoBrowser` for a terminal-only start, `-Port 4318` to choose another port, and `-SkipBuild` with an existing production build.

Home, Fitness and Money use the local clock. Today initially shows the June 22–28 demonstration week. Select **This Week** for the current calendar or add a Chat plan to jump to its scheduled date. Settings accepts local weather observations and normalized JSON imports with examples for each data bridge. Smart Home writes to modeled device state. Money uses manual ledger records. Relationship messages and calls are stored as local interactions. On-device voice requires a compatible browser with the English speech pack installed.

The default planner runs inside Jarvis. To use an already installed Ollama model, set `JARVIS_OLLAMA_MODEL` to the model tag before launch. Jarvis connects only to its fixed loopback address and falls back to the built-in planner on failure.

## Glasses HUD

Select **HUD Mode** in the top bar. The Windows host also serves a versioned JSON snapshot at `/api/hud` and updates as server-sent events at `/api/hud?stream=1`. A relay process on the same computer reads the generated credential from `.runtime/hud-token` and provides the `Authorization: Bearer` header. The token stays outside Git. The feed supplies four bounded cards for the next event, an explicitly shared memory, home alerts and the latest unread important notification. A native Meta phone/display relay and physical pairing are separate from this Windows component.

## Verify the workstation

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
```

The browser tests use installed Chrome on Windows, or set `JARVIS_TEST_BROWSER` to another Chromium executable. See the [masterplan](JARVIS_MASTERPLAN.md) for implementation scope and [council record](DEBATE_LOG.md) for independent reviews.
