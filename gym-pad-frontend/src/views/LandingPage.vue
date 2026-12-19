<script setup lang="ts">
import { RouterLink } from 'vue-router'
import BrandMark from '@/components/BrandMark.vue'
import LandingDemoPad from '@/components/LandingDemoPad.vue'

interface CoverageItem {
  topic: string
  detail: string
}

interface DashboardPreviewCard {
  name: string
  lastDone: string
  tone: 'fresh' | 'aging' | 'stale'
  exercises: string[]
  moreCount: number
}

const COVERAGE_ITEMS: CoverageItem[] = [
  {
    topic: 'Busy-machine swaps',
    detail:
      'Equipment taken? Tap Swap on any exercise to see alternatives targeting the same muscle — use one for today without changing your saved plan, or add it to your workout.',
  },
  {
    topic: 'Workout freshness',
    detail:
      'Every routine on your dashboard shows how many days ago you finished it, with a quiet color edge so overdue plans stand out immediately.',
  },
  {
    topic: 'Rest timer push alerts',
    detail:
      'Log a set and a 90-second countdown starts automatically. Add GymPad to your home screen to get a push notification when rest ends, even with the screen locked.',
  },
  {
    topic: 'Offline completion queue',
    detail:
      'Basement gym with no signal? Finishing a workout queues locally in the browser and syncs as soon as your connection returns.',
  },
  {
    topic: 'What stays out',
    detail:
      'No social feed, no streak guilt, no ads, and no subscription pop-ups between sets. Just your plans, your weights, and the next set.',
  },
]

const DASHBOARD_PREVIEW: DashboardPreviewCard[] = [
  {
    name: 'Push Day',
    lastDone: 'Today',
    tone: 'fresh',
    exercises: ['Barbell Bench Press', 'Incline Dumbbell Press', 'Cable Lateral Raise'],
    moreCount: 2,
  },
  {
    name: 'Pull Day',
    lastDone: '2 days ago',
    tone: 'fresh',
    exercises: ['Weighted Pull-Up', 'Chest-Supported Row', 'Face Pull'],
    moreCount: 1,
  },
  {
    name: 'Lower Body',
    lastDone: '5 days ago',
    tone: 'aging',
    exercises: ['Back Squat', 'Romanian Deadlift', 'Walking Lunge'],
    moreCount: 2,
  },
  {
    name: 'Core & Carry',
    lastDone: '10 days ago',
    tone: 'stale',
    exercises: ['Hanging Leg Raise', 'Farmer Carry', 'Dead Bug'],
    moreCount: 0,
  },
]

const FINAL_FACTS: string[] = [
  'Free account with email and password — ready in under a minute.',
  'Runs in any mobile or desktop browser, or install it as a home-screen PWA.',
  'Connect or revoke AI assistants for workout import anytime in Settings.',
]
</script>

