import { z } from 'zod';

export const LIMITS = Object.freeze({
  upload: 20 * 1024 * 1024,
  manuscript: 240_000,
  // A character can take six bytes when a client escapes it as JSON.
  manuscriptBytes: 240_000 * 6 + 64 * 1024,
  output: 10 * 1024 * 1024,
  // The browser preview carries its images inside one page.
  preview: 32 * 1024 * 1024,
  message: 25 * 1024 * 1024,
  xml: 256 * 1024,
  entries: 4096,
  inflated: 128 * 1024 * 1024,
  assetPixels: 4_000_000,
  retention: 86400,
  receiptRetention: 35 * 86400,
  uploads: 20,
  checks: 30,
  loginResendSeconds: 60,
  // Cloudflare lets the whole account send 1,000 emails a day. Palim keeps to 900.
  loginDaily: 600,
  loginMonthly: 8000,
  publicLoginDaily: 540,
  publicLoginMonthly: 7200,
  // Documents and sign-ins draw on the same mail, so either can use what the other leaves.
  documentDaily: 500,
  documentMonthly: 10000,
  // Beyond this the mail is kept for people signing back in.
  openDaily: 840,
  openMonthly: 13200,
  globalDaily: 900,
  globalMonthly: 14000,
  globalRenderDaily: 1000,
  globalUploadDaily: 500,
  globalCheckDaily: 3000,
  assetsTotal: 8 * 1024 * 1024,
  linkSeconds: 900,
  uploadLinkSeconds: 600,
  operationsRetention: 2 * 86400,
});
const text = (max: number, tooLong?: string) =>
  z
    .string()
    .max(max, tooLong)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/u.test(s) && s.isWellFormed(),
      'Invalid XML character',
    );
const label = (max: number, tooLong?: string) =>
  text(max, tooLong).refine(
    (s) => s.trim().length > 0,
    'Write something here; a space is not enough',
  );
const id = z.string().regex(/^[a-z][a-z0-9-]{0,47}$/);
const source = z
  .object({
    id: id.optional().describe('A short name for this source. Cite it in the text as [@id].'),
    title: label(240),
    url: z.url().refine((s) => {
      const u = new URL(s);
      return u.protocol === 'https:' && !u.username && !u.password;
    }, 'Use an HTTPS source URL'),
    note: text(1000).optional(),
  })
  .strict();

const numericPin = z
  .object({
    at: z
      .number()
      .finite()
      .describe(
        'In a plot, which sample to mark: 0 is the first value, 1 the second. In a trace, a time in its unit.',
      ),
    note: label(160),
    series: z
      .number()
      .int()
      .min(0)
      .max(5)
      .optional()
      .describe('In a plot, which series to mark. 0 is the first.'),
  })
  .strict();
const namedPin = z
  .object({
    at: label(60).describe('The node id in a graph, or the field label in an anatomy.'),
    note: label(160),
  })
  .strict();
const threshold = z
  .object({
    at: z.number().finite(),
    label: label(80),
  })
  .strict();

const figureBase = {
  id,
  alt: label(600).describe('What the figure shows, for someone who cannot see it.'),
  caption: label(1000).describe('What to notice, in a sentence.'),
  footnote: text(600).optional(),
};
// Only the primitive plates can rotate 90deg; mermaid, bars and raster images cannot.
const widePlate = {
  wide: z
    .boolean()
    .optional()
    .describe(
      'Turn a crowded drawing on its side to fill a page. The reader has to turn the book.',
    ),
};

const tableCell = z.union(
  [
    text(120),
    z
      .object({
        sparkline: z.array(z.number().finite()).min(2).max(24),
      })
      .strict(),
    z
      .object({
        score: z.number().int().min(0).max(10),
        max: z.number().int().min(1).max(10).default(5),
      })
      .strict()
      .refine(
        ({ score, max }) => score <= max,
        'A score can’t be more than its max, which is 5 unless you set it',
      ),
  ],
  'Give a cell as text, with numbers in quotes, or as {"sparkline": [2, 5, 3]} or {"score": 4}',
);

