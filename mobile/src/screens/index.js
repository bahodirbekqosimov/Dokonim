// All screens by name. `isWindow` ones open over the page from the bottom of the screen.
import { Confirm } from './Confirm.jsx';
import { CollectPage } from './customers/CollectPage.jsx';
import { CreditForm } from './customers/CreditForm.jsx';
import { CustomerForm } from './customers/CustomerForm.jsx';
import { CustomerLink } from './customers/CustomerLink.jsx';
import { CustomerPage } from './customers/CustomerPage.jsx';
import { CustomersPage } from './customers/CustomersPage.jsx';
import { ImportPeople } from './customers/ImportPeople.jsx';
import { PaymentDone, PaymentForm, PaymentPicker } from './customers/PaymentForm.jsx';
import { PaymentView } from './customers/PaymentView.jsx';
import { PlanForm } from './customers/PlanForm.jsx';
import { RemindersPage } from './customers/RemindersPage.jsx';
import { RemindSheet } from './customers/RemindSheet.jsx';
import { StatementSheet } from './customers/StatementSheet.jsx';
import { GoodsPage } from './goods/GoodsPage.jsx';
import { ItemForm } from './goods/ItemForm.jsx';
import { LowGoodsSheet } from './goods/LowGoods.jsx';
import { StockInForm } from './goods/StockInForm.jsx';
import { PriceIdeas, StockInPrices } from './goods/StockInPrices.jsx';
import { Home } from './Home.jsx';
import { CashForm, CashPage } from './money/CashPage.jsx';
import { ReportPage } from './money/ReportPage.jsx';
import { SupplierForm, SupplierPage, SupplierPaymentForm, SuppliersPage } from './money/Suppliers.jsx';
import { Guide } from './other/Guide.jsx';
import { ChangeSheet, CreditCheckout, LossWarning, SplitCheckout } from './sales/Checkout.jsx';
import { PlanCheckout } from './sales/PlanCheckout.jsx';
import { QuantitySheet, SizesSheet } from './sales/QuantitySheet.jsx';
import { ReturnForm } from './sales/ReturnForm.jsx';
import { SaleEdit } from './sales/SaleEdit.jsx';
import { PayBar } from './sales/BasketPanel.jsx';
import { SalePage } from './sales/SalePage.jsx';
import { SalesPage } from './sales/SalesPage.jsx';
import { SaleView } from './sales/SaleView.jsx';
import { PrinterSheet } from './sales/PrinterSheet.jsx';
import { QuoteSheet, QuotesPage, SaveBasket, TilePicker } from './sales/SavedSheets.jsx';
import { MorePage } from './settings/MorePage.jsx';
import { BranchForm, GroupsSheet, LanguageSheet, PinForm, ProfileForm, ShopForm, StaffForm } from './settings/PeopleForms.jsx';
import { SettingsPage } from './settings/SettingsPage.jsx';
import { WipeSheet } from './settings/ShopData.jsx';
import { RejectsPage, SyncPage } from './settings/SyncPages.jsx';
import { SmsSheet } from './SmsSheet.jsx';

const PAGES = {
  home: Home, customers: CustomersPage, customer: CustomerPage, reminders: RemindersPage, collect: CollectPage,
  importPeople: ImportPeople, sale: SalePage, sales: SalesPage, quotes: QuotesPage, goods: GoodsPage,
  suppliers: SuppliersPage, supplier: SupplierPage, cash: CashPage, report: ReportPage, more: MorePage,
  settings: SettingsPage, sync: SyncPage, rejects: RejectsPage,
};

const WINDOWS = {
  confirm: Confirm, customerForm: CustomerForm, customerLink: CustomerLink, credit: CreditForm,
  paymentPicker: PaymentPicker, payment: PaymentForm, paymentDone: PaymentDone, paymentView: PaymentView,
  plan: PlanForm, remind: RemindSheet, statement: StatementSheet,
  quantity: QuantitySheet, sizes: SizesSheet, creditCheckout: CreditCheckout, splitCheckout: SplitCheckout,
  planCheckout: PlanCheckout, change: ChangeSheet, lossWarning: LossWarning, saveBasket: SaveBasket,
  quote: QuoteSheet, tilePicker: TilePicker, saleView: SaleView, saleEdit: SaleEdit, returnGoods: ReturnForm,
  itemForm: ItemForm, lowGoods: LowGoodsSheet, stockIn: StockInForm,
  stockInPrices: StockInPrices, priceIdeas: PriceIdeas, supplierForm: SupplierForm,
  supplierPayment: SupplierPaymentForm, cashForm: CashForm, staffForm: StaffForm, profileForm: ProfileForm,
  pinForm: PinForm, shopForm: ShopForm, branchForm: BranchForm, groups: GroupsSheet, language: LanguageSheet,
  printer: PrinterSheet, wipe: WipeSheet, guide: Guide, sms: SmsSheet,
};

/** What stays between a page and the menu when the page is scrolled. */
export const BARS = { sale: PayBar };

/** Adds the kind of a screen to every name. */
const withKind = (screens, isWindow) => Object.fromEntries(
  Object.entries(screens).map(([name, screen]) => [name, { screen, isWindow }]));

export const SCREENS = { ...withKind(PAGES, false), ...withKind(WINDOWS, true) };
