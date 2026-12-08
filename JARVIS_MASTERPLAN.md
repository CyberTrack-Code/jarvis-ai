# Jarvis AI v2.0 masterplan

Jarvis is a single-user local Windows workstation. AGENTS.md defines the qualification and scoring gates. The ten references define the visual hierarchy, typography, rounded card geometry, spacing and powder-to-sky gradients. Desktop keeps the command rail. Portrait uses the bottom dock and reduced-height panels. Home, Chat, Today, Smart Home, Fitness, Money, Projects, Goals, Relationships and Notifications map to reference images 7, 1, 4, 3, 6, 5, 9, 10, 8 and 2 respectively.

## Streaming assistant

`POST /api/chat` sends start, progress, delta, tool, plan, problem and finish frames. Ollama and OpenRouter adapters assemble function-call fragments while forwarding real model text incrementally. The offline path sends words incrementally and provides calendar, finance, activity, memory, CRM, home and HUD operations through the same validated registry. Fourteen named operations from the release request are implemented. The registry also provides module reads and goal, notification and budget writes.

A chat run has a unique request identifier. A tool receipt and its local write share one transaction. Model proposals remain pending until approved in a separate transaction. Regeneration can read the original tool receipts and never repeats those effects. Stop cancels the transport and preserves text and committed receipts. The front end treats model Markdown and imported text as data. Images and external Markdown links are rendered without requesting external resources.

## Data and connectors

SQLite migrates version 1 to version 2 in a transaction. Chat runs, tool receipts, HUD cards, and semantic memory history are additive. Explicit facts and commitments receive tagged keys, confidence and supersession links. Search ranks token and concept matches locally. Briefing views use the local clock, schedule and financial data. The Windows overview uses a narrow query path for its live snapshots.

The loopback server checks peer, literal Host and request Origin. Requests and imports are bounded, and financial values are integer cents. CSV duplicate detection operates on the normalized statement. ICS events are stored as local start blocks. File import, model selection and live weather are user-controlled. The public weather connector sends only the chosen city and forecast coordinates. An optional OpenRouter model sends the current request, up to six earlier messages and the results of tools it requests. The default mode uses no cloud model.

The native Windows window wraps the same local HTML using WebView2. It limits navigation to the configured origin and does not expose host scripting. The browser preview uses the same local security policy. The HUD has its own live presentation and supports on-device recognition and local speech voices where available. Existing relay clients can keep the four-card v1 format. Request v2 for briefing and Windows telemetry.

The built-in Glanceable HUD Mode and authenticated loopback `/api/hud` SSE relay complete the Windows 11 workstation's glasses deliverable. Physical Meta smart-glasses pairing is outside that scope. Smart Home validates the modeled devices persisted in SQLite, with Windows system telemetry as a separate live connector.

## Qualification

The test suite checks persistence and v1 migration, chat token timing and stop, repeat-safe regeneration, model transport assembly, tool actions and approval, imports, desktop startup, keyboard interaction, and layout at both target sizes. The 10 reference views and the supplementary HUD and Settings use the same keyboard, layout and contrast requirements. WCAG AAA navy-ink readability supersedes the white-on-blue foreground of the Chat mockup. Navy `#08253a` measures 7.34–8.15:1 across the rendered sky-blue gradient stops. The sampled white-on-blue mockup points measure 2.04–2.89:1. Preserve the bubble silhouette and glossy sky-blue background while applying this intentional contrast correction. Review the fresh test and native-launch receipts against the acceptance gates before publication.
