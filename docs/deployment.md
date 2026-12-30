# Host your own Palim

Palim runs in one Cloudflare account. You need Workers Paid, a domain that can send Cloudflare
Email, and Node 22.19 or later. The configuration in this repository belongs to palim.pages.dev, so
replace its names and IDs with your own.

## 1. Create the resources

```sh
npm ci
npx wrangler login
npx wrangler d1 create palim
npx wrangler kv namespace create OAUTH_KV
npx wrangler r2 bucket create palim-books
npx wrangler r2 bucket lifecycle add palim-books palim-expiry --expire-days 2
```

Keep the bucket private: no public domain and no `r2.dev` address. The Worker deletes files after
24 hours, and the lifecycle rule catches anything left by a crash.

## 2. Configure

In [`wrangler.jsonc`](../wrangler.jsonc) set:

| Setting                           | Value                                                     |
| --------------------------------- | --------------------------------------------------------- |
| `account_id`, D1, KV and R2 names | Your own, from step 1                                     |
| `ORIGIN`                          | The public address, such as `https://palim-you.pages.dev` |
| `SENDER`                          | An address on your sending domain                         |
| `ratelimits.namespace_id`         | Any number not used by another Worker in the account      |

Leave `global_fetch_strictly_public` on. It stops file imports from reaching private networks.

In [`pages/wrangler.jsonc`](../pages/wrangler.jsonc) set your Pages project name.

Then add three different random secrets of at least 32 bytes:

```sh
npx wrangler secret put AUTH_SECRET       # sessions and sign-in codes
npx wrangler secret put SIGNING_SECRET    # private download links
openssl rand -hex 32 | npx wrangler secret put FILE_KEY    # encrypts stored files
```

Changing `AUTH_SECRET` later signs everyone out. Changing `SIGNING_SECRET` ends current links.
Changing `FILE_KEY` makes stored files unreadable, so do it only when none are waiting.

The command for `FILE_KEY` never shows it. Cloudflare will not show it again either, so nobody has a
copy. Don't keep one: files last a day, and a lost key costs nothing more than that.

In your sending domain's settings, turn off **Email preview**. Cloudflare turns it on for new domains
and would otherwise keep a readable copy of every sent book for about a week.

## 3. Deploy

```sh
npx wrangler d1 migrations apply palim --remote
npm run deploy
npm run deploy:pages
```

Pages is a thin front door that passes each request to the Worker. The Worker has no public address
of its own.

## 4. Try it

1. Open your address and sign in with an email code.
2. In **Settings**, copy your personal sender into Amazon's approved senders and save your Kindle
   address.
3. Make a book and send it.
4. Forward an EPUB and send that.
5. Connect an agent to `/mcp` and ask it for a book.

## Running it

**Limits.** Each account starts with two books, twelve draft checks, six uploads and three sends a day. Change
`daily_render_limit` or `daily_send_limit` on a row in `users`, up to 20. Limits shared by everyone
are in `LIMITS` in [`src/schema.ts`](../src/schema.ts). Check your Cloudflare Email quota before
raising them.

**Watching.** `/status` shows what is available. After each cleanup the Worker logs
`palim.capacity`, as a warning when something is near its limit, late or stuck. Logs hold counts,
never content or addresses.

**Pausing.** Set `PAUSE_REGISTRATION` or `PAUSE_DELIVERY` to `true` and deploy. People can still
sign in, read and download.

**Closing an account.** People can delete their own in **Settings**. To block one, set
`users.disabled` to `1`.

**Rolling back.** Choose an earlier Worker version in the Cloudflare dashboard. A rollback changes
code, not data or sent mail.

**Changing the sending domain.** Everyone's personal sender changes with it, so everyone has to
approve the new one in Amazon.

## Local development

```sh
cp .dev.vars.example .dev.vars
npx wrangler d1 migrations apply palim --local
npm run dev
python3 scripts/runtime-proof.py --pages --browser    # a disposable copy, end to end
```

The last command starts a throwaway copy with its own database, catches its email and drives the
whole product in Chromium.
