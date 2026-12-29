// When the customer will pay: quick choices or a date.
import { addDays, addMonths, today } from 'core/dates.js';
import { dayName } from 'core/texts/format.js';
import { useShop } from './context.jsx';
import { DateField } from './fields.jsx';
import { Tap } from './Tap.jsx';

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
      <text className="p lbl">{t('Qaytarish sanasi')}{value && <text>: <text className="ink">{dayName(value, t)}</text></text>}</text>
      <view className="chips">
        {choices.map(({ label, due }) => (
          <Tap key={label} className="chip" onTap={() => choose(due)}
            isOn={!isDateOpen && value === due}><text>{label}</text></Tap>
        ))}
        <Tap className="chip" isOn={isDateOpen}
          onTap={() => onDateOpen(true)}><text>{t('Sana tanlash')}</text></Tap>
      </view>
      {isDateOpen && (
        <DateField value={value ?? ''} min={day} onChange={onChange} />
      )}
    </>
  );
}