export const FigureSchema = z.discriminatedUnion('kind', [
  z
    .object({
      ...figureBase,
      kind: z.literal('mermaid'),
      source: label(6000).refine(
        (s) => s.split('\n').length <= 80,
        'Split the diagram into fewer than 80 lines',
      ),
    })
    .strict(),
  z
    .object({
      ...figureBase,
      kind: z.literal('bars'),
      unit: label(60).describe(
        'Shown above the bars. Start it with £, $, € or ¥ to mark each value.',
      ),
      data: z
        .array(z.object({ label: label(60), value: z.number().finite().nonnegative() }).strict())
        .min(1)
        .max(8),
      source: label(1000).describe('Where the numbers come from. It may cite [@id].'),
    })
    .strict(),
  z.object({ ...figureBase, kind: z.literal('image'), assetId: z.uuid() }).strict(),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('plot'),
      xLabels: z
        .array(label(40))
        .min(2)
        .max(12)
        .optional()
        .describe(
          'Spread evenly from the first value to the last, so there can be fewer than values.',
        ),
      xUnit: label(40).optional().describe('What runs along the bottom, such as Temperature, °C.'),
      yUnit: label(40)
        .optional()
        .describe(
          'What the height shows, such as % of top speed. With one series, its label is printed just before this, so don’t repeat it.',
        ),
      yRange: z.tuple([z.number().finite(), z.number().finite()]).optional(),
      series: z
        .array(
          z
            .object({
              label: label(48),
              values: z.array(z.number().finite()).min(2).max(32),
              style: z.enum(['solid', 'dashed', 'dotted']).optional(),
              band: z.array(z.number().finite().nonnegative()).min(2).max(32).optional(),
            })
            .strict(),
        )
        .min(1)
        .max(6),
      pins: z.array(numericPin).max(6).optional(),
      thresholds: z.array(threshold).max(4).optional(),
    })
    .strict()
    .superRefine((v, ctx) => {
      // The plot's meaning contract, enforced before rendering so a chart can never
      // silently shift: series are aligned samples of equal length, a band carries
      // one uncertainty value per sample, the range increases, and pins mark exact
      // sample positions. x-labels stay independent: they mark domain positions
      // (start, middle, end), not individual samples.
      const lengths = v.series.map((s) => s.values.length);
      const first = lengths[0]!;
      for (const [i, s] of v.series.entries())
        if (s.values.length !== first)
          ctx.addIssue({
            code: 'custom',
            message: `Series '${s.label}' has ${s.values.length} samples but the first series has ${first}; aligned samples need one value per position in every series.`,
            path: ['series', i, 'values'],
          });
      for (const [i, s] of v.series.entries())
        if (s.band && s.band.length !== s.values.length)
          ctx.addIssue({
            code: 'custom',
            message: `Series '${s.label}' has ${s.values.length} values but ${s.band.length} uncertainty values; the band needs one value per sample or it cannot be drawn honestly.`,
            path: ['series', i, 'band'],
          });
      if (v.yRange && v.yRange[0] >= v.yRange[1])
        ctx.addIssue({
          code: 'custom',
          message: `The y-range must increase: the first value is the bottom of the chart and the second the top.`,
          path: ['yRange'],
        });
      const drawn = [
        ...v.series.flatMap(({ values, band }) =>
          values.flatMap((value, i) => [value - (band?.[i] ?? 0), value + (band?.[i] ?? 0)]),
        ),
        ...(v.thresholds ?? []).map(({ at }) => at),
      ];
      const { yRange } = v;
      if (yRange && drawn.some((value) => value < yRange[0] || value > yRange[1]))
        ctx.addIssue({
          code: 'custom',
          message: `The y-range must hold every value, band and threshold. Here they run from ${Math.min(...drawn)} to ${Math.max(...drawn)}.`,
          path: ['yRange'],
        });
      for (const pin of v.pins ?? []) {
        if (pin.series !== undefined && pin.series >= v.series.length) {
          ctx.addIssue({
            code: 'custom',
            message: `Pin references missing series ${pin.series}.`,
          });
          continue;
        }
        const target = v.series[pin.series ?? 0];
        if (!target) continue;
        if (!Number.isInteger(pin.at) || pin.at < 0 || pin.at >= target.values.length)
          ctx.addIssue({
            code: 'custom',
            message: `A pin marks an exact sample position: use a whole number from 0 to ${target.values.length - 1} for series '${target.label}'.`,
          });
      }
    }),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('graph'),
      nodes: z
        .array(
          z
            .object({
              id: label(48),
              label: label(48),
              emphasis: z.enum(['normal', 'terminal', 'muted']).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(12),
      edges: z
        .array(
          z
            .object({
              from: label(48),
              to: label(48),
              label: label(40).optional(),
              style: z.enum(['solid', 'dashed']).optional(),
            })
            .strict(),
        )
        .min(1)
        .max(20),
      pins: z.array(namedPin).max(6).optional(),
    })
    .strict()
    .superRefine((v, ctx) => {
      const ids = new Set(v.nodes.map((node) => node.id));
      if (ids.size !== v.nodes.length)
        ctx.addIssue({ code: 'custom', message: 'Node ids must be unique.' });
      for (const edge of v.edges)
        for (const end of [edge.from, edge.to])
          if (!ids.has(end))
            ctx.addIssue({
              code: 'custom',
              message: `Edge references missing node "${end}".`,
            });
      for (const pin of v.pins ?? [])
        if (!ids.has(pin.at))
          ctx.addIssue({
            code: 'custom',
            message: `Pin references missing node "${pin.at}".`,
          });
    }),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('trace'),
      unit: label(24).default('ms'),
      total: z.number().finite().positive().optional(),
      show: z
        .enum(['length', 'range'])
        .default('length')
        .describe(
          'What to print beside each bar: how long it lasts, or where it starts and ends, such as 12–18.',
        ),
      lanes: z
        .array(
          z
            .object({
              label: label(48),
              start: z.number().finite().nonnegative(),
              duration: z.number().finite().positive(),
              style: z.enum(['solid', 'outline', 'muted']).optional(),
              note: label(40)
                .optional()
                .describe('A few words under the bar. Its length or range is already printed.'),
            })
            .strict(),
        )
        .min(1)
        .max(12),
      pins: z.array(numericPin).max(6).optional(),
      thresholds: z.array(threshold).max(4).optional(),
    })
    .strict(),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('anatomy'),
      scale: z
        .array(label(24))
        .min(2)
        .max(8)
        .optional()
        .describe('Spread evenly along the top, such as 10pm, 1am, 4am, 7am.'),
      rows: z
        .array(
          z
            .object({
              offset: label(24).optional().describe('The row’s name, printed at its left.'),
              fields: z
                .array(
                  z
                    .object({
                      label: label(60),
                      span: z
                        .number()
                        .finite()
                        .positive()
                        .default(1)
                        .describe('How wide it is beside the others in its row, such as hours.'),
                      emphasis: z
                        .enum(['normal', 'filled', 'muted'])
                        .optional()
                        .describe('filled is black, muted is pale grey.'),
                    })
                    .strict(),
                )
                .min(1)
                .max(8),
            })
            .strict(),
        )
        .min(1)
        .max(8),
      pins: z.array(namedPin).max(6).optional(),
    })
    .strict()
    .superRefine((v, ctx) => {
      const labels = new Set(v.rows.flatMap((row) => row.fields.map((field) => field.label)));
      for (const pin of v.pins ?? [])
        if (!labels.has(pin.at))
          ctx.addIssue({ code: 'custom', message: `Pin references missing field "${pin.at}".` });
    }),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('equation'),
      lhs: label(80).optional(),
      expression: label(160).optional(),
      prefix: label(60).optional(),
      fraction: z
        .object({
          numerator: label(80),
          denominator: label(80),
        })
        .strict()
        .optional(),
      suffix: label(60).optional(),
      terms: z
        .array(
          z
            .object({
              label: label(80),
              position: z.enum(['top', 'bottom']),
              at: z.number().min(0).max(1).optional(),
            })
            .strict(),
        )
        .max(6)
        .optional(),
    })
    .strict()
    .refine(
      (v) => Boolean(v.expression || v.fraction),
      'Supply an expression or a fraction for an equation figure.',
    )
    // Anything the drawing would leave out is refused, so a formula is never quietly wrong.
    .refine(
      (v) => !(v.expression && v.fraction),
      'Use expression or fraction, not both. What stands beside a fraction goes in prefix and suffix.',
    )
    .refine(
      (v) => v.fraction || !(v.prefix || v.suffix),
      'prefix and suffix stand beside a fraction. Without one, write the whole line in expression.',
    ),
  z
    .object({
      ...figureBase,
      ...widePlate,
      kind: z.literal('table'),
      columns: z
        .array(
          z
            .object({
              label: label(48),
              align: z.enum(['left', 'right']).optional(),
            })
            .strict(),
        )
        .min(2)
        .max(6),
      rows: z
        .array(
          z
            .object({
              cells: z.array(tableCell).min(2).max(6),
            })
            .strict(),
        )
        .min(1)
        .max(12),
    })
    .strict()
    .superRefine((v, ctx) => {
      for (const [index, row] of v.rows.entries())
        if (row.cells.length !== v.columns.length)
          ctx.addIssue({
            code: 'custom',
            message: `Row ${index + 1} has ${row.cells.length} cells for ${v.columns.length} columns.`,
          });
    }),
]);

