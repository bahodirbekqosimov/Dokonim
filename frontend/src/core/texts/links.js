// Links that open another app of the phone. The website and the Android app use the same ones.

/** Link that opens the phone's calls. */
export const callLink = (phone) => `tel:+${phone}`;

/** Link that opens a ready SMS. Without a number the person chooses the receiver. */
export const smsLink = (phone, text = '') =>
  `sms:${phone ? `+${phone}` : ''}?body=${encodeURIComponent(text)}`;

/** Link that opens a chat with a phone number in Telegram. */
export const telegramChat = (phone) => `https://t.me/+${phone}`;

/** Link that sends a text to any chat in Telegram. */
export const telegramShare = (text) => `https://t.me/share/url?url=${encodeURIComponent(text)}`;
