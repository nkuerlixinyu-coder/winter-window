# A Winter Window · 冬夜的窗

[简体中文](README.md) · **English**

A Christmas web page made of photos: a fogged-up window, constellations drawn from your photos, photos falling like snow, a tree hung with your days, a snow globe, sparklers, a letter by candlelight, and finally, a question.

- From the day it's given until Christmas, there's an **advent calendar** with one door a day (two of them are little games: cutting a paper snowflake and pulling a Christmas cracker).
- On **Christmas Day** it opens with a present: "us, this year", and at the end all the photos fall and grow into a Christmas tree.
- There isn't a single stock image: the glass, the night sky, the snow, the tree, the candlelight and the music box are all drawn and synthesized live in the browser.
- Plain HTML / CSS / JavaScript. No server, no network. Photos are processed on your own computer and never uploaded anywhere.
- It can also be packaged as a Windows program and an Android app.

The repository ships with **generated sample photos** (`photos-demo/`) and made-up names ("阿树" Ashu writing to "小鹿" Xiaolu), so it works as soon as you download it.

The page itself is in Chinese. Every line of text lives in `js/content.js`, so it can be rewritten in any language.

**Live demo:** <https://nkuerlixinyu-coder.github.io/winter-window/?lang=en>

**Video:** <https://www.bilibili.com/video/BV1XtkozBEJY> (Bilibili, in Chinese)

![Merry Christmas written on a fogged-up window](intro/shots/window.webp)

