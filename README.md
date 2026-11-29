# CEDT Internships

All internship openings from [cedtintern.cp.eng.chula.ac.th](https://cedtintern.cp.eng.chula.ac.th) on one page,
as cards you can search, filter and sort. No login needed to browse.

🔗 **https://interncedt-scraper.bosspee.com**

## Features

- **Opening cards** show the company, position and pay. Daily pay also shows a monthly estimate. Each card
  has the work type (Hybrid / On-Site / Work From Home), the location, the quota, how many students are
  interested and the internship dates.
- **Search and filter** by company, position, location, tag or work type, or show only paid positions.
- **Sort** by pay, distance, newest, interest, quota or company name.
- **"ใหม่" (new) badge** on openings that appeared in the last 3 days.
- **Updates every 6 hours.** If you keep the page open, new data appears on its own. You don't need to refresh.
- **Link to the original page.** "ดูรายละเอียด" opens the opening on the CEDT site, where you can apply.

## 📍 Internships near me

Click **"ใช้ตำแหน่งของฉัน"** and let your browser share your location. Cards are then sorted from nearest
to farthest, and you can limit them to within 5 / 10 / 20 / 50 km.

- Distances are **straight-line**, not travel distance.
- A `~` before a distance means that company's location is only known to the district, so it may be off.
- **🧭 นำทาง** opens Google Maps with public transit directions from where you are.
- If you'd rather not share your location, click **"เริ่มจากจุฬาฯ"** to measure from the Faculty of Engineering.

Your location is used only inside your browser. It is never sent to the server.

## 🖼️ Seeing company logos

Logos on the CEDT site are only visible when you're logged in, so cards show the company's initials by
default. To see the logos:

1. Log in to [cedtintern.cp.eng.chula.ac.th](https://cedtintern.cp.eng.chula.ac.th/opening).
2. Press F12 → **Application** tab → **Cookies** → copy the value of `athena_session`.
3. Paste it into the **"อยากเห็นโลโก้บริษัท?"** box on the site.

The cookie stays in your own browser and expires after 12 hours. The site uses it only to load logos and
never stores it on the server. You can click "ลบ cookie" any time to remove it.

## Good to know

- All data comes from the CEDT site. If anything differs, **the CEDT site is the source of truth**.
- A yellow bar at the top means the latest data fetch failed, so what you see may be out of date.
- Openings that are closed or have been taken down from the CEDT site are hidden. Untick
  **"เปิดรับสมัครอยู่"** to show them.

## How it works

Every 6 hours the system pulls openings from the CEDT site. It finds each company's coordinates from the
Google Maps link the company attached, or from the address via OpenStreetMap. Everything is stored in
Supabase, and the site is built with Next.js.

Found a problem or have an idea? Open an issue in this repo.
