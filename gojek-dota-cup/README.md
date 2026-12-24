# Gojek Dota Cup - Mix Team Tournament Web App

Website turnamen Dota 2 Mix Team dengan Next.js, Tailwind CSS, dan Supabase (Auth, Database, Auto-MMR).

## Cara Deploy ke Vercel (5 Menit)
1. Ekstrak file ZIP ini.
2. Upload folder ke repository GitHub baru (atau langsung drag & drop di Vercel).
3. Di dashboard Vercel, klik **Import Project** -> pilih repo kamu.
4. Di bagian **Environment Variables**, masukkan:
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://zhahwminquhywhdbzopi.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = `sb_publishable_0kvwkE_6O5y7dWlQHu9SAQ_C4ICiQJw`
5. Klik **Deploy**!

## Cara Menjadi Admin
1. Daftar akun pertama kali di website kamu (`/login`).
2. Buka dashboard **Supabase -> Table Editor -> profiles**.
3. Ubah kolom `role` milikmu dari `player` menjadi `admin`.
4. Refresh website, menu **Admin Panel** akan otomatis muncul.
