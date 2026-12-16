# Security Policy

## Overview

Numera takes security and responsible vulnerability disclosure seriously.

Numera is a browser-based numerical computing application built with React, Vite, and Math.js. All numerical calculations run locally in the user's browser. The application is hosted on GitHub Pages and does not use a backend server, remote database, or account authentication system.

## Supported Versions

Security fixes are applied to the latest maintained version.

| Version | Supported |
|---|---|
| Latest `main` branch | Yes |
| Latest published version | Yes |
| Older versions and snapshots | No |
| Unmaintained forks | No |

## Reporting a Vulnerability

Please do not report security vulnerabilities through public GitHub issues.

Use GitHub Private Vulnerability Reporting when it is enabled for this repository:

https://github.com/abdelrhman-elmsawy/Numera/security/advisories/new

When submitting a report, please include:

- A clear description of the vulnerability.
- The affected component or file.
- Steps to reproduce the issue.
- The potential security impact.
- A minimal proof of concept, if available.

If private reporting is unavailable, contact the repository maintainer through a private contact method published on their GitHub profile.

Please do not disclose an unpatched vulnerability publicly before coordinating with the maintainer.

## Security Scope

The following areas are within the security scope of Numera:

- **Expression Parsing:** Unsafe expression evaluation, parser bypasses, and arbitrary code execution.
- **Input Validation:** Malformed or excessively complex expressions that could affect application stability.
- **Cross-Site Scripting (XSS):** Injection of executable content through user-controlled input or rendered output.
- **Client-Side Data:** Unauthorized access to locally stored calculation history or theme preferences.
- **Dependency Security:** Vulnerabilities in React, Math.js, Vite, Playwright, and other dependencies.
- **Build and Deployment:** Security weaknesses in GitHub Actions workflows, dependency installation, and GitHub Pages deployment.

## Out of Scope

The following are not considered security vulnerabilities by themselves:

- Mathematical inaccuracies or incorrect numerical results without an exploitable security impact.
- Feature requests or unsupported numerical methods.
- Visual defects and responsive layout issues.
- General performance or usability suggestions without security implications.
- Issues requiring physical access to another user's device or browser profile.

## Responsible Disclosure

Please follow these guidelines when researching or reporting vulnerabilities:

- Test only against systems and data you own or have explicit permission to assess.
- Do not access, modify, or disclose other users' private information.
- Do not perform destructive testing or denial-of-service attacks.
- Provide only the minimum proof of concept necessary.
- Allow the maintainer reasonable time to investigate and address the issue before public disclosure.

## Security Architecture and Data Handling

Numera is designed to minimize server-side data exposure:

- Numerical calculations execute locally in the browser.
- User calculations are not sent to a Numera application backend.
- Calculation history and theme preferences are stored in browser `localStorage`.
- Stored history and preferences are not synchronized across devices.
- The application does not provide user accounts or server-side authentication.
- The production website is hosted through GitHub Pages.

Users should avoid entering passwords, authentication tokens, or other sensitive information into mathematical expressions.

## Dependency and Deployment Security

The project uses GitHub Actions to:

- Install project dependencies.
- Run numerical regression tests.
- Build the production website.
- Run responsive browser tests.
- Deploy the generated static site to GitHub Pages.

Security-related dependency updates and workflow improvements are incorporated into the maintained branch as appropriate.

## Contact

For security-related matters, use GitHub Private Vulnerability Reporting when available:

https://github.com/abdelrhman-elmsawy/Numera/security

**Project:** Numera — Numerical Methods Workspace

**Repository:** https://github.com/abdelrhman-elmsawy/Numera

Thank you for helping keep Numera safe and reliable.