const chapterFootnote = z
  .object({
    id: z.string().regex(/^[a-z0-9-]{1,24}$/),
    text: label(600),
  })
  .strict();

/** Characters a person would count: the text itself, without JSON quotes or escapes. */
function textLength(value: unknown): number {
  if (typeof value === 'string') return value.length;
  if (!value || typeof value !== 'object') return 0;
  return Object.values(value).reduce<number>((total, part) => total + textLength(part), 0);
}

// Shown to people in Studio and to agents, so it names no tool.
const WHOLE_FILE = 'Split it, or upload a finished EPUB instead.';
export const BookSchema = z
  .object({
    title: label(160),
    subtitle: text(240).optional(),
    creator: text(160).optional(),
    language: label(35)
      .default('en')
      .refine((s) => {
        try {
          return Intl.getCanonicalLocales(s).length === 1;
        } catch {
          return false;
        }
      }, 'Use a BCP 47 language tag'),
    description: text(1200).optional(),
    edition: text(80).optional(),
    sourceRevision: text(160).optional(),
    plain: z
      .boolean()
      .optional()
      .describe('A plain book: a white cover with only its lettering, and no chapter drawings.'),
    drawing: z
      .number()
      .int()
      .min(0)
      .max(99)
      .optional()
      .describe('Another cover drawing for the same title. Ignored for a plain book.'),
    chapters: z
      .array(
        z
          .object({
            title: label(160),
            markdown: label(
              50_000,
              'A chapter holds up to 50,000 characters. Split it in two.',
            ).describe(
              'The chapter in Markdown, without its title. Cite a source as [@id], a note as [^id], and place a figure alone on a line as ![description](figure:id).',
            ),
            footnotes: z
              .array(chapterFootnote)
              .max(24)
              .refine(
                (notes) => new Set(notes.map(({ id }) => id)).size === notes.length,
                'Footnote IDs must be unique within a chapter',
              )
              .optional(),
          })
          .strict(),
      )
      .min(1)
      .max(24, `A book holds up to 24 chapters. ${WHOLE_FILE}`),
    figures: z
      .array(FigureSchema)
      .max(12, `A book holds up to 12 figures. ${WHOLE_FILE}`)
      .default([]),
    sources: z.array(source).max(80).default([]),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (textLength([v.chapters, v.figures, v.sources]) > LIMITS.manuscript)
      ctx.addIssue({
        code: 'custom',
        message: `A book holds up to 240,000 characters. ${WHOLE_FILE}`,
      });
    if (new Set(v.figures.map((f) => f.id)).size !== v.figures.length)
      ctx.addIssue({ code: 'custom', message: 'Figure IDs must be unique.' });
    const named = v.sources.flatMap(({ id }) => id ?? []);
    if (new Set(named).size !== named.length)
      ctx.addIssue({ code: 'custom', message: 'Source IDs must be unique.' });
  });
export type Book = z.infer<typeof BookSchema>;
export type Figure = z.infer<typeof FigureSchema>;
export const SendSchema = z
  .object({
    artifactId: z.uuid(),
    resendOf: z.uuid().optional(),
    destinationId: z.uuid().optional(),
  })
  .strict();
export const UploadLinkSchema = z
  .object({
    filename: z
      .string()
      .min(1)
      .max(200)
      .refine((s) => s.isWellFormed(), 'Use a valid filename')
      .describe('The file’s name, such as notes.epub. Readers see it on their Kindle.'),
    kind: z
      .enum(['document', 'image'])
      .default('document')
      .describe('document for an EPUB or PDF; image for a PNG or JPEG book figure.'),
  })
  .strict();
export const ReceiptSchema = z.object({ deliveryId: z.uuid() }).strict();
export const DestinationSchema = z
  .object({
    email: z
      .email()
      .max(180)
      .transform((s) => s.trim().toLowerCase())
      .refine(
        (s) => /^[a-z0-9._+-]+@(?:kindle\.com|free\.kindle\.com)$/.test(s),
        'Use your Amazon @kindle.com document address',
      ),
  })
  .strict();
