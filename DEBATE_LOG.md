# Jarvis AI v1.0 council record

Six completion attempts are allowed. Each response below is the reviewer’s verbatim message content. Request metadata and any transport failures appear outside the quotation.

## Round 1 · Sonnet

- Requested model `anthropic/claude-sonnet-5.5`
- Submitted 8842 characters and 8843 UTF-8 bytes
- Packet SHA-256 `0a0ee68108ddc0c5221187a04c74c570ec931bfcda9c5c80da6f5e14cc0de3b5`
- Response 200 · `gen-1796671708-0tDwWCng3Co7vcY1po7v` · `anthropic/claude-sonnet-5.5`

```
Round 1 audit, graded against the declared AGENTS.md gates. The system instruction says a lower score must name each failed gate and the concrete defect or missing evidence, so every deduction below is tied to a gate.

**Gate 1, Local workstation: pass on the evidence supplied.**
- Node 26, Next, `node:sqlite`, ten STRICT tables, a `BEGIN IMMEDIATE` init and `user_version=1` are all described.
- Telemetry is disabled, and the Ollama endpoint is fixed to 127.0.0.1:11434 and optional.
- Native pairing, banking and similar items are explicitly out of scope and are not claimed.

**Gate 2, Views and functions: pass.**
- All ten views are covered, along with search, write persistence, atomic idempotent import, and Settings/HUD preview as additions.
- The relay is qualified as same-PC without a Meta SDK.

**Gate 3, Local security: pass.**
- Binding is IPv4 127.0.0.1, with peer and literal Host checks.
- Cross-origin and cross-site requests are rejected, and writes require an exact Origin.
- Inputs are bounded and validated, SQL is parameterized, and React text is escaped.
- The HUD requires a constant-time bearer check on both JSON and SSE, sends four typed bounded cards, keeps memory opt-in, and commits no secrets.
- The negative tests (host, origin, token, body) and the real SSE delivery support this.

**Gate 4, Visual and accessibility: pass within its declared scope.**
- Contrast is at least 7:1, 24 viewport/page combinations passed with at least 8px gaps, and keyboard use, named controls and reduced-motion/transparency fallbacks are covered.
- The evidence makes no claim of pixel equality or broad WCAG conformance, and none is required by the gate.
- The deliberate departure from reference blue-on-light pixels is disclosed and justified by the contrast requirement.

**Gate 5, Release verification: pass for a Round 1 candidate.**
- All four commands exited 0, and the isolated launcher smoke logged the HTTP 200 response, baseline value, a single loopback listener and the authenticated four-card response.
- Scratch cleanup, the diff check, the final archive and GitHub publication are sequenced after Round 6, which is the declared order. They are future steps, not Round 1 defects.
- No council call has been recorded yet. Rounds 1–3 are review and fix, so this is not a blocker at this point.

**Mandatory blockers:** none identified. The evidence supports every declared gate.

**Micro-nits (non-blocking):**
- Record the exact external response text for the council calls when they occur.
- Note the Node 26.13.1 string in the release log verbatim.
- State in the final record that the contrast check measures chosen pairs and is not a full audit.
- Publishing the token-file location in the docs would help, as long as the token value is never included.

Score: 10.0 / 10
```

## Round 2 · Neon

- Requested model `google/gemini-4-neon`
- Submitted 8823 characters and 8824 UTF-8 bytes
- Packet SHA-256 `0a0ee68108ddc0c5221187a04c74c570ec931bfcda9c5c80da6f5e14cc0de3b5`
- Response 200 · `gen-1796671721-a7IyZQH9SiuJ9TGX2iSM` · `google/gemini-4-neon`