<template>
  <div class="landing">
    <header class="ts-stage">
      <nav class="menu" aria-label="Primary">
        <RouterLink to="/" rel="home" class="home-link">
          <BrandMark />
        </RouterLink>
        <RouterLink to="/login" class="nav-login">Log in</RouterLink>
      </nav>

      <div class="work">
        <svg
          class="stage-prop-svg"
          viewBox="0 0 640 282"
          role="img"
          aria-label="Sample GymPad exercise sheet: Barbell Bench Press, 185 lbs, 8 reps, 4 sets, 2 of 4 sets logged, 1 minute 18 seconds rest timer"
        >
          <defs>
            <filter id="prop-shadow" x="-6%" y="-8%" width="112%" height="122%">
              <feDropShadow dx="0" dy="10" stdDeviation="12" flood-color="#1c1917" flood-opacity="0.11" />
            </filter>
          </defs>
          <g filter="url(#prop-shadow)">
            <rect x="16" y="14" width="608" height="248" rx="16" fill="#fffdf9" stroke="#dfd5c5" stroke-width="1.5" />
            <path d="M32 14.75H62V261.25H32A15.25 15.25 0 0 1 16.75 246V30A15.25 15.25 0 0 1 32 14.75Z" fill="#ebe2d3" />
            <line x1="62" y1="14.75" x2="62" y2="261.25" stroke="#dfd5c5" stroke-width="1.5" />
            <g transform="translate(39 124) rotate(-90)">
              <text x="0" y="4" text-anchor="middle" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="11.5" font-weight="800" letter-spacing="2">DONE</text>
            </g>
            <text x="39" y="168" text-anchor="middle" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="15" font-weight="700">→</text>

            <text x="86" y="52" fill="#8f2d08" font-family="Figtree, system-ui, sans-serif" font-size="13.5" font-weight="600">Push Day</text>
            <text x="86" y="80" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="23" font-weight="700">Barbell Bench Press</text>

            <rect x="498" y="38" width="102" height="38" rx="19" fill="#f5efe6" stroke="#dfd5c5" stroke-width="1.25" />
            <circle cx="520" cy="57" r="11" fill="none" stroke="#dfd5c5" stroke-width="3" />
            <circle cx="520" cy="57" r="11" fill="none" stroke="#c2410c" stroke-width="3" stroke-linecap="round" stroke-dasharray="69.1" stroke-dashoffset="13" transform="rotate(-90 520 57)" />
            <text x="540" y="62.5" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="16" font-weight="700">1:18</text>

            <rect x="86" y="104" width="164" height="82" rx="10" fill="#f6ede0" stroke="#dfd5c5" stroke-width="1.25" />
            <text x="102" y="128" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="13" font-weight="500">Weight</text>
            <text x="102" y="164" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="26" font-weight="700">185</text>
            <text x="152" y="164" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="14.5" font-weight="500">lbs</text>

            <rect x="262" y="104" width="164" height="82" rx="10" fill="#f6ede0" stroke="#dfd5c5" stroke-width="1.25" />
            <text x="278" y="128" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="13" font-weight="500">Reps</text>
            <text x="278" y="164" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="26" font-weight="700">8</text>

            <rect x="438" y="104" width="162" height="82" rx="10" fill="#f6ede0" stroke="#dfd5c5" stroke-width="1.25" />
            <text x="454" y="128" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="13" font-weight="500">Sets</text>
            <text x="454" y="164" fill="#1c1917" font-family="Figtree, system-ui, sans-serif" font-size="26" font-weight="700">4</text>

            <circle cx="96" cy="224" r="9.5" fill="#1f7a4c" stroke="#1f7a4c" stroke-width="2" />
            <circle cx="126" cy="224" r="9.5" fill="#1f7a4c" stroke="#1f7a4c" stroke-width="2" />
            <circle cx="156" cy="224" r="9.5" fill="#fffdf9" stroke="#c8bba6" stroke-width="2" />
            <circle cx="186" cy="224" r="9.5" fill="#fffdf9" stroke="#c8bba6" stroke-width="2" />
            <text x="600" y="229" text-anchor="end" fill="#57534e" font-family="Figtree, system-ui, sans-serif" font-size="14.5" font-weight="600">2 / 4 sets</text>
          </g>
        </svg>
      </div>

      <h1 class="title ts-title">Log sets between breaths.</h1>

      <p class="context">
        A quiet workout pad for plans, weights, and rest timers. Tap a set, swipe when done, put your phone down.
      </p>

      <div class="action">
        <RouterLink to="/login" class="ts-button">Start your pad</RouterLink>
      </div>
    </header>

    <main class="ts-flow">
      <section class="piece-2" aria-labelledby="compare-heading">
        <h2 id="compare-heading" class="heading">Most gym apps ask for six taps before you lift.</h2>

        <div class="other compare-card muted-panel">
          <h3 class="panel-label">Typical tracker</h3>
          <ul class="friction-list">
            <li>Dismiss a promo banner</li>
            <li>Scroll past a social feed</li>
            <li>Open exercise picker modal</li>
            <li>Type weight into a tiny cell</li>
            <li>Tap check, confirm modal, start timer manually</li>
          </ul>
          <p class="panel-caption">Five screens between you and the next set.</p>
        </div>

        <div class="work compare-card clear-panel">
          <h3 class="panel-label accent-label">GymPad</h3>
          <ol class="direct-list">
            <li>
              <strong>Tap the card once</strong>
              <span>Logs the next set and starts your 90-second rest timer.</span>
            </li>
            <li>
              <strong>Swipe right when finished</strong>
              <span>Marks the whole exercise done and updates your workout progress.</span>
            </li>
          </ol>
          <p class="panel-caption">One gesture per set. Nothing else in the way.</p>
        </div>
      </section>

      <section id="try-demo" class="piece-3" aria-labelledby="demo-heading">
        <h2 id="demo-heading" class="heading">Try a workout right here.</h2>
        <div class="action demo-aside">
          <p class="aside-copy">
            Tap any exercise card to log a set, tap Swap if a machine is taken, or pull the left rail right to mark it
            finished.
          </p>
          <p class="sample-note">
            Sample session held in memory only — no account required and nothing is written to a database.
          </p>
          <RouterLink to="/login" class="btn btn-primary">Create a free pad</RouterLink>
        </div>
        <div class="work">
          <LandingDemoPad />
        </div>
      </section>

      <section class="piece-4" aria-label="Legible workout typography">
        <div class="work precision-frame">
          <div class="precision-row-head">
            <span class="precision-title">Romanian Deadlift</span>
            <span class="precision-done-pill">3 / 3 sets</span>
          </div>
          <dl class="precision-metrics">
            <div>
              <dt>Weight</dt>
              <dd>185 <small>lbs</small></dd>
            </div>
            <div>
              <dt>Reps</dt>
              <dd>8</dd>
            </div>
            <div>
              <dt>Sets</dt>
              <dd>3</dd>
            </div>
          </dl>
        </div>

        <div class="other scale-strip">
          <div class="scale-row">
            <span class="scale-label">Lower Body</span>
            <span class="scale-pct">67% done</span>
          </div>
          <div class="scale-bar" aria-hidden="true">
            <div class="scale-fill"></div>
          </div>
          <p class="scale-meta">2 of 3 exercises complete</p>
        </div>

        <p class="context">
          Weights, reps, and set dots stay large and tabular-aligned so you can read last week's numbers from the
          bench without squinting.
        </p>
      </section>

      <section class="piece-5" aria-labelledby="coverage-heading">
        <h2 id="coverage-heading" class="heading">What stays in the app, and what stays out.</h2>
        <dl class="records coverage-ledger">
          <div v-for="item in COVERAGE_ITEMS" :key="item.topic" class="ledger-row">
            <dt>{{ item.topic }}</dt>
            <dd>{{ item.detail }}</dd>
          </div>
        </dl>
      </section>

      <section class="piece-6" aria-labelledby="import-heading">
        <h2 id="import-heading" class="heading">Paste a routine from Notes or an AI chat.</h2>
        <div class="context import-block">
          <p>
            Paste plain lines directly into GymPad's bulk importer, or connect Claude or ChatGPT via OAuth MCP so your
            assistant can push a routine straight into your account.
          </p>
          <div class="import-sample" aria-label="Example bulk import validation">
            <div class="import-line valid">
              <code>Barbell Bench Press, 4, 8, 185</code>
              <span>Ready</span>
            </div>
            <div class="import-line invalid">
              <code>Incline Dumbbell Press, 3, ten, 65</code>
              <span>Fix reps: use a whole number</span>
            </div>
          </div>
          <p class="import-footnote">
            Mistyped rows stay in your draft with the smallest fix highlighted inline, up to 30 exercises per import.
          </p>
        </div>
      </section>

      <section class="piece-7" aria-label="Dashboard overview preview">
        <div class="work dashboard-window">
          <div class="window-bar">
            <BrandMark size="sm" />
            <span class="window-meta">Sample dashboard · Your workouts</span>
          </div>
          <div class="window-grid">
            <article
              v-for="plan in DASHBOARD_PREVIEW"
              :key="plan.name"
              class="preview-card"
              :class="plan.tone"
            >
              <div class="preview-head">
                <h3>{{ plan.name }}</h3>
                <span class="preview-age" :class="plan.tone">{{ plan.lastDone }}</span>
              </div>
              <ul class="preview-list">
                <li v-for="ex in plan.exercises" :key="ex">{{ ex }}</li>
                <li v-if="plan.moreCount > 0" class="preview-more">+{{ plan.moreCount }} more</li>
              </ul>
            </article>
          </div>
        </div>
      </section>

      <section class="piece-8" aria-labelledby="start-heading">
        <h2 id="start-heading" class="heading">Open a clean pad for your next session.</h2>
        <ul class="records final-list">
          <li v-for="fact in FINAL_FACTS" :key="fact">{{ fact }}</li>
        </ul>
        <div class="action final-actions">
          <RouterLink to="/login" class="btn btn-primary btn-large">Create your account</RouterLink>
          <RouterLink to="/login" class="btn btn-secondary btn-large">Log in</RouterLink>
        </div>
      </section>
    </main>

    <footer class="landing-footer">
      <BrandMark size="sm" />
      <RouterLink to="/login" class="footer-link">Log in</RouterLink>
    </footer>
  </div>
