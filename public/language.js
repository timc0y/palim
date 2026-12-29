// Languages by name or code, for the book language field.

const names = new Intl.DisplayNames(['en-GB'], { type: 'language', fallback: 'none' });
const letters = 'abcdefghijklmnopqrstuvwxyz';

/** @param {string} code */
export function languageName(code) {
  try {
    return names.of(code);
  } catch {
    return undefined;
  }
}

/**
 * The code for what someone typed: "Dutch", "nl", "en_GB". Undefined when it is no language.
 * @param {string} entered
 * @param {{ name: string, code: string }[]} [suggestions]
 */
export function languageCode(entered, suggestions = []) {
  const text = entered.trim().toLowerCase();
  if (!text) return undefined;
  const suggested = suggestions.find(({ name }) => name.toLowerCase() === text);
  const code = suggested?.code ?? entered.trim().replaceAll('_', '-');
  // A long word such as "dutch" is also a well-formed tag, so ask whether it names a language.
  if (languageName(code)) return Intl.getCanonicalLocales(code)[0];
  for (const first of letters)
    for (const second of letters)
      if (languageName(first + second)?.toLowerCase() === text) return first + second;
  return undefined;
}
