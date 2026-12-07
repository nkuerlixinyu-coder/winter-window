"""把网站打包成电脑程序和安卓应用。

    python tools/app/build_apps.py            # 两个都打
    python tools/app/build_apps.py windows    # 只打电脑版
    python tools/app/build_apps.py android    # 只打安卓版
    （android-test 是给电脑上调试用的版本，放在 dist/.build/test.apk，不要发给她：
      它用另一个包名（com.winterwindow.app.test）和另一把测试钥匙，和正式版互不覆盖）

产物都在 christmas/dist/ 里：
    冬夜的窗/                  电脑版文件夹：冬夜的窗.exe + app/（网页）
    冬夜的窗-电脑版.zip         上面那个文件夹的压缩包，发给她的就是这个
    冬夜的窗.apk                安卓安装包

改了网页（content.js、照片、信……）之后重新跑一次就行。
需要：Windows 自带的 .NET Framework 4（csc.exe）、JDK 17、Android SDK（build-tools + platforms）、Pillow。
安卓签名用的钥匙在 tools/app/android/release.jks（密码在旁边的 release-key.txt）—— 两个都要备份、别删：
以后出新版要用同一把钥匙，她手机上的才能直接覆盖安装、保留已经拆过的格子；换了钥匙就只能卸载重装，记录会丢。
所以找不到钥匙、或者钥匙不是原来那把（指纹对不上 RELEASE_CERT）时，脚本会停下，不会自己偷偷换一把。
真的是第一次打包（还没发过 APK）：python tools/app/build_apps.py init-key，再把它打印的指纹填进 RELEASE_CERT。
"""
import os
import re
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path

HERE = Path(__file__).resolve().parent
SITE = HERE.parent.parent
DIST = SITE / 'dist'
BUILD = DIST / '.build'
NAME = '冬夜的窗'
WIN_DIR = DIST / NAME
WIN_ZIP = DIST / f'{NAME}-电脑版.zip'
APK = DIST / f'{NAME}.apk'

# what the page needs at run time (photos/、tools/、content/ are only for building the site)
INCLUDE = ['index.html', 'manifest.webmanifest', 'sw.js', 'css', 'js', 'data', 'assets']
SKIP_SUFFIX = {'.txt', '.md', '.bak', '.psd'}
STORED = {'.mp4', '.m4v', '.mov', '.webm', '.webp', '.jpg', '.jpeg', '.png', '.woff2', '.woff', '.mp3', '.m4a', '.ogg', '.gif'}

CSC = Path(os.environ.get('WINDIR', r'C:\Windows')) / r'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
SDK = Path(os.environ.get('ANDROID_HOME') or os.environ.get('ANDROID_SDK_ROOT') or r'C:\Android\Sdk')
JAVA_HOME = Path(os.environ.get('JAVA_HOME') or r'C:\Program Files\Eclipse Adoptium\jdk-17.0.20.8-hotspot')
KEYSTORE = HERE / 'android' / 'release.jks'
KEYINFO = HERE / 'android' / 'release-key.txt'
# the certificate the APK she has was signed with (SHA-256): a new version must carry the same one
RELEASE_CERT = 'b142e21c68e252855d9a7448411b50b1f3e3daec8dec2287ac05de5dfffd816b'
# the last version number given out: each release build goes above it, even if the clock says otherwise
VERSION_FILE = HERE / 'android' / 'version.txt'
PACKAGE = 'com.winterwindow.app'
MIN_SDK, TARGET_SDK = 24, 34


def log(*a):
    print('·', *a, flush=True)


_lock = None


def lock():
    """one build at a time: two at once would delete each other's files halfway"""
    global _lock
    import msvcrt
    BUILD.mkdir(parents=True, exist_ok=True)
    _lock = open(BUILD / '.lock', 'a+')
    try:
        msvcrt.locking(_lock.fileno(), msvcrt.LK_NBLCK, 1)
    except OSError:
        raise SystemExit('另一个打包还在跑，等它结束再来。')


def run(cmd, **kw):
    cmd = [str(c) for c in cmd]
    r = subprocess.run(cmd, capture_output=True, text=True, encoding='utf-8', errors='replace', **kw)
    if r.returncode != 0:
        print(r.stdout[-4000:], r.stderr[-4000:], sep='\n')
        raise SystemExit(f'失败：{Path(cmd[0]).name}')
    return r.stdout