</template>

<style scoped>
.landing {
  background: var(--bg);
  color: var(--text);
  min-height: 100vh;
  min-height: 100dvh;
}

.ts-stage {
  box-sizing: border-box;
  display: grid;
  isolation: isolate;
  --space: clamp(min(1.25rem, 6vw), 3.8vw, 5.5rem);
  min-block-size: min(92svh, 76vw);
  max-width: 1380px;
  margin: 0 auto;
  padding: clamp(1rem, 2.5vw, 2rem) var(--space) clamp(2rem, 4vw, 3.5rem);
  gap: clamp(1rem, 1.8vw, 2.25rem);
  align-items: center;
  grid-template-columns: 1fr 5fr 2.4fr;
  grid-template-rows: auto 1fr auto auto;
  grid-template-areas:
    "menu menu menu"
    ". work work"
    ". title context"
    ". title action";
}

.ts-stage > * {
  margin: 0;
  min-inline-size: 0;
}

.ts-stage > .menu {
  grid-area: menu;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1.5rem;
  font-size: 1rem;
  font-weight: 480;
  line-height: 1.25;
  align-self: start;
  padding-bottom: 1rem;
  border-bottom: 1px solid var(--border);
}

.home-link {
  text-decoration: none;
  color: inherit;
}

.stage-prop-svg {
  display: block;
  width: 100%;
  height: auto;
}

