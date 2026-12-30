# Security

Please report a vulnerability privately:
**[open a private report](https://github.com/timc0y/palim/security/advisories/new)**. If you have
no GitHub account, contact Tim Coy through [timcoy.uk](https://timcoy.uk).

Include the smallest example that shows the problem, using invented data. Please don't test
against other people's accounts or send mail to addresses you don't control. Never put
manuscripts, addresses, codes or tokens in a public issue.

## How Palim protects files

- Every file is encrypted before it is stored, and so is its name. Each one has its own AES-256-GCM
  key, derived from a secret that only the running service holds. Someone who can open the bucket or
  the database cannot read a book.
- Files live in private storage and are served only through signed links that last 15 minutes.
- An agent can upload a file through a signed link that works once and lasts 10 minutes. It can only
  add that file to the account that asked for it.
- Every read checks the owner and the expiry. Files are deleted after 24 hours.
- A send goes only to an address the account has saved. Agents never supply one.
- The mail provider's log shows a fixed subject, never a title.
- Sign-in codes are encrypted and last five minutes. Sessions last seven days.
- Uploads, archives, images and requests are bounded before they are parsed.
- Pages run under a strict content security policy with no outside scripts.
- Secret scanning, CodeQL and dependency alerts run on this repository.

This is not end-to-end encryption. The service reads a manuscript in memory to lay out the book, and
whoever deploys the service controls its code.

[`docs/architecture.md`](docs/architecture.md) explains the design, and
[palim.pages.dev/privacy](https://palim.pages.dev/privacy) explains it for readers.
