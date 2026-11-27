# AWS Policy Splitter

[![CI](https://github.com/MilesNorton/aws-policy-splitter/actions/workflows/ci.yml/badge.svg)](https://github.com/MilesNorton/aws-policy-splitter/actions/workflows/ci.yml)
[![Deploy to GitHub Pages](https://github.com/MilesNorton/aws-policy-splitter/actions/workflows/deploy-pages.yml/badge.svg)](https://github.com/MilesNorton/aws-policy-splitter/actions/workflows/deploy-pages.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

**A free, open-source, 100% client-side workbench for cleaning, categorizing, and splitting oversized AWS IAM policies.**

**[Launch the live app → milesnorton.github.io/aws-policy-splitter](https://milesnorton.github.io/aws-policy-splitter/)**

AWS IAM enforces strict character quotas on policy documents (6,144 non-whitespace characters for customer managed policies, 10,240 for inline role policies, 5,120 for groups and SCPs, and 2,048 for inline user policies). When policies grow past these limits, splitting them manually is slow and error-prone.

**AWS Policy Splitter** runs entirely inside your browser—your IAM policies never leave your machine—and generates clean, deterministic, AWS-compliant JSON documents ready for the AWS Console, AWS CLI, or Terraform.

---

## Features

- **Exact AWS Quota Calculation** — Measures policy size using AWS's real rule (compact JSON excluding whitespace) with live progress meters for Managed (`6,144`), Inline Role (`10,240`), Inline Group (`5,120`), Inline User (`2,048`), Org SCP (`10,240`), Org RCP (`5,120`), and custom limits.
- **Read vs. Write Categorization** — Separates read-only query actions (`Get*`, `List*`, `Describe*`, `Query`, `Scan`, `Head*`, etc.) from mutating & privilege actions (`Put*`, `Create*`, `Delete*`, `iam:PassRole`, `sts:AssumeRole`, `*`), with an option to emit dedicated `-read.json` and `-write.json` policy files.
- **Safe IAM Semantics** — Never merges statements with different `Effect`, `Resource`/`NotResource`, `Condition`, or `Principal` blocks. Preserves explicit `Deny` and `NotAction` statements intact.
- **Policy Cleaning & Normalization** — Deduplicates actions and resources, prunes actions subsumed by wildcards within the same statement, merges compatible statements, sorts deterministically, and generates valid alphanumeric AWS `Sid`s (`[A-Za-z0-9]+`).
- **Automatic Oversized Statement Chunking** — Even a single statement containing hundreds of actions or resource ARNs is cleanly chunked via binary search so every output document strictly satisfies your character limit.
- **Security & Hygiene Insights** — Highlights broad wildcards (`*`, `s3:*`), sensitive permissions (`iam:PassRole`, `kms:Decrypt`, `secretsmanager:GetSecretValue`), write actions targeting `Resource: "*"`, and AWS's 10-managed-policy-per-role attachment limit.
- **Instant Exports** — Syntax-highlighted JSON viewer, interactive Statements Inspector, individual `.json` downloads, zero-dependency `.zip` archive download, **Terraform HCL** (`aws_iam_policy`), and **AWS CLI** scripts.
- **100% Private & Zero Backend** — Pure static app hosted on GitHub Pages with Catppuccin Mocha & Latte (Green) theming. Zero telemetry, zero network uploads, works offline once loaded.

---

## AWS IAM & Organizations Character Quotas (2026)

| Policy Type | AWS Limit |
| --- | ---: |
| Customer Managed Policy | 6,144 chars (excl. whitespace) |
| Inline Policy (IAM Role) | 10,240 chars (excl. whitespace) |
| Inline Policy (IAM Group) | 5,120 chars (excl. whitespace) |
| Inline Policy (IAM User) | 2,048 chars (excl. whitespace) |
| AWS Organizations SCP *(updated May 2026)* | 10,240 chars *(CLI/SDK counts whitespace)* |
| AWS Organizations RCP | 5,120 chars *(CLI/SDK counts whitespace)* |
| Managed Policies Attached per Role (default) | 10 policies (increasable to 20) |

---

## Local Development

### Prerequisites

- [Node.js](https://nodejs.org/) 20+ (22 LTS recommended)

### Run Locally

```bash
git clone https://github.com/MilesNorton/aws-policy-splitter.git
cd aws-policy-splitter

npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Tests & Production Build

```bash
npm test        # Runs unit tests via Node's native test runner
npm run build   # Builds static bundle into dist/
npm run preview # Previews the production build locally
```

---

## Project Structure

```text
aws-policy-splitter/
├── index.html                        # SEO metadata, fonts, favicon
├── vite.config.js                    # Relative-base Vite config for GitHub Pages
├── package.json
├── src/
│   ├── main.js                       # Svelte 5 entry point
│   ├── App.svelte                    # Main studio workbench layout
│   ├── styles/tokens.css             # Light & Dark design system (Vanilla CSS)
│   ├── components/
│   │   ├── Navbar.svelte             # Top bar, samples picker, theme toggle
│   │   ├── PolicyEditor.svelte       # JSON editor, drag-and-drop, quota meter, controls
│   │   └── PolicyResults.svelte      # JSON viewer, Statements Inspector, Terraform/CLI/ZIP export
│   └── lib/
│       ├── policyEngine.js           # Core AWS IAM parser, cleaner, categorizer & splitter
│       ├── policyEngine.test.js      # Unit test suite
│       ├── exporters.js              # Terraform HCL, AWS CLI, zero-dependency PKZIP builder
│       ├── highlightJson.js          # Lightweight XSS-safe JSON syntax highlighter
│       └── samples.js                # Built-in realistic IAM policy examples
├── .github/
│   ├── workflows/
│   │   ├── ci.yml                    # Automated unit tests & build check
│   │   └── deploy-pages.yml          # Automated GitHub Pages deployment
│   └── ISSUE_TEMPLATE/               # Bug report & feature request templates
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
└── LICENSE
```

---

## For AI Agents & Browser Automation

- **LLM-Friendly Docs**: [`llms.txt`](https://milesnorton.github.io/aws-policy-splitter/llms.txt) and [`llms-full.txt`](https://milesnorton.github.io/aws-policy-splitter/llms-full.txt) follow the `llmstxt.org` specification.
- **Programmatic Browser API**: `window.awsPolicySplitter.split(policy, options)` and `window.awsPolicySplitter.toTerraformHCL(policies)` are exposed directly on `window` for Playwright/browser agents.
- **URL Deep Linking**: Pre-configure via `?sample=oversized-platform&limit=6144&separateFiles=true` or `#policy=<URL-encoded JSON>`.

---

## Contributing

Contributions are welcome! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) before opening a pull request.

## Security

All policy processing occurs strictly client-side in your browser. See [SECURITY.md](SECURITY.md) for our privacy architecture and vulnerability disclosure policy.

## License

Licensed under the [MIT License](LICENSE).
