// A page has one clipboard interaction. Its identity also invalidates late
// promise results after Escape, closing a token or copying something else.
let active;
const manual = 'Copy unavailable. Copy the selected text manually.';

// HTML indentation is not part of what someone reads or selects.
const plain = (text) => text.replace(/\s+/g, ' ').trim();

function stillSelected({ source, range }) {
  if (range) {
    const selection = getSelection();
    return (
      selection.rangeCount &&
      selection.getRangeAt(0) === range &&
      plain(selection.toString()) === plain(source.textContent)
    );
  }
  return (
    document.activeElement === source &&
    source.selectionStart === 0 &&
    source.selectionEnd === source.value.length
  );
}

export function resetCopy(button = active?.button) {
  if (!active || active.button !== button) return;
  const { notice, timer, range, label, message } = active;
  clearTimeout(timer);
  if (range && stillSelected(active)) getSelection().removeAllRanges();
  active = null;
  button.removeAttribute('aria-busy');
  button.textContent = 'Copy';
  delete button.dataset.result;
  if (label) button.setAttribute('aria-label', label);
  // The token status also carries creation and revocation errors.
  if (message && notice.textContent === message) {
    notice.textContent = '';
    if (!label) notice.classList.add('sr-only');
  }
}

document.addEventListener(
  'selectionchange',
  () => {
    if (
      active?.button.dataset.result === 'selected' &&
      (!stillSelected(active) || !active.button.getClientRects().length)
    )
      resetCopy();
  },
  true,
);

document.addEventListener('keydown', (event) => {
  if (
    event.key === 'Escape' &&
    !event.repeat &&
    active &&
    (event.target === active.button ||
      event.target === active.source ||
      event.target.closest('#mcp-dock'))
  )
    resetCopy();
});

export function enableCopy(button, source, notice) {
  const label = button.getAttribute('aria-label');
  if (label) button.dataset.copyLabel = label.replace(/^Copy /, '');
  const item = button.dataset.copyLabel;
  const input = source instanceof HTMLInputElement;
  const read = () => (input ? source.value : label ? source.textContent : source.innerText.trim());
  if (input)
    source.addEventListener('blur', () => {
      if (button.dataset.result === 'selected') resetCopy(button);
    });
  button.addEventListener('click', async () => {
    if (button.getAttribute('aria-busy') === 'true') return;
    resetCopy();
    const attempt = { button, source, notice, label };
    active = attempt;
    const focus = document.activeElement;
    const text = read();
    const report = (message, visible = true) => {
      attempt.message = message;
      notice.textContent = message;
      if (!label) notice.classList.toggle('sr-only', !visible);
    };
    const state = (name) => {
      button.textContent = name === 'Copying' ? 'Copying…' : name;
      if (label) button.setAttribute('aria-label', name + ' ' + item);
    };
    notice.textContent = '';
    button.setAttribute('aria-busy', 'true');
    state('Copying');
    let copied = false;
    try {
      await navigator.clipboard.writeText(text);
      copied = true;
    } catch {
      // Keep the actual text available for manual copying below.
    }
    if (active !== attempt) return;
    button.removeAttribute('aria-busy');
    if (!button.getClientRects().length || text !== read()) return resetCopy();
    if (copied) {
      state('Copied');
      button.dataset.result = 'copied';
      if (!label) report(item + ' copied.', false);
      attempt.timer = setTimeout(() => resetCopy(button), 2400);
      return;
    }
    if (document.activeElement !== focus) {
      button.textContent = 'Copy';
      if (label) button.setAttribute('aria-label', label);
      report('Couldn’t copy. Try again.');
      return;
    }
    if (input) {
      source.focus();
      source.select();
    } else {
      const range = document.createRange();
      range.selectNodeContents(source);
      const selection = getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      attempt.range = range;
    }
    state('Selected');
    button.dataset.result = 'selected';
    report(manual);
  });
}
