<script>
  import Navbar from './components/Navbar.svelte';
  import PolicyEditor from './components/PolicyEditor.svelte';
  import PolicyResults from './components/PolicyResults.svelte';
  import { DEFAULT_OPTIONS, analyzePolicy, splitPolicy } from './lib/policyEngine.js';
  import { SAMPLE_POLICIES } from './lib/samples.js';

  let theme = $state(
    typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-theme') || 'light'
      : 'light'
  );

  let rawJson = $state('');
  let fileName = $state('');
  let options = $state({ ...DEFAULT_OPTIONS });
  let result = $state(null);
  let hasSplitOnce = $state(false);
  let errorBanner = $state(null);
  let toastMessage = $state('');
  let toastTimer = null;

  let analysis = $derived(analyzePolicy(rawJson, Number(options.maxChars) || 6144));

  // Instant live re-split when options change after the user has already run a split
  $effect(() => {
    const snapshot = {
      maxChars: options.maxChars,
      baseName: options.baseName,
      separateReadWriteStatements: options.separateReadWriteStatements,
      separateReadWritePolicies: options.separateReadWritePolicies,
      groupByService: options.groupByService,
      cleanDuplicates: options.cleanDuplicates,
      subsumeWildcards: options.subsumeWildcards,
      generateSids: options.generateSids
    };
    if (hasSplitOnce && analysis?.valid) {
      try {
        result = splitPolicy(rawJson, snapshot);
        errorBanner = null;
      } catch (err) {
        errorBanner = err.message;
      }
    }
  });

  function toggleTheme() {
    theme = theme === 'dark' ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('aps-theme', theme);
    } catch {}
  }

  function showToast(msg) {
    toastMessage = msg;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMessage = '';
    }, 2600);
  }

  function runSplit() {
    errorBanner = null;
    try {
      result = splitPolicy(rawJson, options);
      hasSplitOnce = true;
    } catch (err) {
      errorBanner = err.message;
      result = null;
    }
  }

  function handleLoadSample(sample) {
    rawJson = JSON.stringify(sample.policy, null, 2);
    fileName = `${sample.baseName}.json`;
    options.baseName = sample.baseName;
    errorBanner = null;
    runSplit();
    showToast(`Loaded "${sample.name}"`);
  }

  function handleFileLoaded(name, content) {
    fileName = name;
    const base = name.replace(/\.json$/i, '').replace(/[^a-zA-Z0-9-_]+/g, '-');
    if (base) options.baseName = base.toLowerCase();
    rawJson = content;
    runSplit();
    showToast(`Loaded ${name}`);
  }

  function handleClear() {
    rawJson = '';
    fileName = '';
    result = null;
    hasSplitOnce = false;
    errorBanner = null;
  }
</script>

