<script>
  import { SAMPLE_POLICIES } from '../lib/samples.js';

  let { theme = 'dark', onToggleTheme, onLoadSample } = $props();

  let samplesOpen = $state(false);
  let dropdownEl = $state(null);

  function handleWindowClick(e) {
    if (samplesOpen && dropdownEl && !dropdownEl.contains(e.target)) {
      samplesOpen = false;
    }
  }

  function handleKeydown(e) {
    if (e.key === 'Escape' && samplesOpen) {
      samplesOpen = false;
    }
  }

  function selectSample(sample) {
    samplesOpen = false;
    onLoadSample?.(sample);
  }
</script>

<svelte:window onclick={handleWindowClick} onkeydown={handleKeydown} />

<header class="navbar">
  <div class="navbar-inner">
    <div class="brand-group">
      <a href="#top" class="brand" aria-label="AWS Policy Splitter Home">
        <span class="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 28 28" fill="none">
            <rect width="28" height="28" rx="7" fill="var(--bg-well)" stroke="var(--border-default)" stroke-width="1" />
            <rect x="6.5" y="7" width="15" height="4.2" rx="1.4" fill="var(--accent)" />
            <rect x="6.5" y="13.2" width="6.6" height="7.8" rx="1.4" fill="var(--ink-primary)" opacity="0.92" />
            <rect x="14.9" y="13.2" width="6.6" height="7.8" rx="1.4" fill="var(--read)" opacity="0.88" />
          </svg>
        </span>
        <span class="brand-text">
          <span class="brand-name">AWS Policy Splitter</span>
        </span>
      </a>

      <span class="privacy-note" title="All parsing, cleaning, and splitting runs locally in your browser">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
          <rect x="3.5" y="7" width="9" height="6.5" rx="1.5" />
          <path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
        </svg>
        100% Client-Side
      </span>
    </div>

    <nav class="nav-actions" aria-label="Utility navigation">
      <div class="dropdown" bind:this={dropdownEl}>
        <button
          id="nav-samples-btn"
          type="button"
          class="nav-btn"
          aria-expanded={samplesOpen}
          aria-haspopup="menu"
          onclick={() => (samplesOpen = !samplesOpen)}
        >
          <span>Samples</span>
          <svg
            class="chevron"
            class:open={samplesOpen}
            viewBox="0 0 16 16"
            fill="none"
            stroke="currentColor"
            stroke-width="1.6"
            aria-hidden="true"
          >
            <path d="M4.5 6.5 8 10l3.5-3.5" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>

        {#if samplesOpen}
          <div class="dropdown-menu" role="menu">
            <div class="dropdown-header">Load example IAM policy</div>
            {#each SAMPLE_POLICIES as sample}
              <button
                type="button"
                class="dropdown-item"
                role="menuitem"
                onclick={() => selectSample(sample)}
              >
                <div class="item-top">
                  <span class="item-title">{sample.name}</span>
                  <span class="item-tag">{sample.badge}</span>
                </div>
                <p class="item-desc">{sample.description}</p>
              </button>
            {/each}
          </div>
        {/if}
      </div>

      <button
        id="nav-theme-btn"
        type="button"
        class="icon-btn"
        onclick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to Catppuccin Latte (light)' : 'Switch to Catppuccin Mocha (dark)'}
        title={theme === 'dark' ? 'Switch to Catppuccin Latte (light)' : 'Switch to Catppuccin Mocha (dark)'}
      >
        {#if theme === 'dark'}
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6">
            <circle cx="10" cy="10" r="3.6" />
            <path
              d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
              stroke-linecap="round"
            />
          </svg>
        {:else}
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6">
            <path
              d="M16.2 12.6A6.5 6.5 0 0 1 7.4 3.8a6.5 6.5 0 1 0 8.8 8.8Z"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        {/if}
      </button>

      <a
        id="nav-github-link"
        href="https://github.com/MilesNorton/aws-policy-splitter"
        target="_blank"
        rel="noopener noreferrer"
        class="nav-btn github-btn"
        aria-label="View source on GitHub"
      >
        <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path
            fill-rule="evenodd"
            clip-rule="evenodd"
            d="M10 1.75a8.25 8.25 0 0 0-2.61 16.08c.41.08.56-.18.56-.4 0-.2-.01-.85-.01-1.54-2.07.38-2.61-.5-2.77-.97-.09-.24-.5-.97-.85-1.16-.29-.16-.7-.54-.01-.55.65-.01 1.12.6 1.27.85.74 1.25 1.93.9 2.4.68.07-.54.29-.9.52-1.11-1.83-.21-3.75-.91-3.75-4.07 0-.9.32-1.64.85-2.21-.09-.21-.37-1.05.08-2.18 0 0 .69-.22 2.27.85a7.7 7.7 0 0 1 4.14 0c1.58-1.08 2.27-.85 2.27-.85.45 1.13.17 1.97.08 2.18.53.57.85 1.3.85 2.21 0 3.17-1.93 3.86-3.76 4.07.3.26.56.76.56 1.54 0 1.11-.01 2.01-.01 2.28 0 .22.15.49.57.4A8.25 8.25 0 0 0 10 1.75Z"
          />
        </svg>
        <span class="github-label">GitHub</span>
      </a>
    </nav>
  </div>
</header>

<style>
  .navbar {
    position: sticky;
    top: 0;
    z-index: 40;
    background: color-mix(in srgb, var(--bg-canvas) 86%, transparent);
    backdrop-filter: blur(12px);
    -webkit-backdrop-filter: blur(12px);
    border-bottom: 1px solid var(--border-subtle);
  }

  .navbar-inner {
    max-width: 1380px;
    margin: 0 auto;
    padding: 0.72rem 1.5rem;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .brand-group {
    display: flex;
    align-items: center;
    gap: 0.9rem;
    min-width: 0;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 0.65rem;
    text-decoration: none;
    color: var(--ink-primary);
  }

  .brand-mark {
    display: inline-flex;
    width: 28px;
    height: 28px;
    color: var(--ink-primary);
    flex-shrink: 0;
  }

  .brand-mark svg {
    width: 100%;
    height: 100%;
  }

  .brand-name {
    font-size: 0.96rem;
    font-weight: 700;
    letter-spacing: -0.02em;
    white-space: nowrap;
  }

  .privacy-note {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    font-size: 0.76rem;
    font-weight: 500;
    color: var(--ink-secondary);
    padding: 0.22rem 0.6rem;
    background: var(--bg-subtle);
    border: 1px solid var(--border-subtle);
    border-radius: var(--radius-pill);
    white-space: nowrap;
  }

  .privacy-note svg {
    width: 12px;
    height: 12px;
    color: var(--read);
  }

  .nav-actions {
    display: flex;
    align-items: center;
    gap: 0.45rem;
  }

  .nav-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
    height: 34px;
    padding: 0 0.78rem;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    color: var(--ink-primary);
    font-size: 0.84rem;
    font-weight: 500;
    text-decoration: none;
    box-shadow: var(--shadow-xs);
    transition: background var(--t-fast), border-color var(--t-fast), transform var(--t-fast);
  }

  .nav-btn:hover {
    background: var(--bg-subtle);
    border-color: var(--border-strong);
  }

  .nav-btn svg {
    width: 15px;
    height: 15px;
  }

  .chevron {
    width: 14px;
    height: 14px;
    color: var(--ink-muted);
    transition: transform var(--t-fast);
  }

  .chevron.open {
    transform: rotate(180deg);
  }

  .icon-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 34px;
    height: 34px;
    padding: 0;
    border-radius: var(--radius-sm);
    border: 1px solid var(--border-default);
    background: var(--bg-surface);
    color: var(--ink-secondary);
    box-shadow: var(--shadow-xs);
    transition: background var(--t-fast), color var(--t-fast), border-color var(--t-fast);
  }

  .icon-btn:hover {
    background: var(--bg-subtle);
    color: var(--ink-primary);
    border-color: var(--border-strong);
  }

  .icon-btn svg {
    width: 16px;
    height: 16px;
  }

  .dropdown {
    position: relative;
  }

  .dropdown-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 0.45rem);
    width: 330px;
    background: var(--bg-surface);
    border: 1px solid var(--border-default);
    border-radius: var(--radius-md);
    box-shadow: var(--shadow-popover);
    padding: 0.4rem;
    z-index: 60;
    animation: popIn 150ms var(--ease-out);
  }

  @keyframes popIn {
    from {
      opacity: 0;
      transform: translateY(-4px) scale(0.985);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .dropdown-header {
    font-size: 0.72rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--ink-muted);
    padding: 0.45rem 0.65rem 0.35rem;
  }

  .dropdown-item {
    display: block;
    width: 100%;
    text-align: left;
    padding: 0.6rem 0.65rem;
    border: none;
    background: transparent;
    border-radius: var(--radius-sm);
    transition: background var(--t-fast);
  }

  .dropdown-item:hover {
    background: var(--bg-subtle);
  }

  .item-top {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    margin-bottom: 0.2rem;
  }

  .item-title {
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ink-primary);
  }

  .item-tag {
    font-size: 0.7rem;
    font-weight: 600;
    color: var(--accent-ink);
    background: var(--accent-soft);
    padding: 0.1rem 0.45rem;
    border-radius: var(--radius-pill);
    white-space: nowrap;
  }

  .item-desc {
    margin: 0;
    font-size: 0.78rem;
    line-height: 1.4;
    color: var(--ink-secondary);
  }

  @media (max-width: 680px) {
    .navbar-inner {
      padding: 0.65rem 1rem;
      gap: 0.5rem;
    }

    .privacy-note,
    .github-label {
      display: none;
    }

    .github-btn {
      padding: 0 0.55rem;
    }

    .dropdown-menu {
      width: min(310px, calc(100vw - 2rem));
      right: -2.2rem;
    }
  }

  @media (max-width: 480px) {
    .brand-name {
      font-size: 0.86rem;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .brand-text {
      min-width: 0;
      overflow: hidden;
    }

    .nav-btn {
      padding: 0 0.58rem;
      font-size: 0.78rem;
      height: 32px;
    }

    .icon-btn {
      width: 32px;
      height: 32px;
    }
  }
</style>