def site_files():
    for top in INCLUDE:
        p = SITE / top
        if p.is_file():
            yield p
        else:
            for f in sorted(p.rglob('*')):
                if f.is_file() and f.suffix.lower() not in SKIP_SUFFIX and not f.name.startswith('.'):
                    yield f


def stage_site(dest: Path):
    """copy the site into dest, only what changed; files no longer in the site are removed"""
    want = set()
    copied = 0
    for f in site_files():
        rel = f.relative_to(SITE)
        want.add(rel.as_posix())
        d = dest / rel
        st = f.stat()
        if d.exists():
            ds = d.stat()
            if ds.st_size == st.st_size and ds.st_mtime_ns == st.st_mtime_ns:
                continue
        d.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(f, d)
        copied += 1
    gone = 0
    for d in sorted(dest.rglob('*'), reverse=True):
        rel = d.relative_to(dest).as_posix()
        if d.is_file() and rel not in want:
            d.unlink(); gone += 1
        elif d.is_dir() and not any(d.iterdir()):
            d.rmdir()
    log(f'网页文件：{len(want)} 个（新拷 {copied}，删掉 {gone}）')


def icons():
    from PIL import Image
    BUILD.mkdir(parents=True, exist_ok=True)
    src = Image.open(SITE / 'assets/icons/icon-512.png').convert('RGBA')
    ico = BUILD / 'app.ico'
    src.save(ico, sizes=[(16, 16), (20, 20), (24, 24), (32, 32), (40, 40), (48, 48), (64, 64), (128, 128), (256, 256)])
    res = BUILD / 'res'
    if res.exists():
        shutil.rmtree(res)
    shutil.copytree(HERE / 'android' / 'res', res)
    fg = Image.open(SITE / 'assets/icons/maskable-512.png').convert('RGBA')
    for dpi, k in {'mdpi': 1, 'hdpi': 1.5, 'xhdpi': 2, 'xxhdpi': 3, 'xxxhdpi': 4}.items():
        d = res / f'mipmap-{dpi}'
        d.mkdir(parents=True, exist_ok=True)
        src.resize((round(48 * k),) * 2, Image.LANCZOS).save(d / 'ic_launcher.png')
        # adaptive icon layer: 108dp, of which the middle 72dp shows (the maskable icon keeps its star inside that)
        fg.resize((round(108 * k),) * 2, Image.LANCZOS).save(d / 'ic_launcher_fg.png')
    d = res / 'mipmap-anydpi-v26'
    d.mkdir(parents=True, exist_ok=True)
    (d / 'ic_launcher.xml').write_text(
        '<?xml version="1.0" encoding="utf-8"?>\n'
        '<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
        '    <background android:drawable="@color/bg" />\n'
        '    <foreground android:drawable="@mipmap/ic_launcher_fg" />\n'
        '</adaptive-icon>\n', encoding='utf-8')
    return ico, res


def build_windows(ico: Path):
    log('电脑版：整理网页文件')
    app = WIN_DIR / 'app'
    app.mkdir(parents=True, exist_ok=True)
    stage_site(app)
    log('电脑版：编译启动器')
    if not CSC.exists():
        raise SystemExit(f'找不到 {CSC}')
    exe = WIN_DIR / f'{NAME}.exe'
    run([CSC, '/nologo', '/target:winexe', '/codepage:65001', '/optimize+', '/platform:anycpu',
         f'/win32icon:{ico}', f'/win32manifest:{HERE / "windows" / "app.manifest"}',
         '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Management.dll', f'/out:{exe}', HERE / 'windows' / 'Launcher.cs'])
    log('电脑版：压缩成 zip')
    tmp = WIN_ZIP.with_suffix('.tmp')
    with zipfile.ZipFile(tmp, 'w') as z:
        for f in sorted(WIN_DIR.rglob('*')):
            if f.is_file():
                arc = Path(NAME) / f.relative_to(WIN_DIR)
                z.write(f, arc.as_posix(), zipfile.ZIP_STORED if f.suffix.lower() in STORED else zipfile.ZIP_DEFLATED)
    tmp.replace(WIN_ZIP)
    log(f'电脑版好了：{WIN_ZIP}（{WIN_ZIP.stat().st_size / 2**20:.0f} MB）')


