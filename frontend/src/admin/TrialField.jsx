// Choice of the first subscription of a new shop: some free days, or free of charge for ever.
import { Choice } from '../ui/fields.jsx';
import { t } from './texts.js';

export const FIRST_TRIAL = 14;

/** The value is the number of days, or null for a shop without an end. */
export function TrialField({ value, onChange }) {
  const options = [7, 14, 30].map((days) => ({ value: days, label: t('{days} kun sinov', { days }) }));
  return (
    <>
      <Choice label={t('Obuna')} value={value} onChange={onChange}
        options={[...options, { value: null, label: t('Muddatsiz bepul') }]} />
      <p className="mut sm">
        {value ? t("{days} kundan keyin to'lov so'raladi. Yana 5 kun ishlaydi, keyin faqat o'qiydi. Hech narsa o'chmaydi.", { days: value })
          : t("Do'kon pul to'lamasdan cheklovsiz ishlaydi.")}
      </p>
    </>
  );
}
