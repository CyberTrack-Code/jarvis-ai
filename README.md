# Jarvis AI v2.0

Jarvis is a local-first Windows 11 workstation for calendar, chat, activity, money, projects, goals, relationships, simulated devices and notifications. Its SQLite data stays in `.runtime/jarvis.db`.

## Open Jarvis

Install Node.js 26 LTS (26.13+) and the .NET 11 SDK, then run `.\launch-jarvis.ps1` in PowerShell. The script builds and opens the native WebView2 desktop window. Use `-Browser` for browser preview, `-NoBrowser` to run the local server alone, `-Port 4318` to choose a different port, or `-SkipBuild` with an existing build. The default URL is `http://127.0.0.1:4317`.

## Chat and quick actions

Press **Ctrl+K** anywhere, including the HUD, to navigate, search the workstation or send a one-line request. In Chat, type **/** to browse commands. Try:

- `/brief`
- `/plan tomorrow`
- `schedule Deep Work at 9 AM tomorrow`
- `/log $18.50 Lunch under Wants`
- `/remember My jacket is in the garage.`
- `/hud Meet near the entrance`

Jarvis streams text and tool receipts as it works. Stop halts the current generation. A tool either commits its change and receipt together or rolls back both. A committed change remains when generation stops. Regenerate produces a new reply without replaying writes. Approve or decline model write proposals in Chat within ten minutes. Jarvis also saves explicitly stated preferences, profile facts and time-bound commitments locally, with confidence, tags and a history of superseded facts.

The default planner uses local commands and an optional installed Ollama model at its fixed loopback address. Set `JARVIS_OLLAMA_MODEL` to the model tag before launch. For **OpenRouter**, set `OPENROUTER_API_KEY`, optionally set `JARVIS_OPENROUTER_MODEL`, then choose OpenRouter in Settings. This opt-in can send the current request, limited recent conversation and selected tool results to the configured model. A locally recognized command can still execute without a provider. Browser recognition requires an installed on-device English speech pack.

## Connectors and HUD

- **Weather.** Set a city or region in Settings to opt in to Open-Meteo. Jarvis caches the last good snapshot for offline use. Clear the city to disable live lookups.
- **Money.** Import a CSV with Date, Description, and Amount or Debit/Credit columns. Negative amounts are expenses. Unclassified expenses use Needs.
- **Today.** Import and export `.ics` events. Reimports skip matching date, start and title. All-day events use midnight. Recurring events need an end date or count, a daily or longer interval and a maximum of 64 occurrences. Each file can add up to 500 events.
- **Smart Home.** Device controls use modeled local state. Windows telemetry reports CPU, RAM, battery or AC power, and the available audio device. Relationship messages and calls are local interaction records.
- **Glasses HUD.** The Windows preview offers Minimal Eye-Line, Navigation / Schedule, and Briefing. Use the mic to draft a command and Voice Replies to hear responses through an installed local voice. When browser on-device speech is unavailable, Windows recognizes a short, permission-gated recording and synthesizes replies locally. Same-PC relays can read the generated `.runtime/hud-token` and send an `Authorization: Bearer` header to `/api/hud?stream=1`. Add `version=2` for briefing and system telemetry. The Windows relay contract still requires a compatible client for physical Meta display pairing.

## Verify

```powershell
npx tsc --noEmit
npm run lint
npm test
npm run build
npm run build:native
.\launch-jarvis.ps1 -SkipBuild -NativeProbe -Port 4322
```

Playwright uses installed Chrome or Edge. Set `JARVIS_TEST_BROWSER` to use another Chromium executable. The [masterplan](JARVIS_MASTERPLAN.md) covers the trust and data contracts. The [council record](DEBATE_LOG.md) preserves the independent reviews.
