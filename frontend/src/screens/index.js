// All screens by name. `isWindow` ones open over the page from the bottom of the screen.
import { Confirm } from './Confirm.jsx';
import { CreditForm } from './customers/CreditForm.jsx';
import { CustomerForm } from './customers/CustomerForm.jsx';
import { CustomerPage } from './customers/CustomerPage.jsx';
import { CustomersPage } from './customers/CustomersPage.jsx';
import { PaymentDone, PaymentForm, PaymentPicker } from './customers/PaymentForm.jsx';
import { PaymentView } from './customers/PaymentView.jsx';
import { PlanForm } from './customers/PlanForm.jsx';
import { RemindersPage } from './customers/RemindersPage.jsx';
import { RemindSheet } from './customers/RemindSheet.jsx';
import { StatementSheet } from './customers/StatementSheet.jsx';
import { Home } from './Home.jsx';

const page = (screen) => ({ screen, isWindow: false });
const windowOf = (screen) => ({ screen, isWindow: true });

export const SCREENS = {
  home: page(Home),
  customers: page(CustomersPage),
  customer: page(CustomerPage),
  reminders: page(RemindersPage),
  customerForm: windowOf(CustomerForm),
  credit: windowOf(CreditForm),
  paymentPicker: windowOf(PaymentPicker),
  payment: windowOf(PaymentForm),
  paymentDone: windowOf(PaymentDone),
  paymentView: windowOf(PaymentView),
  plan: windowOf(PlanForm),
  remind: windowOf(RemindSheet),
  statement: windowOf(StatementSheet),
  confirm: windowOf(Confirm),
};
