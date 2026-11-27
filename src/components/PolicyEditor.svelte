<script>
  import { POLICY_PRESETS } from '../lib/policyEngine.js';

  let {
    rawJson = $bindable(''),
    options = $bindable(),
    analysis = null,
    fileName = '',
    onFileLoaded,
    onSplit,
    onClear,
    onError
  } = $props();

  let inputMode = $state('editor'); // 'editor' | 'upload'
  let isDragging = $state(false);
  let customLimitMode = $state(false);
  let fileInputEl = $state(null);

  let selectedPresetId = $derived.by(() => {
    if (customLimitMode) return 'custom';
    const found = POLICY_PRESETS.find((p) => p.limit === Number(options.maxChars));
    return found ? found.id : 'custom';
  });

  let meterPercent = $derived(
    analysis?.valid ? Math.min(100, (analysis.awsChars / options.maxChars) * 100) : 0
  );

  let meterState = $derived.by(() => {
    if (!analysis?.valid) return 'idle';
    if (analysis.awsChars > options.maxChars) return 'over';
    if (analysis.awsChars / options.maxChars >= 0.85) return 'warn';
    return 'ok';
  });

  function selectPreset(preset) {
    customLimitMode = false;
    options.maxChars = preset.limit;
  }

  function enableCustomLimit() {
    customLimitMode = true;
  }

  function handleFormat() {
    if (!rawJson.trim()) return;
    try {
      const parsed = JSON.parse(rawJson);
      rawJson = JSON.stringify(parsed, null, 2);
      onError?.(null);
    } catch (e) {
      onError?.(`Cannot format — invalid JSON: ${e.message}`);
    }
  }

  function handleMinify() {
    if (!rawJson.trim()) return;
    try {
      const parsed = JSON.parse(rawJson);
      rawJson = JSON.stringify(parsed);
      onError?.(null);
    } catch (e) {
      onError?.(`Cannot minify — invalid JSON: ${e.message}`);
    }
  }

  async function processFile(file) {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith('.json') && file.type && file.type !== 'application/json') {
      onError?.('Please upload a .json IAM policy file.');
      return;
    }
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const formatted = JSON.stringify(parsed, null, 2);
      rawJson = formatted;
      inputMode = 'editor';
      onFileLoaded?.(file.name, formatted);
      onError?.(null);
    } catch (e) {
      onError?.(`Invalid JSON in "${file.name}": ${e.message}`);
    }
  }

  function handleFileChange(e) {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
      e.target.value = '';
    }
  }

  function handleDragOver(e) {
    e.preventDefault();
    isDragging = true;
  }

  function handleDragLeave(e) {
    if (!e.currentTarget.contains(e.relatedTarget)) {
      isDragging = false;
    }
  }

  function handleDrop(e) {
    e.preventDefault();
    isDragging = false;
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      processFile(file);
    }
  }

  function handleEditorKeydown(e) {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      if (analysis?.valid) onSplit?.();
    }
  }
</script>

<section
  class="pane"
  class:dragging={isDragging}
  ondragover={handleDragOver}
  ondragleave={handleDragLeave}
  ondrop={handleDrop}
  aria-label="Policy input and split settings"
