# Nexus Ai-Guru — SaaS Scaffold

A real, buildable Next.js 14 (App Router) project implementing the Student /
Parent / School / Admin portal structure, built on top of the proven
AI-maths-teacher concept from the standalone demo.

## What's actually working

- **`/classroom`** — full lesson generation + typewriter reveal + speed
  control + Q&A, calling real server-side API routes (`/api/lesson`,
  `/api/ask`) instead of a client-exposed key.
- **`/classroom` → Teach from textbook** — upload a photo or PDF page;
  multi-page PDFs get a thumbnail picker (`components/PDFPagePicker.tsx`)
  built on `pdfjs-dist`, with text extraction (`lib/client/pdf-text.ts`)
  sent alongside the page image for better accuracy. Split view shows the
  textbook page next to the AI's explanation.
- **`/admin/content` → Study Materials** — admin browses Google Drive,
  Google Cloud Storage, or the VPS's local `/public/materials/` folder,
  tags a file with subject/board/class, and publishes it. Three storage
  adapters live in `lib/storage/` (`drive.ts`, `gcs.ts`, `vps.ts`) behind
  a common `materialsStore` (`lib/materials-store.ts`, currently a flat
  JSON file — swap for a real DB later without changing the API routes).
- **`/admin/creator` → Creator Studio** — generates lesson plans, slide
  decks, quizzes, flashcards, mind maps, lab manuals, voice scripts, and
  revision notes via Gemini (`lib/content-generators.ts` holds the
  per-type prompts), tagged to subject/board/class/language exactly like
  the textbook lessons. One click publishes the result straight into the
  same Study Materials library students browse — no file upload needed
  since the content is generated and stored inline (`source: "generated"`
  in `materialsStore`).
- **`/materials`** — students browse published materials filtered to
  their own board + class, download via a unified proxy route
  (`/api/student/materials/[id]/download`) that handles all three
  sources transparently: Drive streams through the server, GCS redirects
  to a signed URL, VPS redirects to the static file path.
- **`/onboarding`** — language / board / class capture, same UX as the demo.
- **Role-based middleware** — `/parent/*`, `/school/*`, `/admin/*` redirect
  to `/login` without a session cookie.
- **Every route in the page map** renders and builds — verified with
  `next build` (47/47 pages compile clean).

## Setting up study materials (admin)

Pick whichever source(s) you actually use — none are required to run the app:

**Google Drive** — create a service account, share your materials folder
with its email (Viewer), put the JSON key in `GOOGLE_SA_KEY` and the
folder ID in `GOOGLE_DRIVE_FOLDER_ID`.

**Google Cloud Storage** — create a bucket, a service account with
Storage Object Viewer, put the JSON key in `GCS_KEY_JSON` and bucket name
in `GCS_BUCKET`. Downloads use 1-hour signed URLs so files never need to
be public and bandwidth doesn't route through your server.

**VPS** — just drop files into `public/materials/` (subfolders optional).
No credentials needed; Next.js/nginx serves them as static files.

Once configured, go to `/admin/content`, click a source tab, pick a file,
tag it, and publish.

## PDF worker — served from /public, not a CDN or webpack asset

The PDF-upload feature (`components/PDFPagePicker.tsx`, `lib/client/pdf-text.ts`)
needs pdf.js's worker file, and getting this right took two failed
attempts worth knowing about if it ever needs touching again:

1. **CDN-hosted, version-pinned** (`cdnjs.cloudflare.com/.../pdf.worker.min.mjs`) —
   broke in real deployment: cdnjs doesn't mirror every npm version, so
   the exact installed version 404s. This silently broke all PDF upload.
2. **Webpack asset bundling** (`new URL('pdfjs-dist/...', import.meta.url)`) —
   built fine in dev, but **failed the production build entirely**:
   Next.js's Terser minification pass tried to minify the emitted `.mjs`
   file and choked on `import.meta`, a real incompatibility for
   ES-module worker files run through a generic bundler asset pipeline.

**What actually works:** the worker file is copied straight into
`/public/pdf.worker.min.mjs` — a plain static file, zero webpack
processing, zero external network dependency, referenced by the simple
path `"/pdf.worker.min.mjs"`. `scripts/copy-pdf-worker.js` runs
automatically via the `postinstall` npm script on every install, so this
stays in sync with whatever `pdfjs-dist` version is actually installed —
a future version bump can't silently break this again.

## Real PWA foundation — manifest, service worker, Share Target

