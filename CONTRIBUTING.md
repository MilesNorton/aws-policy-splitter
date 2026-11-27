# Contributing to AWS Policy Splitter

Thank you for your interest in contributing to **AWS Policy Splitter**! Every bug report, AWS IAM classification improvement, UI enhancement, and pull request is appreciated.

## Getting Started

1. Fork the repository and clone your fork:
   ```bash
   git clone https://github.com/<your-username>/aws-policy-splitter.git
   cd aws-policy-splitter
   npm install
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Run the unit test suite:
   ```bash
   npm test
   ```

## Guidelines

- **Preserve IAM Evaluation Semantics**: Any change to [`src/lib/policyEngine.js`](src/lib/policyEngine.js) must never silently broaden permissions, merge incompatible `Condition`/`Resource`/`Effect` blocks, or split `NotAction` statements in ways that alter AWS IAM evaluation.
- **Add Unit Tests**: Every new splitting rule, action classification fix, or exporter feature should include unit tests in [`src/lib/policyEngine.test.js`](src/lib/policyEngine.test.js).
- **Keep It 100% Client-Side**: Avoid introducing backend dependencies, analytics, or external network calls that could transmit user IAM policies.
- **Verify Production Builds**: Make sure `npm test` and `npm run build` succeed with zero warnings before submitting your PR.

## Pull Request Process

1. Create a feature branch from `main` (e.g., `git checkout -b fix/kms-action-classification`).
2. Commit your changes with clear, descriptive commit messages.
3. Open a Pull Request describing the motivation, changes made, and test coverage.
