# KAISER 2.2 · Telegram Mini App

## 2.1 dan yangilash

1. Amaldagi PostgreSQL bazasining zaxira nusxasini oling. Bot tokeni, sessiya siri va boshqa qiymatlar saqlangan muhit sozlamalarini saqlab qoling.
2. Node.js 22 yoki yangiroq versiyani tanlang. Loyiha papkasida `npm ci` buyrug‘ini bajaring.
3. Eski bot jarayonini to‘xtatib, yangi ilovani `npm start` bilan ishga tushiring. Bir token bilan faqat bitta bot yangilanishlarni qabul qilsin.
4. Server ishga tushganida `test_attempts` jadvaliga `draft_version` ustunini qo‘shadi. Eski testlar, urinishlar va coinlar o‘sha bazada qoladi. Baza foydalanuvchisiga jadval yaratish va o‘zgartirish huquqi kerak.
5. Botga `/start` yuboring, ilovani oching va sinov testini ishlang. Yangilashdan oldingi versiya serverga yubormagan javoblarni tiklab bo‘lmaydi.

## Birinchi marta o‘rnatish

Node.js 22+, PostgreSQL 14+ va Telegram boti kerak. Yangi bazada testlar bo‘lmaydi. Dastlab admin sifatida bitta test yarating.

`.env.example` dan `.env` nusxasini oling. Hostingda qiymatlarni to‘g‘ridan to‘g‘ri muhit o‘zgaruvchilariga ham yozish mumkin.

| Sozlama | Qiymat |
| --- | --- |
| BOT_TOKEN | BotFather bergan token |
| BOT_USERNAME | KAISER uchun `kaiserr_app` (@ belgisiz). Boshqa bot ishlatilsa, uning username qiymatini kiriting. |
| ADMIN_ID | Adminning Telegram raqamli ID si |
| WEBAPP_URL | Ilovaning HTTPS manzili |
| DATABASE_URL | PostgreSQL ulanish manzili |
| DATABASE_SSL | Mahalliy SSL ishlatmaydigan bazada false, SSL kerak bo‘lsa true |
| SESSION_SECRET | Har bir muhit uchun alohida, kamida 32 belgili tasodifiy qiymat |
| PORT | Mahalliy standart port 3000 |
| BOT_POLLING | Odatda true. Bot yangilanishlarini qabul qilmaydigan sinov nusxasida false |

Sessiya siri uchun terminalda quyidagi buyruqdan foydalanish mumkin.

```bash
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Token, baza paroli, sessiya siri va `.env` faylini boshqalarga yubormang. Ularni Git omboriga qo‘shmang.

```bash
npm ci
npm start
```

`http://localhost:3000/api/health` orqali bazaga ulanishni tekshiring. Mini App uchun serverni HTTPS orqali ishga tushiring. Brauzerdan Telegram orqali kirish uchun BotFather’da `/setdomain` orqali domenni ulang. Hostingda build buyrug‘i `npm ci`, start buyrug‘i `npm start`. Server HTTPS manzilini WEBAPP_URL ga kiriting. Botga `/start` yozib, ochish tugmasini bosing.

## Test yaratish

Profil → Admin panel → Test yuklash bo‘limida test nomi, fan, daqiqa, coin narxi, kalit va PDF kiriting. PDF hajmi 15 MB gacha. Savollar boshqa manbadan berilsa PDF maydonini bo‘sh qoldirish mumkin.

Bot orqali yuklash uchun admin PDF yuboradi. Fayl izohiga `Algebra 01 | Matematika` yozing. Bot so‘raganida quyidagi kabi kalitni bitta matnli xabarda yuboring. Kalitni yubormaguncha boshqa PDF yuklamang yoki serverni qayta ishga tushirmang.

```text
1-3. ABC
4. D
33. AC
36. 2√3 | -π/12
37. 1/2
```

- 1–32 oralig‘ida bitta A–D javobini kiriting. Oraliq yozuvida har bir savolga bittadan harf mos keladi.
- 33–35 oralig‘ida bir yoki bir nechta harf kiritiladi.
- 36–999 oralig‘ida bitta yoki ikkita yozma javob kiritiladi. Ikki qismni `|` bilan ajrating. Har bir qism 128 belgigacha bo‘lishi mumkin.
- Varaqada faqat kalitdagi raqamlar chiqadi. Ikki qismli yozma savol uchun ikkala javob ham to‘g‘ri bo‘lsa bir ball beriladi. Oddiy arifmetika, daraja, ildiz va π bilan berilgan sonlar taqqoslanadi.
- Saqlashdan oldin PDF raqamlari va kalitni solishtiring. Noto‘g‘ri format yoki takrorlangan raqam bo‘lsa, butun kalit rad etiladi.

## Davom ettirish

Javob o‘zgargach, u avval qurilma xotirasiga, keyin serverga saqlanadi. “✓ Saqlandi” yozuvi server tasdig‘ini bildiradi. Internet uzilsa, oxirgi o‘zgarishlar boshqa qurilmada darhol ko‘rinmasligi mumkin. Ilovani yopishdan oldin saqlanganini tekshiring.

