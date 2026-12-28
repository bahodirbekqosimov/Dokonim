// The camera, files, contacts, place and printers of the phone.
// The Kotlin part is in android/.../DeviceModule.kt and PrintModule.kt.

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

/** Bluetooth devices the phone knows: [{name, address}]. */
export const listPrinters = async () => JSON.parse((await ask('Printer', 'listPrinters'))[0]);

/** Prints plain Latin text on a Bluetooth printer. Returns false if it did not work. */
export const printTo = async (address, text) => (await ask('Printer', 'printTo', address, text))[0];

/** Opens the print window of the phone, where a text can be saved as a PDF too. */
export const printPage = (text, name) => NativeModules.Printer.printPage(text, name);
