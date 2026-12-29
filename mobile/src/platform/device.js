// The camera, files, contacts, place, printers, SMS and notifications of the phone.
// The Kotlin part is in android/.../DeviceModule.kt, PrintModule.kt, SmsModule.kt and NoticeModule.kt.

/** Calls a function of the phone and waits for its answer. */
const ask = (module, name, ...values) =>
  new Promise((resolve) => { NativeModules[module][name](...values, (...answers) => resolve(answers)); });

/** Reads a barcode with the camera. Returns '' if the person went back. */
export const scanCode = async (title) => (await ask('Device', 'scanCode', title))[0];

/** An Excel or CSV file chosen by the person, ready for a request, or null. */
export async function pickTable() {
  const [isExcel, bytes] = await ask('Device', 'pickTable');
  return bytes ? { isFile: true, name: isExcel ? 'people.xlsx' : 'people.csv', bytes } : null;
}

/** People from the phone book: [{name, phone}]. Null if the person did not allow it. */
export async function readContacts() {
  const [text] = await ask('Device', 'readContacts');
  return text ? JSON.parse(text) : null;
}

/** Where the phone is now: "40.383100, 71.783200", or ''. */
export const findPlace = async () => (await ask('Device', 'findPlace'))[0];

/** How many SMS the operator counts for this text. */
export const countSms = (text) => NativeModules.Sms.countParts(text);

/** Sends an SMS from the SIM card of this phone. Returns 'sent' or a reason, see SmsModule.kt. */
export const sendSms = async (phone, text) => (await ask('Sms', 'send', `+${phone}`, text))[0];

/** Opens the page of this app in the phone's settings. */
export const openAppSettings = () => NativeModules.Sms.openSettings();

/** Gives the phone the notifications of the next days: [{at, kind, title, text}]. The old ones are forgotten. */
export const planNotices = (notices, names) =>
  NativeModules.Notices.plan(JSON.stringify(notices), JSON.stringify(names));

/** Shows a notification now. `kind` is 'debts' or 'goods'. */
export const showNotice = (kind, { title, text }) => NativeModules.Notices.show(kind, title, text);

/** True if the person lets this app show notifications. */
export const areNoticesAllowed = () => NativeModules.Notices.isAllowed();

/** Asks the person for it. Returns true if notifications are allowed. */
export const allowNotices = async () => (await ask('Notices', 'allow'))[0];

/** Bluetooth devices the phone knows: [{name, address}]. */
export const listPrinters = async () => JSON.parse((await ask('Printer', 'listPrinters'))[0]);

/** Prints plain Latin text on a Bluetooth printer. Returns false if it did not work. */
export const printTo = async (address, text) => (await ask('Printer', 'printTo', address, text))[0];

/** Opens the print window of the phone, where a text can be saved as a PDF too. */
export const printPage = (text, name) => NativeModules.Printer.printPage(text, name);