| II · Stars | IV · Tree |
|---|---|
| ![Places you've been, joined into constellations](intro/shots/stars.webp) | ![A Christmas tree hung with photo baubles](intro/shots/tree.webp) |
| **III · Snow** | **V · Snow globe** |
| ![Photos falling like snow](intro/shots/snow.webp) | ![A photo inside a snow globe](intro/shots/globe.webp) |
| **VI · Sparklers** | **VII · Letter** |
| ![A heart drawn with a sparkler](intro/shots/sparkler.webp) | ![A letter by candlelight](intro/shots/letter.webp) |
| **Advent calendar** | **Dec 12 · Paper snowflake** |
| ![The advent calendar](intro/shots/advent.webp) | ![The unfolded snowflake](intro/shots/flake.webp) |
| **Dec 25 · Us, this year** | **VIII · Promise** |
| ![All the photos grow into a Christmas tree](intro/shots/xmas-tree.webp) | ![Merry Christmas among the stars](intro/shots/promise.webp) |

<p align="center">
  <img src="intro/shots/phone-gate.webp" width="23%" alt="The opening on a phone">
  <img src="intro/shots/phone-window.webp" width="23%" alt="The window on a phone">
  <img src="intro/shots/phone-stars.webp" width="23%" alt="The constellations on a phone">
  <img src="intro/shots/phone-advent.webp" width="23%" alt="The advent calendar on a phone">
</p>

---

## What's inside

### Eight chapters

Each chapter has a single gesture, so nobody needs instructions.

| Chapter | What happens |
|---|---|
| I · Window | Merry Christmas and her name slowly appear on a fogged-up window. Move the mouse to wipe the fog away and droplets run down the streaks; double-click to "breathe" on the glass and a hidden line shows up. |
| II · Stars | The GPS in your photos becomes stars, and the stars of each city join into a constellation. Days together, cities visited and kilometres travelled are all worked out from the photos. |
| III · Snow | Photos fall like snow, sharp up close and out of focus far away. Tap to catch one, or start from day one and go through them one by one. |
| IV · Tree | Each glass bauble holds one of your days; tap the tree to hang it. Once the tree is full, light the star on top and a present appears underneath. |
| V · Snow globe | Hold the globe and shake it (on a phone, shake the phone). When the snow settles, a different day is inside. Every fifth shake brings a handwritten note. |
| VI · Sparklers | The cursor becomes a sparkler: hold and write, and the light stays. Press "freeze" to develop it into a photo with an orange date stamp. |
| VII · Letter | First break the wax seal on the envelope. Then the room goes dark, the cursor is a candle, and only the words in its light can be read. At the end, there is a question. |
| VIII · Promise | Hold the wax seal to say "yes", and the last chapter opens: your constellation, and the next star, placed there by her own hand. |

Every photo opens up: date, place, and Live Photos that move.

### From the first snow to Christmas

- **The day it's given**: the first opening reads "The first snow this year · It's snowing · I want to watch it with you". A little gift box appears in the bottom-left corner: the advent calendar.
- **Advent calendar**: from the day it's given until December 25, one door a day, each holding one day of your year together and a line of text. In later years it starts on December 1.
- **December 12**: a sheet of paper folded 12 times and a pair of scissors. Cut, unfold, and the snowflake can fall in the snow of every opening from then on.
- **December 20**: a Christmas cracker that drops a paper crown and a little note.
- **Midnight on Christmas Eve**: if the page is open, the screen dims ten seconds before midnight and counts down, then goes straight to the present.
- **Christmas Day**: it opens with a gift box tied with a red ribbon. Inside is "us, this year", one page per month, and at the end all the photos grow into a Christmas tree. Every Christmas after that, it uses that year's photos.

### Every time after that

- The opening changes to "we meet again" and how many days you've been together, with an "on this day" photo on the side (or a different photo each day).
- Anniversaries, monthly anniversaries, the anniversary of the day it was given, her birthday, Christmas Eve, Christmas, New Year's Day, Valentine's Day and May 20 each get their own line; when one of them is close, a "in a few days…" line appears.
- Hung baubles, opened doors, cut snowflakes, the "yes" — all still there next time.
- Easter eggs: type `520` or `1314` anywhere on the page and hearts float up with a reply. On a phone, tap the chapter name in the top-left corner five times.
- It can be added to the home screen, and photos already seen open without a connection.

---

## Try it

- **Windows**: double-click `start.bat`
- **Mac**: double-click `start.command`
- **With Python**: run `python -m http.server 8765` in this folder and open <http://localhost:8765>

Some URL parameters for previewing:

| URL | What it does |
|---|---|
| `?date=2026-12-12` | Pretend today is that day (advent calendar, Christmas, anniversary openings) |
| `?date=2026-12-24T23:59:40` | Wait ten seconds for the Christmas Eve midnight countdown |
| `?date=2026-12-25` | Christmas Day: open the present |
| `&nogate#7` | Skip the opening and go straight to chapter 7 |
| `?reset` | Clear the progress saved in this browser |

With `?date`, progress is kept in the current tab only and doesn't touch the progress of a normal visit.

---

## Make it your own

### 1. Install the tools (once)

```
pip install pillow pillow-heif fonttools brotli numpy
```

You also need **exiftool** (reads when and where each photo was taken) and **ffmpeg** (converts Live Photo videos):

- Windows: `winget install OliverBetz.ExifTool` and `winget install Gyan.FFmpeg`
- Mac: `brew install exiftool ffmpeg`

### 2. Download the fonts and the place-name database (optional, recommended)

- **Fonts**: download them from the addresses in `tools/dl.txt` into `tools/fonts-src/`.
  - The page only bundles the characters it uses. It works without them, but any new text you write will show in a system font.
- **Place names**: download `cities1000.zip` and `admin1CodesASCII.txt` from [GeoNames](https://download.geonames.org/export/dump/) into `tools/geo/`.
  - Without them, places show as coordinates; you can name them by hand in `content/places.json`.

### 3. Add photos and edit the text

1. Put your photos in `photos/`. Any subfolders are fine; the page sorts by the time each photo was taken.
   - A **Live Photo** is a `.HEIC` plus a `.MOV` with the same name. When exporting from an iPhone, include all photo data.
   - Photos sent through WeChat or QQ lose their time and location.
2. Edit `js/content.js`: names, the day you got together, the day it's given, the letter, the line in each advent door, the cracker notes…
   - Every item has a comment next to it; the main ones are in the table below.
3. Run:
   ```
   python tools/build.py
   ```
   - Only changed text: `python tools/build.py --fonts`
   - Putting it online: add `--coarse` (see "Privacy" below)
4. A line for each photo, hiding a photo, and favourites go in `content/captions.json`; place names go in `content/places.json`. Both files are created on the first build.

### The main settings in `js/content.js`

| Setting | What it is |
|---|---|
| `her` / `herFull` | What the page calls her, and her full name (the full name only appears in a few places, such as the signature) |
| `me` / `meFull` | Your signature |
| `since` | The day you got together, `YYYY-MM-DD`; days together, anniversaries and monthly anniversaries all count from it |
| `gift` | The day you give it to her; the opening, the letter's date and the first advent door start here |
| `sinceLabel` | "在一起" (together), or "认识" (since we met) |
| `birthday` | Her birthday as `MM-DD` (for example `'03-14'`); that day's opening says happy birthday, with a countdown a few days before |
| `music` | Background music; leave empty for the live music-box Silent Night, or use `assets/music/xxx.mp3` |
| `opening` | The opening page: what it says the first time, on later visits, and on special days |
| `story` | With `on: true`, chapters open one by one on set dates during the first winter; it's `false` now, so everything is there from the start |
| `advent` | The advent calendar and the line in each door; set `on` to `false` to turn it off |
| `eggs` | Keyboard Easter eggs: type the key, get the reply |
| `glass` … `finale` | The text of the eight chapters: what's written on the window, the hidden line, the letter, the final question… |
| `xmas` | The Christmas Day present and "us, this year" |
| `flake` / `cracker` | The paper snowflake and the Christmas cracker (the cracker notes are here) |

### 4. Package it as a desktop program and an Android app (optional)

```
python tools/app/build_apps.py init-key      # first time only: create the Android signing key
python tools/app/build_apps.py               # build; the results go to dist/
```

- Needs .NET Framework 4 (csc.exe, built into Windows), JDK 17 and the Android SDK (build-tools and platforms).
- `init-key` prints a fingerprint; put it in `RELEASE_CERT` in `build_apps.py`.
- **Back up `tools/app/android/release.jks` and `release-key.txt`, and never commit them.** Every later version must be signed with the same key, or phones won't install it over the old one.

### Changing the wax-seal design

Put a black-on-white line drawing at `tools/seal/design.webp`, then run:

```
python tools/seal/make_seal.py tools/seal/design.webp assets/img/seal.png
```

and convert the png to `assets/img/seal.webp`.

---

## FAQ

**Can I just double-click `index.html`?**
Better not. Browsers restrict pages opened straight from a file, and the offline cache (opening without a connection after "add to home screen") only works over `http://`. Use `start.bat` / `start.command`, which start a small local server.

**A photo has no location, or the wrong time?**
Photos sent through WeChat or QQ lose their time and GPS, so use the originals (export from the iPhone with all photo data). Place names can be changed in `content/places.json`.

**New text shows in a different font?**
The fonts are cut down to the characters the page uses. Download the fonts in `tools/dl.txt` into `tools/fonts-src/`, then run `python tools/build.py --fonts`.

**Live Photos don't move?**
The `.HEIC` (or `.JPG`) and the `.MOV` with the same name need to be in the same folder (files exported unchanged from an iPhone are also matched by the identifier inside them), and ffmpeg must be installed. Then run `python tools/build.py` again.

**Can she see only one new chapter a day?**
Set `on` to `true` under `story` in `js/content.js`; the day each chapter opens is `opens` in `chapters`.

**How do I show it to her on a phone?**
Package the Android app (step 4 above), or put it online. Read "Privacy" below before putting it online.

---

## ⚠ Privacy: once you use your own photos

After a build, these files hold your private information:

| File | What's in it |
|---|---|
| `photos/` | The original photos, with exact GPS |
| `data/memories.js` | Each photo's time, coordinates, altitude, phone model, **and a blurred thumbnail of every photo** |
| `assets/media/` | The compressed photos and Live Photo videos |
| `content/captions.json`, `content/places.json` | Your captions, place names and coordinates |
| `assets/fonts/` | The cut-down fonts, which reveal which characters the page uses (names, for example) |
| `js/content.js` | Names, anniversaries, the letter |
| `dist/` | The packaged programs, with all of the above inside |
| `tools/app/android/release.jks`, `release-key.txt` | The Android signing key and its password |

**Advice**:

- Don't put real photos in this repository's folder. **Make a separate copy** outside git and build your own version there.
- `.gitignore` already keeps out `photos/`, the two json files, `dist/` and the signing key.
  - But `data/memories.js`, `assets/media/`, `assets/fonts/` and `js/content.js` hold the samples in this repository and can't be ignored.
  - Always look at `git status` before committing.
- To put your own version online, rebuild with `python tools/build.py --coarse`: coordinates are kept to about 1 km and altitude is removed.
  - Preferably use an address nobody would guess.
  - The exported images and videos already have their EXIF and location removed.
- If private photos were ever committed and pushed, deleting the files isn't enough: they're still in the git history, and someone may already have seen or copied them.
  - Rewrite the history (for example with `git filter-repo`), or delete the repository and start over.

---

## Folders

```
index.html  css/  js/        The page itself (js/content.js is the only text file to edit)
data/memories.js             Photo information (generated by tools/build.py)
assets/                      Fonts, icons, the wax seal, photos (media/ is generated by build.py)
content/                     Captions and place names (demo-*.json are for the sample)
photos-demo/                 Sample photos (drawn by tools/make_demo.py, with made-up EXIF)
tools/build.py               Processes photos and cuts the fonts
tools/app/                   Packages the Windows program and the Android app
tools/seal/                  Makes the wax seal
intro/                       The introduction page and screenshots (the GitHub Pages home page, Chinese and English)
.github/workflows/pages.yml  Publishes to GitHub Pages on every push
```

### Publishing on GitHub Pages (the sample version)

After forking, choose **GitHub Actions** under Settings → Pages → Source. From then on, every push publishes the introduction page at the site root and the demo at `/demo/`.

GitHub Pages is public, so it's **only for the sample version**. Don't publish your own version this way; see "Privacy" above.

---

## Third-party material

- **Fonts**: Noto Serif SC (Source Han Serif), LXGW WenKai, Long Cang, Sacramento, Cormorant Garamond, IBM Plex Mono.
  - All under the [SIL Open Font License 1.1](https://openfontlicense.org).
  - `assets/fonts/` holds subsets cut to the characters the page uses.
- **Place names**: [GeoNames](https://www.geonames.org) (CC BY 4.0), used offline at build time only; the page never goes online.
- **Music**: Silent Night and Jingle Bells, synthesized live by the page; the tunes themselves are in the public domain.
