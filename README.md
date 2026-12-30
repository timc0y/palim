# Palim

**Send your chats to your Kindle.** Palim turns a long chat, your notes or a draft into a short
illustrated book you can read away from your phone.

[**palim.pages.dev**](https://palim.pages.dev) · [Draw a cover](https://palim.pages.dev/cover) · [Download a sample book](https://palim.pages.dev/sample.epub) · [Connect an agent](#connect-an-agent) · [Host your own](docs/deployment.md)

[![Checks](https://github.com/timc0y/palim/actions/workflows/checks.yml/badge.svg)](https://github.com/timc0y/palim/actions/workflows/checks.yml)
[![Licence: MIT](https://img.shields.io/badge/licence-MIT-141414.svg)](LICENSE)

![Five Palim covers, each drawn in white dots from its title](docs/images/covers.png)

Every title draws its own cover. Old printers made grey out of black and white dots, and Palim's
artwork is made of nothing else. The same title always gives the same drawing.

## What it does

- **Makes books.** Paste Markdown, or let your agent write. Palim adds a cover, contents, chapter
  drawings, charts, diagrams, footnotes and sources, and builds a reflowable EPUB.
- **Forwards files.** Send an EPUB or PDF you already have. The attachment is byte for byte the
  file you uploaded, checked by hash.
- **Works from your agent.** One MCP server gives ChatGPT, Codex, Claude or any other client the
  same tools as the website.
- **Keeps little.** Files are encrypted before they are stored and deleted after 24 hours. No
  trackers, no AI model, no passwords.
  [How files are protected](https://palim.pages.dev/privacy#protection).

![A finished book in Palim Studio](docs/images/studio.png)

## Connect an agent

Add `https://palim.pages.dev/mcp` to your client, sign in, and ask:

> Turn this conversation into a short illustrated book and send it to my Kindle.

| Client        | How                                                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **ChatGPT**   | [Plugins](https://chatgpt.com/plugins) → **+ → Add custom MCP server**, enter the address and choose OAuth.                                                                           |
| **Codex**     | `codex plugin marketplace add timc0y/palim --ref main`, then `codex plugin add palim@palim`.                                                                                          |
| **Claude**    | Settings → Connectors → **Add custom connector**, and enter the address. In Claude Code: `claude mcp add --transport http palim https://palim.pages.dev/mcp`, then `/mcp` to sign in. |
| **Any other** | Use the address with OAuth, or create a token in **Settings → Agent** and send it as `Authorization: Bearer <token>`.                                                                 |

| Tool                 | What it does                                        |
| -------------------- | --------------------------------------------------- |
| `get_guide`          | How to write and structure a good book              |
| `check_book`         | Reads a draft like an editor and shows its drawings |
| `create_book`        | Builds an EPUB from a manuscript. Never sends mail  |
| `import_image`       | Adds a PNG or JPEG for a figure                     |
| `create_upload_link` | Takes a file straight from your computer            |
| `list_destinations`  | Your saved Kindles, by label                        |
| `send_document`      | Sends one book or file to one of them               |
| `get_delivery`       | What happened to a send                             |
| `list_artifacts`     | Your recent files                                   |
| `get_artifact`       | Fresh private links to one of them                  |

Apps that show a menu of prompts, such as Claude, also list ready-made requests: turn a chat into a
book, send a PDF, make a trip guide, get a morning paper and more. They live in
[`public/ideas.js`](public/ideas.js).

## Run it

You need Node 22.19 or later.

```sh
git clone https://github.com/timc0y/palim.git && cd palim
npm ci
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply palim --local
npm run build
npm run dev        # https://localhost:8787
```

To run your own copy on Cloudflare, follow the [deployment guide](docs/deployment.md).

## How it is built

Palim is one Cloudflare Worker with D1, R2 and KV. The website is plain HTML, CSS and JavaScript
modules with no framework and no bundler.

| Where                                                                   | What                                                      |
| ----------------------------------------------------------------------- | --------------------------------------------------------- |
| [`public/cover-art.js`](public/cover-art.js)                            | The dot drawings, shared by the server and the live cover |
| [`src/book.ts`](src/book.ts), [`src/figures.ts`](src/figures.ts)        | EPUB, charts, diagrams and covers                         |
| [`src/service.ts`](src/service.ts), [`src/store.ts`](src/store.ts)      | Files, ownership, limits and sending                      |
| [`src/vault.ts`](src/vault.ts)                                          | Encryption of every stored file and its name              |
| [`src/mcp.ts`](src/mcp.ts), [`src/guide.ts`](src/guide.ts)              | Agent tools and the guide they read                       |
| [`src/auth.ts`](src/auth.ts), [`src/login.ts`](src/login.ts)            | Email-code sign-in and agent consent                      |
| [`public/`](public)                                                     | Homepage and Studio                                       |
| [`test/`](test), [`scripts/runtime-proof.py`](scripts/runtime-proof.py) | Tests, and a full run through a real browser              |

Every change is type-checked, tested against real SQLite, driven end to end in Chromium, and its
sample book validated with EPUBCheck.

**Read more:** [Architecture](docs/architecture.md) · [Writing for Palim](docs/authoring.md) ·
[Design](docs/design.md) · [Deployment](docs/deployment.md) · [Contributing](CONTRIBUTING.md) ·
[Security](SECURITY.md)

---

Made by [Tim Coy](https://timcoy.uk). [MIT licence](LICENSE); fonts and libraries are credited in
[THIRD_PARTY.md](THIRD_PARTY.md). Amazon, Kindle and Send to Kindle are trademarks of Amazon.com,
Inc. or its affiliates. Palim is not made, endorsed or sponsored by Amazon.