<div id="top" class="page-shell">
  <Navbar {theme} onToggleTheme={toggleTheme} onLoadSample={handleLoadSample} />

  <main class="main-wrap">
    <section class="hero">
      <div class="hero-copy">
        <h1>Split oversized AWS IAM policies cleanly.</h1>
        <p class="hero-lead">
          Clean duplicate actions, separate read and write statements, and split large IAM JSON documents under AWS character limits—entirely inside your browser.
        </p>
      </div>
    </section>

    {#if errorBanner}
      <div class="error-banner" role="alert">
        <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true">
          <circle cx="10" cy="10" r="8" />
          <path d="M10 6.5v4.2M10 13.5h.01" stroke-linecap="round" />
        </svg>
        <span>{errorBanner}</span>
        <button type="button" class="dismiss-btn" onclick={() => (errorBanner = null)} aria-label="Dismiss error">
          ×
        </button>
      </div>
    {/if}

    <div class="workbench">
      <PolicyEditor
        bind:rawJson
        bind:options
        {analysis}
        {fileName}
        onFileLoaded={handleFileLoaded}
        onSplit={runSplit}
        onClear={handleClear}
        onError={(msg) => (errorBanner = msg)}
      />

      <PolicyResults
        {result}
        onLoadHeroSample={() => handleLoadSample(SAMPLE_POLICIES[0])}
        onToast={showToast}
      />
    </div>

    <section class="quota-reference" aria-label="AWS IAM Policy Character Quotas">
      <div class="ref-head">
        <h2>AWS IAM Policy Size Quotas</h2>
        <p>AWS calculates policy character limits excluding whitespace. All split outputs are strictly validated against your selected quota.</p>
      </div>
      <div class="quota-list">
        <div class="quota-item">
          <span class="quota-name">Customer Managed Policy</span>
          <span class="quota-val mono tabular">6,144 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Inline Policy (Role)</span>
          <span class="quota-val mono tabular">10,240 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Inline Policy (Group)</span>
          <span class="quota-val mono tabular">5,120 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Inline Policy (User)</span>
          <span class="quota-val mono tabular">2,048 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Org SCP / RCP</span>
          <span class="quota-val mono tabular">5,120 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Managed Policies / Role</span>
          <span class="quota-val mono tabular">10 default</span>
        </div>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <p>
        Open-source under the <strong>MIT License</strong> · Zero backend, zero telemetry, safe for production IAM policies.
      </p>
      <div class="footer-links">
        <a href="https://github.com/MilesNorton/aws-policy-splitter" target="_blank" rel="noopener noreferrer">
          Source Code
        </a>
        <a href="https://github.com/MilesNorton/aws-policy-splitter/issues" target="_blank" rel="noopener noreferrer">
          Report Issue
        </a>
        <a
          href="https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_iam-quotas.html#reference_iam-quotas-entity-length"
          target="_blank"
          rel="noopener noreferrer"
        >
          AWS IAM Quotas
        </a>
      </div>
    </div>
  </footer>

  {#if toastMessage}
    <div class="toast" role="status" aria-live="polite">
      {toastMessage}
    </div>
  {/if}
</div>

<style>
  .page-shell {
    min-height: 100vh;
    display: flex;
    flex-direction: column;
  }

  .main-wrap {
    flex: 1;
    width: 100%;
    max-width: 1380px;
    margin: 0 auto;
    padding: 2.1rem 1.5rem 3.5rem;
  }

  .hero {
    margin-bottom: 1.55rem;
  }

  .hero-copy {
    max-width: 820px;
  }

  h1 {
    margin: 0 0 0.5rem;
    font-size: clamp(1.75rem, 2.8vw, 2.38rem);
    font-weight: 700;
    line-height: 1.12;
    letter-spacing: -0.032em;
    color: var(--ink-primary);
  }

  .hero-lead {
    margin: 0;
    font-size: 0.98rem;
    line-height: 1.55;
    color: var(--ink-secondary);
    max-width: 680px;
  }

  .error-banner {
    display: flex;
    align-items: center;
    gap: 0.65rem;
    padding: 0.78rem 1rem;
    margin-bottom: 1.2rem;
    border-radius: var(--radius-sm);
    background: var(--deny-soft);
    border: 1px solid var(--deny-border);
    color: var(--deny);
    font-size: 0.86rem;
    font-weight: 500;
  }

  .error-banner svg {
    width: 18px;
    height: 18px;
    flex-shrink: 0;
  }

  .error-banner span {
    flex: 1;
  }

  .dismiss-btn {
    border: none;
    background: transparent;
    color: inherit;
    font-size: 1.2rem;
    line-height: 1;
    padding: 0 0.25rem;
    opacity: 0.75;
  }

  .dismiss-btn:hover {
    opacity: 1;
  }

  .workbench {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
    gap: 1.25rem;
    align-items: stretch;
  }

  /* AWS Quotas Reference Strip */
  .quota-reference {
    margin-top: 2.5rem;
    padding-top: 1.8rem;
    border-top: 1px solid var(--border-subtle);
  }

  .ref-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1rem;
    flex-wrap: wrap;
  }

  .ref-head h2 {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 650;
    letter-spacing: -0.01em;
    color: var(--ink-primary);
  }

  .ref-head p {
    margin: 0;
    font-size: 0.82rem;
    color: var(--ink-secondary);
  }

  .quota-list {
    display: grid;
    grid-template-columns: repeat(6, minmax(0, 1fr));
    gap: 0.6rem;
  }

  .quota-item {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    padding: 0.72rem 0.85rem;
    border-radius: var(--radius-sm);
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
  }

  .quota-name {
    font-size: 0.74rem;
    color: var(--ink-secondary);
  }

  .quota-val {
    font-size: 0.86rem;
    font-weight: 650;
    color: var(--ink-primary);
  }

  /* Footer */
  .site-footer {
    border-top: 1px solid var(--border-subtle);
    background: var(--bg-surface);
  }

  .footer-inner {
    max-width: 1380px;
    margin: 0 auto;
    padding: 1.15rem 1.5rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    font-size: 0.8rem;
    color: var(--ink-secondary);
  }

  .footer-inner p {
    margin: 0;
  }

  .footer-inner strong {
    color: var(--ink-primary);
    font-weight: 600;
  }

  .footer-links {
    display: flex;
    align-items: center;
    gap: 1.25rem;
  }

  .footer-links a {
    color: var(--ink-secondary);
    text-decoration: none;
    transition: color var(--t-fast);
  }

  .footer-links a:hover {
    color: var(--accent);
  }

  /* Toast */
  .toast {
    position: fixed;
    right: 1.5rem;
    bottom: 1.5rem;
    z-index: 80;
    padding: 0.65rem 1rem;
    border-radius: var(--radius-sm);
    background: var(--ink-primary);
    color: var(--ink-inverse);
    font-size: 0.82rem;
    font-weight: 550;
    box-shadow: var(--shadow-popover);
    animation: toastIn 180ms var(--ease-out);
  }

  @keyframes toastIn {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
    to {
      opacity: 1;
      transform: translateY(0);
    }
  }

  @media (max-width: 1080px) {
    .workbench {
      grid-template-columns: 1fr;
    }

    .quota-list {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }

  @media (max-width: 640px) {
    .main-wrap {
      padding: 1.4rem 1rem 2.5rem;
    }

    .quota-list {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }
</style>
