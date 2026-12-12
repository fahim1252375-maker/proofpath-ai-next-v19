# Security policy

## Supported source

Security findings should identify the affected commit or release archive. No formal support window, security certification, bug bounty or response-time commitment is published.

## Reporting a vulnerability

Please do not post credentials, private student data, exploitable details or an unpatched vulnerability in a public issue. If GitHub's private vulnerability reporting is enabled for this repository, use the repository's **Security → Report a vulnerability** flow. If it is unavailable, contact the repository owner through a private channel and request a secure reporting destination before sending sensitive details. No public security contact email is configured in the source.

Include only the information needed to reproduce the issue safely. Do not access, alter, retain or disclose another person's data, and do not test against production without written authorization. Avoid attaching secrets or personal data to the report.

## Security-sensitive areas

- Authentication sessions, CSRF, CORS, trusted proxy and rate-limit configuration.
- Account-owned student profiles, applications, uploaded documents and exports.
- Administrator-only research review and publication workflows.
- Server-side AI, email and discovery provider credentials.
- Database migrations, audit events and any future organization/tenant boundary.

Configuration or source-code presence does not prove a control is live in a deployment. Review the security and deployment evidence for the specific release being evaluated.
