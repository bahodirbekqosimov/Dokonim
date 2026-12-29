// The customers' notebook: everyone who took goods on credit.
import { useState } from '@lynx-js/react';
import { customerTotals, listCustomers } from 'core/data/customers.js';
import { activeRows } from 'core/data/tables.js';
import { useShop } from '../../ui/context.jsx';
import { Choice, SearchField } from '../../ui/fields.jsx';
import { LongList } from '../../ui/LongList.jsx';
import { CustomerRow, Empty, Kpi, PageHead, money } from '../../ui/rows.jsx';
import { Tap } from '../../ui/Tap.jsx';

/** A titled part of the list. Nothing is shown when it is empty. */
function Part({ title, rows }) {
  if (rows.length === 0) return null;
  return (
    <>
      {title && <text className="p sub">{title}</text>}
      <LongList className="box2" rows={rows} draw={(row) => <CustomerRow key={row.customer.id} row={row} />} />
    </>
  );
}

/** Search, sorting and the list itself. */
export function CustomersPage() {
  const { t, nav, tables, debts, branch, branches, settings, day } = useShop();
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('debt');
  const [scope, setScope] = useState('all');
  const [groupId, setGroupId] = useState(null);
  const [isArchiveOpen, setArchiveOpen] = useState(false);

  const branchId = scope === 'branch' ? branch?.id : null;
  const totals = customerTotals(tables, debts, branchId);
  const groups = activeRows(tables, 'customer_groups');
  const rows = listCustomers(tables, debts,
    { search, sort, groupId, branchId, day, reminderDays: settings.reminder_days });
  const current = rows.filter((row) => search || !row.customer.is_archived);
  const archived = search ? [] : rows.filter((row) => row.customer.is_archived);
  const debtors = current.filter((row) => row.debt > 0);
  const others = current.filter((row) => row.debt === 0);

  return (
    <>
      <PageHead title={t('Mijozlar daftari')}>
        <Tap className="btn sm ghost" onTap={() => nav.open('reminders')}><text>{t('Kalendar')}</text></Tap>
        <Tap className="btn sm ghost" onTap={() => nav.open('customerForm')}><text>+ {t('Mijoz')}</text></Tap>
        <Tap className="btn sm nasiya" onTap={() => nav.open('credit')}><text>+ {t('Qarz')}</text></Tap>
      </PageHead>
      <view className="kpis">
        <Kpi tone={totals.debt > 0 ? 'hl' : 'gr'} label={t('Mijozlarda yotgan pul')} value={money(totals.debt, t)} />
        <Kpi label={t('Qarzdorlar')} value={`${totals.debtors} ${t('kishi')}`} />
        <Kpi label={t('Hamma mijozlar')} value={`${totals.people} ${t('kishi')}`} />
      </view>
      <SearchField value={search} onChange={setSearch} label={t('Mijozni qidirish: ism yoki telefon')} />
      {branches.length > 1 && (
        <Choice value={scope} onChange={setScope}
          options={[{ value: 'all', label: t("Hamma do'konlar") }, { value: 'branch', label: branch.name }]} />
      )}
      {groups.length > 0 && (
        <Choice value={groupId} onChange={setGroupId}
          options={[{ value: null, label: t('Hamma guruhlar') },
            ...groups.map((group) => ({ value: group.id, label: group.name }))]} />
      )}
      <Choice value={sort} onChange={setSort}
        options={[{ value: 'debt', label: t('Qarzi katta') }, { value: 'oldest', label: t('Eng eski qarz') },
          { value: 'name', label: t('Alifbo') }]} />
      {current.length === 0 && (
        <Empty title={search ? t('Mijoz topilmadi') : t("Hali mijoz yo'q")}>
          {t("«+ Qarz» tugmasi bilan yozsangiz, mijoz shu yerga tushadi.")}
        </Empty>
      )}
      {sort === 'name' ? <Part rows={current} /> : (
        <>
          <Part rows={debtors} />
          <Part title={t("Qarzi yo'q mijozlar")} rows={others} />
        </>
      )}
      {archived.length > 0 && (
        <view className="archbar">
          <Tap className="btn sm ghost" onTap={() => setArchiveOpen(!isArchiveOpen)}>
            <text>{isArchiveOpen ? t('Arxivni yopish') : t('Arxiv')} ({archived.length})</text>
          </Tap>
        </view>
      )}
      {isArchiveOpen && <Part title={t('Arxivdagi mijozlar')} rows={archived} />}
    </>
  );
}
