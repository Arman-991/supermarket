# Suppermart Photo Replacement & Asset Audit Checklist

Every AI-generated, illustrated, or external stock image currently in the codebase is listed below so it can be replaced with real, watermark-free WebP/AVIF product and department photography shot in Erbil.

> **Target Spec for Replacement Photos**
> - Format: **WebP** (or **AVIF** with WebP fallback), quality `78–82`
> - Product cards: `600×600` (1:1) or `600×450` (4:3), **< 45 KB each**
> - Category thumbnails: `240×240`, **< 15 KB each**
> - Department hero banners: `1200×600`, **< 90 KB each**
> - Always reserve explicit `width`/`height` or `aspect-*` containers (zero CLS) and add natural Sorani/English `alt` text.

---

## 1. Priority 1 — AI-Named & Unused AI Studio Artifacts in `public/assets/aistudio/`
These files carry explicit AI generator filenames and should be removed or replaced with real Suppermart warehouse/produce photos:

- [ ] `public/assets/aistudio/Gemini_Generated_Image_s0hp1as0hp1as0hp_2fb7021f.jpeg`
- [ ] `public/assets/aistudio/Gemini_Generated_Image_v1uxcov1uxcov1ux_26c3933b.jpeg`
- [ ] `public/assets/aistudio/Gemini_Generated_Image_x3vs0qx3vs0qx3vs_126f9797.jpeg`
- [ ] `public/assets/aistudio/3_f2c0545a.webp` through `public/assets/aistudio/19_c116d5d9.webp` (17 generated images — audit which are still referenced and delete unreferenced files)

---

## 2. Priority 2 — External Stock URLs (`images.unsplash.com`)
External stock URLs hurt reliability on Erbil mobile data and look like generic stock photography. Replace with local WebP photos of real Erbil partner products:

- [ ] `src/data/foodAssets.ts` (6 Unsplash URLs — grilled kebab, burgers, pizza, shawarma, pastries)
- [ ] `src/data/homeAssets.ts` (6 Unsplash URLs — kitchenware, mugs, bedding, bath, decor, appliances)
- [ ] `src/data/departmentSeedAssets.ts` (9 Unsplash URLs — clothes, cosmetics, electronics)

---

## 3. Priority 3 — Illustrated / Placeholder Category & Banner PNGs in `public/`
- [ ] `public/banners/banner-deals.png` — replace with real Erbil fresh market produce photography (WebP)
- [ ] `public/banners/banner-delivery.png` — replace with real Suppermart basket & driver photo (WebP)
- [ ] `public/banners/banner-pantry.png` — replace with real pantry staples shelf photo (WebP)
- [ ] `public/categories/*.png` & `public/categories/*.jpg` (32 category tiles) — standardize to real local WebP photos (`240×240`)
- [ ] `public/backgrounds/bg-*.webp` (7 department backdrop images) — replace with real photography or clean solid `#FBF9F4` Warm Market Paper surfaces

---

## 4. Priority 4 — Generated Assets in `src/assets/images/` (42 JPG files, 400–914 KB each)
These local generated images currently work offline without broken links, but are large JPEGs (400–900 KB each). Replace progressively with real compressed WebP photos (< 45 KB each) to keep mobile 3G/4G total page transfer well under 1 MB:

- [ ] `src/assets/images/prod_*.jpg` (10 grocery product photos — tomatoes, cucumbers, pomegranates, yogurt, olive oil, flatbread, honey, tea, milk)
- [ ] `src/assets/images/dept_*.jpg` (12 department hub circle photos)
- [ ] `src/assets/images/cat_*.jpg` (14 grocery category photos)
- [ ] `src/assets/images/rest_*.jpg` (6 Erbil restaurant dish photos)
- [ ] `src/assets/images/clothes_*.jpg`, `cosmetics_*.jpg`, `electronics_*.jpg`, `hero_fresh_market_*.jpg` (7 department/hero photos)
- [ ] `src/assets/images/og_erbil_market_basket_*.jpg` — source basket photo used for `public/og-suppermart-erbil.webp` (replace with real photographed Suppermart basket when studio shoot is ready)

---

## 5. Already Completed in Part 1
- [x] Replaced raw desktop screenshot `/screenshot-desktop.png` in `og:image` / `twitter:image` with a designed, lightweight `1200×630` WhatsApp/OG share card (`public/og-suppermart-erbil.webp`, < 300 KB).
- [x] Purged UI emoji icons (`🛒`, `🏍`, `✓`) and created unified minimal inline SVG set (`src/components/icons/MarketIcons.tsx`).
- [x] Verified zero `Sparkles`, `Wand2`, `Bot`, `Brain`, `✨`, `🤖`, or `"AI powered"` copy anywhere in `src/` or `index.html`.
