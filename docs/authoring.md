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

- `alt` says what the figure shows. `caption` adds context or a source.
- Put anything essential in the text too. Small labels are hard to read on a phone.
- Images are PNG or JPEG, up to four million pixels each and 8 MiB for the book.
- Say so when a picture is an illustration and not evidence.

## Look

`"plain": true` makes a white cover with no drawings. `"drawing": 1` to `99` picks another cover
for the same title.

Read the preview before you send. Reading apps differ, and yours is the one that counts.