.nav-login {
  display: inline-flex;
  align-items: center;
  min-height: 2.5rem;
  padding: 0.4rem 1rem;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--card-bg);
  color: var(--text);
  font-weight: 600;
  text-decoration: none;
  transition: background 0.15s, border-color 0.15s;
}

.nav-login:hover {
  background: var(--bg-subtle);
  border-color: var(--text);
}

.ts-stage > .work {
  grid-area: work;
  align-self: end;
  width: 100%;
  max-width: 640px;
}

.ts-stage > .title {
  grid-area: title;
  overflow-wrap: anywhere;
  text-wrap: balance;
  font-size: clamp(2.15rem, 6.2vw, 5.75rem);
  font-weight: 560;
  letter-spacing: -0.025em;
  line-height: 0.98;
  align-self: start;
}

.ts-stage > .context {
  grid-area: context;
  font-size: clamp(1.05rem, 1.35vw, 1.3rem);
  max-inline-size: 38ch;
  line-height: 1.48;
  color: var(--muted);
  overflow-wrap: anywhere;
  align-self: start;
}

.ts-stage > .action {
  grid-area: action;
  justify-self: start;
  min-inline-size: min-content;
}

.ts-stage > .action > .ts-button {
  --ts-fill: var(--accent);
  --ts-label: var(--card-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  position: relative;
  box-sizing: border-box;
  max-inline-size: 100%;
  min-inline-size: 2.75rem;
  min-block-size: 3.125em;
  padding: 0.78em 1.55em;
  appearance: none;
  border: 0;
  border-radius: 12px;
  color: var(--ts-label);
  background: var(--ts-fill);
  box-shadow: 0 2px 0 var(--accent-ink), 0 10px 24px -12px rgba(194, 65, 12, 0.55);
  text-decoration: none;
  font: inherit;
  font-size: clamp(1rem, 1.15vw, 1.18rem);
  font-weight: 600;
  line-height: 1.28;
  text-align: center;
  cursor: pointer;
  touch-action: manipulation;
  transition: background 160ms ease, transform 160ms ease, box-shadow 160ms ease;
}

.ts-stage > .action > .ts-button:focus-visible {
  outline: 2px solid var(--text);
  outline-offset: 4px;
}

@media (hover: hover) and (pointer: fine) {
  .ts-stage > .action > .ts-button:hover {
    background: var(--accent-hover);
    transform: translateY(-1px);
  }
}

.ts-stage > .action > .ts-button:active {
  transform: translateY(1px);
  box-shadow: 0 1px 0 var(--accent-ink);
}

.ts-flow {
  --side: clamp(1.15rem, 3.8vw, 5.5rem);
  --gap: clamp(1.15rem, 2vw, 2.25rem);
  max-width: 1380px;
  margin: 0 auto;
  padding-bottom: clamp(3rem, 7vw, 6rem);
}

.ts-flow > * {
  box-sizing: border-box;
  display: grid;
  padding-inline: var(--side);
  gap: var(--gap);
  align-items: center;
  grid-template-columns: repeat(6, minmax(0, 1fr));
  overflow-wrap: anywhere;
}

.ts-flow > * > * {
  min-inline-size: 0;
  margin: 0;
}

.ts-flow > * > .heading {
  grid-area: heading;
  font-size: clamp(1.5rem, 3vw, 3.15rem);
  font-weight: 560;
  letter-spacing: -0.02em;
  line-height: 1.08;
  text-wrap: balance;
}

.ts-flow > * > .context {
  grid-area: context;
  max-inline-size: 46ch;
  line-height: 1.55;
  color: var(--muted);
  font-size: 1.05rem;
}

.ts-flow > * > .work {
  grid-area: work;
}

.ts-flow > * > .other {
  grid-area: other;
}

.ts-flow > * > .records {
  grid-area: records;
}

.ts-flow > * > .action {
  grid-area: action;
}

.ts-flow > .piece-2 {
  margin-block-start: clamp(3rem, 7vw, 7rem);
  grid-template-areas:
    ". heading heading heading heading ."
    "other other other work work work";
  align-items: stretch;
}

.compare-card {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: clamp(1.25rem, 2.5vw, 1.75rem);
  border-radius: var(--radius-lg);
  border: 1px solid var(--border);
}

.muted-panel {
  background: var(--bg-subtle);
}

.clear-panel {
  background: var(--card-bg);
  box-shadow: var(--shadow-card);
  border-color: var(--border-strong);
}

.panel-label {
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: var(--muted);
}

.accent-label {
  color: var(--accent-ink);
}

.friction-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.friction-list li {
  padding: 0.55rem 0.75rem;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg);
  color: var(--muted);
  font-size: 0.95rem;
}

