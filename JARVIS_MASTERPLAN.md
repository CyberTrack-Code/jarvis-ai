# Jarvis AI

Jarvis is a single-user Windows workstation for planning, activity, cashflow, relationships and local smart-home state. A separate glanceable screen and token-authenticated loopback feed provide the display contract for a same-PC Meta glasses relay.

## Workstation

The top bar contains global search and the Glasses HUD toggle. Desktop keeps a persistent navigation rail. Portrait follows the reference order with a bottom dock and More navigation. Components share 82% white frosted surfaces, `#38BDF8` and `#0284C7` gradient accents, and dark navy text with a 7:1 floor. Widths of 320 and 1440 pixels, 8 px minimum control gaps and reduced-transparency and reduced-motion fallbacks are release gates.

| Screen | Reference | Local behavior |
| --- | --- | --- |
| Home | 7 | Weather, synchronized fitness counters, quick actions, goals banner and local data bridges |
| Chat | 1 | Deterministic conversation, recalled memories, structured plans and atomic Add To Calendar |
| Smart Home | 3 | Six persistent local device controls, shared thermostat and derived system health |
| Today | 4 | Fixed demo week on first view, date navigation and a live completion bar |
| Money | 5 | Integer-cent ledger, balance, category spending, manual deposits and transfers |
| Fitness | 6 | Animated metric ring, daily counters and workout history |
| Projects | 9 | Active and completed records, progress sliders, local timelines and files |
| Goals | 10 | Active and completed goals, progress sliders and milestone checklist |
| Relationships | 8 | Categorized CRM, status pills, locally logged interactions and event planning |
| Notifications | 2 | Read/unread, importance, dismiss and clear |

## Data and boundaries

The application uses Node's built-in SQLite library with strict tables, foreign keys, WAL and parameterized statements. The required tables are `memory_entries`, `schedule_events`, `chat_messages`, `fitness_logs`, `transactions`, `projects`, `goals`, `contacts`, `smart_home_devices` and `notifications`. Auxiliary tables track goal milestones, contact interactions, bridge receipts, weather and budget. Seed counters use the workstation's first-start date. The demonstrator calendar shows June 22–28, 2026. Live chat planning, wellness updates and HUD dates follow the workstation clock.

React renders plain text. Strict schemas reject unknown input, constrain values and bound payload size. The HTTP server admits only IPv4 loopback peers using its literal Host. The state API accepts same-origin browser traffic and checks Origin on writes. HUD additionally requires a random local bearer token and publishes sanitized, length-bounded cards through JSON or server-sent events. A saved memory reaches the HUD only when explicitly shared. OpenRouter is available to the council script alone.

Weather is an editable local snapshot. Oura, Health, Fitness, Cal AI, Quizlet and Cash App accept user-supplied normalized JSON export files. Device controls model local device state. Deposits and transfers are ledger entries. Chat stays local with a deterministic planner and can optionally use a locally installed Ollama model via IPv4 loopback. Voice uses a browser-installed on-device speech model when available. Relationship messages and calls are stored as interaction records. The HUD is a verified Windows preview and relay contract. Native phone-to-glasses pairing and physical hardware qualification require a compatible relay and devices.

## Qualification

A production build, Windows launcher smoke test, SQLite and validation unit tests, and browser tests cover the reference flows, contrast, keyboard interaction, two viewport sizes, persistence and HUD trust boundaries. Council work follows the six attempts and exact model order in AGENTS.md. Reviewers identify mandatory failures against these declared gates and sign independently.

The qualification workstation ran Node 26.13.1. The fixed contrast checks measure the chosen text and background pairs, including the opaque reduced-transparency and dark HUD surfaces. The screenshots and pairwise layout checks cover reference hierarchy and responsive behavior. Accessible ink and the controls needed for live workflows produce visible differences from the source images.

SQLite uses a 4,000 ms busy timeout and WAL. The final connection close releases the live database. Retain the database and any WAL/SHM companion files together when diagnosing an interrupted or corrupt file. Newly initialized files become usable only after the complete schema and seed transaction commits. The test suite interrupts schema creation and verifies a clean reopen, and verifies that the application leaves an invalid database intact.

Chat calendar import treats an existing exact date, start time and title as the same block. Identical blocks can be added individually through Today when they represent distinct tasks. Projects, goals and contacts are retained as history parents. SQLite restricts parent deletion while related timeline, attachment, milestone or interaction records exist.

The HUD preview occupies its own screen and provides a named Exit HUD control. Dialogs use native modal focus behavior. The relay endpoint admits four simultaneous streams and returns HTTP 429 to a fifth. Disconnection releases its slot. The generated bearer lives in `.runtime/hud-token` by default.
