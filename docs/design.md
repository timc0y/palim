# Design

Palim looks like a small publisher: white and grey, black covers, one clean typeface, and the
product itself as the picture. Exact values live in [`public/theme.css`](../public/theme.css). This
page says what they are for.

## Principles

- **The book is the picture.** No stock art, icons as decoration, gradients or glass. The largest
  thing on a page is a cover or a page from a book.
- **One idea per screen.** One title, one solid button, then quiet choices.
- **Say it once.** Remove a label, icon or sentence when something beside it already says it.
- **Say what is known.** A sent book is `Submitted`, because that is what Palim can see. It is
  never "Delivered".

## Dots

Old printers made grey from black and white. Palim draws the same way, with an 8×8 ordered
dither. Dots belong to books: covers, chapter openers and the sign-in email, which is made like a
cover. They are never a page background. Covers and openers are white on the same solid black,
because Kindle puts a white box behind a transparent picture on a dark page. A book uses every kind of opener before one comes back.

The title chooses the drawing, so a book keeps its cover. **Try another drawing** moves to the next
one. **Plain** gives a white cover with lettering only, and no chapter drawings.

## Type

| Face                | Used for                                      |
| ------------------- | --------------------------------------------- |
| Allo                | The interface, headlines included             |
| IBM Plex Serif      | Book text on screen, and writing a manuscript |
| Manrope             | Lettering inside covers, charts and diagrams  |
| Zen Kaku Gothic New | Japanese lettering in the same places         |
| IBM Plex Mono       | Addresses, commands and checksums             |

Headlines are medium weight. Size makes the hierarchy, not boldness. An EPUB sets no typeface or
colour, so the reader's own settings apply.

## Shape and colour

Neutral white, grey and near-black, in light and dark. Pictures and panels have square corners;
controls are eased by three pixels. Only dialogs cast a shadow. A line separates rows in a list and
nothing else. Colour never carries meaning by itself.

## Motion

Motion answers something a person did. Nothing moves on arrival.

| Token        | For                                                 |
| ------------ | --------------------------------------------------- |
| `--response` | A control reacting to a pointer or key              |
| `--settle`   | A dialog or disclosure opening                      |
| `--travel`   | The cover sketch moving to become the finished book |

While someone types a title, the lettering follows and the drawing holds still. It changes once,
when they pause. With reduced motion, everything appears in its final state.

## Controls

- **Solid** for the main action, **soft grey** for the next choice, **text only** for the rest.
- Every target is at least 44 pixels in both directions.
- Hover adds a faint fill. Focus shows one mid-grey ring with room around the label.
- Links in sentences are underlined. Links elsewhere are not.
- Errors sit beside the control that caused them, in words.

Check a control at rest, on hover and on focus, in light and dark, before calling it done.

## Layout

- Pages share one left edge, from the wordmark to the footer.
- Facts are rows: the name on the left, the amount on the right, detail beneath.
- Everything works from 320 pixels wide and at 200% text size, without sideways scrolling.

## Books

- Reflowable, sized in `em`, with no fixed colours or fonts in the text.
- Charts use direct labels, line weight and length, so they read in black and white.
- The cover title must be readable at thumbnail size.
