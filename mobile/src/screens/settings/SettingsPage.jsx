// Settings of this phone and of the shop.
import { useState } from '@lynx-js/react';
import { errorText } from 'core/texts/errors.js';
import { number, phoneText } from 'core/texts/format.js';
import { LANGUAGES } from 'core/texts/translate.js';
import { shareFile } from '../../platform/links.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, MoneyField, TextField, Toggle } from '../../ui/fields.jsx';
import { MenuRow } from '../../ui/rows.jsx';
import { NoticeSettings } from './NoticeSettings.jsx';
import { ShopData } from './ShopData.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** Saves settings on the server and tells the result. */
function useSaveSettings() {
  const { app, t, show } = useShop();
  return async (fields) => {
    try {
      await app.api.patch('/settings', fields);
      await app.syncNow();
      show(t('Saqlandi'));
    } catch (error) {
      if (!error.code) throw error;
      show(errorText(error, t));
    }
  };
}

/** Language, colours and size of the letters. They belong to this phone only. */
function PhoneSettings() {
  const { app, t, nav, state, user, isOwner } = useShop();
  const { look, language } = state;
  const { name } = LANGUAGES.find(({ code }) => code === language);
  return (
    <view className="set">
      <text className="h2">{t('Men va shu telefon')}</text>
      <view className="box2 mt">
        <MenuRow title={user.name} text={phoneText(user.phone)} end={isOwner ? t('Tahrirlash') : ''}
          onClick={() => isOwner && nav.open('profileForm')} />
        <MenuRow title={t('PIN kodni almashtirish')} onClick={() => nav.open('pinForm')} />
        <MenuRow title={t('Til')} text={name} onClick={() => nav.open('language')} />
        <MenuRow title={t('Chiqish')} text={t("Bu telefondan chiqish yoki boshqa odam bo'lib kirish")}
          onClick={() => nav.open('confirm', { question: t('Bu telefondan chiqasizmi?'),
            note: state.queue.length > 0 ? t("{count} ta yozuv hali yuborilmagan. Ular saqlanadi va siz qayta kirganda yuboriladi.", { count: state.queue.length }) : '',
            work: () => app.session.logout() })} />
      </view>
      <Choice label={t("Ko'rinish")} value={look.theme} onChange={(theme) => app.choose('look', { ...look, theme })}
        options={[{ value: 'auto', label: t('Telefondagidek') }, { value: 'light', label: t("Yorug'") },
          { value: 'dark', label: t("Qorong'i") }]} />
      <Toggle label={t('Katta harflar')} value={look.isBig} onChange={(isBig) => app.choose('look', { ...look, isBig })} />
      <NoticeSettings />
    </view>
  );
}

/** Credit rules, reminders and rights of sellers. */
function RuleSettings() {
  const { t, settings } = useShop();
  const save = useSaveSettings();
  const [template, setTemplate] = useState(settings.sms_template);
  return (
    <view className="set">
      <text className="h2">{t('Qarz va eslatmalar')}</text>
      <Choice label={t('Qarz chegarasidan oshganda')} value={settings.limit_blocks}
        onChange={(value) => save({ limit_blocks: value })}
        options={[{ value: false, label: t('Ogohlantirsin') }, { value: true, label: t("To'xtatsin") }]} />
      <Choice label={t('Muddatsiz qarzni necha kundan keyin eslatsin')} value={settings.reminder_days}
        onChange={(value) => save({ reminder_days: value })}
        options={[7, 14, 30].map((days) => ({ value: days, label: `${days} ${t('kun')}` }))} />
      <Toggle label={t("Sotuvchi savdoni o'zgartira oladi")} value={settings.sellers_can_edit_sales}
        onChange={(value) => save({ sellers_can_edit_sales: value })} />
      <Toggle label={t('Ilova ochilganda PIN so\'ralsin')} value={settings.pin_lock}
        onChange={(value) => save({ pin_lock: value })} />
      <TextField label={t("Eslatma matni (bo'sh bo'lsa, tayyor matn)")} value={template} onChange={setTemplate}
        maxLength={300} placeholder={t("Masalan: Hurmatli {ism}, {dokon} do'konidan {summa} qarzingiz bor.")} />
      {template !== settings.sms_template && (
        <Tap className="btn sm mt" onTap={() => save({ sms_template: template })}><text>{t('Saqlash')}</text></Tap>
      )}
    </view>
  );
}

