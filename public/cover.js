import { coverPicture } from './cover-picture.js';
import { triedCover, tryCover } from './cover-try.js';

const save = document.getElementById('save-cover');
const share = document.getElementById('share-cover');
const problem = document.getElementById('cover-problem');
const { cover, book, settle } = tryCover({
  carried: triedCover(),
  changed({ title }) {
    save.disabled = share.disabled = !title;
    problem.textContent = '';
  },
});
save.disabled = share.disabled = !book().title;

async function picture() {
  settle();
  const name = book()
    .title.toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-');
  return new File([await coverPicture(cover)], `${name.replace(/^-|-$/g, '') || 'cover'}.png`, {
    type: 'image/png',
  });
}

save.addEventListener('click', async () => {
  try {
    const file = await picture();
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  } catch {
    problem.textContent = 'The picture didn’t save. Try again.';
  }
});

// Offered only where the device can share a picture, which is mostly phones.
share.hidden = !navigator.canShare?.({
  files: [new File([''], 'cover.png', { type: 'image/png' })],
});
share.addEventListener('click', async () => {
  try {
    await navigator.share({
      files: [await picture()],
      text: new URL('/cover', location.href).href,
    });
  } catch (error) {
    // Closing the share sheet is a choice, not a problem.
    if (error.name !== 'AbortError')
      problem.textContent = 'Sharing didn’t open. Save the picture instead.';
  }
});
