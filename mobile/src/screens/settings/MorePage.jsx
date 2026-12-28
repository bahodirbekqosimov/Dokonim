// "Yana": everything that is not in the menu of a phone.
import { useShop } from '../../ui/context.jsx';
import { MenuRow } from '../../ui/rows.jsx';

/** The list. */
export function MorePage() {
  const { t, nav, isOwner, state } = useShop();
  return (
    <>
      <text className="h1">{t('Yana')}</text>
      <view className="box2 mt">
        <MenuRow icon="goods" title={t('Mollar')} text={t("Narxlar ro'yxati va qoldiq")} onClick={() => nav.open('goods')} />
        <MenuRow icon="cash" title={t('Kassa')} text={t("Xarajat va kirim: uy, do'kon, ishchilar uchun")}
          onClick={() => nav.open('cash')} />
        {isOwner && (
          <MenuRow icon="report" title={t('Hisobot')} text={t("Kassada qancha bo'lishi kerak, foyda, Excel")}
            onClick={() => nav.open('report')} />
        )}
        <MenuRow icon="place" title={t("Yig'ish ro'yxati")} text={t('Bugun kimlarga borib pul olish kerak')}
          onClick={() => nav.open('collect')} />
        {isOwner && (
          <MenuRow icon="book" title={t("Mijozlarni ko'chirish")} text={t('Exceldan yoki telefon kontaktlaridan')}
            onClick={() => nav.open('importPeople')} />
        )}
        <MenuRow icon="sync" title={t('Sinxronlash')} text={state.queue.length > 0
          ? t('{count} ta yozuv kutmoqda', { count: state.queue.length }) : t('Hammasi yuborilgan')}
          onClick={() => nav.open('sync')} />
        <MenuRow icon="settings" title={t('Sozlamalar')} text={t("Do'kon, sotuvchilar, til, ko'rinish")}
          onClick={() => nav.open('settings')} />
        <MenuRow icon="book" title={t("Qo'llanma")} text={t('Ilovadan qanday foydalaniladi')}
          onClick={() => nav.open('guide')} />
      </view>
    </>
  );
}
