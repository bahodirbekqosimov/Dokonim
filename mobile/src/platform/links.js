// Ways out of the app: call, SMS, Telegram, copying and giving a file to another app.
export { callLink, smsLink, telegramChat, telegramShare } from 'core/texts/links.js';

/** Opens a link in the app of the phone that knows it. Returns false if there is no such app. */
export const openLink = (link) => NativeModules.Phone.openLink(link);

/** Copies a text, so it can be pasted in another app. */
export async function copyText(text) {
  NativeModules.Phone.copyText(text);
  return true;
}

/** Gives a file to another app, for example Telegram. `bytes` is what the server sent. */
export async function shareFile(bytes, name) {
  NativeModules.Phone.shareFile(bytes, name);
}