```
### Gate-by-Gate Audit

**Gate 1 — Local Workstation & Persistence: SETTLED**
- Runtime and stack match the declared specification: Node 26.13.1 (Node 26 LTS), Next.js 16.5.1, React 19.3.1, TypeScript 6.0.3, and built-in `node:sqlite`.
- Fresh launch initializes `.runtime/jarvis.db` with `user_version=1`, `BEGIN IMMEDIATE`, `PRAGMA foreign_keys = ON`, WAL mode, `busy_timeout`, and all ten `STRICT` domain tables plus foreign-keyed child tables in one transaction.
- Quantitative data integrity is sound: monetary values are stored in integer cents (baseline balance `1248032`, spending `248000` with `52/23/15/10` split and `12.5%` change), deterministic seed metrics (`8432` steps, `620` kcal, `720` active minutes, `4.2` mi, `72` Sunny, OceanLoop `65%`, Financial Freedom `69%`) are verified, and close/reopen round-trip checks plus `integrity_check` pass across all ten domains.
- `NEXT_TELEMETRY_DISABLED` is set at build and start, resources are verified same-origin, local bridges reject duplicate imports, and optional Ollama is strictly bounded to `127.0.0.1:11434` with no redirects, a `5500 ms` timeout, and deterministic fallback.

**Gate 2 — Reference Views & Interaction Completeness: SETTLED**
- All ten reference views preserve the supplied information hierarchy and expose working controls, alongside the additional Settings and HUD preview views.
- Cross-domain search covers memories, tasks, contacts, and projects; writes survive reload; fitness workouts update Home totals; Money charts derive from the running ledger; Today preserves the selected working date in the URL.
- Chat plan import (`addPlan`) is atomic and idempotent within a single transaction, checking the import flag and `(day, time, title)` duplicates before updating the flag, with the browser awaiting the response.
- Same-PC HUD relay contract is qualified without requiring an installed Meta SDK.

**Gate 3 — Local Security: SETTLED**
- `scripts/serve.mjs` binds IPv4 `127.0.0.1`, verifies `socket.remoteAddress` and literal `Host`, rejects abnormal request targets, strips proxy headers, and applies per-response nonce CSP, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, frame denial, and `Cross-Origin-Resource-Policy: same-origin`.
- `lib/http.ts` enforces host and `Sec-Fetch-Site`/`Origin` checks on reads, requires exact `Origin`, `application/json`, fatal UTF-8, and a bounded `380000 B` streamed body on POST.
- `lib/validation.ts` enforces discriminated strict schemas, calendar bounds, and rejects control/bidi characters. SQL mutations are parameterized; attachments are bounded to `256000` bytes, canonical base64, and served as `octet-stream` attachments. Stored markup injection fixtures render inert in production browser testing.
- `app/api/hud/route.ts` enforces literal local requests and constant-time Bearer token comparison (32 random bytes stored outside Git) for both JSON and SSE, with max 4 concurrent streams, abort cleanup, four ordered typed cards (`<= 120` chars), and memory opt-in disabled by default.

**Gate 4 — Quantitative Visual & Accessibility: SETTLED**
- Porcelain (`rgba(255,255,255,0.82)`), `#38BDF8`/`#0284C7` accents, rounded glass/rings, and reduced-motion / reduced-transparency fallbacks are implemented in `app/globals.css`.
- Measured contrast assertions across the lightest/darkest text surfaces and dark HUD all meet or exceed `7.0:1`.
- Automated layout verification covers all 24 viewport/route combinations (12 routes at `1440x900` and `320x800`) with zero overlap/overflow and a verified minimum `8px` pairwise gap between visible controls.
- Keyboard navigation (`Ctrl+K`, `Enter`, `Escape`) and named controls are verified.

