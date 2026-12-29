# Security

Please report a vulnerability privately:
**[open a private report](https://github.com/timc0y/palim/security/advisories/new)**. If you have
no GitHub account, contact Tim Coy through [timcoy.uk](https://timcoy.uk).

Include the smallest example that shows the problem, using invented data. Please don't test
against other people's accounts or send mail to addresses you don't control. Never put
manuscripts, addresses, codes or tokens in a public issue.

## How Palim protects files

- Files live in private storage and are served only through signed links that last 15 minutes.
- Every read checks the owner and the expiry. Files are deleted after 24 hours.
- A send goes only to an address the account has saved. Agents never supply one.
- Sign-in codes are encrypted and last five minutes. Sessions last seven days.
- Uploads, archives, images and requests are bounded before they are parsed.
- Pages run under a strict content security policy with no outside scripts.
- Secret scanning, CodeQL and dependency alerts run on this repository.

[`docs/architecture.md`](docs/architecture.md) explains the design, and
[palim.pages.dev/privacy](https://palim.pages.dev/privacy) explains it for readers.