.direct-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.direct-list li {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  padding: 0.9rem 1rem;
  border-left: 3px solid var(--accent);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
  background: var(--chip-bg);
}

.direct-list strong {
  font-size: 1.05rem;
}

.direct-list span {
  font-size: 0.95rem;
  color: var(--muted);
}

.panel-caption {
  margin: auto 0 0;
  font-size: 0.92rem;
  font-weight: 600;
  color: var(--muted);
}

.ts-flow > .piece-3 {
  margin-block-start: clamp(3.5rem, 8vw, 8rem);
  grid-template-areas:
    "heading heading . work work work"
    "action action . work work work";
  align-items: start;
}

.demo-aside {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
}

.aside-copy {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.5;
  color: var(--muted);
}

.sample-note {
  margin: 0;
  font-size: 0.9rem;
  color: var(--muted);
  padding-left: 0.75rem;
  border-left: 2px solid var(--border-strong);
}

.ts-flow > .piece-4 {
  margin-block-start: clamp(3rem, 6vw, 6.5rem);
  grid-template-areas:
    "work work work work other other"
    "work work work work context context";
}

.precision-frame {
  padding: clamp(1.25rem, 3vw, 2.25rem);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--card-bg);
  box-shadow: var(--shadow-card);
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.precision-row-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
}

