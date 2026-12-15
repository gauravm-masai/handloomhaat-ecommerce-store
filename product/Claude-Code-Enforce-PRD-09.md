# Claude Code | Enforce HandloomHaat PRD-09

Copy the task below into Claude Code from the repository root. Make PRD-09 available under product/ or attach it to the task. The implementation instructions below are separate from the product specification.

---

Implement PRD-09-AI-Governance-Guardrails-Data-Privacy.md as a mandatory, shared application boundary for every existing and future HandloomHaat AI interaction. Work in the current development branch and preserve ongoing development. Do not stop after producing a plan. Implement and verify the authorised work in small, reviewable steps.

## Scope and limits

1. Read PRD-09, CLAUDE.md, product/PRD-01 through PRD-08, engineering/Architecture.md, engineering/Low-Level-Design.md and engineering/Coding-Practices.md. Inspect the actual current implementation and repository instructions. If PRD-09 is attached, use it directly. If it is missing, request the file before assuming policy.
2. Leave ALL existing documentation untouched, including CLAUDE.md, PRDs, engineering documents, guides and wireframes. Do not rewrite unrelated code, discard work, reset a database, run catalogue imports, change user data, purge historical chats, deploy, enable live AI or send customer data to a provider. Implement code and tests locally. Use isolated fixtures and a test database only.
3. Apply PRD-09 to AI behaviour where older guidance conflicts. In particular never save stylist chat in chat_conversation or chat_message. Keep unticketed support transient. Persist only approved, minimised case history. Count actual generated colour previews in the shared 20 per IST day. Keep try-on separate at five.
4. Preserve stricter existing controls. If an unresolved requirement would broaden access or require unapproved data processing, leave that capability disabled, explain the conflict and continue independent work.

## Step 1 — Inventory before changing code

Inspect src/app, src/modules, src/lib, Prisma models and migrations, server actions, API routes, workers, scheduled tasks, streaming handlers, provider SDK imports, generated content, media handling, logs and test configuration. Identify which functions already exist and which are planned. Do not assume a module exists because the design mentions it.

Report a concise inventory in your response. Map each entry point to caller, approved purpose, allowed fields and tools, quota, retention, current checks and missing controls. Identify any potential legacy retention conflict without reading or printing private customer content. Continue with implementation.

## Step 2 — Shared server enforcement

Use existing Next.js, TypeScript, Prisma and authentication patterns. Prefer src/modules/ai for policy and orchestration and a single server-only provider adapter consistent with repository conventions. Reuse existing modules and avoid a parallel authentication, checkout or ticket system.

Implement a typed feature registry and a single controlled execution path. Each feature needs an explicit purpose, audience, field projection, permitted service operations, consent and age checks, quota bucket, retention class, validated output contract, safe fallback and disable control. Unknown purposes, tools, roles and actions are denied. No unrestricted default feature.

For each turn and each tool call:

1. Resolve the principal and active session on the server. Never accept model or client claims as authority. Require an active authenticated customer for interactive capabilities. Keep approved public content generation separate from private requests.
2. Check feature availability, input type, relevant consent and age before processing. Determine whether the request is within the permitted shopping or fulfilment purpose. Allow only approved, structured business intents. Handle unrelated content with fixed responses. For ambiguous requests ask a narrow clarification. Do not use a prompt or classifier as the only enforcement mechanism.
3. Use existing domain services that enforce resource ownership for the current actor and requested parent record. Apply those checks within the scoped read or write before retrieving data. A submitted order number never selects the customer. Do not retrieve an unrestricted record and rely on output masking. Use the same outward response for absent and inaccessible objects.
4. Pass only necessary, explicitly selected fields to approved tools. Separate generated instructions from untrusted text, images, documents and retrieved content. Do not expose generic database, URL, command, file or unrestricted staff operations. No cross-customer memory or shared private response cache.
5. Reserve daily usage atomically using the existing clock and Asia/Kolkata business date. Deduplicate retries and release failed reservations. Count one successful customer request, not every internal model step. New chats and reconnects must not reset usage.
6. Call an approved provider only through the server adapter. Use a deterministic fake provider for tests. Verify storage configuration and provider retention against the actual endpoint before any live enablement. If evidence is missing, keep real calls disabled. Do not substitute an unsupported parameter or claim zero retention.
7. Validate proposed output before release. Resolve references against current visible records. Render private order facts, money, fees, options and status from deterministic application data. Restrict output to approved shopping responses. Do not stream unchecked text or expose internal errors. Check the session again before returning delayed results.
8. AI may propose an action. The ordinary application must obtain explicit customer confirmation, revalidate role, ownership, choice, price and eligibility at commit, and ensure one effect per confirmed action. No model approval of refunds, role changes, payment decisions or fulfilment milestones.
9. Minimise event metadata. Do not retain prompts, responses, pictures, extracted attributes, embeddings, access data or provider payloads in diagnostics. Ensure cleanup on completion, cancellation, expiry, sign-out, consent withdrawal and account switch. Bound transient server work independently of browser events.

## Step 3 — Feature integration

- Start with authenticated catalogue recommendations and an own-order status read through the shared boundary. Reuse the current order and visibility services. Verify both with the fake provider before extending to other implemented features.
- Route existing interactive, media and background AI calls through the same protections. Protect photos before processing. Use PRD-06 for support separation, human handoff and ticket retention. Keep PRD-04 deterministic shipping independent of AI provider availability.
- If a feature has no implementation yet, provide its disabled policy entry, typed integration point and tests. Do not invent a completed customer feature or build unrelated screens.
- Add a repository check or automated architectural test that rejects direct provider calls outside the designated adapter. Include it in an existing validation path without rewriting documentation. Add a default-off feature control and a global pause. Keep non-AI functionality operational.
- Reuse existing content management for approved response copy. Mandatory safety checks must not be editable through free-text content. Never show a provider failure or private explanation to another customer.

## Step 4 — Verification

Implement T01–T12 from PRD-09 using synthetic fixtures. Include customers A and B, a guest, member and non-member, inactive account, staff actor and a fake provider that records only synthetic test payloads. Assert denied requests disclose no private fields and produce no unauthorised actions. Verify both provider inputs and rendered outputs. Check consent denial before photo processing, cancelled requests, stale responses, quota boundaries, ownership on related records, escalation and storage cleanup. Do not use real customer records, malicious payload collections or external services for these checks.

Read package.json and follow the actual project scripts. At the time of handoff these include npm run lint, npm run typecheck, npm run test:unit, npm run test:integration, npm run test:e2e and npm run build. Before database-backed tests confirm isolated test configuration and safe fixtures. Do not touch development or production data to make tests pass. Report blocked tests precisely and run independent checks. Inspect the final diff and verify that existing documents and unrelated changes remain untouched.

## Final response required

Return a short implementation report in chat, without creating or editing documentation.

- Files changed and the purpose of each change.
- Feature-by-feature status: enforced and tested, implemented but unverified, disabled, or not yet built.
- T01–T12 mapped to test names, commands run and actual results.
- Confirmation of scope restrictions, ownership enforcement, retention decisions and failure behaviour, supported by evidence.
- Provider verification still needed, any legacy data concerns, remaining risks and how to pause AI without disabling shopping.

Do not certify the site as secure, compliant or complete merely because the gateway exists or a prompt was added. Keep unverified functionality disabled.
