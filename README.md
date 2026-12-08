# 冬夜的窗 · A Winter Window

**简体中文** · [English](README.en.md)

一个用照片做的圣诞网页：起雾的窗、照片连成的星座、照片落成的雪、挂满日子的树、水晶球、仙女棒、烛光里的一封信，最后是一个问题。

- 从送出的那天到圣诞节，有一个**圣诞倒数日历**，每天拆一格（其中两格是小游戏：剪雪花、圣诞拉炮）。
- **圣诞节当天**，开场是一份礼物：一段"这一年的我们"，最后所有照片落下来，长成一棵圣诞树。
- 网页没有任何模板图片：玻璃、星空、雪、树、烛光和八音盒音乐，都是打开时现场画出、现场合成的。
- 纯 HTML / CSS / JavaScript，不用服务器，也不联网。照片在你自己的电脑上处理，不会上传到任何地方。
- 可以打包成 Windows 程序和安卓 App。

仓库里放的是**程序画出来的示例照片**（`photos-demo/`）和虚构的名字（"阿树"写给"小鹿"），下载下来就能直接看。

**在线演示：** <https://nkuerlixinyu-coder.github.io/winter-window/>

**视频介绍：** <https://www.bilibili.com/video/BV1XtkozBEJY>（B 站）

![起雾的窗户上写着 Merry Christmas](intro/shots/window.webp)

| 贰 · 星 | 肆 · 树 |
|---|---|
| ![去过的地方连成星座](intro/shots/stars.webp) | ![挂满照片玻璃球的圣诞树](intro/shots/tree.webp) |
| **叁 · 雪** | **伍 · 球** |
| ![照片像雪一样飘落](intro/shots/snow.webp) | ![水晶球里是一张照片](intro/shots/globe.webp) |
| **陆 · 光** | **柒 · 信** |
| ![仙女棒画出的一颗心](intro/shots/sparkler.webp) | ![烛光下的一封信](intro/shots/letter.webp) |
| **圣诞倒数** | **12.12 剪雪花** |
| ![圣诞倒数日历](intro/shots/advent.webp) | ![展开后的雪花](intro/shots/flake.webp) |
| **12.25 这一年的我们** | **捌 · 约** |
| ![所有照片长成一棵圣诞树](intro/shots/xmas-tree.webp) | ![星空里的 Merry Christmas](intro/shots/promise.webp) |

<p align="center">
  <img src="intro/shots/phone-gate.webp" width="23%" alt="手机上的开场">
  <img src="intro/shots/phone-window.webp" width="23%" alt="手机上的窗">
  <img src="intro/shots/phone-stars.webp" width="23%" alt="手机上的星座">
  <img src="intro/shots/phone-advent.webp" width="23%" alt="手机上的倒数日历">
</p>

---

## 里面有什么

### 八章

每章只有一个动作，不用说明就会玩。

| 章 | 怎么玩 |
|---|---|
| 壹 · 窗 | 起雾的窗上慢慢写出 Merry Christmas 和她的名字。鼠标划过擦开雾，水珠顺着擦痕流下来；双击"哈一口气"，会显出一行藏着的字。 |
| 贰 · 星 | 照片里的 GPS 变成星星，同一座城市的星连成星座。在一起多少天、去过几座城市、一起走了多少公里，都从照片里算出来。 |
| 叁 · 雪 | 照片像雪一样落下来，近的清楚、远的失焦。点一下"接住"一张，也可以从第一天开始一张一张看。 |
| 肆 · 树 | 每颗玻璃球里是你们的一天，点在树上就挂上去。挂满以后点亮树顶的星，树下会出现礼物。 |
| 伍 · 球 | 按住水晶球摇一摇（手机上直接摇手机），雪落定以后里面是另一天。每摇五次，出现一张手写小纸条。 |
| 陆 · 光 | 鼠标变成仙女棒，按住写，光会一直亮着。点"定格"，冲洗出一张带橙色日期戳的照片。 |
| 柒 · 信 | 先拆开火漆封口的信封，然后屋子暗下来，鼠标是一支蜡烛，只有烛光照到的字才看得清。读完，会有一个问题。 |
| 捌 · 约 | 按住火漆印说"好"，最后一章才会打开：你们的星座，和她亲手放上去的下一颗星。 |

