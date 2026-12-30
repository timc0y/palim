// Maths as a chat writes it, turned into characters a book can print. No page access.

const SYMBOLS = {
  alpha: 'α',
  beta: 'β',
  gamma: 'γ',
  delta: 'δ',
  epsilon: 'ε',
  varepsilon: 'ε',
  zeta: 'ζ',
  eta: 'η',
  theta: 'θ',
  kappa: 'κ',
  lambda: 'λ',
  mu: 'μ',
  nu: 'ν',
  xi: 'ξ',
  pi: 'π',
  rho: 'ρ',
  sigma: 'σ',
  tau: 'τ',
  phi: 'φ',
  varphi: 'φ',
  chi: 'χ',
  psi: 'ψ',
  omega: 'ω',
  Gamma: 'Γ',
  Delta: 'Δ',
  Theta: 'Θ',
  Lambda: 'Λ',
  Pi: 'Π',
  Sigma: 'Σ',
  Phi: 'Φ',
  Psi: 'Ψ',
  Omega: 'Ω',
  times: '×',
  cdot: '·',
  div: '÷',
  pm: '±',
  mp: '∓',
  leq: '≤',
  le: '≤',
  geq: '≥',
  ge: '≥',
  neq: '≠',
  ne: '≠',
  approx: '≈',
  sim: '~',
  equiv: '≡',
  propto: '∝',
  infty: '∞',
  partial: '∂',
  nabla: '∇',
  sum: '∑',
  prod: '∏',
  int: '∫',
  in: '∈',
  notin: '∉',
  subset: '⊂',
  cup: '∪',
  cap: '∩',
  forall: '∀',
  exists: '∃',
  to: '→',
  rightarrow: '→',
  leftarrow: '←',
  Rightarrow: '⇒',
  implies: '⇒',
  iff: '⇔',
  ldots: '…',
  dots: '…',
  cdots: '…',
  degree: '°',
  circ: '°',
  angle: '∠',
  prime: '′',
  sin: 'sin',
  cos: 'cos',
  tan: 'tan',
  log: 'log',
  ln: 'ln',
  exp: 'exp',
  lim: 'lim',
  max: 'max',
  min: 'min',
  left: '',
  right: '',
  quad: ' ',
  qquad: ' ',
  displaystyle: '',
};
const RAISED = new Map(
  Array.from('0123456789+-=()ni°′', (c, i) => [c, Array.from('⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ⁿⁱ°′')[i]]),
);
const LOWERED = new Map(
  Array.from('0123456789+-=()aeiojnrtuvx', (c, i) => [
    c,
    Array.from('₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑᵢₒⱼₙᵣₜᵤᵥₓ')[i],
  ]),
);

function shift(map, text) {
  const letters = Array.from(text.replace(/\s/g, ''));
  return letters.length && letters.every((c) => map.has(c))
    ? letters.map((c) => map.get(c)).join('')
    : null;
}
const group = (text) => (/^(?:[\d.]+|\p{L}+|[√]?\([^()]*\))$/u.test(text) ? text : `(${text})`);

// A power after a root or a fraction belongs to all of it.
const whole = (text, power) => (power ? `(${text})` : text);

/** One formula in plain characters, or null when they can’t carry it faithfully. */
export function plainMaths(source) {
  let text = source.trim().replace(/\\(?:text|mathrm|mathbf|operatorname)\{([^{}\\]*)\}/g, '$1');
  text = text.replace(/\\[,;:! ]/g, ' ').replace(/\\([%$#&_])/g, (_, c) => (c === '_' ? '\\_' : c));
  text = text.replace(/\\([A-Za-z]+)/g, (command, name) =>
    Object.hasOwn(SYMBOLS, name) ? SYMBOLS[name] : command,
  );
  // Inside out, so a fraction can hold a root and a root a power.
  for (let before; before !== text; ) {
    before = text;
    text = text
      .replace(
        /([\^_])(?:\{([^{}\\^_]*)\}|([^\s{}\\^_]))/g,
        (mark, kind, inner, one) => shift(kind === '^' ? RAISED : LOWERED, inner ?? one) ?? mark,
      )
      .replace(/\\sqrt\{([^{}\\^_]*)\}(?=\s*([\^²³¹⁰⁴-⁹⁺⁻⁽ⁿⁱ])?)/g, (_, inner, power) =>
        whole('√' + group(inner), power),
      )
      .replace(
        /\\[dt]?frac\{([^{}\\^_]*)\}\{([^{}\\^_]*)\}(?=\s*([\^²³¹⁰⁴-⁹⁺⁻⁽ⁿⁱ])?)/g,
        (_, top, bottom, power) => whole(`${group(top)}/${group(bottom)}`, power),
      );
  }
  if (/[\\{}^_&]/.test(text)) return null;
  // Markdown would read a pair of these as emphasis.
  return text.replace(/\s+/g, ' ').replace(/\*/g, '\\*').trim();
}

const plain = (whole, formula) => plainMaths(formula) ?? whole;
/** Print the formulas in some prose. One that needs real typesetting stays as it was written. */
export function printMaths(prose) {
  return (
    prose
      .replace(/\$\$([^$]{1,600}?)\$\$/g, plain)
      .replace(/\\\[([\s\S]{1,600}?)\\\]/g, plain)
      .replace(/\\\(([^\n]{1,300}?)\\\)/g, plain)
      // A price is not a formula: “$5 and $10” has a space before its second sign.
      .replace(
        /(^|[^\\$\w]|[A-Za-z)](?=\$[_^]))\$(?=[^\s$])([^$\n]{0,200}?[^\s$\\]|[^\s$\\])\$(?![\d$])/g,
        (whole, lead, formula) => {
          if (!/[\\^_=+<>/]|^[A-Za-z]$/.test(formula)) return whole;
          const printed = plainMaths(formula);
          return printed === null ? whole : lead + printed;
        },
      )
  );
}