Vaqt serverda birinchi boshlashdan hisoblanadi va chiqishda to‘xtamaydi. Testni qayta ochish uchun bosh sahifada “Davom ettirish” tugmasini bosing. Ilova ochiq va tarmoq ishlayotgan bo‘lsa, vaqt tugaganda javoblar avtomatik yuboriladi. Ilova yopiq qolib vaqt tugasa, eski urinish tarixda “Vaqt tugagan” deb ko‘rinadi va yangi urinishni boshlash mumkin. Bir vaqtda ikki qurilmada bir urinishni tahrirlamang. Versiyalar farq qilsa testni qayta oching.

## Boshqaruv paneli

Botga shaxsiy chatda `/admin` yuboring. Kompyuterda `/admin/` sahifasini ochib, botdan `/code` bilan olingan bir martalik kodni kiriting. Kod 5 daqiqa, shu usulda ochilgan sessiya 1 soat amal qiladi. Uni hech kimga bermang. Profilga kiritilgan ism faqat KAISER ichida ishlatiladi. Bloklangan hisob ilovadan foydalana olmaydi. Bloklashdan oldingi natijalar saqlanadi.

Test narxi, davomiyligi va nomini o‘zgartirish mumkin. Arxivlash uchun “Testni tahrirlash” oynasida “Testni ilovada ko‘rsatish” belgisini olib tashlang. Eski natijalarni saqlash uchun boshqa kalit yoki PDF bilan yangi test yarating.

## Coin va mukofotlar

Har bir testdagi birinchi yakunlangan, kamida bitta javob yozilgan urinishga 5–120 coin beriladi. Butun foizga 50% dan boshlab 5, 75% dan 10, 90% dan 20 bonus qo‘shiladi. Qayta urinish reyting va yutuqlarga hisoblanadi. “Sovrinlar” bo‘limida oltita bir martalik bonus va so‘nggi 100 ta balans o‘zgarishi bor.

## Telegram Stars

Yangi bazada xaridlar o‘chiq. `ENABLE_STARS_PAYMENTS` o‘rniga paneldagi “Stars” sozlamasi bazada saqlanadi. Pul ishlatishdan oldin bazaning amal qilish muddati, muntazam zaxira nusxalari va qayta tiklashni tekshiring. 25, 100 va 200 Stars paketlari mos ravishda 100, 500 va 1 200 coin beradi. Botga `/terms` va `/paysupport` yuborish mumkin. Yangi xaridlar o‘chirilsa ham oldin tasdiqlangan to‘lov haqidagi xabar qayta ishlanadi.

Admin paneldagi “Qaytarish” haqiqiy Stars to‘lovini qaytaradi. Xarid ID sini kiritib tasdiqlang. Foydalanuvchining balansi paket miqdoridan kam bo‘lsa, masalani avval foydalanuvchi bilan hal qiling. Botdan kelgan qaytarish tasdig‘i takrorlansa, balans yana kamaymaydi.

## Sinovlar

`npm test` kalit formati va baholashni tekshiradi. PostgreSQL bilan sinovlar uchun faqat alohida mahalliy sinov bazasini tanlang. Buyruq vaqtinchalik sxema yaratadi, tekshiruvlardan so‘ng o‘sha sxemani o‘chiradi. Sinov botga ulanmaydi. PowerShell uchun misol quyida berilgan.

```powershell
$env:TEST_DATABASE_URL = 'postgresql://user:password@localhost:5432/kaiser_test'
npm test
```

Haqiqiy botda Telegram orqali kirish, PDF yuklash va vaqt tugashini kichik guruh bilan tekshiring. Stars to‘lovlari odatda o‘chiq. Haqiqiy xaridlarni yoqishdan oldin alohida sinov botida to‘lov va qaytarish tartibini tekshiring.

PDF.js va Manrope npm paketlaridan mahalliy server orqali beriladi. Telegram Mini App va brauzer login skriptlari Telegram serveridan yuklanadi.

## Render orqali ulash

`kaiser-2.2` tarmog‘idagi `render.yaml` veb-xizmat va yopiq PostgreSQL bazasi yaratadi. Render bepul bazasi 30 kun ishlaydi. Muhim ma’lumotlarni oldindan eksport qiling. Sessiya sirini Render yaratadi. Ilova `WEBAPP_URL` berilmasa, `RENDER_EXTERNAL_URL` manzilini ishlatadi.

1. Veb-xizmatning Environment sahifasida `BOT_TOKEN` qiymatini BotFather’dan olingan token bilan to‘ldiring. Tokenni GitHub’ga yozmang. Saqlab, qayta ishga tushiring.
2. `BOT_WEBHOOK=true` bo‘lsa, ilova bot nomini tekshiradi va Telegram xabarlarini HTTPS orqali qabul qiladi. Boshqa webhook topilsa uni almashtirmaydi. Xuddi shu tokenni boshqa bot jarayonida ishlatmang.
3. @kaiserr_app ga shaxsiy chatda `/start` yuboring. `/id` orqali raqamli ID ni olib, Render’da `ADMIN_ID` sifatida kiriting. Admin panel faqat shu Telegram hisobiga ochiladi.
4. BotFather’da Menu Button uchun veb-xizmatning to‘liq HTTPS manzilini belgilang. Brauzerdan kirish uchun /setdomain orqali domenni ham bog‘lang.
