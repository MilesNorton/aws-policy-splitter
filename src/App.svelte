<script>
  import { onMount } from 'svelte';
  import Navbar from './components/Navbar.svelte';
  import PolicyEditor from './components/PolicyEditor.svelte';
  import PolicyResults from './components/PolicyResults.svelte';
  import { DEFAULT_OPTIONS, analyzePolicy, splitPolicy } from './lib/policyEngine.js';
  import { SAMPLE_POLICIES } from './lib/samples.js';

  let theme = $state(
    typeof document !== 'undefined'
      ? document.documentElement.getAttribute('data-theme') || 'dark'
      : 'dark'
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

  // Deep-link support for users and AI browser agents (?sample=..., ?limit=..., #policy=...)
  onMount(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const limitParam = Number(params.get('limit'));
      if (limitParam >= 256 && limitParam <= 50000) options.maxChars = limitParam;

      const prefixParam = params.get('prefix');
      if (prefixParam) options.baseName = prefixParam;

      if (params.get('separateFiles') === 'true') options.separateReadWritePolicies = true;
      if (params.get('groupByService') === 'true') options.groupByService = true;
      if (params.get('clean') === 'false') options.cleanDuplicates = false;

      const hash = window.location.hash || '';
      if (hash.startsWith('#policy=')) {
        const decoded = decodeURIComponent(hash.slice('#policy='.length));
        const parsed = JSON.parse(decoded);
        rawJson = JSON.stringify(parsed, null, 2);
        runSplit();
        return;
      }

      const sampleId = params.get('sample');
      if (sampleId) {
        const match = SAMPLE_POLICIES.find((s) => s.id === sampleId);
        if (match) handleLoadSample(match);
      }
    } catch (err) {
      errorBanner = `Could not load policy from URL parameter: ${err.message}`;
    }
  });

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
          Fix <code class="inline-code">LimitExceeded: PolicySize 6144</code> errors fast. Clean duplicate actions, separate read and write statements, and export AWS-compliant JSON, ZIP, or Terraform HCL—100% in your browser.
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
        <h2>AWS IAM &amp; Organizations Policy Quotas (2026)</h2>
        <p>IAM excludes whitespace when calculating policy size; AWS Organizations CLI/SDK counts whitespace unless minified.</p>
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
          <span class="quota-name">Org SCP (May 2026)</span>
          <span class="quota-val mono tabular">10,240 chars</span>
        </div>
        <div class="quota-item">
          <span class="quota-name">Org RCP</span>
          <span class="quota-val mono tabular">5,120 chars</span>
        </div>
      </div>
    </section>

    <section class="faq-section" aria-labelledby="faq-heading">
      <div class="ref-head">
        <h2 id="faq-heading">Frequently Asked Questions</h2>
        <p>Common questions about AWS IAM policy limits, Terraform errors, and how splitting preserves security semantics.</p>
      </div>

      <div class="faq-grid">
        <details class="faq-item" open>
          <summary>Why am I getting "LimitExceeded: Cannot exceed quota for PolicySize: 6144"?</summary>
          <p>
            AWS enforces a hard, non-adjustable quota of <strong>6,144 non-whitespace characters</strong> on every customer managed IAM policy. Large least-privilege policies generated by Terraform modules (such as EKS Karpenter), AWS CDK, or IAM Access Analyzer frequently exceed this ceiling. Splitting the document into multiple managed policies—up to 10 attached per role by default (increasable to 20 via AWS Support)—resolves the error without loosening permissions.
          </p>
        </details>

        <details class="faq-item">
          <summary>Does AWS IAM count spaces and line breaks toward the character limit?</summary>
          <p>
            For <strong>IAM managed and inline policies</strong>, AWS ignores whitespace characters when checking the 6,144 / 10,240 limit—meaning minifying JSON alone will not fix an IAM <code>PolicySize</code> error. However, for <strong>AWS Organizations SCPs and RCPs</strong> submitted through the AWS CLI, SDK, or Terraform, whitespace <em>is</em> counted, so switching output to <strong>Compact</strong> saves valuable characters.
          </p>
        </details>

        <details class="faq-item">
          <summary>Does splitting a policy change how AWS IAM evaluates permissions?</summary>
          <p>
            No. AWS evaluates all identity-based policies attached to a role or user as a union, where any explicit <code>Deny</code> overrides any <code>Allow</code>. AWS Policy Splitter never merges statements with different <code>Effect</code>, <code>Resource</code>, <code>Condition</code>, or <code>Principal</code> blocks, and keeps <code>NotAction</code> and explicit <code>Deny</code> statements safely intact.
          </p>
        </details>

        <details class="faq-item">
          <summary>Is it safe to paste production AWS IAM policies into this tool?</summary>
          <p>
            Yes. AWS Policy Splitter is a static, open-source client-side application with zero backend servers and zero analytics. Your policy JSON, account IDs, and ARNs never leave your browser memory, and the app works completely offline once loaded.
          </p>
        </details>
      </div>
    </section>
  </main>

  <footer class="site-footer">
    <div class="footer-inner">
      <p>
        Open-source under the <strong>MIT License</strong> · Catppuccin Mocha &amp; Latte · Zero backend, zero telemetry.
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
        <a href="./llms.txt" class="mono">llms.txt</a>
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
    line-height: 1.6;
    color: var(--ink-secondary);
    max-width: 720px;
  }

  .inline-code {
    font-family: var(--font-mono);
    font-size: 0.84em;
    padding: 0.12rem 0.42rem;
    border-radius: var(--radius-xs);
    background: var(--accent-soft);
    color: var(--accent-ink);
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
  .quota-reference,
  .faq-section {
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
    font-size: 0.94rem;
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
    color: var(--accent-ink);
  }

  /* FAQ Section */
  .faq-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.75rem;
    align-items: start;
  }

  .faq-item {
    background: var(--bg-surface);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    padding: 0.9rem 1.05rem;
    transition: border-color var(--t-fast);
  }

  .faq-item[open] {
    border-color: var(--border-default);
  }

  .faq-item summary {
    cursor: pointer;
    font-size: 0.86rem;
    font-weight: 600;
    color: var(--ink-primary);
    list-style: none;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .faq-item summary::-webkit-details-marker {
    display: none;
  }

  .faq-item summary::after {
    content: '+';
    font-family: var(--font-mono);
    font-size: 1rem;
    color: var(--accent);
    flex-shrink: 0;
  }

  .faq-item[open] summary::after {
    content: '−';
  }

  .faq-item p {
    margin: 0.65rem 0 0;
    font-size: 0.82rem;
    line-height: 1.6;
    color: var(--ink-secondary);
  }

  .faq-item code {
    font-size: 0.78rem;
    padding: 0.08rem 0.32rem;
    border-radius: 4px;
    background: var(--bg-subtle);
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
    background: var(--accent);
    color: var(--accent-on);
    font-size: 0.82rem;
    font-weight: 650;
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

  @media (max-width: 720px) {
    .faq-grid {
      grid-template-columns: 1fr;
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