每张照片都点得开：日期、地点，实况照片会动。

### 从初雪到圣诞

- **送出的那天**：第一次打开是"今年的第一场雪 · 下雪了 · 想和你一起看"。左下角多一个小礼物盒，就是圣诞倒数日历。
- **倒数日历**：从送出的那天到 12 月 25 日，每天拆一格，格子里是你们这一年的某一天和一句话。以后每年从 12 月 1 日开始。
- **12 月 12 日**：一张折了 12 层的纸和一把剪刀，剪完展开就是一片雪花，可以让它落进以后每一次开场的雪里。
- **12 月 20 日**：圣诞拉炮，拉开掉出纸皇冠和一张小纸条。
- **平安夜零点**：如果网页正开着，零点前十秒屏幕暗下来倒数，零点一到直接拆礼物。
- **圣诞节**：开场是一个系着红丝带的礼物盒，拆开是一段"这一年的我们"，一个月一页，最后所有照片长成一棵圣诞树。以后每年圣诞换成那一年的照片。

### 以后每次打开

- 开场会换成"又见面了"和"今天是我们在一起的第几天"，右边有一张"那年的今天"的照片（没有的话就每天换一张）。
- 纪念日、每月的纪念日、送出那天的纪念日、生日、平安夜、圣诞、元旦、情人节、5 月 20 日，开场都会换一句话；快到某个日子时，会多一行"再过几天"。
- 挂上的玻璃球、拆过的格子、剪下的雪花、说过的"好"，下次打开都还在。
- 彩蛋：在网页上任何地方用键盘打出 `520`、`1314` 这样的字，会飘出爱心并回一句话。手机上连点 5 下左上角的章节名。
- 可以"添加到主屏幕"，看过的照片断网也能打开。

---

## 先看看

- **Windows**：双击 `start.bat`
- **Mac**：双击 `start.command`
- **装了 Python**：在这个文件夹里运行 `python -m http.server 8765`，再打开 <http://localhost:8765>

几个预览用的网址参数：

| 网址 | 作用 |
|---|---|
| `?date=2026-12-12` | 假装今天是那一天（看倒数日历、圣诞节、纪念日的开场） |
| `?date=2026-12-24T23:59:40` | 等 10 秒，看平安夜零点的倒数 |
| `?date=2026-12-25` | 圣诞节，拆礼物 |
| `&nogate#7` | 跳过开场，直接进第 7 章 |
| `?reset` | 清空这个浏览器里保存的进度 |

用 `?date` 打开时，进度只记在当前标签页里，不会影响正常打开时的进度。

---

## 换成你们自己的

### 1. 安装工具（只需一次）

```
pip install pillow pillow-heif fonttools brotli numpy
```

还需要 **exiftool**（读取拍摄时间和地点）和 **ffmpeg**（转码实况视频）：

- Windows：`winget install OliverBetz.ExifTool` 和 `winget install Gyan.FFmpeg`
- Mac：`brew install exiftool ffmpeg`

### 2. 下载字体和地名库（可选，但建议）

- **字体**：按 `tools/dl.txt` 里的地址下载，放进 `tools/fonts-src/`。
  - 网页只打包用到的字。不下载也能运行，但你新写的字会用系统字体显示。
