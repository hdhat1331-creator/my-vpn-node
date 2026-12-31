Channel Hub — راه‌اندازی

این پروژه یک نسخه اولیه از Channel Hub است. پست‌های قابل مشاهده در پیش‌نمایش عمومی تلگرام
(t.me/s/ChannelName) را هر ۵ دقیقه بررسی می‌کند و در D1 ذخیره می‌کند.

۱) در Cloudflare برو به Workers & Pages → D1 SQL Database و یک دیتابیس بساز:
   نام: channel-hub-db

۲) شناسه دیتابیس (Database ID) را کپی کن و در wrangler.jsonc به جای
   PASTE_YOUR_D1_DATABASE_ID_HERE قرار بده.

۳) در پوشه پروژه این دستور را اجرا کن تا جدول‌ها ساخته شوند:
   npx wrangler d1 execute channel-hub-db --remote --file=./schema.sql

۴) فایل‌ها را در GitHub جایگزین کن و مطمئن شو تنظیمات اتصال GitHub به Worker
   همین مخزن و شاخه main را Deploy می‌کند. اگر Build command لازم بود خالی بگذار
   و Deploy command را npx wrangler deploy قرار بده.

۵) بعد از Deploy آدرس Worker را باز کن. برای اولین دریافت، دکمه «بروزرسانی» را بزن.
   صفحه اصلی همان آدرس Worker است.

نکته‌ها:
- نام پنج کانال در src/index.js تنظیم شده است.
- زمان‌بندی دریافت خودکار هر ۵ دقیقه است.
- این روش از پیش‌نمایش عمومی تلگرام استفاده می‌کند؛ API رسمی و تضمین دریافت همه پست‌ها
  یا همه رسانه‌ها نیست. کانال خصوصی یا پستی که در preview نمایش داده نشود دریافت نمی‌شود.
- اگر خطای D1 دیدی، بررسی کن Database ID درست باشد و دستور schema.sql را اجرا کرده باشی.
- برای اجرای دستورها باید Node.js و Wrangler نصب و Cloudflare login شده باشد.
