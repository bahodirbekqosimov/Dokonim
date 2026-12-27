// Ways out of the app: call, SMS, Telegram, copying, saving a file and printing.

export { callLink, smsLink, telegramChat, telegramShare } from '../core/texts/links.js';

/** Copies a text. Returns false if the browser does not allow it. */
export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/** Gives a file to another app (for example Telegram), or saves it if sharing is not possible. */
export async function shareFile(blob, name) {
  const file = new File([blob], name, { type: blob.type });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return;
    } catch (error) {
      if (error.name === 'AbortError') return; // the person closed the window
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
}

/** Prints only the open window. In the same dialog it can be saved as a PDF. */
export function printSheet() {
  document.body.classList.add('prt');
  window.addEventListener('afterprint', () => document.body.classList.remove('prt'), { once: true });
  window.print();
}
