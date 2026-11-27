import { mount } from 'svelte';
import './styles/tokens.css';
import App from './App.svelte';
import {
  POLICY_PRESETS,
  DEFAULT_OPTIONS,
  awsCharCount,
  classifyAction,
  analyzePolicy,
  splitPolicy
} from './lib/policyEngine.js';
import { toTerraformHCL, toAwsCli } from './lib/exporters.js';
import { SAMPLE_POLICIES } from './lib/samples.js';

// Expose deterministic programmatic API for browser agents, automation, and DevTools
if (typeof window !== 'undefined') {
  window.awsPolicySplitter = Object.freeze({
    version: '1.0.0',
    presets: POLICY_PRESETS,
    defaultOptions: DEFAULT_OPTIONS,
    samples: SAMPLE_POLICIES,
    awsCharCount,
    classifyAction,
    analyze: analyzePolicy,
    split: splitPolicy,
    toTerraformHCL,
    toAwsCli
  });
}

const app = mount(App, {
  target: document.getElementById('app')
});

export default app;