def build_android(res: Path, test=False):
    bt = sorted((SDK / 'build-tools').iterdir())[-1]
    plat = sorted((SDK / 'platforms').iterdir(), key=lambda p: int(''.join(c for c in p.name if c.isdigit()) or 0))[-1]
    jar = plat / 'android.jar'
    javac = JAVA_HOME / 'bin' / 'javac.exe'
    keytool = JAVA_HOME / 'bin' / 'keytool.exe'
    env = dict(os.environ, JAVA_HOME=str(JAVA_HOME), PATH=str(JAVA_HOME / 'bin') + os.pathsep + os.environ.get('PATH', ''))
    log(f'安卓版：{bt.name} / {plat.name}')

    if test:
        # the test build: its own throwaway key (never the release one), its own package name
        ks, alias, pw = BUILD / 'test.jks', 'test', 'android'
        if not ks.exists():
            run([keytool, '-genkeypair', '-keystore', ks, '-alias', alias, '-keyalg', 'RSA', '-keysize', '2048',
                 '-validity', '10000', '-storepass', pw, '-keypass', pw, '-dname', 'CN=WinterWindow Test'], env=env)
    else:
        ks, alias, pw = KEYSTORE, 'winterwindow', release_password()

    # the site, as assets/www (a junction to the desktop copy: no second 370 MB copy)
    app = WIN_DIR / 'app'
    app.mkdir(parents=True, exist_ok=True)
    stage_site(app)  # always: only what changed is copied, so this is quick
    assets = BUILD / 'assets'
    www = assets / 'www'
    if os.path.lexists(www):
        try:
            os.rmdir(www)  # the junction itself (never what it points to)
        except OSError:
            shutil.rmtree(www)
    shutil.rmtree(assets, ignore_errors=True)
    assets.mkdir(parents=True)
    import _winapi
    _winapi.CreateJunction(str(app), str(assets / 'www'))

    flat = BUILD / 'res.zip'
    run([bt / 'aapt2.exe', 'compile', '--dir', res, '-o', flat])
    base = BUILD / 'base.apk'
    # always higher than the one before (her phone only takes an update with a bigger number)
    last = int(VERSION_FILE.read_text(encoding='utf-8').strip() or 0) if VERSION_FILE.exists() else 0
    if not test and APK.exists():
        # the APK already given out counts too (version.txt lost, or made by an older copy of this script)
        try:
            m = re.search(r"versionCode='(\d+)'", run([bt / 'aapt2.exe', 'dump', 'badging', APK]))
            if m: last = max(last, int(m.group(1)))
        except (Exception, SystemExit):
            pass
    vcode = max(int(time.strftime('%y%m%d%H')), last + 1)
    vname = '1.0 (' + time.strftime('%Y-%m-%d') + ')' + (' test' if test else '')
    log('安卓版：打包资源和网页（370 MB 左右，要一会儿）')
    try:
        run([bt / 'aapt2.exe', 'link', '-o', base, '-I', jar, '--manifest', HERE / 'android' / 'AndroidManifest.xml',
             '--min-sdk-version', MIN_SDK, '--target-sdk-version', TARGET_SDK,
             '--version-code', vcode, '--version-name', vname,
             '-A', assets, '--no-compress', flat]
            + (['--debug-mode', '--rename-manifest-package', PACKAGE + '.test'] if test else []))
    finally:
        os.rmdir(assets / 'www')  # the junction only; the desktop copy stays

    classes = BUILD / 'classes'
    shutil.rmtree(classes, ignore_errors=True)
    classes.mkdir()
    srcs = [str(p) for p in (HERE / 'android' / 'src').rglob('*.java')]
    run([javac, '-nowarn', '-Xlint:-options', '-encoding', 'UTF-8', '-source', '8', '-target', '8',
         '-bootclasspath', os.pathsep.join([str(jar), str(bt / 'core-lambda-stubs.jar')]), '-cp', jar, '-d', classes] + srcs, env=env)
    dex = BUILD / 'dex'
    shutil.rmtree(dex, ignore_errors=True)
    dex.mkdir()
    # d8 and apksigner through java itself, not their .bat wrappers (cmd.exe misreads paths with & or %)
    java = JAVA_HOME / 'bin' / 'java.exe'
    run([java, '-Xmx1024M', '-cp', bt / 'lib' / 'd8.jar', 'com.android.tools.r8.D8', '--release', '--min-api', MIN_SDK,
         '--lib', jar, '--output', dex] + [str(p) for p in classes.rglob('*.class')], env=env)
    with zipfile.ZipFile(base, 'a') as z:
        z.write(dex / 'classes.dex', 'classes.dex', zipfile.ZIP_DEFLATED)

    aligned = BUILD / 'aligned.apk'
    run([bt / 'zipalign.exe', '-f', '-p', '4', base, aligned])
    final = BUILD / 'test.apk' if test else APK
    out = final.with_suffix('.tmp.apk')
    signer = [java, '-Xmx1024M', '-jar', bt / 'lib' / 'apksigner.jar']
    run(signer + ['sign', '--ks', ks, '--ks-key-alias', alias, '--ks-pass', f'pass:{pw}', '--key-pass', f'pass:{pw}',
                  '--v4-signing-enabled', 'false', '--out', out, aligned], env=env)
    certs = run(signer + ['verify', '--print-certs', out], env=env)
    if not test and RELEASE_CERT.lower() not in certs.lower().replace(':', ''):
        out.unlink()
        raise SystemExit('签出来的证书和她手机上那个版本的不一样（RELEASE_CERT 对不上），这个包装不上去，已经删掉。\n'
                         '把原来的 release.jks 和 release-key.txt 放回 tools/app/android/ 再打。')
    if not test:
        # the number is kept before the APK is put in place: a build stopped right here skips a number, never reuses one
        tmpv = VERSION_FILE.with_suffix('.tmp')
        tmpv.write_text(f'{vcode}\n', encoding='utf-8')
        tmpv.replace(VERSION_FILE)
    out.replace(final)
    for f in (base, aligned):
        try: f.unlink()
        except FileNotFoundError: pass
    log(f'安卓版{"（测试用，可调试）" if test else ""}好了：{final}（{final.stat().st_size / 2**20:.0f} MB，版本 {vname}）')


