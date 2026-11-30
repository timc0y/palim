# Architecture

Palim has two complete journeys. New books pass through a deterministic publisher. Existing books do not.

## Creation

The authoring agent supplies metadata, chapter Markdown, figure specifications, owned image handles and sources. Zod validates the whole bounded manuscript. Markdown-it renders escaped XHTML; Pele renders bounded Mermaid diagrams; the chart renderer uses only explicitly supplied numbers. Generated diagrams and covers are rasterized to PNG with resvg before EPUB packaging; text remains reflowable XHTML. JSZip packages the EPUB with a first, stored `mimetype`, OPF metadata, spine, navigation, stylesheet and embedded assets.

An agent may import a host-provided PNG/JPEG through `import_image`, or the signed-in workspace example may upload its bundled illustration via `/api/files?kind=image`. Both use the existing image inspection, account ownership, expiration and shared upload admission. MCP file input support depends on the host; local contract tests do not prove a particular client supplies one. The image handle is usable only by its owner and while unexpired.

`src/book.ts` owns the publisher. Its private chapter renderer handles Markdown, heading normalization, figure placement and warnings; the book builder assembles those pages and owned assets into the EPUB. A separate private composition produces the browser document. `src/book-styles.ts` owns book and browser-preview styles. The sample script uses those same styles to produce the public reader stylesheet.

Figure-only Markdown paragraphs render as semantic figures with captions and stable numbers, including consecutive references. References mixed into prose or headings are refused with a placement message instead of silently losing captions. The local sample HTML embeds its stylesheet, fonts and font licence notices so it opens independently; the hosted preview uses the public stylesheet and fonts.

The service stores the EPUB, canonical JSON source, script-free HTML preview and rasterized cover image under private owned R2 keys; the four are written and deleted together. D1 stores ownership, hashes, sizes and expiry. A short-lived HMAC URL gives access to one artifact part. Every access checks the account and current artifact expiry. The preview has its own sandboxed Content Security Policy.

`get_artifact` requires `books:read` and checks the active account, artifact ownership and file expiry. It returns fresh signed links to the existing bytes. All links in an artifact response share the reported `linksExpireAt`, bounded by the unchanged artifact `expiresAt`. Recovery neither extends retention nor renders, uploads or sends anything.

## Unchanged forwarding

The service takes an owned upload or an authenticated public HTTPS/443 attachment URL. Native workerd public-only networking filters DNS-resolved destinations; the application rejects IP literals, local names, credentials, unsafe ports and redirects. No caller credentials are forwarded. An upload is bounded by actual streamed bytes, not just Content-Length.

EPUB inspection preflights the ZIP directory and then reads only bounded metadata streams. PDF inspection checks the header and size; it is not a complete PDF validator. Font obfuscation and content encryption are distinguished. No source archive is extracted to disk or rewritten. The original bytes are stored and hashed.

Delivery reads the stored bytes and verifies the hash before passing binary attachment bytes to Cloudflare for MIME encoding. The encoded-message budget includes line and header headroom. Oversized input is refused without alteration. Cloudflare owns SMTP retries after accepting a submission; Palim never sends a second message to simulate a retry.

## Identity and authority

Better Auth is the sole browser identity/session owner, with native D1 tables, five-minute encrypted email OTPs and three verification attempts. The browser cookie is host-only, Secure, HttpOnly and SameSite=Lax, with seven-day sessions and database revocation. Only sign-in code request/redemption and logout are exposed: unused password reset, email-change and verification-inspection endpoints are refused. Exact-origin checks protect browser mutations. Return paths reject control characters and foreign origins. Missing dedicated authentication or signing secrets fail closed.

In `public/app.js`, account refresh only fetches and handles errors. Separate functions render the signed-in account and saved addresses or clear private account content on session expiry. An ordinary refresh failure keeps the existing account view; expiry clears private results and dialogs while retaining the unfinished draft.