- **地名库**：从 [GeoNames](https://download.geonames.org/export/dump/) 下载 `cities1000.zip` 和 `admin1CodesASCII.txt`，放进 `tools/geo/`。
  - 不下载的话，地点只显示坐标，可以在 `content/places.json` 里手动起名。

### 3. 放照片、改文字

1. 把照片放进 `photos/`。子文件夹随便建，网页按拍摄时间排序。
   - **实况**是一张 `.HEIC` 加一个同名的 `.MOV`。从 iPhone 导出时选"包含所有照片数据"。
   - 微信、QQ 传过的照片会丢失拍摄时间和地点。
2. 改 `js/content.js`：名字、在一起的日子、送出的日子、信、倒数日历每一格的话、拉炮的纸条……
   - 每一项旁边都有说明，主要的几项见下面的表。
3. 运行：
   ```
   python tools/build.py
   ```
   - 只改了文字：`python tools/build.py --fonts`
   - 要放到网上：加上 `--coarse`（见下面"隐私"）
4. 每张照片的一句话、隐藏、收藏，写在 `content/captions.json`；地点的名字写在 `content/places.json`。这两个文件第一次构建时会自动生成。

### `js/content.js` 里主要能改什么

| 项 | 是什么 |
|---|---|
| `her` / `herFull` | 她的称呼和全名（全名只出现在落款等少数地方） |
| `me` / `meFull` | 你的署名 |
| `since` | 在一起的那一天，`YYYY-MM-DD`；"第几天"、周年、每月纪念日都按它算 |
| `gift` | 送给她的那一天；开场的字、信的落款、倒数日历的第一格都从这天开始 |
| `sinceLabel` | "在一起"，也可以写成"认识" |
| `birthday` | 她的生日，`月-日`（例如 `'03-14'`）；那天开场会说生日快乐，前几天开始倒数 |
| `music` | 背景音乐；留空用现场合成的八音盒《平安夜》，也可以写 `assets/music/xxx.mp3` |
| `opening` | 开场页：第一次、再次打开、特别日子各说什么 |
| `story` | `on: true` 时，第一个冬天里章节按日期一章一章打开；现在是 `false`，一开始全都在 |
| `advent` | 圣诞倒数日历：每一格的话；不想要就把 `on` 改成 `false` |
| `eggs` | 键盘彩蛋：打出左边的字，回她右边的话 |
| `glass` … `finale` | 八章各自的文字：窗上写的字、藏着的话、信的正文、最后的问题…… |
| `xmas` | 圣诞节当天的礼物和"这一年的我们" |
| `flake` / `cracker` | 剪雪花和圣诞拉炮（拉炮的纸条在这里） |

### 4. 打包成电脑程序和安卓 App（可选）

```
python tools/app/build_apps.py init-key      # 只在第一次：生成安卓签名钥匙
python tools/app/build_apps.py               # 打包，产物在 dist/
```

- 需要 Windows 自带的 .NET Framework 4（csc.exe）、JDK 17、Android SDK（build-tools 和 platforms）。
- `init-key` 会打印一个指纹，把它填进 `build_apps.py` 的 `RELEASE_CERT`。
- `tools/app/android/release.jks` 和 `release-key.txt` 要**备份好、不要提交**。以后出新版必须用同一把钥匙，否则手机上没法直接覆盖安装。

### 想换火漆印的图案

把白底黑线的线稿放到 `tools/seal/design.webp`，然后运行：

```
python tools/seal/make_seal.py tools/seal/design.webp assets/img/seal.png
```

再把 png 转成 `assets/img/seal.webp`。

---

## 常见问题

**直接双击 `index.html` 可以吗？**
不建议。浏览器对直接打开的本地文件限制很多，离线缓存（"添加到主屏幕"后断网也能打开）也只在 `http://` 下工作。用 `start.bat` / `start.command` 打开，它们会在本机起一个小服务器。

**照片没有地点，或者时间不对？**
微信、QQ 传过的照片会丢掉拍摄时间和 GPS，尽量用原图（iPhone 导出时选"包含所有照片数据"）。地点的名字可以在 `content/places.json` 里改。

**我新写的字显示成了别的字体？**
网页里的字体是按用到的字裁剪的。下载 `tools/dl.txt` 里的字体放进 `tools/fonts-src/`，再运行 `python tools/build.py --fonts`。

**实况照片不会动？**
`.HEIC`（或 `.JPG`）和同名的 `.MOV` 要放在同一个文件夹里（从 iPhone 原样导出的也能靠照片里的标识自动配对），并且装好 ffmpeg，然后重新运行 `python tools/build.py`。

**想让她每天只能看到新的一章？**
把 `js/content.js` 里 `story` 的 `on` 改成 `true`，每章打开的日子写在 `chapters` 的 `opens` 里。

**在手机上怎么给她看？**
打包成安卓 App（见上面第 4 步），或者放到网上。放到网上之前一定先看下面的"隐私"。

---

## ⚠ 隐私：用了自己的照片以后

构建完之后，下面这些文件里都是你们的私人信息：

| 文件 | 里面有什么 |
|---|---|
| `photos/` | 原始照片，带精确的 GPS |
| `data/memories.js` | 每张照片的拍摄时间、经纬度、海拔、手机型号，**还有每张照片的模糊小图** |
| `assets/media/` | 压缩后的照片和实况视频 |
| `content/captions.json`、`content/places.json` | 你写的话、地点名和坐标 |
| `assets/fonts/` | 裁剪后的字体，看得出网页里用了哪些字（比如名字） |
| `js/content.js` | 名字、纪念日、信 |
| `dist/` | 打包好的程序，上面这些全在里面 |
| `tools/app/android/release.jks`、`release-key.txt` | 安卓签名钥匙和密码 |

**建议**：

- 不要在这个仓库的文件夹里放真照片。**另外复制一份**到不受 git 管理的地方，在那边做你们自己的版本。
- `.gitignore` 已经挡住了 `photos/`、两个 json、`dist/` 和签名钥匙。
  - 但 `data/memories.js`、`assets/media/`、`assets/fonts/`、`js/content.js` 在仓库里放的是示例，没法忽略。
  - 提交之前一定看一眼 `git status`。
- 要把你们的版本放到网上，用 `python tools/build.py --coarse` 重新生成：坐标只保留到约 1 公里，去掉海拔。
  - 网址最好用一个别人猜不到的路径。
  - 导出的图片和视频本身已经去掉了 EXIF 和定位。
- 万一私人照片被提交并推送上去了，光删掉文件不够：它还在 git 历史里，可能已经被别人看到或复制。
  - 要重写历史（例如 `git filter-repo`），或者干脆删掉整个仓库重建。

---

## 文件夹

```
index.html  css/  js/        网页本身（js/content.js 是唯一需要改的文字文件）
data/memories.js             照片信息（由 tools/build.py 生成）
assets/                      字体、图标、火漆印、照片（media/ 由 build.py 生成）
content/                     照片说明和地点名（demo-*.json 是示例用的）
photos-demo/                 示例照片（tools/make_demo.py 画的，EXIF 也是编的）
tools/build.py               处理照片、裁剪字体
tools/app/                   打包成 Windows 程序和安卓 App
tools/seal/                  生成火漆印
intro/                       介绍页和截图（GitHub Pages 的首页，中英双语）
.github/workflows/pages.yml  推送后自动发布到 GitHub Pages
```

### 放到 GitHub Pages（展示示例版）

Fork 以后，在仓库的 Settings → Pages → Source 里选 **GitHub Actions**。之后每次推送，介绍页会发布在网站首页，演示在 `/demo/`。

GitHub Pages 是公开的，**只适合放示例版**。你们自己的版本不要这样发布，见上面"隐私"。

---

## 第三方素材

- **字体**：思源宋体 / Noto Serif SC、霞鹜文楷 / LXGW WenKai、龙藏体 / Long Cang、Sacramento、Cormorant Garamond、IBM Plex Mono。
  - 都使用 [SIL Open Font License 1.1](https://openfontlicense.org)。
  - `assets/fonts/` 里是按网页用字裁剪过的子集。
- **地名**：[GeoNames](https://www.geonames.org)（CC BY 4.0），只在构建时离线使用，网页不联网。
- **背景音乐**：《平安夜》《铃儿响叮当》，由页面现场合成；曲子本身属于公有领域。
