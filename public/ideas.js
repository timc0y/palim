// Things to ask an agent for. The homepage, Settings and the agent's own menu all use this list.

/**
 * @typedef {object} Idea
 * @property {string} name The name an agent's menu gives it.
 * @property {string} label
 * @property {string} ask What to say. {} marks the part a person fills in.
 * @property {{ name: string, example: string, about: string }} [fill]
 * @property {string} [cover] A title for the book it could make.
 * @property {boolean} [plain]
 * @property {number} [drawing] Another drawing for the cover, so neighbours differ.
 */

/** @type {Idea[]} */
export const IDEAS = [
  {
    name: 'chat_to_book',
    label: 'Turn this chat into a book',
    ask: 'Turn this chat into a short illustrated book and send it to my Kindle.',
    cover: 'What we worked out',
  },
  {
    name: 'send_file',
    label: 'Send a PDF or EPUB',
    ask: 'Send this PDF to my Kindle.',
  },
  {
    name: 'trip_guide',
    label: 'Make a guide for a trip',
    ask: 'Make a pocket guide for my trip to {} and send it to my Kindle.',
    fill: { name: 'place', example: 'Lisbon', about: 'Where you’re going' },
    cover: 'Three days in Lisbon',
    drawing: 3,
  },
  {
    name: 'explain_paper',
    label: 'Explain a paper',
    ask: 'Explain this paper in plain English, as a book I can read tonight, and send it to my Kindle.',
    cover: 'The paper, explained',
    plain: true,
  },
  {
    name: 'morning_paper',
    label: 'Get a morning paper',
    ask: 'Every weekday at 7am, make me a short morning paper about {} and send it to my Kindle.',
    fill: { name: 'topics', example: 'science and design', about: 'What you want to read about' },
    cover: 'The morning paper',
    drawing: 5,
  },
  {
    name: 'field_guide',
    label: 'Learn something new',
    ask: 'Make me a short field guide to {}, with drawings, and send it to my Kindle.',
    fill: { name: 'subject', example: 'clouds', about: 'What you want to learn' },
    cover: 'Reading the clouds',
  },
  {
    name: 'saved_articles',
    label: 'Read saved articles',
    ask: 'Put the articles I saved this week into one book, in full, and send it to my Kindle.',
    cover: 'Saved for Sunday',
    drawing: 3,
  },
];

/** The words to say. @param {Idea} idea @param {string} [value] */
export const askFor = (idea, value = idea.fill?.example ?? '') =>
  idea.ask.replace('{}', () => value);