A request-local internal mail claim must be admitted before Better Auth can mutate its OTP. Shared daily/monthly D1 counters include login and documents, with a smaller login allowance. Login recipients have a keyed-hash cooldown and daily cap before identity establishment. A throttled resend never replaces the previously mailed code. Unknown or failed submissions conservatively retain their slot. Database rate limits supplement the edge rate limiter and persist across Worker instances.

The maintained Cloudflare OAuth provider owns the MCP authorisation protocol. Consent is bound both to the provider's transaction and the signed-in Palim account. Each tool checks its required scope and current account access. A client may select only an owned saved destination ID; arbitrary recipient emails or sender addresses are never accepted by a send operation. Private labelled addresses/defaults belong to application data and are bounded to five. Saving/default selection sends nothing.

`list_destinations` requires `books:send` and checks that the account is active. It returns only owned labels, IDs, the default and a Settings URL; the stored email field and unrelated account data are omitted. A stale or foreign default is not returned. It does not save or send. Successful object results also use [MCP structured content](https://modelcontextprotocol.io/specification/2025-06-18/server/tools#structured-content), with identical JSON text retained for clients that consume text. Errors keep their sanitized code/message and `isError` marker.

`src/personal-token.ts` and migration `0008-mcp-token.sql` support an optional account-scoped personal MCP bearer token (`palim_<64 hex>`), created or revoked from signed-in Settings via `POST`/`DELETE /api/mcp-token`. D1 stores only its SHA-256 digest. A valid token authenticates `/mcp` requests for an active account with `books:read`, `books:write`, and `books:send` scopes, and never authenticates browser `/api/*` routes. Replacing, revoking, or disabling the account invalidates the token immediately.

Each account gets a unique 128-bit random sender alias, atomically assigned in D1 and stable across sessions, profile changes and destination edits. Document From is built from that stored alias and the configured SENDER domain, never from request input; there is no shared-sender fallback. Login mail alone uses the shared SENDER address. Amazon's exact approved-sender setting provides the receiving boundary; the user approves their personal address once, not the whole domain. A saved destination is not ownership proof. Palim does not request a Kindle code or send verification books.

Migration 0004 adds sender identity and records the actual sender on new delivery receipts without rewriting address IDs, defaults or old receipts. Legacy confirmation timestamps/challenges remain historical data only: there is no executable challenge or code-redemption path. Do not change the sending domain casually: it changes every account's Amazon-approved address.

## Side effects and recovery

A send key combines owner, content hash, saved destination ID and optional explicit resend parent. Browser and agent requests share that key. A unique default-intent alias freezes the first implicit recipient, so changing or removing the default never silently redirects an ordinary retry. D1 atomically claims this logical submission while checking per-user and shared allowances. It returns the first receipt on repetition. A deliberate resend names a previous owned receipt and creates a new logical action.

States are `submitting`, `submitted`, `rejected` and `unknown`. The submission call is not part of a transaction with the email provider; exactly-once external delivery is not promised. If acceptance may have happened, the record remains unknown and no automatic second call is made. The current version records provider submission only; it does not consume delivery-event queues or infer Kindle receipt.

## What this does not own

Repository truth, research quality and authorial judgement stay with the authoring agent and original sources. Amazon owns imported personal documents, conversion and library state. The service has no Kindle read API, annotation sync, permanent library, repository index or model-based security gate.

## Bounded choices

Generated EPUBs contain PNG artwork and reflowable XHTML. EPUBCheck and browser previews do not establish compatibility with every Kindle device. The current MCP v1 SDK version is pinned and exercised through its official client and web-standard transport; review its supported maintenance window before upgrading or claiming a newer protocol generation. On 30 November 2026 the hosted production journey was proven end to end: sign-in, creation, byte-identical forwarding, provider acceptance, Amazon import and Kindle-app rendering. Still open: fresh-host OAuth consent, acceptance near the 25 MiB email boundary and physical e-ink Kindle rendering. [verification.md](verification.md) records the evidence and the exact proof boundary.
