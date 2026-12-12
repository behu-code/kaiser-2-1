# KAISER 2.0 — ishga tushirish qo‘llanmasi

Ushbu loyiha avvalgi KAISER test platformangiz asosida yangilangan. Node.js 20.6+ va PostgreSQL talab qilinadi. Siz yuborgan ZIP ichida eski `data.json` va PDF testlar bo‘lmagani sababli eski testlar avtomatik ko‘chmaydi; deploydan keyin PDF va javob kalitlarini admin bot orqali qayta yuklang.

## Nimalar bor

- Telegram Mini App autentifikatsiyasi (Telegram `initData` serverda tekshiriladi).
- Oddiy brauzer uchun Telegram Login Widget (BotFather orqali domenni ulash kerak).
- PostgreSQL: foydalanuvchi, test, urinish, vaqt, natija, coin va xarid-unlock yozuvlari.
- Test boshlanish va tugash vaqti serverda qayd etiladi; natija serverda hisoblanadi.
- Foydalanuvchi profili, testlar tarixi, reyting jadvali va KAISER Shop.
- Coin mukofoti: foiz natijaga ko‘ra coin va bonus; coinlar tranzaksiya jurnalida qayd etiladi.
- Telegram Stars xaridi uchun server tomonda invoice, pre-checkout tekshiruvi, to‘lov tasdig‘i va idempotent coin berish oqimi qo‘shilgan. Xususiyat standart holatda o‘chiq.
- Admin panel: foydalanuvchilar, urinishlar, vaqtlar, natijalar va PDF + javob kaliti orqali test qo‘shish.
- PDF fayllar PostgreSQL BYTEA ichida saqlanadi; hostingdagi vaqtinchalik diskka bog‘liq emas.

## 1. PostgreSQL yaratish

Neon (https://neon.com) yoki boshqa PostgreSQL provayderida database yarating. Connection string nusxasini oling. Server birinchi ishga tushganda jadvallarni o‘zi yaratadi.

## 2. `.env` faylini yaratish

`.env.example` faylidan nusxa olib `.env` deb nomlang va qiymatlarni to‘ldiring:

- `BOT_TOKEN`: BotFather bergan token.
- `ADMIN_ID`: admin Telegram raqamli ID.
- `BOT_USERNAME`: bot username, @ belgisiz.
- `WEBAPP_URL`: keyin deploy qilingandan keyin beriladigan HTTPS URL.
- `DATABASE_URL`: PostgreSQL connection string.
- `SESSION_SECRET`: uzun tasodifiy maxfiy satr (kamida 32 belgi).
- `DATABASE_SSL=true`: Neon uchun odatda true.

`.env` faylini GitHub'ga yuklamang. Token, database paroli va session secretni hech kimga yubormang.

## 3. Kompyuterda ishga tushirish

Terminal / PowerShell'da loyiha papkasiga kiring:

```bash
npm install
npm start
```

Brauzerda `http://localhost:3000` ni oching. Telegram Login Widget lokal `localhost` domenida ishlashi uchun BotFather'da domen sozlash shartlari bajarilgan bo‘lishi kerak. Eng sodda sinov: botga `/start` yuborib, HTTPS deploy qilingandan keyin Open tugmasidan kirish.

## 4. BotFather va brauzer login

- BotFather'da `/setdomain` buyrug‘i bilan deploy qilingan domenni (https:// siz) botga bog‘lang.
- `BOT_USERNAME` ni bot username bilan to‘ldiring.
- Mini App uchun `WEBAPP_URL` ga deploy qilingan HTTPS manzilni yozing.
- Botga `/start` yuboring. Web App tugmasi URL to‘g‘ri bo‘lsa ko‘rinadi.

## 5. Admin test qo‘shish

Admin akkauntidan botga PDF yuboring. Caption misol:

`Algebra mock 01 | Matematika`

Keyin javoblar kalitini yuboring:

```text
1. A
2. C
3. B
...
36. 2√3 | -π/12
```

Yoki saytda Profil → Admin panel → Yangi test qo‘shish qismidan PDF va javoblar kalitini yuklang. Javoblar kaliti testning to‘g‘ri savol raqamlarini qamrashi kerak.

## 6. Telegram Stars sozlamasi

Stars xaridi kodda tayyor, ammo xavfsizlik uchun standart holatda o‘chiq. `ENABLE_STARS_PAYMENTS=false` holatini saqlang. Siz voyaga yetmagan bo‘lganingiz sababli pullik xarid funksiyasini faqat ota-ona/vasiy bilan kelishib, ularning roziligi va nazorati ostida yoqing. Stars paketlari `server.js` ichida qat'iy belgilangan; brauzer narx yoki coin miqdorini o‘zgartira olmaydi. Bot to‘lovni Telegram serveridan kelgan `successful_payment` xabari bilan tasdiqlamaguncha coin bermaydi.

Sinov uchun productiondan alohida bot va alohida test bazasidan foydalaning. To‘lovlar yoqilganda:
- `ENABLE_STARS_PAYMENTS=true` ni server environment'ida belgilang.
- Botning `/start` Mini App tugmasi orqali ochilgan ilovada Shop sahifasini tekshiring.
- Telegram Stars to‘lov oqimini faqat ruxsatli, nazoratli sinov bilan tekshiring.
- Productionga chiqishdan oldin PostgreSQL backup va to‘lovlar bo‘yicha support jarayonini sozlang.

## 7. Deploy (Render misoli)

- GitHub'ga loyiha fayllarini yuklang (`.env` ni yuklamang).
- Render → New → Web Service → GitHub repository.
- Build command: `npm install`
- Start command: `npm start`
- Environment Variables bo‘limida `.env` dagi qiymatlarni kiriting.
- `WEBAPP_URL` ga Render HTTPS URL'ni yozing.
- `BOT_USERNAME` va BotFather `/setdomain` sozlamasini tekshiring.

Muhim: Render'da bitta bot token bilan ikki nusxa (local va production) botni bir vaqtda ishlatmang. Telegram polling konflikti chiqishi mumkin. Production deploydan oldin lokal serverdagi botni to‘xtating.

## Muhim eslatmalar

- Telegram Stars integratsiyasi kodda mavjud, lekin `ENABLE_STARS_PAYMENTS=false` bo‘lsa UI xaridni ko‘rsatmaydi va server invoice yaratmaydi. Haqiqiy to‘lovni yoqishdan oldin ota-ona/vasiy roziligi, amaldagi Telegram qoidalari va production sinovlari shart.
- “O‘zgartirib bo‘lmaydigan” tarix uchun oddiy foydalanuvchi API'sida tahrirlash/o‘chirish yo‘q. Biroq server/database egasi texnik jihatdan bazani o‘zgartira oladi; muhim production tizimda backup va audit siyosati ham sozlanishi kerak.
- Hozirgi PDF answer key parser avvalgi formatni saqlaydi: 1–32 bitta javob, 33–35 ko‘p variant, 36+ yozma javoblar. Admin paneldagi kalitni shu formatda kiriting.
- Bu boshlang‘ich ishlab chiqilgan versiya. Ommaga ochishdan oldin haqiqiy PostgreSQL, Telegram bot, domen va bir nechta sinov akkauntida tekshiring.
