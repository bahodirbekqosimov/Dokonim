// When the customer will pay: quick choices or a date.
import { addDays, addMonths, today } from '../core/dates.js';
import { dayName } from '../core/texts/format.js';
import { useShop } from './context.jsx';

/** Buttons "1 hafta", "1 oy" and a calendar, with the chosen day above them. The value is a day text or null. */
export function DueField({ value, onChange, isDateOpen, onDateOpen }) {
  const { t } = useShop();
  const day = today();
  const choices = [
    { label: t('Muddatsiz'), due: null }, { label: t('1 hafta'), due: addDays(day, 7) },
    { label: t('2 hafta'), due: addDays(day, 14) }, { label: t('1 oy'), due: addMonths(day, 1) },
  ];
  const choose = (due) => {
    onDateOpen(false);
    onChange(due);
  };
  return (
    <>
      <p className="lbl">{t('Qaytarish sanasi')}{value && <>: <b className="ink">{dayName(value, t)}</b></>}</p>
      <div className="chips">
        {choices.map(({ label, due }) => (
          <button key={label} type="button" className="chip" onClick={() => choose(due)}
            aria-pressed={!isDateOpen && value === due}>{label}</button>
        ))}
        <button type="button" className="chip" aria-pressed={isDateOpen}
          onClick={() => onDateOpen(true)}>{t('Sana tanlash')}</button>
      </div>
      {isDateOpen && (
        <input className="fld mt" type="date" min={day} value={value ?? ''}
          aria-label={t('Qaytarish sanasi')} onChange={(event) => onChange(event.target.value || null)} />
      )}
    </>
  );
}