.precision-title {
  font-size: clamp(1.25rem, 2.4vw, 1.85rem);
  font-weight: 700;
}

.precision-done-pill {
  padding: 0.25rem 0.7rem;
  border-radius: 999px;
  background: var(--success-bg);
  color: var(--success-dark);
  font-size: 0.875rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.precision-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 0.75rem;
  margin: 0;
}

.precision-metrics div {
  padding: clamp(0.75rem, 1.8vw, 1.25rem);
  border-radius: var(--radius-md);
  background: var(--chip-bg);
  border: 1px solid var(--border);
}

.precision-metrics dt {
  font-size: 0.85rem;
  color: var(--muted);
}

.precision-metrics dd {
  margin: 0.2rem 0 0;
  font-size: clamp(1.5rem, 3vw, 2.4rem);
  font-weight: 700;
  line-height: 1.05;
  font-variant-numeric: tabular-nums;
}

.precision-metrics small {
  font-size: 0.95rem;
  font-weight: 500;
  color: var(--muted);
}

.scale-strip {
  padding: 1.15rem 1.25rem;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--card-bg);
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.scale-row {
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  font-weight: 600;
}

.scale-pct {
  color: var(--success-dark);
  font-variant-numeric: tabular-nums;
}

.scale-bar {
  height: 0.5rem;
  border-radius: 999px;
  background: var(--bg-subtle);
  overflow: hidden;
}

.scale-fill {
  width: 67%;
  height: 100%;
  background: var(--success);
}

.scale-meta {
  margin: 0;
  font-size: 0.875rem;
  color: var(--muted);
}

.ts-flow > .piece-5 {
  margin-block-start: clamp(3.5rem, 8vw, 7.5rem);
  grid-template-areas:
    "heading heading heading heading . ."
    ". . records records records records";
  align-items: start;
}

.coverage-ledger {
  display: flex;
  flex-direction: column;
  border-top: 1px solid var(--border-strong);
}

.ledger-row {
  display: grid;
  grid-template-columns: minmax(9rem, 13rem) 1fr;
  gap: 0.5rem 1.5rem;
  padding: 1.25rem 0;
  border-bottom: 1px solid var(--border);
}

.ledger-row dt {
  font-weight: 700;
  font-size: 1.05rem;
}

.ledger-row dd {
  margin: 0;
  color: var(--muted);
  line-height: 1.55;
}

.ts-flow > .piece-6 {
  margin-block-start: clamp(3.5rem, 9vw, 9rem);
  grid-template-areas:
    "heading heading heading heading heading ."
    ". . context context context context";
}

.import-block {
  max-inline-size: 58ch;
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.import-block p {
  margin: 0;
}

.import-sample {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
}

.import-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.75rem 1rem;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border);
  background: var(--card-bg);
  font-size: 0.9rem;
}

.import-line code {
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  color: var(--text);
  overflow-wrap: anywhere;
}

.import-line.valid span {
  font-weight: 600;
  color: var(--success-dark);
}

.import-line.invalid {
  border-color: #eab5b5;
  background: var(--danger-bg);
}

.import-line.invalid span {
  font-weight: 600;
  color: var(--danger);
}

.import-footnote {
  font-size: 0.9rem;
  color: var(--muted);
}

