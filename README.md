# 冬夜的窗

一个用照片做的圣诞网页：起雾的窗、照片连成的星座、照片落成的雪、挂满日子的树、水晶球、仙女棒、烛光里的一封信，最后是一个问题。

- 从送出的那天到圣诞节，有一个**圣诞倒数日历**，每天拆一格（其中两格是小游戏：剪雪花、圣诞拉炮）。
- **圣诞节当天**，开场是一份礼物：一段"这一年的我们"，最后所有照片落下来，长成一棵圣诞树。
- 网页没有任何模板图片：玻璃、星空、雪、树、烛光和八音盒音乐，都是打开时现场画出、现场合成的。
- 纯 HTML / CSS / JavaScript，不用服务器，也不联网。照片在你自己的电脑上处理，不会上传到任何地方。
- 可以打包成 Windows 程序和安卓 App。

仓库里放的是**程序画出来的示例照片**（`photos-demo/`）和虚构的名字（"阿树"写给"小鹿"），下载下来就能直接看。

**在线演示：** <https://nkuerlixinyu-coder.github.io/winter-window/>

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
   - 每一项旁边都有说明。
3. 运行：
   ```
   python tools/build.py
   ```
   - 只改了文字：`python tools/build.py --fonts`
   - 要放到网上：加上 `--coarse`（见下面"隐私"）
4. 每张照片的一句话、隐藏、收藏，写在 `content/captions.json`；地点的名字写在 `content/places.json`。这两个文件第一次构建时会自动生成。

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
intro/                       介绍页和截图（GitHub Pages 的首页）
.github/workflows/pages.yml  推送后自动发布到 GitHub Pages
```

### 放到 GitHub Pages（展示示例版）

Fork 以后，在仓库的 Settings → Pages → Source 里选 **GitHub Actions**。之后每次推送，介绍页会发布在网站首页，演示在 `/demo/`。

GitHub Pages 是公开的，**只适合放示例版**。你们自己的版本不要这样发布，见下面"隐私"。

---

## 第三方素材

- **字体**：思源宋体 / Noto Serif SC、霞鹜文楷 / LXGW WenKai、龙藏体 / Long Cang、Sacramento、Cormorant Garamond、IBM Plex Mono。
  - 都使用 [SIL Open Font License 1.1](https://openfontlicense.org)。
  - `assets/fonts/` 里是按网页用字裁剪过的子集。
- **地名**：[GeoNames](https://www.geonames.org)（CC BY 4.0），只在构建时离线使用，网页不联网。
- **背景音乐**：《平安夜》《铃儿响叮当》，由页面现场合成；曲子本身属于公有领域。