>
  {#if isDragging}
    <div class="drag-overlay" aria-hidden="true">
      <div class="drag-overlay-box">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
          <path d="M12 16V4m0 0-4.5 4.5M12 4l4.5 4.5" stroke-linecap="round" stroke-linejoin="round" />
          <path d="M4 16v2.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V16" stroke-linecap="round" />
        </svg>
        <p>Drop IAM policy JSON to load</p>
      </div>
    </div>
  {/if}

  <!-- Top Header + Mode Tabs -->
  <div class="pane-header">
    <div class="pane-title-row">
      <h2 class="pane-title">Input Policy</h2>
      {#if fileName}
        <span class="file-chip mono">{fileName}</span>
      {/if}
    </div>

    <div class="segmented" role="tablist" aria-label="Input method">
      <button
        id="tab-editor"
        type="button"
        role="tab"
        aria-selected={inputMode === 'editor'}
        class:active={inputMode === 'editor'}
        onclick={() => (inputMode = 'editor')}
      >
        JSON Editor
      </button>
      <button
        id="tab-upload"
        type="button"
        role="tab"
        aria-selected={inputMode === 'upload'}
        class:active={inputMode === 'upload'}
        onclick={() => (inputMode = 'upload')}
      >
        Upload File
      </button>
    </div>
  </div>

  <!-- Live AWS Character Budget Meter -->
  <div class="budget-bar">
    <div class="budget-meta">
      <div class="budget-left">
        {#if analysis?.valid}
          <span class="budget-count mono tabular" class:over={meterState === 'over'}>
            {analysis.awsChars.toLocaleString()}
          </span>
          <span class="budget-limit mono tabular">/ {Number(options.maxChars).toLocaleString()} AWS chars</span>
          <span class="budget-dot" aria-hidden="true">·</span>
          <span class="budget-sub tabular">
            {analysis.statementCount} {analysis.statementCount === 1 ? 'stmt' : 'stmts'}, {analysis.totalActions} actions
          </span>
        {:else if analysis?.error}
          <span class="budget-error">{analysis.error}</span>
        {:else}
          <span class="budget-empty">AWS quota counts non-whitespace JSON characters</span>
        {/if}
      </div>

      <div class="budget-status">
        {#if analysis?.valid}
          {#if analysis.needsSplit}
            <span class="status-pill over tabular">+{analysis.overBy.toLocaleString()} over limit</span>
          {:else}
            <span class="status-pill ok tabular">{analysis.percentOfLimit}% of quota</span>
          {/if}
        {/if}
      </div>
    </div>

    <div class="meter-track" role="progressbar" aria-valuenow={Math.round(meterPercent)} aria-valuemin="0" aria-valuemax="100">
      <div class="meter-fill {meterState}" style="width: {meterPercent}%"></div>
    </div>
  </div>

  <!-- Editor or Upload Surface -->
  {#if inputMode === 'upload'}
    <div class="upload-area">
      <input
        bind:this={fileInputEl}
        id="policy-file-input"
        type="file"
        accept=".json,application/json"
        onchange={handleFileChange}
        class="sr-only"
      />
      <button
        id="dropzone-trigger"
        type="button"
        class="dropzone"
        onclick={() => fileInputEl?.click()}
      >
        <div class="dropzone-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">
            <path d="M12 15V4m0 0-4 4m4-4 4 4" stroke-linecap="round" stroke-linejoin="round" />
            <path d="M4 15.5V18a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2.5" stroke-linecap="round" />
          </svg>
        </div>
        <span class="dropzone-heading">Drop an IAM policy .json file here</span>
        <span class="dropzone-sub">or click to browse from your computer</span>
        <span class="dropzone-footnote">Processed locally in memory · Never transmitted over the network</span>
      </button>
    </div>
  {:else}
    <div class="editor-shell">
      <div class="editor-toolbar">
        <div class="toolbar-left">
          <button id="btn-format-json" type="button" class="tool-btn" onclick={handleFormat} disabled={!rawJson.trim()}>
            Format
          </button>
          <button id="btn-minify-json" type="button" class="tool-btn" onclick={handleMinify} disabled={!rawJson.trim()}>
            Minify
          </button>
          <button
            id="btn-browse-file"
            type="button"
            class="tool-btn"
            onclick={() => fileInputEl?.click()}
          >
            Import .json
          </button>
          <input
            bind:this={fileInputEl}
            type="file"
            accept=".json,application/json"
            onchange={handleFileChange}
            class="sr-only"
          />
        </div>

        <button
          id="btn-clear-editor"
          type="button"
          class="tool-btn ghost"
          onclick={onClear}
          disabled={!rawJson.trim()}
        >
          Clear
        </button>
      </div>

      <textarea
        id="policy-json-editor"
        class="code-input mono"
        bind:value={rawJson}
        onkeydown={handleEditorKeydown}
        placeholder={'{\n  "Version": "2012-10-17",\n  "Statement": [\n    {\n      "Effect": "Allow",\n      "Action": ["s3:GetObject", "s3:PutObject"],\n      "Resource": "*"\n    }\n  ]\n}'}
        spellcheck="false"
        autocomplete="off"
        aria-label="AWS IAM Policy JSON input"
      ></textarea>
    </div>
  {/if}

  <!-- Configuration Panel -->
  <div class="config-block">
    <div class="config-row">
      <div class="field-group">
        <span class="field-label">AWS Quota Limit</span>
        <div class="preset-row" role="group" aria-label="AWS policy character limit presets">
          {#each POLICY_PRESETS as preset}
            <button
              type="button"
              class="preset-chip"
              class:selected={selectedPresetId === preset.id}
              title={preset.description}
              onclick={() => selectPreset(preset)}
            >
              <span>{preset.shortLabel}</span>
              <span class="chip-num mono tabular">{preset.limit.toLocaleString()}</span>
            </button>
          {/each}
          <button
            type="button"
            class="preset-chip"
            class:selected={selectedPresetId === 'custom'}
            onclick={enableCustomLimit}
          >
            Custom
          </button>
        </div>

        {#if selectedPresetId === 'custom'}
          <div class="custom-limit-row">
            <label for="custom-limit-input" class="small-label">Max non-whitespace chars:</label>
            <input
              id="custom-limit-input"
              type="number"
              min="256"
              max="50000"
              step="128"
              class="text-input mono tabular narrow"
              bind:value={options.maxChars}
            />
          </div>
        {/if}
      </div>
    </div>

    <div class="config-split-row">
      <div class="field-group name-field">
        <label for="policy-base-name" class="field-label">Output File Prefix</label>
        <input
          id="policy-base-name"
          type="text"
          class="text-input mono"
          bind:value={options.baseName}
          placeholder="iam-policy"
        />
      </div>
    </div>

    <div class="toggles-grid">
      <label class="toggle-item">
        <input id="opt-sep-rw-stmt" type="checkbox" bind:checked={options.separateReadWriteStatements} />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
        <span class="toggle-text">
          <strong>Separate Read &amp; Write statements</strong>
          <small>Split Get/List/Describe from Put/Create/Delete</small>
        </span>
      </label>

      <label class="toggle-item" class:disabled={!options.separateReadWriteStatements}>
        <input
          id="opt-sep-rw-file"
          type="checkbox"
          bind:checked={options.separateReadWritePolicies}
          disabled={!options.separateReadWriteStatements}
        />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
        <span class="toggle-text">
          <strong>Dedicated Read &amp; Write files</strong>
          <small>Emit separate -read.json and -write.json policies</small>
        </span>
      </label>

      <label class="toggle-item">
        <input id="opt-group-service" type="checkbox" bind:checked={options.groupByService} />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
        <span class="toggle-text">
          <strong>Group by AWS service</strong>
          <small>Isolate s3, ec2, iam, dynamodb into own statements</small>
        </span>
      </label>

      <label class="toggle-item">
        <input id="opt-clean-dups" type="checkbox" bind:checked={options.cleanDuplicates} />
        <span class="toggle-track" aria-hidden="true"><span class="toggle-thumb"></span></span>
        <span class="toggle-text">
          <strong>Clean &amp; merge duplicates</strong>
          <small>Deduplicate actions, resources &amp; identical statements</small>
        </span>
      </label>
    </div>

    <button
      id="btn-split-policy"
      type="button"
      class="primary-cta"
      onclick={onSplit}
      disabled={!analysis?.valid}
    >
      <span>Split &amp; Clean Policy</span>
      <kbd class="shortcut mono">⌘↵</kbd>
    </button>
  </div>
</section>

<style>
  .pane {
    position: relative;
    display: flex;
    flex-direction: column;
    background: var(--bg-surface);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-lg);
    box-shadow: var(--shadow-sm);
    overflow: hidden;
  }

  .pane.dragging {
    border-color: var(--accent);
  }

  .drag-overlay {
    position: absolute;
    inset: 0;
    z-index: 30;
    background: color-mix(in srgb, var(--bg-surface) 92%, transparent);
    backdrop-filter: blur(4px);
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 1.5rem;
  }

  .drag-overlay-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 0.7rem;
    padding: 2rem 2.5rem;
    border: 2px dashed var(--accent);
    border-radius: var(--radius-md);
    background: var(--accent-soft);
    color: var(--accent-ink);
    font-weight: 600;
  }

  .drag-overlay-box svg {
    width: 32px;
    height: 32px;
  }

  .drag-overlay-box p {
    margin: 0;
  }

  .pane-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    padding: 0.9rem 1.15rem;
    border-bottom: 1px solid var(--border-subtle);
  }

  .pane-title-row {
    display: flex;
    align-items: center;
    gap: 0.55rem;
    min-width: 0;
  }

  .pane-title {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 650;
    letter-spacing: -0.01em;
    color: var(--ink-primary);
  }

  .file-chip {
    font-size: 0.74rem;
    color: var(--ink-secondary);
    background: var(--bg-subtle);
    padding: 0.14rem 0.5rem;
    border-radius: var(--radius-xs);
    max-width: 170px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .segmented {
    display: inline-flex;
    padding: 2px;
    background: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-sm);
  }

  .segmented button {
    border: none;
    background: transparent;
    color: var(--ink-secondary);
    font-size: 0.78rem;
    font-weight: 550;
    padding: 0.3rem 0.7rem;
    border-radius: 6px;
    transition: background var(--t-fast), color var(--t-fast), box-shadow var(--t-fast);
  }

  .segmented button.active {
    background: var(--bg-surface);
    color: var(--ink-primary);
    box-shadow: var(--shadow-xs);
  }

  /* Budget Meter */
  .budget-bar {
    padding: 0.75rem 1.15rem 0.85rem;
    background: var(--bg-subtle);
    border-bottom: 1px solid var(--border-subtle);
  }

  .budget-meta {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.75rem;
    margin-bottom: 0.5rem;
    flex-wrap: wrap;
  }

  .budget-left {
    display: flex;
    align-items: baseline;
    gap: 0.35rem;
    font-size: 0.8rem;
    min-width: 0;
  }

  .budget-count {
    font-weight: 650;
    font-size: 0.88rem;
    color: var(--ink-primary);
  }

  .budget-count.over {
    color: var(--deny);
  }

  .budget-limit,
  .budget-sub,
  .budget-empty {
    color: var(--ink-secondary);
    font-size: 0.78rem;
  }

  .budget-dot {
    color: var(--ink-muted);
  }

  .budget-error {
    color: var(--deny);
    font-size: 0.8rem;
    font-weight: 500;
  }

  .status-pill {
    font-size: 0.73rem;
    font-weight: 600;
    padding: 0.16rem 0.55rem;
    border-radius: var(--radius-pill);
    white-space: nowrap;
  }

  .status-pill.ok {
    color: var(--ok);
    background: var(--ok-soft);
  }

  .status-pill.over {
    color: var(--deny);
    background: var(--deny-soft);
  }

  .meter-track {
    height: 5px;
    background: var(--bg-well);
    border-radius: 999px;
    overflow: hidden;
  }

  .meter-fill {
    height: 100%;
    border-radius: 999px;
    transition: width 260ms var(--ease-out), background-color var(--t-fast);
  }

  .meter-fill.idle {
    background: transparent;
  }

  .meter-fill.ok {
    background: var(--read);
  }

  .meter-fill.warn {
    background: var(--write);
  }

  .meter-fill.over {
    background: var(--deny);
  }

  /* Editor */
  .editor-shell {
    display: flex;
    flex-direction: column;
    background: var(--bg-code);
    border-bottom: 1px solid var(--border-subtle);
  }

  .editor-toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0.45rem 0.85rem;
    border-bottom: 1px solid var(--border-subtle);
    background: var(--bg-code-gutter);
  }

  .toolbar-left {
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
    padding: 0.24rem 0.6rem;
    border-radius: var(--radius-xs);
    transition: background var(--t-fast), color var(--t-fast), border-color var(--t-fast);
  }

  .tool-btn:hover:not(:disabled) {
    color: var(--ink-primary);
    border-color: var(--border-strong);
    background: var(--bg-subtle);
  }

  .tool-btn.ghost {
    border-color: transparent;
    background: transparent;
  }

  .tool-btn.ghost:hover:not(:disabled) {
    background: var(--bg-hover);
    color: var(--deny);
  }

  .tool-btn:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }

  .code-input {
    width: 100%;
    min-height: 290px;
    max-height: 460px;
    padding: 1rem 1.15rem;
    border: none;
    background: transparent;
    color: var(--ink-primary);
    font-size: 0.81rem;
    line-height: 1.6;
    resize: vertical;
    outline: none;
    tab-size: 2;
  }

  .code-input::placeholder {
    color: var(--ink-muted);
    opacity: 0.72;
  }

  /* Upload Area */
  .upload-area {
    padding: 1.5rem 1.15rem;
    background: var(--bg-code);
    border-bottom: 1px solid var(--border-subtle);
  }

  .dropzone {
    width: 100%;
    min-height: 260px;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.45rem;
    padding: 2rem 1.25rem;
    border: 1.5px dashed var(--border-strong);
    border-radius: var(--radius-md);
    background: var(--bg-surface);
    transition: border-color var(--t-fast), background var(--t-fast);
  }

  .dropzone:hover {
    border-color: var(--accent);
    background: var(--accent-soft);
  }

  .dropzone-icon {
    width: 44px;
    height: 44px;
    border-radius: var(--radius-sm);
    background: var(--bg-subtle);
    color: var(--accent);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-bottom: 0.35rem;
  }

  .dropzone-icon svg {
    width: 22px;
    height: 22px;
  }

  .dropzone-heading {
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .dropzone-sub {
    font-size: 0.83rem;
    color: var(--ink-secondary);
  }

  .dropzone-footnote {
    margin-top: 0.5rem;
    font-size: 0.74rem;
    color: var(--ink-muted);
  }

  /* Config Panel */
  .config-block {
    padding: 1.05rem 1.15rem 1.15rem;
    display: flex;
    flex-direction: column;
    gap: 0.95rem;
  }

  .field-group {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  .field-label {
    font-size: 0.74rem;
    font-weight: 650;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    color: var(--ink-muted);
  }

  .preset-row {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
  }

  .preset-chip {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.36rem 0.62rem;
    border-radius: var(--radius-xs);
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    color: var(--ink-secondary);
    font-size: 0.78rem;
    font-weight: 550;
    transition: all var(--t-fast);
  }

  .preset-chip:hover {
    border-color: var(--border-strong);
    color: var(--ink-primary);
  }

  .preset-chip.selected {
    background: var(--ink-primary);
    color: var(--ink-inverse);
    border-color: var(--ink-primary);
  }

  .chip-num {
    font-size: 0.72rem;
    opacity: 0.76;
  }

  .custom-limit-row {
    display: flex;
    align-items: center;
    gap: 0.6rem;
    margin-top: 0.25rem;
  }

  .small-label {
    font-size: 0.8rem;
    color: var(--ink-secondary);
  }

  .text-input {
    height: 36px;
    padding: 0 0.75rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-default);
    background: var(--bg-code);
    color: var(--ink-primary);
    font-size: 0.83rem;
    transition: border-color var(--t-fast), box-shadow var(--t-fast);
  }

  .text-input:focus {
    outline: none;
    border-color: var(--accent);
    box-shadow: 0 0 0 3px var(--accent-ring);
  }

  .text-input.narrow {
    width: 120px;
  }

  /* Custom Switch Toggles */
  .toggles-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.65rem 0.85rem;
  }

  .toggle-item {
    display: flex;
    align-items: flex-start;
    gap: 0.55rem;
    cursor: pointer;
    user-select: none;
  }

  .toggle-item.disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  .toggle-item input {
    position: absolute;
    opacity: 0;
    width: 0;
    height: 0;
  }

  .toggle-track {
    position: relative;
    flex-shrink: 0;
    width: 32px;
    height: 18px;
    margin-top: 2px;
    border-radius: 999px;
    background: var(--bg-well);
    border: 1px solid var(--border-default);
    transition: background var(--t-fast), border-color var(--t-fast);
  }

  .toggle-thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--bg-surface);
    box-shadow: var(--shadow-xs);
    transition: transform var(--t-fast);
  }

  .toggle-item input:checked + .toggle-track {
    background: var(--accent);
    border-color: var(--accent);
  }

  .toggle-item input:checked + .toggle-track .toggle-thumb {
    transform: translateX(14px);
    background: #fff;
  }

  .toggle-item input:focus-visible + .toggle-track {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }

  .toggle-text {
    display: flex;
    flex-direction: column;
    line-height: 1.3;
  }

  .toggle-text strong {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .toggle-text small {
    font-size: 0.72rem;
    color: var(--ink-muted);
    margin-top: 1px;
  }

  /* Primary Action Button */
  .primary-cta {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 0.6rem;
    width: 100%;
    height: 44px;
    border: none;
    border-radius: var(--radius-sm);
    background: var(--accent);
    color: #fff;
    font-size: 0.92rem;
    font-weight: 650;
    letter-spacing: -0.01em;
    box-shadow: 0 1px 2px hsla(26, 90%, 20%, 0.25), inset 0 1px 0 hsla(0, 0%, 100%, 0.22);
    transition: background var(--t-fast), transform var(--t-fast), box-shadow var(--t-fast);
  }

  .primary-cta:hover:not(:disabled) {
    background: var(--accent-hover);
    transform: translateY(-1px);
    box-shadow: 0 6px 18px -6px hsla(26, 92%, 40%, 0.55), inset 0 1px 0 hsla(0, 0%, 100%, 0.25);
  }

  .primary-cta:active:not(:disabled) {
    transform: translateY(0);
  }

  .primary-cta:disabled {
    opacity: 0.42;
    cursor: not-allowed;
    box-shadow: none;
  }

  .shortcut {
    font-size: 0.72rem;
    font-weight: 500;
    padding: 0.1rem 0.38rem;
    border-radius: 4px;
    background: hsla(0, 0%, 100%, 0.18);
    color: #fff;
  }

  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    border: 0;
  }

  @media (max-width: 600px) {
    .toggles-grid {
      grid-template-columns: 1fr;
    }

    .pane-header {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