.ts-flow > .piece-7 {
  margin-block-start: clamp(3.5rem, 8vw, 7.5rem);
  grid-template-areas: ". work work work work .";
}

.dashboard-window {
  padding: clamp(1rem, 2.5vw, 1.75rem);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-subtle);
  box-shadow: var(--shadow-raised);
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.window-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding-bottom: 0.85rem;
  border-bottom: 1px solid var(--border);
}

.window-meta {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--muted);
}

.window-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;
}

.preview-card {
  padding: 1rem 1.1rem;
  border: 1px solid var(--border);
  border-left-width: 4px;
  border-radius: var(--radius-md);
  background: var(--card-bg);
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
}

.preview-card.fresh {
  border-left-color: var(--success);
}

.preview-card.aging {
  border-left-color: var(--warning);
}

.preview-card.stale {
  border-left-color: var(--danger);
}

.preview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.4rem;
}

.preview-head h3 {
  margin: 0;
  font-size: 1.1rem;
  font-weight: 700;
}

.preview-age {
  font-size: 0.82rem;
  font-weight: 600;
}

.preview-age.fresh {
  color: var(--success-dark);
}

.preview-age.aging {
  color: var(--warning);
}

.preview-age.stale {
  color: var(--danger);
}

.preview-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  font-size: 0.9rem;
  color: var(--text);
}

.preview-more {
  color: var(--muted);
}

.ts-flow > .piece-8 {
  margin-block-start: clamp(4rem, 9vw, 9rem);
  grid-template-areas:
    "heading heading . records records records"
    ". . . action action action";
  align-items: start;
}

.final-list {
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  font-size: 1.02rem;
  color: var(--muted);
}

.final-list li {
  padding-left: 1.25rem;
  position: relative;
}

.final-list li::before {
  content: "";
  position: absolute;
  left: 0;
  top: 0.55em;
  width: 0.45rem;
  height: 0.45rem;
  border-radius: 50%;
  background: var(--accent);
}

.final-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
}

.btn-large {
  padding: 0.8rem 1.4rem;
  font-size: 1.02rem;
}

.landing-footer {
  max-width: 1380px;
  margin: 0 auto;
  padding: 1.5rem clamp(1.15rem, 3.8vw, 5.5rem) 2.5rem;
  border-top: 1px solid var(--border);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem 1rem;
}

.footer-link {
  color: var(--muted);
  font-weight: 600;
  text-decoration: none;
}

.footer-link:hover {
  color: var(--text);
}

@media (width > 760px) {
  .ts-flow > .piece-3 > .heading {
    align-self: end;
  }

  .ts-flow > .piece-3 > .action {
    align-self: start;
  }

  .ts-flow > .piece-4 > .other {
    align-self: end;
  }

  .ts-flow > .piece-4 > .context {
    align-self: start;
  }
}

@media (max-width: 760px) {
  .ts-stage {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto auto auto auto auto;
    grid-template-areas:
      "menu"
      "title"
      "context"
      "action"
      "work";
    min-block-size: auto;
  }

  .ts-stage > .title {
    font-size: clamp(2rem, 10vw, 3.2rem);
  }

  .ts-stage > .action {
    justify-self: start;
  }

  .ts-flow > .piece-2 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "heading"
      "work"
      "other";
  }

  .ts-flow > .piece-3 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "heading"
      "work"
      "action";
  }

  .ts-flow > .piece-4 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "work"
      "other"
      "context";
  }

  .ts-flow > .piece-5 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "heading"
      "records";
  }

  .ts-flow > .piece-6 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "heading"
      "context";
  }

  .ts-flow > .piece-7 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas: "work";
  }

  .ts-flow > .piece-8 {
    grid-template-columns: minmax(0, 1fr);
    grid-template-areas:
      "heading"
      "records"
      "action";
  }

  .ledger-row {
    grid-template-columns: minmax(0, 1fr);
  }

  .window-grid {
    grid-template-columns: minmax(0, 1fr);
  }
}
</style>