/** Dollar rate and tax for the Excel report. */
function MoneySettings() {
  const { t, settings } = useShop();
  const save = useSaveSettings();
  const [rate, setRate] = useState(settings.usd_rate || '');
  return (
    <view className="set">
      <text className="h2">{t('Dollar va soliq')}</text>
      <MoneyField label={t("1 dollar necha so'm (ishlatmasangiz, bo'sh qoldiring)")} value={rate} onChange={setRate} />
      {(rate || 0) !== settings.usd_rate && (
        <Tap className="btn sm mt" onTap={() => save({ usd_rate: rate || 0 })}><text>{t('Saqlash')}</text></Tap>
      )}
      <Toggle label={t("Excel hisobotda soliq ham bo'lsin")} value={settings.tax_enabled}
        onChange={(value) => save({ tax_enabled: value })} />
      {settings.tax_enabled && (
        <text className="p mut sm">
          {t('Soliq stavkasi')}: {number(settings.tax_percent)}%. {t('Stavkani buxgalter bilan tekshiring.')}
        </text>
      )}
    </view>
  );
}

/** The shop, its branches and people. */
function ShopSettings() {
  const { t, nav, state, branches, tables } = useShop();
  const people = [...tables.users.values()].filter((user) => !user.is_deleted && user.role === 'seller');
  return (
    <view className="set">
      <text className="h2">{t("Do'kon")}</text>
      <view className="box2 mt">
        <MenuRow title={state.session.account.name} text={t("Do'kon nomi")} end={t('Tahrirlash')}
          onClick={() => nav.open('shopForm')} />
        {branches.map((branch) => (
          <MenuRow key={branch.id} title={branch.name} text={t("Do'kon (filial)")} end={t('Tahrirlash')}
            onClick={() => nav.open('branchForm', { id: branch.id })} />
        ))}
        <MenuRow title={`+ ${t("Yana do'kon qo'shish")}`} onClick={() => nav.open('branchForm')} end="" />
        <MenuRow title={t('Mijoz guruhlari')} text={t("Masalan: ustalar, qo'shnilar")} onClick={() => nav.open('groups')} />
      </view>
      <text className="h2">{t('Sotuvchilar')}</text>
      <view className="box2 mt">
        {people.map((person) => (
          <MenuRow key={person.id} title={person.name} end={t('Tahrirlash')}
            text={[phoneText(person.phone), !person.is_active && t('bloklangan'),
              person.can_see_cost && t("olish narxini ko'radi")].filter(Boolean).join(' · ')}
            onClick={() => nav.open('staffForm', { id: person.id })} />
        ))}
        <MenuRow title={`+ ${t("Sotuvchi qo'shish")}`} onClick={() => nav.open('staffForm')} end="" />
      </view>
    </view>
  );
}

/** The whole notebook as a file. */
function CopyOfNotebook() {
  const { app, t, show, state } = useShop();
  const [isBusy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      const file = await app.api.request('GET', '/reports/notebook', { asFile: true, timeout: 60000 });
      await shareFile(file, 'dokonim-daftar.xlsx');
    } catch (error) {
      if (!error.code) throw error;
      show(errorText(error, t));
    }
    setBusy(false);
  };
  const backup = state.me?.account.last_backup_at;
  return (
    <view className="set">
      <text className="h2">{t('Zaxira nusxa')}</text>
      <text className="p mut sm">
        {backup ? `${t('Serverdagi oxirgi nusxa')}: ${backup.slice(0, 10).split('-').reverse().join('.')}`
          : t("Yozuvlar serverda saqlanadi: telefon yo'qolsa ham daftar qoladi.")}
      </text>
      <Tap className="btn ghost" isOff={isBusy} onTap={save}>
        <text>{isBusy ? t('Tayyorlanmoqda…') : t('Butun daftarni faylga olish (Telegramga yuborish)')}</text>
      </Tap>
    </view>
  );
}

/** The page. A seller sees only the part about their own phone. */
export function SettingsPage() {
  const { t, isOwner } = useShop();
  return (
    <>
      <text className="h1">{t('Sozlamalar')}</text>
      <view className="mt" />
      <PhoneSettings />
      {isOwner && <><ShopSettings /><RuleSettings /><MoneySettings /><CopyOfNotebook /><ShopData /></>}
    </>
  );
}
