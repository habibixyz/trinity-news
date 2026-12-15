/**
 * TRINITY9LABS — Shared Studio View Markup
 * Rendered seamlessly inside the main TRINITY9 SPA (#/labs) and referenced by standalone /labs.html.
 */

export function renderLabsViewHtml({ standalone = false } = {}) {
  const navBack = standalone ? '/' : '#/';
  const navWealth = standalone ? '/#/wealth' : '#/wealth';
  return `
    <div class="labs-shell">
      <section class="labs-hero">
        <div class="labs-hero-top">
          <div class="labs-kicker">TRINITY9LABS &bull; AI-NATIVE SOFTWARE &amp; PRODUCT STUDIO</div>
          ${standalone ? `<a href="/#/labs" class="labs-app-pill">Open in App Shell &rarr;</a>` : `<a href="${navWealth}" class="labs-app-pill">Real Wealth Tool &rarr;</a>`}
        </div>
        <h1 class="labs-title">We build fast 0-to-1 AI products, real-time terminals, and web apps.</h1>
        <p class="labs-lead">
          Founded by <strong>Tanvir Khan</strong>, <strong>Trinity9Labs</strong> is the engineering studio behind
          <strong>TRINITY9</strong> (<code>trinity9.online</code>). We partner with founders and teams to take ideas
          from rough prototype to shipped, verified production software in weeks &mdash; across AI automation,
          interactive frontends, digital commerce, and Web3.
        </p>
        <div class="labs-cta-row">
          <button type="button" class="labs-btn labs-btn-primary" id="labsStartProjectBtn" aria-expanded="false">Start a Project &rarr;</button>
          <a href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=tanizcoldz@gmail.com&amp;su=Project%20Inquiry%20%E2%80%94%20Trinity9Labs"
            target="_blank" rel="noopener noreferrer" class="labs-btn">Email via Gmail</a>
          <button type="button" class="labs-btn" id="labsCopyEmailBtn" data-email="tanizcoldz@gmail.com">Copy Email</button>
          <a href="https://github.com/habibixyz" target="_blank" rel="noopener noreferrer" class="labs-btn">GitHub (@habibixyz)</a>
          <a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer" class="labs-btn">DM on X</a>
          ${!standalone ? `<a href="${navBack}" class="labs-btn">&larr; Back to News</a>` : ''}
        </div>
        <div class="labs-contact-drawer" id="labsContactDrawer" hidden>
          <div class="labs-contact-head">
            <span>START A PROJECT WITH TRINITY9LABS</span>
            <button type="button" class="labs-drawer-close" id="labsDrawerCloseBtn" aria-label="Close">&times;</button>
          </div>
          <p class="labs-contact-note">Pick whichever channel works best on your device &mdash; we reply directly within 24 hours:</p>
          <div class="labs-cta-row">
            <a href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=tanizcoldz@gmail.com&amp;su=Project%20Inquiry%20%E2%80%94%20Trinity9Labs&amp;body=Hi%20Tanvir%2C%0A%0AI%27d%20like%20to%20build%3A%20%0ATimeline%3A%20%0A"
              target="_blank" rel="noopener noreferrer" class="labs-btn labs-btn-primary">Open Gmail Compose &rarr;</a>
            <button type="button" class="labs-btn" id="labsCopyEmailDrawerBtn" data-email="tanizcoldz@gmail.com">Copy tanizcoldz@gmail.com</button>
            <a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer" class="labs-btn">DM @Trinity9labs on X</a>
            <a href="mailto:tanizcoldz@gmail.com?subject=Project%20Inquiry%20%E2%80%94%20Trinity9Labs" class="labs-btn">Default Mail App</a>
          </div>
        </div>
      </section>

      <div class="labs-sec-title">What We Build</div>
      <div class="labs-grid-3">
        <div class="labs-card">
          <h3>0-to-1 MVP Sprints</h3>
          <p>Rapidly scope, design, build, and deploy full-stack web apps and interactive consumer products with real users in mind &mdash; zero agency bloat.</p>
        </div>
        <div class="labs-card">
          <h3>AI Agents &amp; Automation</h3>
          <p>Production LLM workflows, multi-source ingestion pipelines, verification/guardrail scripts, and autonomous scheduled systems built with strict factual integrity.</p>
        </div>
        <div class="labs-card">
          <h3>Live Telemetry &amp; Dashboards</h3>
          <p>Multi-API financial terminals, Canvas chart/PNG card engines, cross-asset screeners, and ultra-responsive mobile/desktop UIs.</p>
        </div>
      </div>

      <div class="labs-sec-title">Core Engineering Stack</div>
      <div class="labs-grid-2">
        <div class="labs-card">
          <h3>Frontend &amp; Interactive Craft</h3>
          <p>Clean state handling, instant client-side Canvas rendering, accessible popovers/charts, and mobile-first speed.</p>
          <div class="labs-stack-list">
            <span class="labs-stack-chip">TypeScript</span>
            <span class="labs-stack-chip">JavaScript (ES6+)</span>
            <span class="labs-stack-chip">React / Next.js</span>
            <span class="labs-stack-chip">HTML5 Canvas</span>
            <span class="labs-stack-chip">Responsive CSS</span>
          </div>
        </div>
        <div class="labs-card">
          <h3>Backend, AI &amp; Infrastructure</h3>
          <p>Resilient data aggregation with fallback caching, automated CI pipelines, Web3 integrations, and cloud deployments.</p>
          <div class="labs-stack-list">
            <span class="labs-stack-chip">Node.js</span>
            <span class="labs-stack-chip">REST / Live APIs</span>
            <span class="labs-stack-chip">Gemini / LLM APIs</span>
            <span class="labs-stack-chip">Solidity / Web3</span>
            <span class="labs-stack-chip">GitHub Actions &amp; Vercel</span>
          </div>
        </div>
      </div>

      <div class="labs-sec-title">Shipped Products &amp; Live Prototypes</div>
      <div class="labs-grid-2">
        <article class="labs-card">
          <h3><span>TRINITY9</span> <span class="labs-pill">LIVE &bull; FLAGSHIP</span></h3>
          <p>Automated 24/7 global finance &amp; AI newsroom featuring live telemetry for 100 equities + 100 cryptos, real-time Yahoo OHLC charts, and a 9-currency Real Wealth Check &amp; Morning Card PNG tool.</p>
          <div class="labs-card-links">
            <a href="https://www.trinity9.online/" target="_blank" rel="noopener noreferrer">trinity9.online &rarr;</a>
            <a href="https://github.com/habibixyz/trinity-news" target="_blank" rel="noopener noreferrer" class="secondary">GitHub Repo</a>
          </div>
        </article>

        <article class="labs-card">
          <h3><span>Solchat</span> <span class="labs-pill">TypeScript</span></h3>
          <p>Retro real-time crypto chat application with native tipping flows and low-friction interactive UX.</p>
          <div class="labs-card-links">
            <a href="https://solchat.fun/" target="_blank" rel="noopener noreferrer">solchat.fun &rarr;</a>
            <a href="https://github.com/habibixyz/solchat" target="_blank" rel="noopener noreferrer" class="secondary">GitHub Repo</a>
          </div>
        </article>

        <article class="labs-card">
          <h3><span>Mirha &amp; Co</span> <span class="labs-pill">TypeScript</span></h3>
          <p>Modern beauty &amp; wellness technology brand and curated digital commerce experience.</p>
          <div class="labs-card-links">
            <a href="https://www.mirhaandco.com/" target="_blank" rel="noopener noreferrer">mirhaandco.com &rarr;</a>
            <a href="https://github.com/habibixyz/mirha-and-co" target="_blank" rel="noopener noreferrer" class="secondary">GitHub Repo</a>
          </div>
        </article>

        <article class="labs-card">
          <h3><span>Goal Rush</span> <span class="labs-pill">Web3 &bull; Hackathon</span></h3>
          <p>Interactive Web3 product built for the X Layer Build X Hackathon with live playable deployment.</p>
          <div class="labs-card-links">
            <a href="https://goalrush.fun/" target="_blank" rel="noopener noreferrer">goalrush.fun &rarr;</a>
            <a href="https://github.com/habibixyz/Goal-Rush" target="_blank" rel="noopener noreferrer" class="secondary">GitHub Repo</a>
          </div>
        </article>

        <article class="labs-card">
          <h3><span>Absconded (vyrm.space)</span> <span class="labs-pill">Web Experience</span></h3>
          <p>Interactive digital publication and bespoke frontend web experience built from scratch.</p>
          <div class="labs-card-links">
            <a href="https://www.vyrm.space/" target="_blank" rel="noopener noreferrer">vyrm.space &rarr;</a>
            <a href="https://github.com/habibixyz/Absconded" target="_blank" rel="noopener noreferrer" class="secondary">GitHub Repo</a>
          </div>
        </article>

        <article class="labs-card">
          <h3><span>Barakah AI &amp; Pact Protocol</span> <span class="labs-pill">AI Agents</span></h3>
          <p>Autonomous food surplus logistics AI agent (Dubai Chamber AI Agents Championship) &amp; decentralized service discovery/escrow primitives in TypeScript for agent-to-agent workflows.</p>
          <div class="labs-card-links">
            <a href="https://github.com/habibixyz/barakah-ai-agent" target="_blank" rel="noopener noreferrer">Barakah AI &rarr;</a>
            <a href="https://github.com/habibixyz/Pact-Protocol" target="_blank" rel="noopener noreferrer" class="secondary">Pact Protocol</a>
          </div>
        </article>
      </div>

      <div class="labs-sec-title">Work With Us</div>
      <div class="labs-grid-3">
        <div class="labs-card">
          <h3>MVP Build Sprint</h3>
          <p><strong>2&ndash;4 Weeks</strong> &mdash; Scope, UI/UX, full-stack build, deployment, and handoff of your production repo.</p>
        </div>
        <div class="labs-card">
          <h3>AI &amp; Data Integration</h3>
          <p><strong>1&ndash;2 Weeks</strong> &mdash; Add LLM agents, live financial/public APIs, or automated workflows to an existing app.</p>
        </div>
        <div class="labs-card">
          <h3>Direct Contact</h3>
          <p>Reach <button type="button" class="labs-inline-copy" id="labsCopyEmailInlineBtn" data-email="tanizcoldz@gmail.com">tanizcoldz@gmail.com</button> (<a href="https://mail.google.com/mail/?view=cm&amp;fs=1&amp;to=tanizcoldz@gmail.com&amp;su=Project%20Inquiry%20%E2%80%94%20Trinity9Labs" target="_blank" rel="noopener noreferrer" class="labs-accent-link">Gmail</a>) or message <a href="https://x.com/Trinity9labs" target="_blank" rel="noopener noreferrer" class="labs-accent-link">@Trinity9labs</a> on X.</p>
        </div>
      </div>

      <section aria-label="Frequently Asked Questions">
        <div class="labs-sec-title">Frequently Asked Questions</div>
        <div class="labs-grid-3">
          <div class="labs-card">
            <h3>What does Trinity9Labs build?</h3>
            <p>0-to-1 web apps, custom AI agent workflows and LLM pipelines, interactive Canvas tools, and real-time financial dashboards built with TypeScript, JavaScript, React/Next.js, and Node.js.</p>
          </div>
          <div class="labs-card">
            <h3>How fast does an MVP sprint take?</h3>
            <p>Focused 0-to-1 MVP builds typically ship in 2 to 4 weeks, while targeted AI workflow or live API integrations take 1 to 2 weeks from scoping to live deployment.</p>
          </div>
          <div class="labs-card">
            <h3>Who founded Trinity9Labs?</h3>
            <p>Founded by <strong>Tanvir Khan</strong>, creator of TRINITY9, Solchat, Mirha &amp; Co, and Goal Rush &mdash; handling scoping, architecture, UI, and deployment directly.</p>
          </div>
        </div>
      </section>
    </div>
  `;
}

export function wireLabsInteractions(rootEl, notify) {
  if (!rootEl) return;
  const drawer = rootEl.querySelector('#labsContactDrawer');
  const startBtn = rootEl.querySelector('#labsStartProjectBtn');
  const closeBtn = rootEl.querySelector('#labsDrawerCloseBtn');

  if (startBtn && drawer) {
    startBtn.addEventListener('click', () => {
      const nextOpen = drawer.hidden;
      drawer.hidden = !nextOpen;
      startBtn.setAttribute('aria-expanded', nextOpen ? 'true' : 'false');
    });
  }
  if (closeBtn && drawer) {
    closeBtn.addEventListener('click', () => {
      drawer.hidden = true;
      startBtn?.setAttribute('aria-expanded', 'false');
    });
  }

  rootEl.querySelectorAll('[data-email]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const email = btn.dataset.email || 'tanizcoldz@gmail.com';
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(email);
        } else {
          const ta = document.createElement('textarea');
          ta.value = email;
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          ta.remove();
        }
        const orig = btn.textContent;
        btn.textContent = `✓ Copied ${email}`;
        setTimeout(() => { btn.textContent = orig; }, 2200);
        notify?.(`Copied ${email}`);
      } catch {
        notify?.(email);
      }
    });
  });
}
