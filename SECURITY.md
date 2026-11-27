# Security Policy

## Privacy Architecture

**AWS Policy Splitter** runs 100% client-side in your web browser:

- Uploaded or pasted AWS IAM policies are processed strictly in local browser memory.
- No policy data is ever sent to any backend server, third-party API, or analytics service.
- The application is deployed as a static bundle via GitHub Pages.

## Supported Versions

Security fixes are applied to the latest commit on the `main` branch.

## Reporting a Vulnerability

If you discover a security vulnerability (such as an XSS vector in JSON rendering, an IAM semantic bug that broadens permissions during policy splitting, or a vulnerable dependency):

1. **Please do not open a public GitHub issue** for unpatched security vulnerabilities.
2. Use GitHub's **Private Vulnerability Reporting** ("Report a vulnerability" under the repository's **Security** tab) to share details privately with the maintainers.
3. Include reproduction steps, a minimal policy snippet if relevant, and expected vs. actual behavior.

We aim to acknowledge reports within 72 hours and resolve confirmed issues promptly.