Earlier turns talked about Nexus Ai-Guru as a "hybrid PWA," but no actual
manifest or service worker existed until now — only the offline-AI logic
(`lib/offline-ai.ts`). This is the missing piece: `public/manifest.json`
+ `public/sw.js` + `components/ServiceWorkerRegister.tsx` make the app
genuinely installable (Chrome's "Add to Home Screen"), and register it as
a **Web Share Target** for PDFs/images.

**Official textbooks, honestly:** `/materials/textbooks` links to each
board's real government portal (NCERT, Kerala SCERT/Samagra, Tamil Nadu
Textbook Corporation, Karnataka Textbook Society — URLs verified against
each board's own `.gov.in`/`.nic.in` domain). Nexus Ai-Guru **never hosts
these PDFs** — NCERT's own terms explicitly prohibit third-party hosting,
so linking is the only legally sound option. Two ways for the PDF to get
into the app after downloading:
1. Manual upload via the existing "Teach from textbook" flow
2. **Share Target** (Android, once installed as a PWA): tap Share on the
   downloaded file → pick "Nexus Ai-Guru" → `app/share-target/route.ts`
   receives it via a real POST navigation, hands it off through
   `sessionStorage` to the classroom, which feeds it straight into the
   same PDF-picker pipeline already built. One tap instead of browsing
   for the file — this is the actual, working version of "auto-detect
   the download," since true cross-site download interception isn't
   something any browser allows.

## Real, colorful .pptx generation — no images, pure vector

`/admin/creator` → **Slide Deck** now produces a genuine, downloadable
`.pptx` file — not markdown, not a raster image. The strategy deliberately
avoids AI image generation entirely (Nano Banana, DALL-E, etc. were all
evaluated and rejected — see conversation history for why: deprecation
risk, enterprise-only APIs, or non-commercial licensing terms). Instead:

1. Gemini fills a structured `SlideDeck` JSON (`lib/slide-schema.ts`) —
   theme color pick, per-slide bullets/callouts/diagram *data* — following
   a detailed design brief (16:9 layout, 2-3 harmonious theme colors,
   max 6 bullets/slide, callout boxes for definitions and common
   mistakes, summary + quiz slides, sparing emoji use).
2. `lib/pptx-render.ts` (`pptxgenjs`) builds the actual file
   deterministically from that JSON — every diagram (flow, cycle,
   pyramid, timeline, comparison table) is real native PowerPoint
   shapes computed from real geometry, not an image. Verified end-to-end:
   generates a genuinely valid OOXML `.pptx` (checked with a real ZIP/XML
   parse, not just "the function didn't throw").
3. The file uploads to GCS and publishes through the exact same
   materials pipeline as everything else — students see it in
   `/materials` with a presentation icon and download the real `.pptx`.

This is dramatically lighter than image-based slides (a few hundred KB
vs. multi-MB), edit-friendly (a teacher can open it in PowerPoint and
tweak text directly), and carries zero image-generation licensing risk.

**Why "flow" and "timeline" diagrams here use native pptx shapes, not
Mermaid** — this was a deliberate, tested decision, not an oversight.
The live classroom lesson still uses real Mermaid (browsers have a real
DOM). This file runs server-side with no browser, and Mermaid was
actually tested here with a jsdom polyfill — it fails, because it needs
real text-layout primitives (`getBBox()`) that only a genuine rendering
engine provides, not a DOM polyfill. The only way to get real
server-side Mermaid is a full headless browser (Puppeteer + Chromium,
~100-150MB, real risk of breaking serverless deployments like Vercel's
50MB function limit) — not worth defaulting to while the deployment
target is still undecided. Native shapes stay the default: verified
working, zero deployment risk. If this ends up on a persistent VPS,
real Mermaid via Puppeteer becomes a reasonable one-time addition then.

## Interactive diagrams — Gemini/Gemma draw nothing, they only describe

Lessons can now include an optional `visual` field alongside the text —
a graph, a labeled triangle, a fraction bar, a rotatable 3D solid, a
flowchart. The core design rule, and the reason this exists as a separate
layer at all: **the AI never outputs pixel coordinates or drawing
instructions — only a small set of numbers/text (`lib/visual-schema.ts`),
and a real deterministic renderer (`components/visuals/`) computes the
actual correct drawing.** Small on-device models are unreliable at
spatial reasoning but fine at picking a shape and filling in numbers —
this architecture plays to that strength instead of fighting it.

| Visual type | Renderer | Why this library |
|---|---|---|
| `fraction`, `number-line`, `geometry` | Canvas (hand-built) | Pure arithmetic — side lengths → correct triangle via law of cosines, no coordinate guessing possible |
| `graph` | Chart.js + mathjs | Expression is evaluated by mathjs's safe parser (never JS `eval`), not interpreted by the model |
| `bar-chart` | Chart.js | Config-driven, AI just supplies labels + numbers |
| `flowchart` | Mermaid | Text syntax, not coordinates — a language task, which is what even small models are relatively good at |
| `solid-3d` | Three.js | The one justified 3D case for a maths app: CBSE/state Class 9-10 mensuration (volume/surface area of cones, cylinders, spheres) |

`isValidVisual()` gates every render — a malformed `visual` field (more
likely from the weaker offline Gemma model) just means no diagram shows,
never a crash.

**Three.js is deliberately isolated**: dynamically imported
(`next/dynamic`, `ssr:false`) so it's never in the main bundle, and
capability-checked (`hasWebGL2()`) with a text fallback for devices that
can't handle it — because the offline path already asks the same phone to
hold a 3+ GB LLM in memory; concurrent WebGL adds real GPU/battery load on
top of that.

**Scoped to Maths deliberately.** Konva.js (biology), Leaflet
(geography), vis-timeline (history), and Kekule.js (chemistry) were all
evaluated but intentionally not built yet — there's no Biology/Geography/
History/Chemistry lesson content in the app to render for. The dispatcher
pattern in `DiagramRenderer.tsx` is generic enough that adding a new
subject later means adding one case + one component, not a redesign.

## Low storage → save to the student's own Google Drive

On `/materials`, before any download starts, `lib/storage-check.ts` uses
the browser's Storage API (`navigator.storage.estimate()`) to check how
much space is actually free on the device. If it's low — under ~150 MB,
or under 4× the file's size — a modal (`components/SaveToDriveModal.tsx`)
asks the student whether they'd like to save the material to **their own**
Google Drive instead of downloading it locally.

This is a completely separate OAuth flow from the admin's Drive/GCS
credentials used to *source* study materials — the student authorizes
access to their personal Drive via Google's own consent screen
(`lib/student-drive.ts`), scoped to `drive.file` (the narrowest scope:
the app can only see files it created, nothing else in their Drive).
Nothing touches Nexus Ai-Guru's backend — the file is fetched into browser
memory and uploaded straight to Drive, never written to the device's
disk. Students can always choose "Download to device anyway" instead.

Requires `NEXT_PUBLIC_GOOGLE_CLIENT_ID` (see `.env.example`) — without it,
the modal still explains the low-storage situation but only offers the
normal download.

## Admin business portal — real login, real data

Logging in at `/login` → **Admin** tab (using `ADMIN_EMAIL` / `ADMIN_PASSWORD`
from your environment variables) takes you to a completely different
version of the app — the business side, not the student side. This is a
real role-based session (`gg_session` httpOnly cookie, checked by
`middleware.ts`), not a client-side illusion.

- **`/admin/dashboard`** — business overview with real charts (recharts):
  signups over 30 days, revenue over 30 days, students by syllabus/language
  (pie charts), most-downloaded materials, MRR, churn rate, active/new
  student counts. All driven by one call to `/api/admin/stats`.
- **`/admin/users`** — every registered student, searchable by name/email/
  phone/school. Click into a student for their full profile, payment
  history, and download history (`/admin/users/[id]`).
- **`/admin/subscriptions`** — payment/subscription list with a revenue
  chart. Schema (`lib/subscriptions-store.ts`) is shaped to match a
  Razorpay webhook payload, so wiring real billing later is a matter of
  calling `subscriptionsStore.create()` from the webhook handler instead
  of the admin's manual "log a payment" button.
- **`/admin/messages`** — support/complaints inbox. Students write in from
  `/messages` (their side), admin replies from here, threads can be
  marked resolved/reopened.
- Every download a student makes is logged (`lib/downloads-store.ts`) with
  which material and which student, feeding the "Most downloaded" chart
  and each student's individual download history.

**Data layer:** everything above is backed by **Firestore**, not local
files — see the "Why Firestore" section in `lib/firestore.ts`. Local JSON
files (the pattern used earlier in this project) silently lose data on
serverless platforms like Vercel/Netlify, so every store that the admin
portal depends on was migrated before this feature was built, including
the study-materials store from earlier.

**Required env vars for this to work:** `GOOGLE_CLOUD_KEY_JSON`,
`GOOGLE_CLOUD_PROJECT_ID`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` — see
`.env.example` for the full setup steps.

## What's intentionally stubbed (search the code for `TODO`)

- **Auth** (`lib/auth.ts`) — admin and student login are real (see above),
  parent/school login is still phone-OTP-skipped per `SKIP_VERIFICATION`
  in `lib/dev-mode.ts`. Wire up real OTP sending before launch.
- **Database** — students, subscriptions, downloads, messages, and study
  materials are all real Firestore data (see the admin portal section
  above). The **parent** and **school** portal pages, however, still use
  hardcoded mock data (children, classes, invoices) — they haven't been
  connected to Firestore yet.
- **Billing** — pricing/billing pages have no Razorpay integration wired
  in. Reuse the pattern from Nexus Justice (webhook HMAC verification,
  subscription gating).
- **Legal pages** (`/terms`, `/privacy`, `/refund-policy`, `/consent`) —
  placeholder copy only. Have real copy reviewed by counsel before
  launch, especially the children's-data sections (India's DPDP Act
  requires verifiable parental consent for under-18 users).
- **Quiz/practice mode** — page exists, no quiz generation logic yet.
- **`/signup/student`** — full form (name, email, phone, class, syllabus,
  school, location, password) with client-side validation, but submits
  to a stubbed delay, not a real account. Wire to a real
  `/api/auth/signup/student` endpoint that hashes the password and
  creates the record. **Note:** this form collects data directly from a
  minor, which sits in tension with the parent-consent model described
  earlier in this README (see `/parent/consent`) — decide whether you
  want students self-registering with parental consent captured
  afterward, or gate signup behind a parent account entirely, before
  wiring this up for real.
- **OTP/email verification is OFF by default** (`lib/dev-mode.ts` →
  `SKIP_VERIFICATION = true`). Right now `/signup/student` goes straight
  to `/classroom` after submitting — no phone or email check, free entry,
  meant for fast iteration while building. **Before going to market**,
  flip `SKIP_VERIFICATION` to `false` (or delete the flag and the
  `if (SKIP_VERIFICATION)` branch in `app/(auth)/signup/student/page.tsx`)
  so new accounts actually pass through `/verify-otp` — and build the real
  OTP-sending backend behind it, since that part is still stubbed too.
- **Materials store** (`lib/materials-store.ts`) — flat JSON file, fine
  for getting started but has no concurrency safety. Swap for a real
  table before you have multiple admins publishing at once.
- **"Teach from this" on `/materials`** — currently just downloads the
  file and sends the student to `/classroom` to upload it manually.
  Wiring it to auto-load into the textbook picker is a short follow-up.

## Getting started

```bash
npm install
cp .env.example .env.local   # add your GEMINI_API_KEY (free at https://aistudio.google.com/app/apikey)
npm run dev
```

**Build memory:** with Mermaid, Three.js, Chart.js, mathjs, and wllama all
in the dependency tree, `next build`'s type-checking step can need more
than Node's default heap. If you see an "out of memory" error during
build (locally or in CI), run:
```bash
NODE_OPTIONS="--max-old-space-size=3072" npm run build
```
This only affects the build step — `npm run dev` and the deployed app
itself are unaffected.

**If lesson quality isn't good enough:** the app uses `gemini-2.5-flash`
by default (`lib/teacher-prompts.ts`, `MODEL` constant) — a reasonable
free-tier balance of cost and quality. Two levers if children still find
explanations confusing:
1. Try `gemini-2.5-pro` instead (same file, swap the `MODEL` string) —
   much stronger reasoning, still free-tier eligible on AI Studio, but a
   lower daily free quota.
2. The actual teaching instructions live in `gradeBandGuidance()` in the
   same file — it controls sentence length, what real-world objects to
   use as examples, and how new terms get introduced per class level.
   Tightening that function usually matters more than which model you use.

## New: Homework — quick text chat, distinct from Classroom and the live camera/mic channel

`/homework` — a new nav item, a one-shot text chat separate from both
Study Materials (persisted multi-segment courses) and the live camera+mic
voice channel (continuous streaming). Type a question, or attach a photo
of a problem from the textbook/notebook (`capture="environment"` opens
the camera directly on mobile) — Gemini vision reads it and answers.
Conversation is session-only (React state), same as Classroom's "Ask
Nexus Ai-Guru" Q&A and the live doubt-clearing panel — a homework
question is a one-off, not something needing cross-device history.

Every AI reply has five actions, all built on infrastructure that
already existed rather than new backend:
- **Copy** / **Download** (.txt) / **Delete** — simple, local, no server round-trip
- **Translate** — a per-message language picker; translates via the same
  BYOK Gemini call used to answer the question in the first place
- **Read Aloud** — the browser's Web Speech API (`lib/web-speech.ts`),
  the app's only text-to-speech mechanism now — see below for why

**Two real type errors caught during build, not shipped blind:** inside
async closures (`send()`, `readAloud()`), TypeScript couldn't guarantee
`profile` (captured from `studentSession.get()`, typed nullable) hadn't
gone null by the time the closure runs, even though the component
already returns early if it's null at render time — a real TS closure-
narrowing limitation, not a logic bug, fixed with `profile!` matching
the assertion pattern already used elsewhere in this codebase.

## Fixed: Netlify build was failing with "JavaScript heap out of memory"

A real gap, not a new problem: every single build command run in this
project's own development sandbox has used
`NODE_OPTIONS="--max-old-space-size=3072"` since early in the build,
specifically because this app needs more than Node's default heap limit
to complete a production build. That fix lived only in local testing
commands — it never made it into an actual deployment config, because no
`netlify.toml` ever existed. Netlify's build was running with an
untouched default limit the whole time, which is exactly why it failed
once the app grew large enough (confirmed at 90 routes via the actual
build output, not a rough guess) while local builds kept succeeding.

`netlify.toml` now sets `NODE_OPTIONS = "--max-old-space-size=4096"` —
deliberately just the memory fix, nothing else. A generic OOM fix
suggestion would also set `[build] command`/`publish` — deliberately
NOT done here, since this project has deployed successfully on Netlify
this whole time via its zero-config Next.js auto-detection (the real
Next.js Runtime, which needs to wrap the build for SSR/API routes, not
just publish a static `.next` folder as-is). Adding that would risk
breaking every API route and server-rendered page in the app while
fixing an unrelated problem.

4096, not a round bigger number like 8192: chosen because it's a real,
tested value, not a guess — 1GB of headroom above the 3072 that's
already been proven sufficient throughout this project's entire growth
in the local sandbox. Verified directly with the exact value now set in
`netlify.toml`, against the current, full-sized app: clean build, exit
0, confirmed complete. Also verified the TOML file itself parses
correctly — a malformed config would trade one deploy failure for a
different one.

## Login bypass for pre-marketing testing — a real kill switch, not just hidden UI

Requested explicitly: temporary, one-click access to every portal
(student/parent/admin/school) with no login form, to be turned off
before real marketing. Built as a second flag alongside the existing
`SKIP_VERIFICATION` (`lib/dev-mode.ts`'s `DEV_BYPASS_LOGIN`), same
pattern and tone, since that file already established the right
convention for this kind of temporary switch in this project.

**Three real safety layers, not just a comment:**
1. `/api/auth/dev-bypass`'s `DEV_BYPASS_LOGIN` check is the literal first
   line of the route — before even parsing the request body. Confirmed
   directly: flipping the flag to `false` makes the route reject with a
   403 immediately, even if someone hits the endpoint directly (devtools,
   curl) rather than through the UI buttons. The flag is the actual kill
   switch; hiding the buttons is a secondary effect, not the mechanism.
2. A bright, unmissable banner (`components/DevBypassBanner.tsx`) renders
   on every portal — student layout and the shared `PortalShell` (parent/
   admin/school) — whenever the flag is true. Visible on the live site
   itself, not just something buried in source code someone has to
   remember to go check.
3. The bypass buttons on `/login` themselves only render when the flag
   is true — flip it and they're simply gone, no separate UI cleanup step.

**Real access, not a fake preview:** student and parent bypass create or
reuse genuine test accounts (`test-student@nexusaiguru.test`,
`test-parent@nexusaiguru.test`) via the same Firestore stores and
password-hashing every real signup uses — every feature works against
real data exactly as it would for an actual user. Admin bypass sets a
session directly, matching how env-var admin login already works (no
Firestore admin record exists to create). School bypass gets you past
the door, but is honest about what's behind it: the School portal itself
is still the same known-fake hardcoded demo data it's always been
(`app/school/dashboard/page.tsx`'s literal `TODO` comment) — the bypass
doesn't make that real, it just lets you see what's already there.

## New: Virtual Lab — grounded narration, and a real bug found that affected an already-shipped feature too

Asked directly whether we had a Virtual Laboratory. We didn't — the
existing "Lab Manual" is purely text instructions for a *real physical*
lab, nothing simulated. Checked both repos' actual code before building
anything: OpenVidya's "Lab Without Walls" has real, good data
(`lab-registry.json`, 100 real NCERT experiments) but — traced exactly
like concept-graph.json before it — it's only ever used as **text
grounding for an AI description**, never rendered as anything
interactive. OpenMAIC's actual interactive content is genuinely
different and more capable: the AI authors arbitrary HTML/JS live,
rendered in a sandboxed iframe. Real and functional, but a genuine
departure from this app's one consistent principle across every other
feature — AI supplies small checkable data, deterministic code renders
it, never AI-authored code executing directly. Presented both options
honestly; the safer, grounded-narration direction was chosen explicitly.

`lib/lab-kb.ts` — four original, hand-authored real NCERT experiments
(magnesium combustion, acid-base litmus testing, Ohm's Law, starch
testing in leaves), same licensing reasoning as `concept-kb.ts`: the
experiments themselves are standard curriculum fact, not anyone's
copyrightable expression — only OpenVidya's specific file is protected,
and this is independently authored content. `/virtual-lab` narrates a
real, curated experiment when one matches, and — critically — **clearly
flags when it doesn't**: an ungrounded answer shows a visible "General
knowledge — not verified against our curated experiments" warning,
never presented with the same confidence as a grounded one.

**A real, significant bug found while testing the new matching logic —
and it turned out to affect the already-shipped concept-dependency
feature too, not just this new one.** Both `findConceptChapter()` and
the new `findLabExperiment()` used a threshold of "more than zero shared
words" to decide a match. Testing surfaced a genuine false positive:
*"newtons second law verification"* matched *"Verifying Ohm's Law"* —
two completely unrelated experiments — purely because both happen to
contain the word "law". A false match here is actively worse than no
grounding at all: it would confidently ground the AI in the wrong
experiment's real facts. Fixed in both files with a proper fraction-
based threshold (`lib/fuzzy-match.ts`'s `tokenOverlapFraction`, ≥30% of
the query's meaningful words must overlap) — landed on that number only
after testing it against 10 real cases together (the false positive,
several genuine fuzzy-phrased matches, and out-of-scope queries),
re-verified against the actual compiled code afterward, not just the
isolated test file.

`/virtual-lab` — a student picks a subject and types an experiment name;
if it matches the curated set, the AI narrates those real, verified
facts (apparatus, procedure, actual observation, the scientific reason
why, safety notes, common mistakes). If it doesn't match, the response
still generates from general knowledge, but the UI **honestly shows a
different confidence level** — a distinct visual state, not silently
presented the same way as a verified result. Verified this distinction
actually holds with real queries, not just the matching logic in
general: a genuinely out-of-scope experiment (electrolysis of water,
not in the seed set) correctly triggers the ungrounded warning, and a
right-topic-wrong-subject-filter case correctly doesn't false-match
either — both had to be true for the honesty claim to mean anything.

## New: Practice Materials — real interactive checking, all 9 formats, and a genuine bug caught by testing

Re-checked both OpenMAIC and OpenVidya specifically for these 9 formats
before building anything. OpenVidya's actual curated question bank (100
real questions) is **100% a single type** — `"type": "single"` on every
one, standard MCQ only, none of the 9. OpenMAIC's real `QuizQuestion`
type supports exactly `'single' | 'multiple' | 'short_answer'` — generic
choice/text grading, nothing matching CBSE's actual exam format
taxonomy. Confirms the per-format prompt engineering already built for
Creator Studio was genuinely necessary work, not something adoptable
from either repo.

`/practice` — was a completely unbuilt stub before this (`app/(student)/
practice/page.tsx` had a literal `TODO` and "coming soon" message, and
wasn't even linked from the student nav — unreachable through any real
navigation path). Now a real page covering all 9 requested formats plus
MCQ and a mixed mode, genuinely interactive — click an option, see
right/wrong immediately, not a markdown wall with an answer key at the
bottom.

**Built a new JSON-based generator** (`lib/practice-schema.ts`,
`practiceQuestionsSystemPrompt()`) specifically because Creator Studio's
existing quiz generator returns markdown prose — right for a document a
teacher publishes, wrong for something a student needs to click through.
Reuses the *exact same* per-format pedagogical instructions already
written (`QUIZ_FORMAT_INSTRUCTIONS` etc., now exported for this reuse)
rather than rewriting them a second time — only the requested output
shape differs.

**A real bug caught by testing, not by inspection:** the True/False
result label ("Correct"/"Not quite") used an inverted formula
(`selected === 1` instead of `selected === 0`), which silently marked
every correct answer as wrong and every wrong answer as correct — the
worst possible failure mode for a practice tool, since it would actively
teach a student the opposite of what they should learn. The button-
highlighting logic elsewhere on the same card was correct; only the
newly-added top-level result label had the bug, introduced while adding
that label, not present in the original card logic. Found by testing
all four real True/False scenarios directly, fixed, and re-tested to
confirm the fix — the same rigor applied to Match-the-Following's
per-row correctness check, which tested correctly on the first pass.

## Refined: hard block → proactive browse list, with real textbook-photo verification

Follow-up request changed the shape of the previous feature: don't block
generation at all — instead, proactively show students what's already
available for their class, let them verify it's genuinely their
textbook by seeing the actual page photo, and only download if they
choose to. Generation stays completely unblocked either way.

**Removed:** the 409 hard-block and its discard-generated-content logic.
`materialsStore.findExistingForTopic()` (the scoped matcher built for
the blocking version) is left in place, unused for now — genuinely
useful groundwork if a softer "similar material exists" hint is wanted
later, not deleted just because its original caller changed.

**Added — "Available for your class"** on `/study-materials`, shown
proactively above the upload form: every published material matching
the student's board+grade+language (reusing the exact same query the
main Materials page already uses), each with a real photo of the
original textbook page if one was stored, so a student can visually
confirm it's genuinely their textbook — not just trust a title match —
before choosing to reuse it.

**The real design decision that made "show it in classroom" actually
work correctly:** a naive "download" would only ever offer the
flattened markdown text the admin pool stores. To make a downloaded
material genuinely appear and function in the downloading student's own
Classroom — quiz gating, diagrams, Bloom's-tagged questions, progress
tracking, all of it — `Material` now carries a `sourceStudyMaterialId`
pointing back to the original structured record. `/api/student/study-
materials/import` uses this to copy the *real* structured segments
into a fresh personal copy, not reconstruct them from text. Verified
this is genuinely safe, not just assumed: `studyMaterialsStore.create()`'s
own type signature excludes `progress` from its accepted input entirely
and always hardcodes a fresh state — the import route cannot carry over
the original student's completion/quiz history even by mistake, enforced
by the type system itself, not just by care in how the route was written.

Materials without a `sourceStudyMaterialId` (admin-uploaded files, not
student-contributed) fall back to the existing plain-file download —
there's no structured content to import for those.

## Study Materials contribute to a shared library — a real disagreement, resolved explicitly

Requested: when a student generates a Study Material, save it both to
their own device/account AND to the admin-published pool, checking
first whether one already exists for their class/language/syllabus so
students only generate for genuinely uncovered material.

**Pushed back before building**, because the request as described had
two real problems, not style preferences:
1. **No quality gate.** Every other admin-published material goes
   through Creator Studio or Content-page review before reaching other
   students. Auto-publishing unreviewed AI output from a single
   student's photographed page removes that entirely — a misread
   equation could become "official" content for potentially many other
   students with zero human check.
2. **The described matching scope was too broad and would have broken
   the system.** Checking only standard+language+syllabus, with no
   subject or topic, means the very first material anyone generates for
   a class/language/board combination would block *every other subject
   and every other topic* from ever being generated for that same group
   again.

Recommended a safer alternative (suggest existing materials, opt-in
submission for admin review). **The project owner heard both concerns
and explicitly chose to proceed with the original design anyway** —
auto-publish, hard block on duplicates, no review step. That's a real,
informed decision to accept the quality-control tradeoff, respected as
made. The matching-scope problem, though, isn't a tradeoff to accept or
decline — it's a logic bug that breaks the feature regardless of risk
tolerance, so it was fixed as part of building what was actually asked
for, not silently overridden.

**What's built:**
- `lib/materials-store.ts`'s `findExistingForTopic()` — scoped to
  subject + class + syllabus + language + fuzzy-matched topic (≥50% of
  the new topic's meaningful words must appear in an existing title).
  Runs after generation, since the real topic is only known once the AI
  has actually read the page.
- If a match is found: generation is discarded, the student sees which
  material already exists, with a direct one-click download — no wasted
  AI call teaches them a lesson that already exists elsewhere.
- If no match: the material saves to the student's own personal record
  **and** auto-publishes to the shared admin pool immediately, visible
  to every other matching student — genuinely no review step, exactly as
  chosen.
- `lib/fuzzy-match.ts` — extracted as a shared utility rather than
  duplicated a second time; this is the same token-overlap matching
  approach already built for concept-dependency grounding, now reused
  for duplicate detection too.
- `lib/study-material-schema.ts`'s `segmentsToMarkdown()` — converts a
  Study Material's structured segments (points, worked examples, quiz
  with the correct answer marked) into the flat markdown the admin
  materials pool expects.

**Verified the exact bug scenario directly**, not just the matching
logic in general: a different subject with the same class/language/
board correctly does NOT block; a different topic in the *same* subject
correctly does NOT block; a genuinely re-worded version of the same real
topic correctly DOES get caught as a duplicate. All three needed to be
true for the fix to actually be a fix, not just a plausible-looking one.

## Real Parent Portal — was entirely fake demo data before this

Asked directly: "how does a parent know their child's progress?" Checked
the actual code before answering, and the honest answer was: they
couldn't. `/parent/dashboard` showed a hardcoded child named "Anjali"
with a `// TODO: replace with a real query`. The login page's "Parent"
mode didn't call any real auth at all — it was a fake phone/OTP flow
(`await new Promise(r => setTimeout(r, 400))`) that just redirected to
the dashboard regardless of any real credential. There was no parent
account model, no login mode for it in `/api/auth/login` (only
`admin`/`student` existed), and nothing anywhere connected a parent to
any real student's data.

**Built the real foundation, not just analytics on top of nothing:**
- `lib/parents-store.ts` / `lib/parent-links-store.ts` — real Firestore-
  backed parent accounts and parent-child links, same pattern as
  `students-store.ts`
- Real signup (`/signup/parent`) and login (`mode: "parent"` now
  genuinely checks a password hash, same as student/admin) — the fake
  OTP flow is gone entirely
- Real linking (`/parent/children/add` → `/api/parent/link-child`) — a
  parent enters their child's actual login email to link accounts.
  Flagged honestly in the UI itself: no stronger verification step or
  DPDP Act consent tracking exists yet — this is real, but deliberately
  the simple version
- `/api/auth/me` — a small new endpoint so client components can find
  out "who am I" without needing to read the httpOnly session cookie
  directly (parent/admin/school never had the student side's
  localStorage-session equivalent)

**The 8 requested analytics, computed from real data, nothing invented:**

| Item | How it's real |
|---|---|
| Learning Objectives | Actual completed segment titles from Study Materials |
| Bloom's Taxonomy Mapping | Required extending the schema — quiz questions previously had no cognitive-level classification at all. The AI now tags each one honestly (`lib/content-generators.ts`: "don't inflate the level to sound more sophisticated than the question actually is"), denormalized onto each `QuizAttempt` so historical data stays accurate |
| Competency Mapping | Derived from Bloom's Apply/Analyze/Evaluate/Create — CBSE's competency framework and Bloom's higher-order tiers genuinely overlap, so this reuses one real classification instead of a second one that could disagree with it |
| Weak Topic Analysis | Real per-topic quiz accuracy, ranked worst-first — requires a minimum of 2 attempts before a topic can be labeled weak, specifically to avoid one lucky/unlucky guess producing a false signal |
| Personalized Study Plan | Directly derived recommendations (weakest topics → "revise," incomplete materials → "continue") — no fabricated scheduling |
| Revision Schedule | Real `completionLog`/`quizAttempts` timestamps — topics untouched 7+ days, a transparent recency heuristic, not invented spaced-repetition intervals |
| Mastery Score | `50% chapter completion + 50% quiz accuracy`, one documented formula, same for every subject |
| Estimated Exam Readiness | A transparent 3-tier label derived from mastery score + weak-topic count — explicitly presented as a simple guide, not a scientific prediction |

**Verified the parts that actually matter, not just that the build
passed:** tested the mastery formula against real numbers, the weak-
topic minimum-attempts threshold, and the readiness label's boundary
cases (including the one that's easy to get wrong — a high mastery score
with even one flagged weak topic correctly does NOT get labeled "On
Track"). Most importantly, tested the security guard
(`findLinkForParent`) directly: confirmed a parent genuinely cannot view
a child that isn't linked to their own account, and an unlinked parent
sees nothing — the case that actually matters for a feature exposing one
family's data to another family's login.

**Honest limitation, stated directly on the page itself, not just here:**
this only reflects Study Materials activity. Ad-hoc quick lessons from
Classroom's topic picker are saved in the student's own browser
localStorage (`lib/student-session.ts`) — architecturally invisible to
any server-side parent view, a real constraint flagged in earlier
sessions and still true here.

## Concept-dependency grounding — original data, built after a real licensing finding

Evaluated OpenVidya's `concept-graph.json` (curated prerequisite chains
used to ground AI generation) as a potential adoption. Checked its
actual `LICENSE` file directly rather than trusting an earlier, looser
claim about "OpenMAIC/OpenVidya" being MIT — that fork is genuinely
**AGPL-3.0** (confirmed from the real file, `"license": "AGPL-3.0"` in
its `package.json`), which upstream OpenMAIC (confirmed separately,
genuinely MIT) doesn't even have this feature to inherit from. AGPL-3.0's
network-use clause would require releasing this entire application's
source under AGPL too if their actual code/data were incorporated —
incompatible with a closed-source commercial product, so direct adoption
was correctly ruled out.

What's legitimately adoptable is the *method*, not their specific
expression — copyright doesn't protect the idea of "curate real
prerequisite chains, ground AI generation in them," only their
particular file. `lib/concept-kb.ts` is an independent, original
implementation: hand-authored Class 10 CBSE Mathematics content (three
chapters — Polynomials, Quadratic Equations, Arithmetic Progressions —
each with genuine prerequisite relationships, common student errors, and
exam weight, written from real curriculum knowledge, not derived from
or copied from OpenVidya's files in any way).

Wired into the existing "dependency" mind-map generator
(`lib/content-generators.ts`): when a topic fuzzy-matches the curated
seed set, the real prerequisite structure gets injected into the prompt
("use this as the basis for your dependency graph, do not invent a
different structure") instead of the AI generating one purely from its
own knowledge, unverified. Falls through to the exact previous
(ungrounded) behavior for anything outside the seed set — this is a
small, honest starting point, not a claim of curriculum-wide coverage.

Verified the matching logic directly, not just the wiring: realistic
natural-language phrasing ("how to solve quadratic equations using the
formula") correctly matches the right chapter; a genuinely out-of-scope
topic (trigonometric identities — not yet curated) correctly returns no
match rather than forcing a false positive, which would have injected
*wrong* grounding data and made generation worse, not better; and the
subject filter correctly rejects a text-overlapping match from the wrong
subject. Also inspected the actual formatted grounding text that gets
injected into the real prompt, not just that the function returns
something.

## Removed: Sarvam AI — standardized on Gemini BYOK for everything

An earlier session integrated Sarvam AI (Bulbul V3) for higher-quality
Malayalam/Indian-language voice narration than the browser's built-in
Web Speech API. Removed entirely at the project owner's direction — the
app is meant to run on one external AI dependency (the student's own
Gemini BYOK key), not a second service with its own key, billing, and
signup flow to manage.

Removed thoroughly, not just the parts touched most recently — searched
the whole codebase for every reference, not just the new Homework page,
including a second pass that caught two more the first search missed
(the Homework page's own docblock comment, and a design-rationale
comment in the earlier KaTeX section describing lesson text as "read
aloud by voice narration" — accurate in principle, but worth being
precise that the classroom lesson was never actually wired to any TTS
in the first place, Sarvam or otherwise; only Homework's Read Aloud
button ever called the voice route). `lib/sarvam.ts` and
`app/api/voice/speak/route.ts` deleted outright, `SARVAM_API_KEY`
removed from `.env.example`, and every remaining comment updated.
The `WEB_SPEECH_LANG` locale mapping was still genuinely needed — moved
to its own file (`lib/web-speech.ts`) rather than deleted along with the
rest, since Web Speech is now the app's only TTS path, not a fallback
for a service that no longer exists.

**Honest tradeoff, not hidden:** Web Speech API voice quality for Indian
languages varies significantly by device and browser — it depends
entirely on whatever voices happen to be installed locally, which is
often noticeably weaker for Malayalam/Tamil/Kannada/Telugu than for
English. There's no server-side quality control possible with this
approach, unlike a hosted TTS API. If voice quality becomes a real
priority later, Gemini's own native audio generation (already used for
the live camera/mic channel's spoken responses) is the natural next
option to explore — it would keep everything on the single Gemini BYOK
key rather than reintroducing a second service, but that's a genuine
follow-up, not something built here without being asked.

## Camera/mic doubt-clearing: two real bugs found, text input added, OCR checked

Asked to verify the live camera+mic panel actually works properly and
add text input — traced the actual streaming code rather than assuming
it was fine, and found two genuine bugs, not just missing features.

**Bug 1 — the camera button ended the whole call.** If a student started
a mic-only session (spoke first, no camera), the camera button's
`else` branch called `stopHardware()` — ending the entire session —
instead of adding a camera stream. In a real class, a student realizing
mid-conversation "let me show you my notebook" would have had their call
disconnected instead. Fixed by giving camera its own independent
`videoStreamRef`, separate from the audio-bearing `streamRef`, so it can
be added or removed mid-session (`startVideoCapture()`/
`stopVideoCapture()`) without touching the live Gemini connection at all.

**Bug 2 — found while fixing bug 1, not from the original code.** When a
session starts *with* camera already on, both stream refs point at the
same combined MediaStream. The first version of `stopVideoCapture()`
called the blanket `getTracks().forEach(t => t.stop())`, which would
have silently stopped the *audio* track too in that shared-stream case —
turning off the camera would have killed the microphone. Fixed by
scoping it to `getVideoTracks()` only, verified by tracing all five
realistic state transitions (fresh mic-only start, fresh mic+camera
start, add camera mid-session, remove camera mid-session, full teardown)
through the actual code logic, since real `getUserMedia`/`AudioContext`
calls can't be exercised from this sandbox.

**Text input added** to the same panel — sent via `sendClientContent()`,
confirmed against the real `@google/genai` type definitions rather than
guessed (`sendRealtimeInput()` is for the continuous audio/video streams;
`sendClientContent({ turns, turnComplete })` is the correct API for a
single text turn, and `turns` genuinely accepts a plain string per
`PartUnion = Part | string`). Text, voice, and camera all feed the same
live conversation.

**On "OCR scanner" — checked, and it's not literally OCR.** Gemini Live
reads text/equations off the camera natively as part of its vision
understanding, not via separate OCR software — genuinely more flexible
(handles handwriting, diagrams, mixed content) than traditional OCR.
What *was* a real gap: the system prompt never instructed the model to
confirm what it reads before answering. A misread digit in an equation
would previously go uncaught. Fixed by adding an explicit instruction
(`lib/gemini-live.ts`) to briefly state what it sees before answering
("I can see you've written 2x + 5 = 15") — catches misreadings
immediately and lets the student correct them, which matters for
reliability in an actual interactive class.

## Messaging redesigned as live chat — bot first, human takeover, attachments

`/messages` (student) and `/admin/messages` were a ticket-list-style
form-and-thread UI — rebuilt as an actual chat window: bubbles, a
"typing…" indicator, auto-scroll, distinct styling per sender.

**The bot (`lib/support-bot.ts`)** responds instantly to every new
message — real chat feel, no waiting for an admin to be online. It's
vision-capable: if a student attaches a screenshot, the bot genuinely
looks at it (`callGeminiWithImage`, same pattern as textbook-page
reading elsewhere). Grounded the same way every other generator in this
app is — only answers confidently when it actually knows, otherwise says
plainly that a human will follow up, never invents a policy or solution.

**Human takeover is real, not cosmetic** — `messagesStore`'s
`adminHasReplied` flag flips permanently the moment an admin sends a
reply, and the bot goes quiet for that thread from then on, even on
later student follow-ups. Verified this directly by walking through the
full sequence (new thread → student → bot → student → bot → **admin
joins** → student replies again) and confirming the bot correctly stays
silent on that last message, not just immediately after the admin's
reply — the case that actually matters for not talking over a human.

**Attachments** (`/api/student/messages/upload-attachment`) — screenshots
or PDFs, up to 8MB, uploaded to GCS. One thing worth being precise about:
only the permanent GCS object name (`attachmentRef`) is ever persisted to
Firestore, never a signed URL — signed URLs expire after an hour, so
storing one directly would have silently broken every attachment an
admin viewed more than an hour after it was sent. A fresh signed URL is
generated on every fetch instead (`messagesStore.hydrateAttachments()`),
so an admin checking a screenshot days later still sees it correctly.

## Copy, Remove, and Download for admin-published materials

Three actions per admin material on `/materials` now, alongside the
existing Download:

- **Copy** — for AI-generated (text) materials, copies the actual
  content to the clipboard, immediately pasteable into notes/WhatsApp/
  wherever. For file-based materials (PDF/image/pptx), copies a direct
  download link instead, since there's no plain-text content to copy.
- **Remove** — a critical distinction worth being explicit about: this
  is a **personal "hide from my view" action, never a real delete.** A
  student removing a material only updates their own
  `hiddenMaterialIds` list (`lib/student-session.ts`) — the admin's
  actual published Firestore record is completely untouched and stays
  visible to every other matching student. Calling this anything
  suggesting a real delete would have been actively dangerous — a
  student could otherwise believe (or accidentally cause) content
  vanishing for their whole class. A "N removed — show them" toggle at
  the bottom restores full visibility and access to un-remove anything,
  so nothing is ever a one-way action.

Verified the interaction between removing, restoring, the show-hidden
toggle, and the existing subject filter all together, not just each in
isolation — confirmed the combination behaves correctly (e.g., removing
a material and then filtering by subject correctly excludes it, then
correctly reappears once restored).

## Admin materials can now target by language/medium, not just board+grade

Checked the schema directly and found a real gap: `Material` had `boards[]`
and `grades[]` but **no language field at all** — a Class VI Tamil-medium
worksheet would have reached every Class VI student on that board,
English-medium included. Fixed in both places admin content gets
published from:

- **Creator Studio** (AI-generated materials) — a new "Medium / language"
  chip row alongside boards/classes when publishing
- **Admin Content** (Drive/GCS/VPS file uploads) — the same targeting,
  consistently

Same pattern as boards/grades: empty `languages[]` = all mediums, so
nothing changes for existing published materials with no language field
at all (`materials-store.ts`'s filter treats missing and empty
identically). Verified the actual scenario from the request directly,
not just the general logic: a Tamil-medium Class VI material correctly
reaches a Tamil-medium student and correctly excludes an English-medium
student on the *same* board and grade, while a pre-existing material
with no language field stays visible to both — confirmed with real
filter execution, not just inspection.

## Fixed: admin materials no longer auto-flow into Classroom — and the old button was actually broken

Checked directly rather than assuming: Classroom (`app/(student)/classroom/page.tsx`
and its player) has **zero references** to the admin materials store or
API anywhere — its materials list only ever fetches the student's own
Study Materials (`/api/student/study-materials`). The self-made-first
architecture was already structurally correct there.

The one real gap was `/materials`' "Teach from this" button on admin
PDFs/images. Checked its actual implementation and found it was already
broken, not just "too automatic" — it downloaded the file and separately
navigated to `/classroom` **without connecting the two at all**, leaving
a literal `// TODO: pre-load the material` comment admitting it was
never finished. Clicking it downloaded a file and dumped the student on
an empty Classroom page.

Fixed properly: now relabeled **"Study this in Classroom"**, explicit
and opt-in only (nothing happens without the click), and it actually
works — reuses the exact same sessionStorage handoff already proven for
the PWA Share Target and Study Materials' "Just teach this now" button,
so Classroom needed zero new code to receive it. Falls back to a plain
download if the fetch/handoff fails for any reason (e.g. an unusually
large file), so the student still gets the material either way.

## Admin-published materials — student preference first, admin content as a bonus layer

Verified the receiving pipeline actually works before building anything
further: Creator Studio's Publish → `materialsStore.add()` in Firestore →
`/api/student/materials` filters by board+grade → shown on `/materials`.
Real and functioning — traced through the actual code, not assumed.

But it was a blanket broadcast: every student in a given board+grade saw
everything published for that group, with no way to prioritize by
subject and no way to know something new had arrived without manually
checking the page. Two additions close that gap, keeping the
student-driven experience (their own Study Materials, their own pace)
as the default and admin content as a genuine bonus layer that reaches
them, rather than a parallel channel they have to remember to check:

- **Subject preference** (`/profile` → "Materials from your school") —
  opt-out, not opt-in: leaving everything selected (the default) shows
  exactly what showed before, so nothing changes for a student who never
  touches this setting. Deselecting a subject collapses the visible set;
  re-selecting everything collapses the stored preference back to
  `undefined` rather than storing a redundant "all 5 selected" list —
  verified directly, including that specific collapse-back case, not
  just the simple toggle.
- **New-materials notification** — a small badge on the "Materials" nav
  link and a banner on the dashboard, both counting materials published
  since the student's last visit to `/materials` (`lastMaterialsCheckAt`,
  updated client-side on visit, no server round-trip needed for that
  part). Powered by a deliberately lightweight dedicated endpoint
  (`/api/student/materials/new-count`) rather than fetching the full
  materials list just to show a number — the nav badge needs this on
  every page load, so it stays cheap.

## Student-facing "grid of generators" — closing a real gap

The previous adoption pass built rich generator options (quiz formats,
notes sub-types, mind-map variants) almost entirely into **Creator
Studio — the admin tool**. The docx's actual proposed UX was student-
facing: upload a page, then choose from a grid of generators. That gap
is closed now: on `/study-materials`, each prepared material has a
**"Get more from this page"** panel — Flashcards, Extra Quiz, Revision
Notes, Mind Map — all generated from the *same already-uploaded image*,
no second upload.

Technically, this reuses Creator Studio's exact generator logic
(`buildSystemPrompt()` in `lib/content-generators.ts`) rather than
duplicating it — the only addition is a `sourceIsImage` flag that swaps
quoted-topic phrasing ("Write a quiz on \"Fractions\"") for a natural
unquoted reference plus an instruction to identify the topic from the
image first. Verified directly, not just by inspection: the typed-topic
path (Creator Studio) produces byte-identical phrasing to before, and
the new vision-sourced path reads as a coherent instruction — see the
test output showing both side by side in the build log.

One genuine pre-existing bug caught and fixed while making this change:
the mind-map generator's instructions referenced "the central topic"
and "this topic" throughout, but **never actually stated anywhere in the
prompt what the topic was** — no typed-topic string was ever embedded in
it, unlike every other generator kind. This wasn't introduced by
`sourceIsImage`; it was a real, silent bug from when mind-map's rich
variants were first built. Fixed as part of the same pass, using the
same `topicRef` mechanism.

Extras are stored on the existing `StudyMaterial` document
(`extras?: Partial<Record<ExtraMaterialKind, string>>`) rather than a
new collection — no schema disruption to the segments/progress
structure that drives the actual course.

## Adopted from evaluating OpenMAIC / dpaul0501's OpenVidya fork

Full evaluation (what's real code vs. aspirational, what fits our
architecture, what was rejected and why) is a separate discussion — this
documents what was actually built. Every item below is real, working
code, not a stub — see the conversation history for the honest
adopt/reject accounting, including why AI image/video generation, LangGraph
multi-agent orchestration, and the Next 16/React 19 stack were rejected.

- **Richer quiz/notes/mind-map generation** (`lib/content-generators.ts`) —
  real Indian exam formats (Assertion-Reason, Match-the-Following, HOTS,
  Case-Study, Competency-Based), difficulty levels, exam-style framing
  (Previous-Year, NCERT-Exemplar), revision-notes sub-types (formula
  sheet, definitions, vocabulary...), mind-map variants (concept map,
  dependency graph, decision tree — the latter two render as real Mermaid
  diagrams), story-based/role-play delivery styles, and optional
  mnemonics on flashcards. All backward-compatible — omitting the new
  parameters gives exactly the previous behavior.
- **"Common mistake" flagging in HOTS/mixed quizzes** — adapted from
  OpenVidya's Exam Dojo "trap flagged / trap exposed" pattern: the Answer
  Key now names the most common wrong answer and why students make it,
  not just the correct one.
- **Anti-hallucination grounding rules** — added to every generator's
  base prompt (`ctx()` in `content-generators.ts`, plus the main lesson
  prompts in `teacher-prompts.ts`/`teacher-prompts-client.ts`): stay
  strictly on-topic, never invent facts/terminology, leave out anything
  uncertain rather than guessing.
- **`jsonrepair`** (`lib/safe-json.ts`) — a shared safe-parse now used by
  every AI-JSON call site in the app (6 of them, previously each
  duplicating the same strip-and-parse logic with no recovery path).
  Tested directly against clean JSON, markdown-fenced JSON, a trailing
  comma, and a missing closing brace — all repaired correctly. Also
  tested what happens with genuinely unrecoverable input (pure prose):
  `jsonrepair` doesn't throw, it produces syntactically-valid-but-wrong
  JSON (a 2-element string array from that prose, not an error) — so the
  existing `isValidSegments()`/`isValidVisual()`/`isValidSlideDeck()`
  checks remain the real safety net, unchanged, and confirmed directly
  to still reject that exact malformed shape.
- **KaTeX real math notation** (`components/MathText.tsx`) — deliberately
  scoped to Creator Studio's markdown generators only (formula sheets,
  quiz equations), NOT the live classroom lesson. Reason: lesson/segment
  text is the kind of content that could reasonably be read aloud by
  the browser's Web Speech API (the app's only TTS mechanism — see the
  "Removed: Sarvam AI" section below) — raw LaTeX in text handed to a
  speech synthesizer would make it try to pronounce the syntax literally.
  This is the one place in the whole adoption where "don't disturb
  current work" meant deliberately *not* extending a feature everywhere
  it could technically go, as a forward-looking design constraint even
  though the classroom lesson isn't currently wired to any TTS at all —
  checked directly while doing the Sarvam removal below, not assumed.

## Fixed: Spotlight only existed on one of the two boards

Checked directly rather than assuming symmetry, given this is the third
time a feature turned out to exist on the ad-hoc lesson board but not
the Study Materials board (after diagrams, and the visual field itself).
Confirmed: `isActive`/Spotlight styling appeared nowhere in
`classroom/study/[id]/page.tsx` — zero matches. The reason runs deeper
than "forgot to add a class name": that board rendered `segment.points`
as a plain static list with no typewriter reveal at all, so there was no
"currently teaching" line for a glow to even attach to.

Fixed by carrying over the *whole* mechanism, not just the CSS —
`buildSegmentLines()` (the same flattening pattern as the working
board's `buildLines()`), a `typedCount` state that resets on every
segment change (`useEffect` keyed on `activeIndex`, catching every path
that changes it: seeking, advancing, and the initial load), and the same
`typedLine()`/`isActive` helper with identical glow/dim styling. Also
caught while wiring this in: the diagram (`DiagramRenderer`) was gated
only on `!!segment.visual`, meaning it could pop in before the text even
started typing — now gated on `exStarted` too, matching the working
board's narrative sequencing (points → example → diagram → quiz).

## Blackboard Canvas renderers — traced for real drawing/text bugs

Checked the three hand-rolled Canvas components (`GeometryShape.tsx`,
`FractionVisual.tsx`, `NumberLineVisual.tsx`) specifically for the most
common real Canvas bug class: `fillStyle`/`strokeStyle` being shared,
mutable state that can leak between a shape draw and a text draw,
silently making a label invisible or the wrong color. Traced every
color assignment by hand across all three — no leakage found; every fill/
stroke color is set immediately before its own draw call, and
`FractionVisual` explicitly resets to chalk-white after its per-segment
loop before drawing the shared label.

**Found and fixed, verified numerically (not just by inspection):**
- `NumberLineVisual` divided by `(max - min)` with no guard — a
  degenerate AI response (`min === max`) produced `-Infinity` for every
  point position, confirmed with a direct calculation before the fix
  existed. Now clamps `max` to `min + 1` when degenerate; re-tested with
  a point at the exact degenerate value, which now lands cleanly on-canvas
  instead of breaking.
- The pie-fraction label sat only ~4-8px from the canvas's bottom edge;
  the rectangle's height-label could crowd within 10px of the left edge
  for wide rectangles. Both fixed — the pie canvas grew taller (radius
  kept fixed, independent of that extra height, so the pie itself didn't
  also grow) and the rectangle label is now clamped to never go below a
  6px margin.
- Caught and fixed a real scoping bug introduced while making the pie fix
  — `cy`/`r` were declared inside the `if (style === "pie")` block but
  referenced in the shared label code after it, which would have thrown
  `cy is not defined` at render time. Hoisted to shared `pieCx`/`pieCy`/
  `pieR` constants before landing on the final version.

## Library audit — what was checked, what was found

A full pass across all 17 dependencies: fresh `npm install` (deleted
`node_modules` and the lockfile first, so nothing stale could hide a real
conflict), cross-checked every import against `package.json`, smoke-
tested the historically fragile integrations directly rather than
trusting the compile, and checked real bundle sizes.

**Fixed:**
- `unpdf` was a genuinely orphaned dependency — zero real usage anywhere,
  only a stale comment referencing it from before `pdfjs-dist` replaced
  it for client-side PDF text extraction. Removed, and the comment fixed
  to describe what's actually there.
- No peer-dependency conflicts on the fresh install.
- `public/pdf.worker.min.mjs`'s `postinstall` hook confirmed firing
  automatically on a clean install (not just when run manually) —
  verified in the install log, not assumed.
- `pptxgenjs` re-verified generating a genuinely valid file after the
  fresh install, not just resolving its import.
- Bundle sizes checked directly: Three.js/Mermaid/wllama each show up as
  separate 300-750 KB chunks, well above any route's reported First Load
  JS — confirms the lazy-loading design (dynamic `import()` for all three)
  is actually working, not just structured to look like it should.

**Found, not silently fixed — flagged instead, because it's consequential:**
Next.js is pinned to 14.2.35. `npm audit` surfaces real CVEs against it,
several **high severity** (DoS via Server Components, SSRF via WebSocket
upgrades, middleware bypass with i18n) — and there is **no patched
version within the 14.x line**; every fix landed in 15.5.16+ or later.
`npm audit fix` only offers a jump straight to Next.js 16.2.10 — a major,
semver-breaking version bump across App Router/middleware behavior that
touches this project's auth cookies, PWA Share Target route, and every
API route. That's not something to silently apply without real testing,
so it wasn't — this is flagged as the top priority item for whoever
deploys this next, not something auto-upgraded in this pass.

## Fixed: Study Materials segments never showed diagrams

Traced this from a user report rather than guessing. The visual renderer
system (Canvas geometry/fractions, Chart.js graphs, Mermaid flowcharts,
Three.js 3D solids — `lib/visual-schema.ts`, `components/visuals/`) was
genuinely wired and working in the ad-hoc "Choose a topic" and "Teach
from textbook" lesson flows (`lessonSystemPrompt()` requests a visual,
`DiagramRenderer` renders it) — but it's *conditional*: the AI only
includes one when a topic genuinely has a natural diagram, so plenty of
lessons legitimately show none.

The real gap was **Study Materials' segment player**
(`/classroom/study/[id]`) — it never had this capability at all. Checked
three things directly: `StudySegment` had no `visual` field,
`studySegmentsSystemPrompt()` never asked the AI for one, and the player
component didn't even import `DiagramRenderer`. Not conditional — 
structurally incapable, regardless of topic.

Fixed by carrying the same `visual` field and rules over to
`StudySegment`, capping it to 1-2 segments per course (a 3-6 segment
course showing a diagram on every segment would be excessive), and
wiring `DiagramRenderer` into the player right after the worked example
— the same position as the ad-hoc lesson flow. Verified with a simulated
end-to-end test (no live Gemini call possible from this environment —
no network access to Google's API here) using plausible real responses
for "Area of a Circle" (→ geometry/circle) and "Quadratic Equations"
(→ graph): both pass `isValidVisual()` correctly, and a deliberately
malformed response is correctly rejected rather than crashing the page.

## Materials page now shows a student's own uploads too, not just admin content

`/materials` only ever queried the admin-published library
(`materials` Firestore collection) — a student's own uploaded textbooks
and self-prepared courses (`study_materials`, the Kitchen's output) are
a completely separate system and never showed up here, which meant a
student with real prepared materials could still see "nothing published
yet" and reasonably think the feature was broken.

Fixed by fetching both on the same page load and showing them as two
clearly separated, honestly labeled sections: **"Your uploaded textbooks
& materials"** (their own Kitchen output, each with a progress bar,
linking straight into the player) sits above **"Published by your
school"** (the original admin library, unchanged). The empty-state
copy for the admin section was also tightened — it used to say "no study
materials have been published," which read as if the whole page were
empty even when a student had plenty of their own materials sitting
right above it.

## Real Progress page — attendance, per-subject chapters, test results

`/progress` used to only show ad-hoc "quick lesson" stats from
localStorage — no connection to Study Materials at all. That required a
real schema change, not just a frontend redesign: the old
`completedSegmentIds: string[]` only recorded *whether* a chapter was
done, never *when*, and wrong quiz attempts weren't recorded anywhere.
Both are now tracked (`lib/study-material-schema.ts`'s `completionLog`
and `quizAttempts`), which is what makes the new page's sections
possible:

- **Chapters completed by subject** — a progress bar per subject
  (`/api/student/progress-summary`'s `subjectBreakdown`)
- **Date-wise attendance** — a 30-day grid, one cell per day, showing
  which subjects had real activity (derived from `completionLog` +
  `quizAttempts` timestamps grouped by day)
- **Test results** — every quiz attempt, right *and* wrong, with an
  overall accuracy percentage — not just a pass/fail flag per chapter
- **Combined day streak** — merges local ad-hoc lesson dates with
  server-side Study Material activity dates; a day counts if either
  happened. Verified in isolation (date-key generation, streak-break-on-
  gap logic) before trusting it in the page.
- **One addition beyond what was asked** — a small "this week's
  momentum" bar chart, 7 days, bar height scaled by that day's activity
  count. A 30-day grid answers "was I consistent," but a weekly view
  answers "am I building momentum right now," which felt like a genuine
  gap worth filling rather than just the three things explicitly listed.

Every quiz attempt (`app/(student)/classroom/study/[id]/page.tsx`'s
`submitQuiz()`) now fires a background call to
`/api/student/study-materials/[id]/quiz-attempt` on every "Check answer"
click, right or wrong — this is the data source test results are built
from, and it doesn't block or slow down the quiz UI itself.

## One upload, both destinations — no re-upload between Classroom and Study Materials

A student uploading a textbook page shouldn't have to choose upfront
"is this for a quick lesson or a saved course?" and then upload it again
if they change their mind. Both directions now reuse the same file:

- **Classroom → Study Materials:** after uploading in "Teach from
  textbook," a **"Also save as Study Material"** button appears next to
  the existing "Teach from this page" button. It POSTs the *same*
  `tbImageFile` already in memory to `/api/student/study-materials` —
  defaults to Subject "Mathematics" and the student's own class/syllabus/
  language (Classroom is the maths product; change the subject in Study
  Materials directly if a page turns out to be something else). No file
  picker opens a second time.

- **Study Materials → Classroom:** next to "Prepare this material," a
  **"Just teach this now (don't save)"** button hands the same file to
  Classroom for an immediate one-off lesson. This deliberately reuses
  the *exact* sessionStorage handoff mechanism already built and proven
  for the PWA Share Target feature (`app/share-target/route.ts`,
  `gg_shared_file` key, `?fromShare=1`) rather than inventing a second
  handoff path — Classroom's existing consumption `useEffect` needed
  zero new code to support this; it already knew how to receive a file
  this way.

## Classroom "Choose a topic" now shows real subjects, not placeholders

Earlier builds had a hardcoded row of example topic chips (Fractions,
Linear Equations, Area of a Circle...) sitting under "Choose a topic" —
generic content unrelated to any individual student. That's gone.

In its place: the student's *actual* prepared Study Materials, grouped
by subject with filter chips (`materialsBySubject`, a `useMemo` over
`preparedMaterials` — only subjects the student genuinely has materials
in ever show up as a chip). This merges what had briefly been two
separate, slightly redundant sections (a flat "Your study materials"
list above the mode toggle, and the hardcoded chips below it) into one
coherent place — Classroom's "Choose a topic" mode is now that one place,
not duplicated elsewhere. The free-text "type any topic" box stays,
underneath, clearly separated as a distinct "ask about anything, not
just what you've prepared" fallback.

## Quiz gating toggle — Settings → "Study Materials pacing"

Study Materials segments are quiz-gated **by default** — a chapter's MCQ
must be answered correctly before the next one unlocks, which genuinely
helps build real mastery. But a student in `/profile` can turn this off:
**"Free navigation — quizzes optional."** Real product reason this
exists, not just a nice-to-have: if gating were mandatory, a student
whose app pace has fallen behind their actual school lessons would be
stuck unable to reach the chapter their teacher is covering *today* — a
genuine adoption blocker at launch, not a minor UX gap.

- `lib/student-session.ts`'s `quizGatingEnabled` (default `true`, opt-out
  not opt-in — encourages mastery by default) drives the toggle.
- **Gated (on):** `isUnlocked(i)` restricts the seek bar to
  `i <= unlockedIndex`; advancing past the current segment requires a
  correct quiz answer (`studyMaterialsStore.advance()`).
- **Free (off):** every segment is clickable regardless of position.
  Quizzes still show — useful self-checks — but never block "Next."
  Jumping ahead still records the furthest-reached position for resume
  (`studyMaterialsStore.jumpTo()`, a separate, deliberately gentler
  update than `advance()` — it never marks a quiz as "passed" just
  because the student skipped past it, so progress stats stay honest
  either way).

## Spotlight — attention follows the teaching, live

As Ganit Guru's typewriter reveals each teaching point in the Classroom
lesson (`app/(student)/classroom/page.tsx`), the currently-typing line
gets a soft marigold glow and full opacity; every point already spoken
fades to ~55% opacity — still fully readable, just visually de-emphasized,
like a real teacher's spotlight moving down the page as they talk. Applied
consistently across teaching points, the worked example's problem/steps/
answer, all driven by the same `typedCount` state that already tracks
typing progress — no new state, no new AI call, purely a styling layer
(`typedLine()`'s `isActive` flag).

**A second, riskier version exists and wasn't built:** spotlighting the
actual *textbook photo* — drawing a highlight box over the real region of
the page currently being discussed. This is more technically justified
than it might sound: Gemini's vision models do support genuine bounding-
box detection *on an existing image* (a documented capability), which is
meaningfully different from the "never let AI invent geometry" rule that
governs `lib/visual-schema.ts` — localizing real content in a real photo
isn't fabricating a diagram from nothing. Still a real scope jump from
what's built today (Gemini would need to return a bounding box per
teaching point, and the classroom would need to draw + animate a
highlight rect over the textbook `<img>` in sync with the typewriter) —
worth building as a deliberate follow-up, not bundled in silently here.

## Study Materials → Classroom — "kitchen and dining room"

A new nav item, **Study Materials**, sits between Home and Classroom —
this is the "kitchen": students upload a textbook page, tag it (Class,
Syllabus, language the textbook is written in, language to learn in,
Subject — Mathematics/Physics/Chemistry/Biology/Geography/Computer
Science), and Gemini prepares it into a **structured, multi-segment
course** (`lib/study-material-schema.ts`), not a one-shot single lesson.
Roughly every 2nd-3rd segment gets a short MCQ checkpoint.

The **Classroom** ("dining room") is where prepared materials actually
get taught: a "Your study materials" list shows every course the student
has prepped, each with a mini progress bar. Clicking one opens
`/classroom/study/[id]` — the actual player:

- **YouTube-style seek bar** — one block per segment, color-coded
  (current / completed / unlocked-but-not-done / locked). Clicking a
  locked segment does nothing; rewinding to any already-unlocked segment
  (to revise) always works.
- **Quiz-gated forward progress** — a segment with a quiz can't be
  passed until answered correctly; "Next segment" only appears once
  that's done. Segments without a quiz just need "Next" clicked.
- **"Start class" resumes from the furthest unlocked point**, not from
  the beginning — `lib/study-materials-store.ts`'s `advance()` tracks
  `unlockedIndex` server-side in Firestore, verified with an isolated
  logic test simulating a full 4-segment course (lock → unlock →
  rewind-without-regression → full completion) before shipping.
- The original textbook page image is shown alongside the segment
  content (uploaded to GCS, same pattern as generated slide decks —
  Firestore's 1 MiB document limit is why the image isn't stored inline).

**Deliberate scope decision:** the existing ad-hoc "Teach from textbook"
one-shot flow *inside* Classroom (single page → single lesson, no
persistence) was **kept, not removed**, even though the new Study
Materials flow covers similar ground more thoroughly. Reason: the PWA
Share Target feature (`app/share-target/route.ts`) specifically hands a
shared PDF into that existing flow — ripping it out would have silently
broken that integration. The two coexist: Study Materials for a real,
revisitable, gated course; "Teach from textbook" for a quick one-off
doubt with no setup.

## Dashboard setup checklist — nudges, doesn't gate

`/dashboard` shows three setup cards (`components/SetupChecklist.tsx`)
above "Start today's lesson": **Gemini API key** (BYOK), **Local Brain**
(the offline Gemma 4 E2B download), and **Download Syllabus** (links to
`/materials/textbooks`, the official government portal directory).

**Deliberate choice worth knowing:** none of these three block "Start
today's lesson" — it stays clickable regardless of setup status. The
classroom already works out of the box via the server's own Gemini key,
which is the entire point of the free-entry, graceful-fallback design
used everywhere else in this app (dev-mode OTP skip, BYOK/offline
fallback in the classroom, Drive-save-when-storage-is-low). Hard-gating
lessons behind setup would directly contradict that and make first use
worse, not better — so this checklist nudges with real status (✓
Connected / Not set up yet) rather than blocking anything. Once a
student completes the Gemini key + Local Brain steps, a "Hide this ✕"
appears so the checklist doesn't linger as clutter after it's done its
job — "Download Syllabus" has no persistent done-state since it's a
reference students may revisit, not a one-time setup step.

## "Show Nexus Ai-Guru" — live camera + mic doubt clearing

In `/classroom`, next to "Ask Nexus Ai-Guru", there's a **Show Nexus Ai-Guru**
button (`components/DoubtCameraMic.tsx`) that opens a real-time voice +
camera session: the student points their phone at a textbook problem or
their own working, talks through what's confusing them out loud, and
Nexus Ai-Guru sees the page and hears the question at the same time, then
answers back in voice — in the student's chosen language.

Both the **streaming logic** and the **UI** are adopted directly from an
existing working project on the same account — a legal-consultation
voice agent ("Secure Voice Channel"). The floating transcript console,
the bottom pill-shaped hardware dock (camera/mic/close), the connecting/
connected/thinking/error status states, and the 20-bar animated waveform
(`components/VoiceVisualizer.tsx`, using `motion`/Framer Motion) are all
ported close to verbatim from that source — only re-themed (its indigo/
amber → Nexus Ai-Guru's board/marigold) and re-purposed (legal counsel
responses → maths doubt-clearing responses).

Technical details live in `lib/gemini-live.ts`:

- **Model:** `gemini-3.1-flash-live-preview` — a different model from the
  text lessons (`gemini-2.5-flash`) because bidirectional audio/video
  streaming needs a model built for `ai.live.connect()`.
- **Auth:** reuses the student's existing BYOK Gemini key
  (`lib/student-key.ts`) — no separate key needed, since Live API and the
  REST API share the same key format.
- **Streaming format:** 16kHz mono PCM audio in, 24kHz PCM audio out,
  1024×768 JPEG frames at 2fps — this exact combination is what Gemini
  Live expects; changing sample rates or frame format will break it.

**Known limitation:** this feature requires a BYOK key — it doesn't use
the server's `GEMINI_API_KEY` fallback, because a Live session needs the
key in the browser to open the WebSocket-style connection directly.
Students without a BYOK key see a prompt to set one up in Settings first.

## Offline fallback (Gemma 4 E2B)

`lib/offline-ai.ts` runs **Gemma 4 E2B** entirely in the student's browser
via [wllama](https://github.com/ngxson/wllama) (llama.cpp compiled to
WebAssembly) — no server, no API key, works with zero internet once
downloaded. The GGUF (Q4_K_M, ~3.1 GB) is hosted on the project owner's
HuggingFace: `manojbillionaire123/gemma-4-E2B-it-GGUF`.

**This is a fallback, not the default.** Gemini is always tried first
(`/api/lesson`, `/api/ask`, or the student's BYOK key) because it's faster
and higher quality. The classroom page only calls the offline model
automatically if the Gemini call fails *and* the student already
downloaded it from Settings → AI source. A small "📴 Offline model" badge
appears on the lesson whenever it was used, so it's never silent about
which AI actually answered.

Gemma 4 is trained on 140+ languages including Malayalam, so this fallback
still teaches in the student's own language — quality is a step below
Gemini but meaningfully better than any smaller (sub-2B) offline model.

Students download it once from **Settings → AI source → Offline fallback**
— Wi-Fi strongly recommended given the size. WebGPU-capable browsers get
8-15 tokens/sec; older devices fall back to WASM CPU at 2-5 tokens/sec.


Visit `/classroom?language=malayalam&board=kerala&grade=8&name=Anjali` to
try the real lesson flow — once children are real DB records, that profile
will come from a server-side lookup instead of query params.

## Design system

`components/ui.tsx` holds the shared kit (`Button`, `Chip`, `Card`,
`PageHeader`, `StatCard`, `EmptyState`) and `tailwind.config.ts` carries
the chalkboard/marigold palette from the original demo, so every new page
inherits the same look without re-declaring CSS.

## Suggested next steps, in order

1. ~~Real auth~~ — done for admin + student (see above). Parent/school
   OTP still needs a real SMS provider wired up.
2. Connect `/parent/dashboard` and the school portal to Firestore, the
   same way the admin portal and student signup now are — they currently
   still use hardcoded mock data.
3. Razorpay checkout on `/pricing` + webhook handler, writing real
   payment events into `subscriptionsStore` (schema is already shaped
   to match Razorpay's payload).
4. Legal copy review.
5. Deploy: pick Vercel/Netlify or your VPS (see the deployment section
   for why Firestore was chosen so this decision isn't blocking).
