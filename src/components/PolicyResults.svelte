<script>
  import { highlightJson } from '../lib/highlightJson.js';
  import { toTerraformHCL, toAwsCli, createZipBlob } from '../lib/exporters.js';

  let { result = null, onLoadHeroSample, onToast } = $props();

  let selectedPolicyIdx = $state(0);
  let activeView = $state('json'); // 'json' | 'statements' | 'terraform' | 'cli'
  let compactMode = $state(false);
  let insightsExpanded = $state(false);
  let tfRoleName = $state('');

  // Reset selected policy index when a new split result arrives
  $effect(() => {
    if (result && selectedPolicyIdx >= result.policies.length) {
      selectedPolicyIdx = 0;
    }
  });

  let activePolicy = $derived(result?.policies?.[selectedPolicyIdx] ?? null);

  let highlightedPolicyJson = $derived.by(() => {
    if (!activePolicy) return '';
    const text = compactMode ? activePolicy.compactJson : activePolicy.formattedJson;
    return highlightJson(text);
  });

  let terraformCode = $derived(result ? toTerraformHCL(result.policies, tfRoleName.trim()) : '');
  let awsCliCode = $derived(result ? toAwsCli(result.policies) : '');

  async function copyText(text, label) {
    try {
      await navigator.clipboard.writeText(text);
      onToast?.(`Copied ${label} to clipboard`);
    } catch {
      onToast?.('Clipboard unavailable — please select and copy manually');
    }
  }

  function downloadFile(filename, content, mime = 'application/json') {
    const blob = new Blob([content], { type: mime });
    triggerDownload(blob, filename);
  }

  function downloadAllZip() {
    if (!result?.policies?.length) return;
    const files = result.policies.map((p) => ({
      name: p.filename,
      content: compactMode ? p.compactJson : p.formattedJson
    }));
    const blob = createZipBlob(files);
    const zipName = `${result.policies[0].name.replace(/-part-1$|-read$|-write$|-deny$/, '')}-split-policies.zip`;
    triggerDownload(blob, zipName);
    onToast?.(`Downloaded ${files.length} policies in ${zipName}`);
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function formatCategoryLabel(cat) {
    if (cat === 'read') return 'Read';
    if (cat === 'write') return 'Write';
    if (cat === 'deny') return 'Deny';
    if (cat === 'notaction') return 'NotAction';
    return 'Mixed';
  }
</script>

<section class="pane" aria-label="Split policy output and inspection">
  {#if !result}
    <!-- Calm, Useful Empty State -->
    <div class="empty-state">
      <div class="empty-inner">
        <div class="empty-visual" aria-hidden="true">
          <div class="mini-doc input-doc">
            <div class="doc-bar red"></div>
            <div class="doc-lines">
              <span></span>
              <span></span>
              <span></span>
              <span></span>
            </div>
          </div>
          <svg class="split-arrow" viewBox="0 0 28 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M4 12h18m0 0-5-5m5 5-5 5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
          <div class="mini-docs-stack">
            <div class="mini-doc out-doc">
              <div class="doc-bar teal"></div>
              <div class="doc-lines"><span></span><span></span></div>
            </div>
            <div class="mini-doc out-doc">
              <div class="doc-bar amber"></div>
              <div class="doc-lines"><span></span><span></span></div>
            </div>
          </div>
        </div>

        <h2 class="empty-title">Ready to split &amp; clean your IAM policy</h2>
        <p class="empty-desc">
          Paste or drop any AWS IAM JSON policy on the left. We deduplicate actions, separate read from write statements, preserve Conditions and explicit Denies, and guarantee every output document stays strictly within AWS character quotas.
        </p>

        <ol class="steps-list">
          <li>
            <span class="step-num mono">01</span>
            <div>
              <strong>Prune &amp; normalize</strong>
              <span>Removes duplicate actions, subsumed wildcards, and merges identical statements.</span>
            </div>
          </li>
          <li>
            <span class="step-num mono">02</span>
            <div>
              <strong>Categorize Read vs Write</strong>
              <span>Separates query actions (Get, List, Describe) from mutating &amp; privilege actions.</span>
            </div>
          </li>
          <li>
            <span class="step-num mono">03</span>
            <div>
              <strong>Export anywhere</strong>
              <span>Download individual JSONs, a bundled .zip archive, Terraform HCL, or AWS CLI commands.</span>
            </div>
          </li>
        </ol>

        <button id="btn-try-sample" type="button" class="sample-cta" onclick={onLoadHeroSample}>
          Try an oversized 8,100-char IAM policy
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true">
            <path d="M3.5 8h9m0 0L9 4.5M12.5 8 9 11.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>
    </div>
  {:else}
    <!-- Results Header & Output Mode Tabs -->
    <div class="pane-header">
      <div class="view-tabs" role="tablist" aria-label="Output format">
        <button
          id="out-tab-json"
          type="button"
          role="tab"
          aria-selected={activeView === 'json'}
          class:active={activeView === 'json'}
          onclick={() => (activeView = 'json')}
        >
          JSON ({result.policies.length})
        </button>
        <button
          id="out-tab-statements"
          type="button"
          role="tab"
          aria-selected={activeView === 'statements'}
          class:active={activeView === 'statements'}
          onclick={() => (activeView = 'statements')}
        >
          Statements
        </button>
        <button
          id="out-tab-terraform"
          type="button"
          role="tab"
          aria-selected={activeView === 'terraform'}
          class:active={activeView === 'terraform'}
          onclick={() => (activeView = 'terraform')}
        >
          Terraform
        </button>
        <button
          id="out-tab-cli"
          type="button"
          role="tab"
          aria-selected={activeView === 'cli'}
          class:active={activeView === 'cli'}
          onclick={() => (activeView = 'cli')}
        >
          AWS CLI
        </button>
      </div>

      <button id="btn-download-zip" type="button" class="zip-btn" onclick={downloadAllZip}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
          <path d="M8 2.5v8m0 0-3-3m3 3 3-3M3 12.5h10" stroke-linecap="round" stroke-linejoin="round" />
        </svg>
        Download ZIP
      </button>
    </div>

    <!-- Compact Summary Strip -->
    <div class="summary-strip">
      <div class="metric">
        <span class="metric-label">Split Output</span>
        <span class="metric-value tabular">
          {result.summary.outputPolicyCount} {result.summary.outputPolicyCount === 1 ? 'policy' : 'policies'}
          {#if result.summary.allCompliant}
            <span class="badge-ok">AWS Compliant</span>
          {/if}
        </span>
      </div>

      <div class="metric">
        <span class="metric-label">Actions Breakdown</span>
        <span class="metric-value breakdown tabular">
          <span class="pill read">{result.summary.totalReadActions} Read</span>
          <span class="pill write">{result.summary.totalWriteActions} Write</span>
          {#if result.summary.totalDenyActions > 0}
            <span class="pill deny">{result.summary.totalDenyActions} Deny</span>
          {/if}
        </span>
      </div>

      <div class="metric">
        <span class="metric-label">Cleanup</span>
        <span class="metric-value tabular">
          {#if result.summary.duplicatesRemoved + result.summary.wildcardsSubsumed + result.summary.statementsMerged > 0}
            {result.summary.duplicatesRemoved + result.summary.wildcardsSubsumed} pruned · {result.summary.statementsMerged} merged
          {:else}
            Already clean
          {/if}
        </span>
      </div>
    </div>

    <!-- Security & Hygiene Insights (collapsible) -->
    {#if result.insights.length > 0}
      <div class="insights-wrap">
        <button
          type="button"
          class="insights-toggle"
          aria-expanded={insightsExpanded}
          onclick={() => (insightsExpanded = !insightsExpanded)}
        >
          <span class="insights-title">
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M8 2 14 13H2L8 2Z" stroke-linejoin="round" />
              <path d="M8 6.5v3M8 11.2h.01" stroke-linecap="round" />
            </svg>
            {result.insights.length} IAM security &amp; hygiene {result.insights.length === 1 ? 'note' : 'notes'}
          </span>
          <span class="insights-chevron">{insightsExpanded ? 'Hide' : 'Review'}</span>
        </button>

        {#if insightsExpanded}
          <ul class="insights-list">
            {#each result.insights as note}
              <li class="insight-item {note.severity}">
                <strong>{note.title}</strong>
                <p>{note.detail}</p>
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    {/if}

    <!-- View: JSON or Statements Inspector -->
    {#if activeView === 'json' || activeView === 'statements'}
      <!-- Policy File Selector Strip -->
      <div class="policy-tabs" role="tablist" aria-label="Generated policy documents">
        {#each result.policies as policy, idx}
          <button
            type="button"
            role="tab"
            class="policy-tab"
            class:active={selectedPolicyIdx === idx}
            aria-selected={selectedPolicyIdx === idx}
            onclick={() => (selectedPolicyIdx = idx)}
          >
            <div class="ptab-top">
              <span class="ptab-name mono">{policy.filename}</span>
              <span class="ptab-pct mono tabular">{policy.percentOfLimit}%</span>
            </div>
            <div class="ptab-bar">
              <span style="width: {Math.min(100, policy.percentOfLimit)}%"></span>
            </div>
            <div class="ptab-meta tabular">
              <span>{policy.awsChars.toLocaleString()} chars</span>
              <span>·</span>
              <span>{policy.statementCount} {policy.statementCount === 1 ? 'stmt' : 'stmts'}</span>
            </div>
          </button>
        {/each}
      </div>

      {#if activePolicy}
        <div class="active-policy-bar">
          <div class="ap-info">
            <span class="ap-filename mono">{activePolicy.filename}</span>
            <span class="ap-chars mono tabular">
              {activePolicy.awsChars.toLocaleString()} / {activePolicy.limit.toLocaleString()} chars
            </span>
          </div>

          <div class="ap-actions">
            {#if activeView === 'json'}
              <button
                type="button"
                class="tool-btn"
                onclick={() => (compactMode = !compactMode)}
                title="Toggle formatted vs minified JSON"
              >
                {compactMode ? 'Pretty' : 'Compact'}
              </button>
            {/if}
            <button
              id="btn-copy-active-policy"
              type="button"
              class="tool-btn"
              onclick={() =>
                copyText(compactMode ? activePolicy.compactJson : activePolicy.formattedJson, activePolicy.filename)
              }
            >
              Copy JSON
            </button>
            <button
              id="btn-download-active-policy"
              type="button"
              class="tool-btn primary-mini"
              onclick={() =>
                downloadFile(
                  activePolicy.filename,
                  compactMode ? activePolicy.compactJson : activePolicy.formattedJson
                )
              }
            >
              Download
            </button>
          </div>
        </div>

        {#if activeView === 'json'}
          <div class="code-viewer">
            <pre class="code-pre mono"><code>{@html highlightedPolicyJson}</code></pre>
          </div>
        {:else}
          <div class="statements-viewer">
            {#each activePolicy.statementsMeta as stmt, sIdx}
              <article class="stmt-row">
                <div class="stmt-head">
                  <div class="stmt-id-group">
                    <span class="stmt-index mono">#{sIdx + 1}</span>
                    <span class="stmt-sid mono">{stmt.sid || 'UnnamedStatement'}</span>
                  </div>
                  <div class="stmt-badges">
                    <span class="pill {stmt.effect === 'Deny' ? 'deny' : stmt.category}">
                      {stmt.effect === 'Deny' ? 'Deny' : formatCategoryLabel(stmt.category)}
                    </span>
                    <span class="stmt-count tabular">
                      {stmt.actions.length} {stmt.actions.length === 1 ? 'action' : 'actions'}
                    </span>
                  </div>
                </div>

                <div class="stmt-details">
                  <div class="detail-line">
                    <span class="detail-key">{stmt.isNotResource ? 'NotResource' : 'Resource'}</span>
                    <div class="detail-vals">
                      {#each stmt.resources as res}
                        <code class="mono-chip">{res}</code>
                      {/each}
                    </div>
                  </div>

                  {#if stmt.condition}
                    <div class="detail-line">
                      <span class="detail-key">Condition</span>
                      <code class="mono-chip cond">{JSON.stringify(stmt.condition)}</code>
                    </div>
                  {/if}

                  <div class="actions-chips">
                    {#each stmt.actions as act}
                      <span class="action-chip mono">{act}</span>
                    {/each}
                  </div>
                </div>
              </article>
            {/each}
          </div>
        {/if}
      {/if}
    {:else if activeView === 'terraform'}
      <div class="export-bar">
        <div class="tf-role-group">
          <label for="tf-role-name" class="small-label">Optional IAM Role to attach:</label>
          <input
            id="tf-role-name"
            type="text"
            class="text-input mono"
            bind:value={tfRoleName}
            placeholder="e.g. prod-app-role"
          />
        </div>
        <div class="ap-actions">
          <button type="button" class="tool-btn" onclick={() => copyText(terraformCode, 'Terraform HCL')}>
            Copy HCL
          </button>
          <button
            type="button"
            class="tool-btn primary-mini"
            onclick={() => downloadFile('iam_policies.tf', terraformCode, 'text/plain')}
          >
            Download .tf
          </button>
        </div>
      </div>
      <div class="code-viewer">
        <pre class="code-pre mono"><code>{terraformCode}</code></pre>
      </div>
    {:else if activeView === 'cli'}
      <div class="export-bar">
        <span class="small-label">Create all split policies using the AWS CLI</span>
        <div class="ap-actions">
          <button type="button" class="tool-btn" onclick={() => copyText(awsCliCode, 'AWS CLI script')}>
            Copy Script
          </button>
          <button
            type="button"
            class="tool-btn primary-mini"
            onclick={() => downloadFile('create-iam-policies.sh', awsCliCode, 'text/x-sh')}
          >
            Download .sh
          </button>
        </div>
      </div>
      <div class="code-viewer">
        <pre class="code-pre mono"><code>{awsCliCode}</code></pre>
      </div>
    {/if}
  {/if}
</section>

<style>
  .pane {
    display: flex;
    flex-direction: column;
    background: var(--bg-surface);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    overflow: hidden;
    min-height: 620px;
  }

  /* Empty State */
  .empty-state {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 2.5rem 2rem;
  }

  .empty-inner {
    max-width: 440px;
  }

  .empty-visual {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    margin-bottom: 1.5rem;
  }

  .mini-doc {
    width: 72px;
    padding: 0.55rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-default);
    background: var(--bg-code);
    box-shadow: var(--shadow-xs);
  }

  .mini-doc.out-doc {
    width: 68px;
    padding: 0.42rem;
  }

  .mini-docs-stack {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .doc-bar {
    height: 4px;
    border-radius: 99px;
    margin-bottom: 0.45rem;
  }

  .doc-bar.red {
    width: 100%;
    background: var(--deny);
  }

  .doc-bar.teal {
    width: 64%;
    background: var(--read);
  }

  .doc-bar.amber {
    width: 58%;
    background: var(--write);
  }

  .doc-lines {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .doc-lines span {
    height: 3px;
    border-radius: 99px;
    background: var(--border-default);
  }

  .doc-lines span:nth-child(2) {
    width: 78%;
  }

  .doc-lines span:nth-child(3) {
    width: 90%;
  }

  .doc-lines span:nth-child(4) {
    width: 55%;
  }

  .split-arrow {
    width: 24px;
    height: 24px;
    color: var(--ink-muted);
  }

  .empty-title {
    margin: 0 0 0.5rem;
    font-size: 1.18rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    color: var(--ink-primary);
  }

  .empty-desc {
    margin: 0 0 1.4rem;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ink-secondary);
  }

  .steps-list {
    list-style: none;
    margin: 0 0 1.65rem;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 0.85rem;
  }

  .steps-list li {
    display: flex;
    align-items: flex-start;
    gap: 0.75rem;
  }

  .step-num {
    font-size: 0.72rem;
    font-weight: 600;
    color: var(--accent-ink);
    background: var(--accent-soft);
    padding: 0.16rem 0.42rem;
    border-radius: var(--radius-xs);
    margin-top: 2px;
  }

  .steps-list strong {
    display: block;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .steps-list span {
    display: block;
    font-size: 0.79rem;
    color: var(--ink-secondary);
    line-height: 1.4;
  }

  .sample-cta {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    padding: 0.65rem 1.05rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-strong);
    background: var(--bg-surface);
    color: var(--ink-primary);
    font-size: 0.85rem;
    font-weight: 600;
    box-shadow: var(--shadow-xs);
    transition: all var(--t-fast);
  }

  .sample-cta:hover {
    border-color: var(--accent);
    color: var(--accent-ink);
    background: var(--accent-soft);
    transform: translateY(-1px);
  }

  .sample-cta svg {
    width: 15px;
    height: 15px;
  }

  /* Header & Tabs */
  .pane-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.75rem 1.15rem;
    border-bottom: 1px solid var(--border-subtle);
    flex-wrap: wrap;
  }

  .view-tabs {
    display: inline-flex;
    padding: 2px;
    background: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
    gap: 2px;
    max-width: 100%;
    overflow-x: auto;
  }

  .view-tabs button {
    border: none;
    background: transparent;
    color: var(--ink-secondary);
    font-size: 0.78rem;
    font-weight: 550;
    padding: 0.32rem 0.68rem;
    border-radius: 6px;
    white-space: nowrap;
    flex-shrink: 0;
    transition: all var(--t-fast);
  }

  .view-tabs button:hover {
    color: var(--ink-primary);
  }

  .view-tabs button.active {
    background: var(--bg-surface);
    color: var(--ink-primary);
    box-shadow: var(--shadow-xs);
  }

  .zip-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.42rem;
    height: 32px;
    padding: 0 0.85rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--accent);
    background: var(--accent);
    color: var(--accent-on);
    font-size: 0.78rem;
    font-weight: 650;
    transition: background var(--t-fast), transform var(--t-fast);
  }

  .zip-btn:hover {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
    transform: translateY(-1px);
  }

  .zip-btn svg {
    width: 14px;
    height: 14px;
  }

  /* Summary Strip */
  .summary-strip {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
    padding: 0.8rem 1.15rem;
    background: var(--bg-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .metric {
    display: flex;
    flex-direction: column;
    gap: 0.2rem;
    min-width: 0;
  }

  .metric-label {
    font-size: 0.7rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ink-muted);
  }

  .metric-value {
    font-size: 0.84rem;
    font-weight: 650;
    color: var(--ink-primary);
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.35rem;
  }

  .badge-ok {
    font-size: 0.68rem;
    font-weight: 600;
    color: var(--ok);
    background: var(--ok-soft);
    padding: 0.08rem 0.42rem;
    border-radius: var(--radius-pill);
  }

  .pill {
    font-size: 0.72rem;
    font-weight: 600;
    padding: 0.1rem 0.45rem;
    border-radius: var(--radius-pill);
    white-space: nowrap;
  }

  .pill.read {
    color: var(--read);
    background: var(--read-soft);
  }

  .pill.write {
    color: var(--write);
    background: var(--write-soft);
  }

  .pill.deny {
    color: var(--deny);
    background: var(--deny-soft);
  }

  .pill.mixed,
  .pill.notaction {
    color: var(--info);
    background: var(--info-soft);
  }

  /* Security Insights */
  .insights-wrap {
    border-bottom: 1px solid var(--border-subtle);
    background: var(--bg-surface);
  }

  .insights-toggle {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.58rem 1.15rem;
    border: none;
    background: transparent;
    font-size: 0.8rem;
    transition: background var(--t-fast);
  }

  .insights-toggle:hover {
    background: var(--bg-hover);
  }

  .insights-title {
    display: inline-flex;
    align-items: center;
    gap: 0.45rem;
    font-weight: 600;
    color: var(--write);
  }

  .insights-title svg {
    width: 14px;
    height: 14px;
  }

  .insights-chevron {
    font-size: 0.75rem;
    font-weight: 600;
    color: var(--ink-secondary);
  }

  .insights-list {
    list-style: none;
    margin: 0;
    padding: 0 1.15rem 0.85rem;
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .insight-item {
    padding: 0.55rem 0.75rem;
    border-radius: var(--radius-sm);
    background: var(--bg-subtle);
    font-size: 0.79rem;
  }

  .insight-item.warning {
    background: var(--deny-soft);
  }

  .insight-item.caution {
    background: var(--write-soft);
  }

  .insight-item.info {
    background: var(--info-soft);
  }

  .insight-item strong {
    display: block;
    font-size: 0.8rem;
    color: var(--ink-primary);
    margin-bottom: 0.15rem;
  }

  .insight-item p {
    margin: 0;
    color: var(--ink-secondary);
    line-height: 1.4;
  }

  /* Policy File Tabs */
  .policy-tabs {
    display: flex;
    gap: 0.5rem;
    padding: 0.75rem 1.15rem;
    overflow-x: auto;
    border-bottom: 1px solid var(--border-subtle);
    background: var(--bg-canvas);
  }

  .policy-tab {
    flex: 0 0 auto;
    min-width: 175px;
    text-align: left;
    padding: 0.55rem 0.75rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    transition: all var(--t-fast);
  }

  .policy-tab:hover {
    border-color: var(--border-strong);
  }

  .policy-tab.active {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent-ring);
  }

  .ptab-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.35rem;
  }

  .ptab-name {
    font-size: 0.76rem;
    font-weight: 600;
    color: var(--ink-primary);
    white-space: nowrap;
  }

  .ptab-pct {
    font-size: 0.71rem;
    color: var(--ink-muted);
  }

  .ptab-bar {
    height: 3px;
    background: var(--bg-well);
    border-radius: 999px;
    overflow: hidden;
    margin-bottom: 0.35rem;
  }

  .ptab-bar span {
    display: block;
    height: 100%;
    background: var(--read);
    border-radius: 999px;
  }

  .ptab-meta {
    display: flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.71rem;
    color: var(--ink-secondary);
  }

  /* Active Policy Toolbar */
  .active-policy-bar,
  .export-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.6rem 1.15rem;
    background: var(--bg-code-gutter);
    border-bottom: 1px solid var(--border-subtle);
    flex-wrap: wrap;
  }

  .ap-info {
    display: flex;
    align-items: baseline;
    gap: 0.55rem;
    min-width: 0;
  }

  .ap-filename {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .ap-chars {
    font-size: 0.74rem;
    color: var(--ink-secondary);
  }

  .ap-actions {
    display: flex;
    align-items: center;
    gap: 0.35rem;
  }

  .tool-btn {
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    color: var(--ink-secondary);
    font-size: 0.76rem;
    font-weight: 550;
    padding: 0.28rem 0.65rem;
    border-radius: var(--radius-xs);
    transition: all var(--t-fast);
  }

  .tool-btn:hover {
    color: var(--ink-primary);
    border-color: var(--border-strong);
    background: var(--bg-subtle);
  }

  .tool-btn.primary-mini {
    background: var(--accent);
    border-color: var(--accent);
    color: var(--accent-on);
    font-weight: 650;
  }

  .tool-btn.primary-mini:hover {
    background: var(--accent-hover);
    border-color: var(--accent-hover);
    color: var(--accent-on);
  }

  .tf-role-group {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    flex-wrap: wrap;
  }

  .small-label {
    font-size: 0.78rem;
    color: var(--ink-secondary);
  }

  .text-input {
    height: 30px;
    padding: 0 0.6rem;
    border-radius: var(--radius-xs);
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    color: var(--ink-primary);
    font-size: 0.78rem;
    width: 170px;
  }

  /* Code Preview */
  .code-viewer {
    flex: 1;
    background: var(--bg-code);
    overflow: auto;
    max-height: 560px;
  }

  .code-pre {
    margin: 0;
    padding: 1rem 1.15rem;
    font-size: 0.8rem;
    line-height: 1.62;
    color: var(--ink-primary);
    white-space: pre;
  }

  /* Statements Inspector */
  .statements-viewer {
    flex: 1;
    overflow-y: auto;
    max-height: 560px;
    padding: 0.85rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    background: var(--bg-code);
  }

  .stmt-row {
    background: var(--bg-surface);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-sm);
    padding: 0.8rem 0.9rem;
  }

  .stmt-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.6rem;
    flex-wrap: wrap;
  }

  .stmt-id-group {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .stmt-index {
    font-size: 0.72rem;
    color: var(--ink-muted);
  }

  .stmt-sid {
    font-size: 0.82rem;
    font-weight: 650;
    color: var(--ink-primary);
  }

  .stmt-badges {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .stmt-count {
    font-size: 0.74rem;
    color: var(--ink-muted);
  }

  .stmt-details {
    display: flex;
    flex-direction: column;
    gap: 0.5rem;
  }

  .detail-line {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    font-size: 0.76rem;
  }

  .detail-key {
    font-weight: 600;
    color: var(--ink-muted);
    min-width: 72px;
    padding-top: 2px;
  }

  .detail-vals {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
  }

  .mono-chip {
    font-family: var(--font-mono);
    font-size: 0.73rem;
    padding: 0.12rem 0.45rem;
    border-radius: 4px;
    background: var(--bg-subtle);
    color: var(--ink-primary);
    word-break: break-all;
  }

  .mono-chip.cond {
    color: var(--info);
    background: var(--info-soft);
  }

  .actions-chips {
    display: flex;
    flex-wrap: wrap;
    gap: 0.3rem;
    padding-top: 0.25rem;
  }

  .action-chip {
    font-size: 0.72rem;
    padding: 0.14rem 0.45rem;
    border-radius: 4px;
    border: 1px solid var(--border-subtle);
    background: var(--bg-code);
    color: var(--ink-secondary);
  }

  @media (max-width: 720px) {
    .summary-strip {
      grid-template-columns: 1fr;
    }

    .pane {
      min-height: 480px;
    }
  }
</style>
