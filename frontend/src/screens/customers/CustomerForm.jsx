// Adding and changing a customer.
import { activeRows } from '../../core/data/tables.js';
import { nowIso } from '../../core/dates.js';
import { phoneText, readPhone } from '../../core/texts/format.js';
import { useShop } from '../../ui/context.jsx';
import { Field, MoneyField, PhoneField, Select } from '../../ui/fields.jsx';
import { useForm } from '../../ui/form.js';
import { PlaceField, readPlace, placeText } from '../../ui/PlaceField.jsx';
import { ErrorText, Sheet } from '../../ui/Sheet.jsx';

/** Reads a phone field: an empty one is allowed, a wrong one is not. */
export function phoneProblem(text, t) {
  return text.trim() && !readPhone(text) ? t("Telefon raqami noto'g'ri.") : '';
}

/** The form. Without an id it creates a new customer and opens their page. */
export function CustomerForm({ id, name = '' }) {
  const { t, nav, tables, act, newId, show } = useShop();
  const old = tables.customers.get(id);
  const groups = activeRows(tables, 'customer_groups');
  const { values, set, error, isBusy, submit } = useForm({
    name: old?.name ?? name, phone: phoneText(old?.phone), note: old?.note ?? '',
    guarantorName: old?.guarantor_name ?? '', guarantorPhone: phoneText(old?.guarantor_phone),
    limit: old?.debt_limit || '', groupId: old?.group_id ?? '', place: placeText(old),
  });

  const check = () => {
    if (values.name.trim().length < 2) return t('Ismini yozing.');
    if (readPlace(values.place) === undefined) {
      return t("Manzilni tushunmadim: xarita havolasini yoki 40.38, 71.78 ko'rinishida yozing.");
    }
    return phoneProblem(values.phone, t) || phoneProblem(values.guarantorPhone, t);
  };

  const save = async () => {
    const place = readPlace(values.place);
    const customerId = id ?? newId();
    await act('customer.save', {
      id: customerId, happened_at: nowIso(), name: values.name.trim(), phone: readPhone(values.phone),
      note: values.note.trim(), guarantor_name: values.guarantorName.trim(),
      guarantor_phone: readPhone(values.guarantorPhone), debt_limit: values.limit || 0,
      group_id: values.groupId || null, latitude: place?.latitude ?? null,
      longitude: place?.longitude ?? null, is_archived: old?.is_archived ?? false,
    });
    show(t('Saqlandi'));
    if (id) nav.back();
    else nav.replace('customer', { id: customerId });
  };

  return (
    <Sheet title={id ? t('Mijozni tahrirlash') : t('Yangi mijoz')}>
      <Field label={t('Ismi')} value={values.name} onChange={set.name} maxLength={80} data-focus />
      <PhoneField label={t('Telefon')} value={values.phone} onChange={set.phone} />
      <Field label={t("Izoh (masalan: usta, qo'shni)")} value={values.note} onChange={set.note}
        maxLength={300} />
      <div className="g2">
        <Field label={t('Kafil ismi')} value={values.guarantorName} onChange={set.guarantorName}
          maxLength={80} />
        <PhoneField label={t('Kafil telefoni')} value={values.guarantorPhone}
          onChange={set.guarantorPhone} placeholder="" />
      </div>
      <div className="g2">
        <Select label={t('Guruh')} value={values.groupId} onChange={set.groupId}
          options={[{ value: '', label: '—' },
            ...groups.map((group) => ({ value: group.id, label: group.name }))]} />
        <MoneyField label={`${t('Qarz chegarasi')}, ${t("so'm")}`} value={values.limit}
          onChange={set.limit} placeholder={t('cheklanmagan')} />
      </div>
      <PlaceField value={values.place} onChange={set.place} />
      <ErrorText>{error}</ErrorText>
      <button className="btn" disabled={isBusy} onClick={() => submit(save, check)}>{t('Saqlash')}</button>
    </Sheet>
  );
}
