# Writing for Palim

Palim handles the cover, contents, chapter openings, figure numbers and packaging. You choose the
words and what to show. Agents get the same advice from the `get_guide` tool, whose source is
[`src/guide.ts`](../src/guide.ts).

## The manuscript

- Start each chapter with a `# Heading`. In the API, each chapter has its own title, so don't
  repeat it in the text.
- Use ordinary Markdown: headings, lists, quotes, code, tables, links and footnotes.
- Raw HTML and remote images are not supported.
- A book holds up to 240,000 characters, 24 chapters and 12 figures.

[`examples/first-edition.json`](../examples/first-edition.json) is the full source of the sample
book.

## Sources

Give a source an `id`, then mark the claim it supports:

```markdown
The first rise takes twelve to eighteen hours at 18°C.[@rise]
```

Palim turns the mark into a small numbered link to the source. It works in text, captions, notes and
table cells.

## Checking a draft

Agents can call `check_book` before `create_book`. It returns layout warnings, pictures of the cover
and drawings, and notes on the writing, such as a chapter that is mostly lists or a figure with no
source. The notes come from fixed rules in [`src/editor.ts`](../src/editor.ts). They are suggestions
and never stop a book.

## Choosing how to explain

| The reader needs to see | Try                                                        |
| ----------------------- | ---------------------------------------------------------- |
| What happens, in order  | Numbered steps, or a small sequence diagram                |
| How parts fit together  | A labelled diagram or an annotated photograph              |
| How two choices differ  | A short comparison or a narrow table                       |
| Why a result changed    | A worked example with the inputs and the answer            |
| What the numbers say    | A chart with units and a source, and the key value in text |
| How code behaves        | A short excerpt, then an input and its output              |
| What is certain         | Evidence, interpretation and doubt, kept apart             |

One useful figure beats several decorative ones.

## Figures

Define a figure once, then place it in its own paragraph:

```markdown
The work has three stages: collect, review and publish.

![A three-stage schedule](figure:schedule)
```

| Kind                        | For                                      |
| --------------------------- | ---------------------------------------- |
| `bars`, `plot`, `table`     | Numbers                                  |
| `graph`, `mermaid`, `trace` | Relationships, processes and timing      |
| `anatomy`, `equation`       | Structure and formulas                   |
| `image`                     | A photograph, map or drawing you may use |

- A `table` of words and numbers is real text. Sparklines and scores make it a picture.
- A tall diagram is narrowed so its caption stays on the same page. Keep it to a few steps.
- Label a plot's axes with `xUnit` and `yUnit`. In a `trace`, `"show": "range"` prints 12–18.
- Chart values are written out at the back of the book unless the chapter already says them.
- `alt` says what the figure shows. `caption` adds context or a source.
- Put anything essential in the text too. Small labels are hard to read on a phone.
- Images are PNG or JPEG, up to four million pixels each and 8 MiB for the book.
- Say so when a picture is an illustration and not evidence.

## Look

`"plain": true` makes a white cover with no drawings. `"drawing": 1` to `99` picks another cover
for the same title.

Read the preview before you send. Reading apps differ, and yours is the one that counts.
