# Architecture

Palim has two paths that never mix. **Creating** turns a manuscript into an EPUB. **Forwarding**
sends an existing EPUB or PDF without changing a byte. Both end at the same Shelf and the same
send.

```mermaid
flowchart LR
  A[Agent over MCP] --> W[Worker]
  B[Browser] --> P[Pages front door] --> W
  W --> D[(D1: accounts, files, receipts)]
  W --> R[(R2: encrypted files)]
  W --> K[(KV: agent grants)]
  W --> E[Cloudflare Email] --> Z[Amazon] --> Q[Kindle]
```

## Creating a book

1. **Validate.** `src/schema.ts` checks the whole manuscript: chapters, figures, sources, limits.
2. **Render.** `src/book.ts` turns Markdown into escaped XHTML. Raw HTML and remote images are not
   supported.
3. **Draw.** `src/figures.ts` draws charts, diagrams and the cover as SVG. `src/raster.ts` turns
   them into PNG, because Send to Kindle does not accept SVG in reflowable books.
4. **Package.** JSZip writes the EPUB. The same content becomes a script-free page for reading in
   the browser.

There is no AI model in Palim. The agent, or the person, writes the words.

### The covers

`public/cover-art.js` draws every cover and chapter opener. The title seeds a random generator,
which picks one of six drawings and its shape. Each drawing is a function from a point to a
brightness, and an 8×8 ordered dither turns brightness into dots. The Worker and the browser import
the same file, so the live preview and the finished book agree.

Japanese titles break between phrases, since they have no spaces. Their font is 2 MB, so
`src/raster.ts` loads it only when a cover or figure needs it.

## Forwarding a file

`src/archive.ts` reads bounded metadata to recognise the file and never writes to it. The original
bytes are encrypted and stored with their SHA-256 hash. Before sending they are decrypted, the hash
is checked again and those bytes become the attachment.

A file can also come from an agent's client as an HTTPS address. Those downloads go through
Cloudflare's public-only network. IP addresses, local names, credentials and redirects are refused.

An agent that can run commands uploads a local file through a signed link instead. The link names the
account, the file and its ID, lasts 10 minutes and works once: the ID is claimed in D1 with the
day's upload allowance, so a second use finds it taken.

## Accounts

- **Browser.** Better Auth signs people in with an encrypted, five-minute email code. The session
  cookie is host-only and lasts seven days. Changes require a request from Palim's own origin.
- **Agents.** Cloudflare's OAuth provider handles consent, PKCE and tokens. Each tool checks its
  own permission. A personal token is the alternative; only its hash is stored.
- **Storage.** `src/vault.ts` is the only code that touches R2. It encrypts each object with
  AES-256-GCM under a key derived from `FILE_KEY` and the object's name, and does the same for the
  file name kept in D1. A moved, altered or foreign object will not open.
- **Files.** Every query names the owner. Private links are signed, name one part of one file and
  last 15 minutes.

## Sending

A send is identified by its owner, content, destination and, for a deliberate resend, the receipt
it follows. D1 claims that identity and checks every limit in one transaction. Asking twice returns
the first receipt instead of sending twice.

A receipt is `submitting`, `submitted`, `rejected` or `unknown`. If the provider's answer is lost,
the receipt stays `unknown` and Palim never retries by itself, so nobody receives a surprise
duplicate. `submitted` means the email was accepted. Amazon handles the rest.

Each account has its own random sender address. People approve that one address in Amazon, and it
stays the same for the life of the account.

## Cleaning up

A schedule runs every 15 minutes. It deletes expired files with all their parts, then sessions,
codes, receipts and counters past their time. Deleting an account removes its files, addresses,
sessions, tokens and agent grants at once.

| Kept                       | For        |
| -------------------------- | ---------- |
| Files and previews         | 24 hours   |
| Private links              | 15 minutes |
| Upload links               | 10 minutes |
| Sign-in codes              | 5 minutes  |
| Sessions                   | 7 days     |
| Creation and upload counts | 2 days     |
| Receipts and mail counts   | 35 days    |

## Decisions worth knowing

- **Plain web platform.** No framework or bundler. Studio is a set of ES modules under a strict
  content security policy.
- **Text stays text.** Books are reflowable, inherit the reader's fonts and colours, and never put
  prose in an image.
- **Pages in front, Worker behind.** `pages/public/_worker.js` passes requests through a service
  binding, which gives the Worker a `pages.dev` address without a second backend.
