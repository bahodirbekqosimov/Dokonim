// Which button of the menu is marked on every page. The website and the Android app have the same pages.

const SECTIONS = {
  customer: 'customers', reminders: 'customers', collect: 'customers', importPeople: 'customers',
  sales: 'sale', quotes: 'sale', supplier: 'suppliers', sync: 'settings', rejects: 'settings',
};

/** The menu page this page belongs to. It does not matter from where the page was opened. */
export const sectionOf = (page) => SECTIONS[page] ?? page;
