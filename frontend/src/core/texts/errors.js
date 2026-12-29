// Texts for the short error codes of the server.
import { mark } from './translate.js';

const ERRORS = {
  offline: mark("Internet yo'q. Birozdan keyin qayta urining."),
  server: mark("Serverda xatolik. Birozdan keyin qayta urining."),
  try_later: mark("Serverda xatolik. Birozdan keyin qayta urining."),
  bad_input: mark("Yozilgan ma'lumotda xato bor. Tekshirib ko'ring."),
  login_again: mark('Qaytadan kiring.'),
  wrong_phone_or_pin: mark("Telefon raqami yoki PIN noto'g'ri."),
  wrong_login: mark("Login yoki parol noto'g'ri."),
  wrong_pin: mark("PIN noto'g'ri."),
  pin_needed: mark('PIN kodni yozing.'),
  bad_invite: mark("Taklif kodi noto'g'ri yoki ishlatilgan."),
  phone_taken: mark('Bu telefon raqami band.'),
  shop_disabled: mark("Bu do'kon to'xtatilgan."),
  subscription_ended: mark("Obuna tugagan: yangi yozuv qo'shib bo'lmaydi."),
  owner_only: mark("Buni faqat do'kon egasi qila oladi."),
  cost_hidden: mark("Buni faqat do'kon egasi qila oladi."),
  customer_has_debt: mark("Mijozda qarz bor, o'chirib bo'lmaydi."),
  customer_has_records: mark("Mijozning yozuvlari bor, o'chirib bo'lmaydi. Uni arxivga oling."),
  supplier_has_debt: mark("Ta'minotchi bilan hisob yopilmagan, o'chirib bo'lmaydi."),
  more_than_debt: mark("Summa qarzdan ko'p."),
  more_than_sold: mark("Sotilganidan ko'p qaytarib bo'lmaydi."),
  sale_has_returns: mark('Bu savdodan mol qaytarilgan. Avval qaytarishni bekor qiling.'),
  sale_has_plan: mark("Bu savdo bo'lib to'lashga berilgan, o'zgartirib bo'lmaydi."),
  plan_has_payments: mark("Bo'lib to'lash bo'yicha pul olingan, bekor qilib bo'lmaydi."),
  record_deleted: mark("Bu yozuv o'chirilgan."),
  newer_edit_exists: mark("Bu yozuv boshqa telefonda yangiroq o'zgartirilgan."),
  last_branch: mark("Oxirgi do'konni o'chirib bo'lmaydi."),
  too_many_staff: mark("Xodimlar soni chegaraga yetdi."),
  file_too_big: mark('Fayl juda katta.'),
  file_not_readable: mark("Faylni o'qib bo'lmadi. Excel yoki CSV fayl tanlang."),
  customer_not_found: mark('Mijoz topilmadi'),
  limit_blocked: mark("Nasiya chegarasidan oshib ketdi."),
  empty_sale: mark("Savatga mol qo'shing."),
  choose_size: mark("O'lchamini tanlang."),
};

/** Text of an error in the chosen language. */
export function errorText(error, t) {
  if (error?.code === 'locked') {
    return t("Juda ko'p xato urinish. {minutes} daqiqadan keyin qayta urining.",
      { minutes: error.details.wait_minutes });
  }
  return t(ERRORS[error?.code] ?? ERRORS.server);
}

/** Text of an error code, for example of a refused record. */
export function codeText(code, t) {
  return t(ERRORS[code] ?? ERRORS.bad_input);
}
