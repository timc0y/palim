# Credits and licences

Palim is MIT licensed. It stands on the work below.

## Libraries

| Package                                                                                                   | Used for                          | Licence |
| --------------------------------------------------------------------------------------------------------- | --------------------------------- | ------- |
| [`@cf-wasm/resvg`](https://github.com/fineshopdesign/cf-wasm), [`resvg`](https://github.com/thx/resvg-js) | Drawing covers and figures as PNG | MPL-2.0 |
| [`@cloudflare/workers-oauth-provider`](https://github.com/cloudflare/workers-oauth-provider)              | Agent sign-in and consent         | MIT     |
| [`@modelcontextprotocol/sdk`](https://github.com/modelcontextprotocol/typescript-sdk)                     | The MCP server                    | MIT     |
| [`better-auth`](https://github.com/better-auth/better-auth)                                               | Email-code sign-in                | MIT     |
| [`@xmldom/xmldom`](https://github.com/xmldom/xmldom)                                                      | Reading XML                       | MIT     |
| [`jszip`](https://github.com/Stuk/jszip)                                                                  | EPUB packaging                    | MIT     |
| [`markdown-it`](https://github.com/markdown-it/markdown-it)                                               | Markdown                          | MIT     |
| [`pele`](https://github.com/obsidianmd/pele)                                                              | Mermaid diagrams                  | MIT     |
| [`zod`](https://github.com/colinhacks/zod)                                                                | Checking input                    | MIT     |

The resvg WebAssembly is bundled without changes. Its source is available at the links above.

## Fonts

All fonts are self-hosted under the SIL Open Font License. Each licence sits beside its files in
[`public/fonts/`](public/fonts).

| Font                                                                 | Files                              | Licence                                                             |
| -------------------------------------------------------------------- | ---------------------------------- | ------------------------------------------------------------------- |
| [Allo](https://allo.joshpuckett.me/) by Josh Puckett                 | Variable, Latin and Latin Extended | [`Allo-OFL.txt`](public/fonts/Allo-OFL.txt)                         |
| [IBM Plex Serif](https://github.com/IBM/plex)                        | 400 and 600                        | [`IBMPlexSansSerif-OFL.txt`](public/fonts/IBMPlexSansSerif-OFL.txt) |
| [IBM Plex Mono](https://github.com/IBM/plex)                         | 400 and 500                        | [`IBMPlexMono-OFL.txt`](public/fonts/IBMPlexMono-OFL.txt)           |
| [Manrope](https://github.com/googlefonts/manrope)                    | Variable, Latin and Latin Extended | [`Manrope-OFL.txt`](public/fonts/Manrope-OFL.txt)                   |
| [Zen Kaku Gothic New](https://github.com/googlefonts/zen-kakugothic) | Medium                             | [`ZenKakuGothicNew-OFL.txt`](public/fonts/ZenKakuGothicNew-OFL.txt) |

`src/reading-fonts.ts` embeds Manrope at 400, 600 and 800 to letter covers and figures. Zen Kaku Gothic New letters the Japanese in them. An EPUB
embeds no fonts.