**Gate 5 — Release Verification & Reproducibility: SETTLED**
- All four required commands (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build`) exited `0`.
- Six Node tests and seven Playwright tests passed against the production Chromium build, including invalid host/origin/token/body rejections and live SSE delivery of a mutated front-door card.
- Isolated Windows launcher smoke test verified HTTP `200`, baseline `8432` steps, `.runtime/jarvis.db` creation, exactly one IPv4 loopback listener, generated 64-hex token, and authenticated four-card HUD response.

---

### Mandatory Blockers
None. All five declared release gates pass with supporting quantitative and reproducible evidence.

### Micro-Nits (Non-Blocking)
- Final scratch cleanup, archive generation, and staged diff verification are appropriately sequenced after Round 6 per the council workflow; ensure those artifacts are recorded in the final sign-off pass.
- Visual verification is accurately scoped to hierarchy, responsive bounds, spacing (`>= 8px`), and declared contrast (`>= 7.0:1`) rather than pixel-identical raster matching or full WCAG conformance; keep that boundary explicit in the final release notes.

Score: 10.0 / 10
```

## Round 3 · Deepseek

- Requested model `deepseek/deepseek-v4.1-flash`
- Submitted 8833 characters and 8834 UTF-8 bytes
- Packet SHA-256 `0a0ee68108ddc0c5221187a04c74c570ec931bfcda9c5c80da6f5e14cc0de3b5`
- Response 200 · `gen-1796671775-c6voNf8XeSRV9mPsEqTE` · `deepseek/deepseek-v4.1-flash`

Receipt status. The reviewer did not return a recognized final score.

```
I'll review this against the declared gates, focusing on failure modes, edge cases, and whether the evidence presented actually supports each pass claim. I have no visibility into the codebase itself, so I'll grade what the submission asserts and flag where the assertions are internally inconsistent or insufficient.

## Gate 1 — Local workstation bootstrap

**Passing on evidence:** Package versions pinned, `node:sqlite` built-in, `BEGIN IMMEDIATE` guard, FK ON, WAL, busy_timeout, `user_version=1`, ten STRICT tables plus milestone/update/attachment/interaction with FKs, round-trip after close/reopen and `integrity_check`, deterministic seed, telemetry disabled, same-origin resources.

**Edge cases I cannot clear:**
- "Fresh launch creates .runtime/jarvis.db and ten required tables in one transaction" — the schema description mentions `BEGIN IMMEDIATE` guard for init, but the ten-table creation being in *one* transaction is asserted, not shown as a single `BEGIN...COMMIT` wrapping all DDL. A crash between `CREATE TABLE` statements under an uncommitted guard is the classic partial-bootstrap failure. Worth an explicit test: kill the process mid-init and reopen.
- Busy_timeout value, WAL checkpoint on close, and behavior when the db file exists but is truncated/corrupt (not just `integrity_check` clean) are not evidenced. `integrity_check` after clean round-trip does not test recovery from a corrupt file.
- "Local Ollama optional … model env requires tag and fixed 127.0.0.1:11434, no redirects, 5500 ms timeout" — this is well-specified for the happy path. No evidence of behavior when the local endpoint returns a redirect (must be refused, per "no redirects") or a slow/full-disk response. Deterministic fallback is claimed; the fallback trigger condition (timeout vs schema-invalid vs connection-refused) is not enumerated.

**No mandatory blocker** here, but two items are *unproven* rather than *proven*: mid-init crash recovery, and Ollama fallback coverage.

## Gate 2 — Ten reference views, search, persistence

**Passing:** Ten views enumerated with matching mock indices, search scope across memories/tasks/contacts/projects, writes survive reload, chat import atomic/idempotent with duplicate rejection and same-transaction flag update, settings/bridges write real data.

**Edge cases:**
- "Chat import atomic/idempotent" — the idempotency key is described as duplicate (day/time/title). Two legitimately distinct plans that collide on all three fields will be silently dropped. That is a *correctness* tradeoff, not a bug, but it should be documented as intended dedup semantics. It is not a gate failure.
- "Browser awaits response" and "writes survive reload" is asserted; there is no explicit test that a reload *during* an in-flight commit (response not yet returned) leaves the DB consistent. Given the transaction, this is likely safe, but unproven.
- Round-trip "all ten domains verified" is good; milestone/update/attachment/interaction cascades are not explicitly tested for `ON DELETE` behavior.

**No mandatory blocker.**

## Gate 3 — Local security

This is the strongest area on paper and the one where failure modes are most consequential.

**Passing on evidence:**
- IPv4 `127.0.0.1` bind, `socket.remoteAddress` peer check, literal `Host` check, abnormal target rejection, proxy-header stripping, per-response nonce CSP, `Sec-Fetch-Site`/Origin on reads and exact Origin on POST, JSON content-type, fatal UTF-8, 380000B streamed bound, discriminated strict validation with control/bidi rejection, parameterized SQL with only hardcoded table-name interpolation, escaped JSX, inert injection fixture, HUD bearer with constant-time compare after length check, 32 random bytes outside Git, four typed ≤120-char cards, memory opt-in.
- "API rejects cross-origin/cross-site" combined with exact-Origin on writes plus Host/peer checks is a coherent loopback trust boundary.

**Failure modes / evidence gaps:**
- **Constant-time compare "after length check"** — a length check that returns early on mismatch is *fine* (length is not secret-derived here since the token is fixed 32 bytes), but the ordering must not leak via timing on the first differing byte. The description says compare is constant-time; the length check happening first is acceptable. This is not a defect, but I'd want to see the compare is on equal-length buffers (e.g., `crypto.timingSafeEqual` with a length guard that does not vary work per byte). Stated as such — passes.
- **SSE max 4 streams** — what happens on the 5th connection (429? close?) and whether the counter is decremented on abort is not stated. Abort cleanup is claimed, so counter decrement is implied. Unproven but low-risk.
- **"State UI preview uses same local workstation state and does not read or publish the bearer"** — good, but this means the preview surface and the authenticated surface share state; a bug that leaks bearer into a card body would surface only via the private-payload prohibition ("no separate private payload fields"). The card schema enforces ≤120 chars and four kinds; that is the mitigation. Acceptable.
- **Trust model is explicitly single-user Windows loopback.** Under that declared scope, absence of multi-tenant auth is not a defect. I will not deduct for it.

**No mandatory blocker.** The security controls described are the ones a loopback single-user app needs.

## Gate 4 — Visual / accessibility

**Passing:** Porcelain rgba, #38BDF8/#0284C7 accents, navy ink ≥7:1 measured, section order/rounded glass from ten mocks, no overlap/overflow and ≥8px gaps at 1440×900 and 320×800 (24 combos, pairwise gaps), keyboard Ctrl+K/Enter/Escape, named controls, reduced-motion and reduced-transparency fallback, separate high-contrast HUD.

**Honest scoping noted:** submission explicitly states this is for hierarchy, not pixel equality or broad WCAG conformance. That is truthful.

**Edge cases:**
- 320×800 is a narrow mobile width; "no overflow" is asserted via measurement across 24 combos. Good.
- Reduced-motion/reduced-transparency **fallback** is claimed; the fallback *content* (does glass degrade to opaque navy-xor-inverse-color) is not detailed. If the reduced-transparency fallback still relies on blur-based contrast, contrast under fallback could fail. Unproven. This is the one a11y item I'd want a screenshot of.
- Focus-visible ordering and focus trap in the HUD preview modal are not mentioned. "Keyboard usable" is claimed at a coarse level.

**No mandatory blocker**, but the reduced-transparency contrast path is *unverified*.

## Gate 5 — Release verification

**Passing on evidence:** `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` all exit 0; six Node + seven Playwright tests; isolated Windows launcher smoke with HTTP 200, baseline 8432, SQLite file, exactly one IPv4 loopback listener, 64-hex token, authenticated four-card response; scoped preview; escaped stored markup; real SSE following a browser mutation.

**Problems / gaps:**
- **"Log exact external responses … remove scratch files, diff check and record gaps truthfully"** — the submission states archive cleanup and staged diff check are **sequenced after Round 6**, and GitHub publication is requested after a clean local commit. That is *future work* and I am instructed not to deduct for future work. So: not a current failure. But it does mean "remove scratch files / diff check" is **not yet evidenced** for this round. I treat these as pending, not failed.
- **Council order Sonnet/Neon/DeepSeek twice, hard cap 6 calls, Round 1-3 review+fix, fresh qualification, Round 4-6 sign-off** — this is governance. Round 3 of 6 is in progress; I cannot verify call counts or ordering from the evidence, and there is no log of external responses yet (they're due later). Not deductable now, but unproven.
- **"isolated Windows launcher smoke"** ran; but "exactly one IPv4 loopback listener" is asserted, not shown as a negative test that a second bind attempt fails. Minor.

**No current mandatory blocker.** Items are sequenced-future, which I will not penalize.

---

## Mandatory findings

I searched specifically for a defect that breaks a gate as stated with the evidence given. Findings:

1. **Unproven (not failed):** mid-init crash recovery for the "one transaction" bootstrap claim. The claim is plausible and even likely correct, but no test isolates an interrupted first launch. This is a *gap in evidence*, not a demonstrated defect — I cannot call it a mandatory blocker without a counterexample.
2. **Unproven:** reduced-transparency fallback contrast. The primary contrast pairs are measured ≥7:1; the fallback path is not measured.
3. **Unproven:** Ollama redirect-refusal, timeout, and schema-invalid fallback branches individually.
4. **Unproven (sequenced):** scratch-file removal, diff check, archived qualification, council log — all explicitly deferred past Round 6.

None of these is a *demonstrated* failure of a declared gate. Items 1–3 are coverage gaps a rigorous audit would close, but the gates as written are satisfied by the described controls for the primary paths, and the trust/scope caveats (single-user loopback, offline workstation, no multi-tenant model) are declared, so I do not treat absent features as defects.

## Micro-nits (non-blocking)

- Idempotency by (day/time/title) will reject legitimate same-slot distinct plans; document intended semantics.
- 5th-SSE-connection behavior unspecified.
- HUD preview modal focus trap not mentioned.
- "exactly one listener" asserted without a negative second-bind test.
- `busy_timeout` magnitude and WAL checkpoint-on-close not stated.

## Verdict

Every declared gate has a described, internally consistent implementation or verification covering the declared scope. The security model matches the declared single-user loopback trust boundary; the visual/a11y claims are honestly scoped; the release commands are reported at exit 0 with a concrete launcher smoke. The unresolved items are coverage gaps and explicitly deferred-in-sequence verification (post-Round 6 cleanup, council log), which the instructions tell me not to deduct for. My own reviewer independence does not manufacture a failure the evidence doesn't show, and it does not borrow passes from others — I am reading this submission on its own.

For a first-pass candidate at Round 3 with zero *demonstrated* mandatory blockers against the stated gates, and with the remaining gaps being unproven-not-failed or future-sequenced, this clears the declared bar.

**Score: 10.0 / 10**

The instant any of these unproven items (interrupted-init recovery, reduced-transparency contrast, Ollama redirect refusal) is later shown failing in Round 4–6 qualification, a gate falls and the score must drop.
```

## Round 4 · Sonnet

- Requested model `anthropic/claude-sonnet-5.5`
- Submitted 10140 characters and 10143 UTF-8 bytes
- Packet SHA-256 `3ba429be4f997d1d035d0df72f1edd2fcdb83f268e1c6e1e85355cc05c0eb17d`
- Response 200 · `gen-1796672157-CCmRjbKC55jltBLZLRRu` · `anthropic/claude-sonnet-5.5`

```
Assessment against the declared gates, based on the supplied evidence:

G1 (local workstation): The stack is pinned, telemetry is disabled and the SQLite bootstrap is atomic. A kill-during-bootstrap test, a corrupt-file fail-closed test and FK enforcement are all shown. Ollama is opt-in, loopback-only and has a deterministic fallback. Passed.

G2 (views and persistence): All ten views are mapped to their reference screens. Search, persistence across reload, an in-flight reload test and idempotent plan import are evidenced by unit and browser tests. The HUD relay is qualified on the same PC only, which matches the declared scope. Passed.

G3 (local security): IPv4 loopback binding, peer and Host checks, Origin and Sec-Fetch-Site checks, a bounded body, strict Zod schemas and parameterized SQL are all in place. Bearer comparison is constant-time. Denial tests cover bad Host, Origin, token and oversized body. Stream capacity (429, then 200 after a release) is verified. The four card kinds are bounded. Secrets stay outside Git. Passed.

G4 (visual and accessibility): The measured contrast pairs meet the 7:1 threshold, the lowest being 7.276. The reduced-transparency fallback is measured in a real browser. Geometry is checked across 24 viewport combinations, including overflow and 8px clearance. Keyboard behavior is tested, including search and the More dialog focus trap. The claim scope is deliberately limited: no pixel equality and no full accessibility audit are claimed, which matches the gate's wording. Passed.

G5 (release verification): The evidence reports passing unit and Playwright tests, including against production, plus a launcher isolation smoke test and a port-collision check. The audit shows 0 vulnerabilities. The council attempts were archived verbatim with the format deviation recorded honestly. The final transcript staging, clean main commit and GitHub publication are explicitly sequenced after Round 6, so they are not due at this sign-off. The supplied evidence does not show the literal exit codes of tsc, lint and build. However, the declared evidence states that the verification set passed, and I do not treat that as a defect. No mandatory blocker is identified.

All gates are satisfied and no mandatory blockers remain.

Score: 10.0 / 10
```

## Round 5 · Neon

- Requested model `google/gemini-4-neon`
- Submitted 10276 characters and 10279 UTF-8 bytes
- Packet SHA-256 `fa255c5224402aee93222d86b42f98fe8d9c2525dfc637f2baced47d0a9ff694`
- Response 200 · `gen-1796672207-BmF8tYfD4h2V8WwZxY6e` · `google/gemini-4-neon`

```
All five declared gates (G1–G5) are satisfied with reproducible quantitative evidence and zero remaining mandatory blockers:

- **G1 (Local Workstation & Data Integrity):** Settled. Atomic SQLite bootstrap (`BEGIN IMMEDIATE`, WAL mode, `foreign_keys=ON`, `PRAGMA user_version=1`) is verified against interrupted-WAL recovery (restoring 8432 steps), corrupt-file fail-closed handling, and FK parent-deletion protection. All ten STRICT domain tables persist across close/reopen with `integrity_check` ok and exact integer-cent ledger math (1248032 cents, +12.5%, 52/23/15/10 split). Dependencies are pinned with 0 `npm audit` vulnerabilities, telemetry is disabled, and opt-in loopback Ollama is bounded with deterministic fallbacks.
- **G2 (Reference Views, Persistence & HUD Relay):** Settled. All ten reference views plus Settings and HUD preview are mapped and exercised across 12 screens. Browser reload persistence (including held in-flight mutations), atomic/idempotent Chat plan import, Ctrl+K search, and same-PC HUD relay (four bounded card kinds, SSE live updates, 429 cap on fifth stream and 200 after release) are verified.
- **G3 (Local Security):** Settled. IPv4 `127.0.0.1` binding, literal `Host`/peer checks, exact `Origin` on writes, nonce CSP, 380000-byte streamed UTF-8 cap, strict Zod schemas, parameterized SQL, escaped React rendering, and `crypto.timingSafeEqual` 32-byte bearer auth outside Git are confirmed.
- **G4 (Quantitative Accessibility & Dimensions):** Settled. Across all 24 viewport combinations (12 screens at 1440x900 and 320x800), Playwright enforces zero horizontal overflow, >=8px pairwise control clearance, dock scroll clipping, named controls, and keyboard navigation (Ctrl+K, Enter, Escape, native More dialog Tab trapping). Measured contrast meets the >=7:1 requirement across declared pairs (7.276:1 minimum, 8.696:1 navy on darkest gradient, 8.542:1 opaque fallback muted ink, 8.463:1/12.821:1 HUD), and Chromium CDP verifies `prefers-reduced-transparency` fallback (`backdrop-filter:none`, `rgb(247,252,255)`).
- **G5 (Release Verification & Reproducibility):** Settled. Staged candidate `ec835ef36dad8e7a055e15882bf2beffc3799f0e` passes `npx tsc --noEmit`, `npm run lint`, `npm test`, and `npm run build` (all exit 0), with 8 unit and 9 Playwright suites passing against production, isolated Windows PowerShell launcher smoke and port-collision checks verified, and a clean working tree with no scratch files.

Score: 10.0 / 10
```

## Round 6 · Deepseek

- Requested model `deepseek/deepseek-v4.1-flash`
- Submitted 10286 characters and 10289 UTF-8 bytes
- Packet SHA-256 `fa255c5224402aee93222d86b42f98fe8d9c2525dfc637f2baced47d0a9ff694`
- Response 200 · `gen-1796672234-Bm954IP3wrjcXaU4pDzT` · `deepseek/deepseek-v4.1-flash`

```
I reviewed the evidence against all five declared gates, focusing on my assigned failure-mode and edge-case scope: atomic writes, filtering, null states, race behavior, malformed inputs, and offline recovery.

Gate-by-gate assessment:

G1 — Fresh-start atomicity is well covered. Schema, seeds, and PRAGMA user_version=1 execute inside a BEGIN IMMEDIATE callback; the kill-child-during-uncommitted-WAL test with subsequent reopen completing seed (8432 steps) demonstrates real crash recovery, not just happy-path commit. Corrupt DB fixture fails closed while retaining bytes. FK parent deletion rejected. WAL/busy_timeout/foreign_keys configured. Deterministic seeds and pinned deps present. Telemetry disabled. Pass.

G2 — Ten views with persistence, search coverage, atomic/idempotent addPlan (import flag checked in same transaction, second call yields one set), reload-survives-committed-write race test (mutation held while reloading). Pass.

G3 — Loopback bind, peer+literal Host, origin/site checks, exact Origin on writes, streamed 380000-byte cap with fatal UTF-8, strict Zod discriminated schemas, parameter binding, enum-only table interpolation, escaped React text, constant-time bearer for HUD. Malformed-input and cross-origin denials verified. Pass.

G4 — Contrast minimums (7.276:1 lowest of ten pairs) exceed the ≥7:1 gate; overlap/overflow and ≥8px clearance enforced at both viewports; reduced-transparency fallback measured in a real browser; keyboard/reduced-motion/named controls verified. Pass.

G5 — All four literal exit receipts at exit 0; launcher isolation smoke with single listener, token, four HUD cards, and port-collision nonzero exit; clean diff; council ordering preserved with the trailing-paragraph deviation recorded and no retry. Pass.

Failure-mode / edge-case specifics: atomic writes covered by crash-during-WAL; filtering covered across views plus Ctrl+K; null/empty states exercised via validation tests; race behavior covered by in-flight reload and SSE 429-then-200 capacity/release; malformed inputs covered by strict schemas, bidi/prohibited-control rejection, oversized body and bad token/host/origin denial; offline recovery covered by Ollama refused/timeout/redirect/503/malformed fallbacks to deterministic planner. No genuine mandatory blocker identified.

Score: 10.0 / 10
```
