// How simple waiting records look on the phone: customers, suppliers, cash records and so on.

/** Creates or changes a row with the sent fields. */
function save(name, defaults) {
  return (view, action) => {
    const { id, happened_at: _time, ...fields } = action.data;
    if (view.get(name, id)) view.change(name, id, { ...fields, changed_at: action.made_at });
    else view.add(name, action, { ...defaults, ...fields });
  };
}

/** Marks a row as deleted. */
function remove(name) {
  return (view, action) => view.remove(name, action.data.id, action);
}

/** Adds a record that is never edited, for example a payment. */
function add(name, defaults) {
  return (view, action) => {
    view.add(name, action, { happened_at: action.made_at, ...defaults, ...action.data });
  };
}

const CUSTOMER = {
  phone: '', note: '', group_id: null, debt_limit: 0, guarantor_name: '', guarantor_phone: '',
  latitude: null, longitude: null, share_code: null, is_archived: false, reminded_at: null,
};

/** A deleted group leaves its customers without a group. */
function removeGroup(view, action) {
  view.remove('customer_groups', action.data.id, action);
  for (const customer of view.active('customers')) {
    if (customer.group_id === action.data.id) view.change('customers', customer.id, { group_id: null });
  }
}

/** A payment brings an archived customer back to the list. */
function addPayment(view, action) {
  add('payments', { plan_id: null, method: 'cash', note: '', over_debt: false })(view, action);
  view.change('customers', action.data.customer_id, { is_archived: false });
}

/** The total of a basket is the sum of its lines. */
function saveBasket(view, action) {
  const total = action.data.lines.reduce((sum, line) => sum + Math.round(line.qty * line.price), 0);
  save('baskets', { customer_id: null, title: '', note: '' })(view, action);
  view.change('baskets', action.data.id, { total });
}

export const SAVE_ACTIONS = {
  'group.save': save('customer_groups', {}),
  'group.delete': removeGroup,
  'customer.save': save('customers', CUSTOMER),
  'customer.delete': remove('customers'),
  'customer.reminded': (view, action) =>
    view.change('customers', action.data.id, { reminded_at: action.data.happened_at }),
  'payment.add': addPayment,
  'payment.cancel': remove('payments'),
  'supplier.save': save('suppliers', { phone: '', note: '' }),
  'supplier.delete': remove('suppliers'),
  'supplier_payment.add': add('supplier_payments', { method: 'cash', note: '' }),
  'supplier_payment.cancel': remove('supplier_payments'),
  'cash_category.save': save('cash_categories', { kind: 'out', is_personal: false }),
  'cash_category.delete': remove('cash_categories'),
  'cash.add': add('cash_records', { category_id: null, method: 'cash', note: '' }),
  'cash.cancel': remove('cash_records'),
  'basket.save': saveBasket,
  'basket.delete': remove('baskets'),
};
