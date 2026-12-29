const checked = document.getElementById('checked');
const verdict = document.getElementById('verdict');
const refresh = document.getElementById('refresh-status');
const capacity = document.getElementById('capacity');
const labels = {
  registration: ['New accounts', 'Open'],
  login: ['Sign-in codes', 'Available'],
  create: ['Book creation', 'Available'],
  upload: ['File uploads', 'Available'],
  delivery: ['Kindle email', 'Available'],
};
async function showCapacity() {
  refresh.disabled = true;
  refresh.setAttribute('aria-busy', 'true');
  checked.textContent = 'Checking shared limits…';
  try {
    const response = await fetch('/status.json', {
      signal: AbortSignal.timeout(8000),
      cache: 'no-store',
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    const time = new Date(data.checked);
    if (!Number.isFinite(time.valueOf())) throw new Error();
    const rows = document.createDocumentFragment();
    let limited = 0;
    for (const [key, [label, normal]] of Object.entries(labels)) {
      const state = data[key];
      if (![normal, 'Paused', 'At capacity'].includes(state)) throw new Error();
      const row = document.createElement('div'),
        term = document.createElement('dt'),
        value = document.createElement('dd');
      term.textContent = label;
      value.textContent = state;
      if (state !== normal) {
        row.dataset.limited = '';
        limited++;
      }
      row.append(term, value);
      rows.append(row);
    }
    capacity.replaceChildren(rows);
    verdict.textContent = limited ? 'Some limits apply' : 'Everything is open';
    checked.textContent =
      'Checked ' + time.toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) + '.';
  } catch {
    capacity.replaceChildren();
    verdict.textContent = 'Status unavailable';
    checked.textContent = 'We couldn’t check shared limits. Try again in a minute.';
  } finally {
    refresh.disabled = false;
    refresh.removeAttribute('aria-busy');
  }
}
refresh.hidden = false;
refresh.addEventListener('click', showCapacity);
showCapacity();