def release_password():
    if not KEYSTORE.exists() or not KEYINFO.exists():
        raise SystemExit(f'找不到安卓签名钥匙：{KEYSTORE.name} 和 {KEYINFO.name} 要在 {KEYSTORE.parent} 里。\n'
                         '从备份里放回来再打包。换一把新钥匙打出来的包，她手机上已经装的那个没法直接升级（只能卸载重装，进度会丢）。\n'
                         '如果确实是第一次打包、还从没发过 APK：python tools/app/build_apps.py init-key')
    return KEYINFO.read_text(encoding='utf-8').strip().splitlines()[-1].strip()


def init_key():
    """only for the very first build: makes the release key, says its fingerprint"""
    lock()
    if KEYSTORE.exists():
        raise SystemExit(f'{KEYSTORE} 已经有了，不会覆盖它。')
    import secrets
    env = dict(os.environ, JAVA_HOME=str(JAVA_HOME))
    pw = secrets.token_urlsafe(18)
    # made and checked under other names first; the key itself is put in place last, so a stop halfway
    # never leaves a key without its password (init-key can simply be run again)
    tks, tinfo = KEYSTORE.with_suffix('.tmp.jks'), KEYINFO.with_suffix('.tmp.txt')
    for f in (tks, tinfo):
        if f.exists(): f.unlink()
    run([JAVA_HOME / 'bin' / 'keytool.exe', '-genkeypair', '-keystore', tks, '-alias', 'winterwindow', '-keyalg', 'RSA',
         '-keysize', '3072', '-validity', '20000', '-storepass', pw, '-keypass', pw, '-dname', 'CN=WinterWindow'], env=env)
    out = run([JAVA_HOME / 'bin' / 'keytool.exe', '-list', '-v', '-keystore', tks, '-storepass', pw], env=env)
    sha = next((l.split(':', 1)[1].strip() for l in out.splitlines() if 'SHA256' in l), '')
    if not sha:
        raise SystemExit('新钥匙没生成好，再运行一次 init-key。')
    tinfo.write_text(f'release.jks 的密码（store 和 key 一样），别删、别改：\n{pw}\n', encoding='utf-8')
    tinfo.replace(KEYINFO)
    tks.replace(KEYSTORE)
    log(f'新钥匙好了。把这个填进 build_apps.py 的 RELEASE_CERT（去掉冒号、小写）：{sha}')
    log('再把 release.jks 和 release-key.txt 一起备份到别的地方。')


def main():
    what = set(sys.argv[1:]) or {'windows', 'android'}
    if 'init-key' in what:
        init_key()
        return
    lock()
    ico, res = icons()
    if 'windows' in what:
        build_windows(ico)
    if 'android' in what:
        build_android(res)
    if 'android-test' in what:
        # a debuggable copy for checking the page inside the app (chrome://inspect); never give this one out
        build_android(res, test=True)


if __name__ == '__main__':
    main()
