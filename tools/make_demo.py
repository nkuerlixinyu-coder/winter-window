"""
生成一组“示例照片”——在真照片到来之前，用来把整条管线（EXIF 时间、GPS、实况）跑通。
这些图是程序画的：夜景虚化、海边日落、雪夜街道、湖、灯笼、星空……带胶片颗粒。
每张都写入真实格式的 EXIF（拍摄时间、时区、GPS、机型），部分附带 .MOV 实况视频。

用法：python tools/make_demo.py
输出：photos-demo/
"""
import math, os, random, subprocess, shutil, sys
from datetime import datetime, timedelta
import numpy as np
from PIL import Image, ImageFilter

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'photos-demo')

rng = np.random.default_rng(7)
random.seed(7)


# ---------------------------------------------------------------- painting
def grid(w, h):
    y, x = np.mgrid[0:h, 0:w].astype(np.float32)
    return x / w, y / h


def lerp(a, b, t):
    return a + (b - a) * t


def vgrad(h, w, stops):
    """vertical gradient, stops = [(pos, (r,g,b)), ...] colors 0..1"""
    _, y = grid(w, h)
    img = np.zeros((h, w, 3), np.float32)
    for i in range(len(stops) - 1):
        p0, c0 = stops[i]
        p1, c1 = stops[i + 1]
        m = (y >= p0) & (y <= p1)
        t = ((y - p0) / max(1e-6, p1 - p0))[..., None]
        img = np.where(m[..., None], lerp(np.array(c0), np.array(c1), t), img)
    return img


def disc(img, cx, cy, r, color, alpha=1.0, soft=0.12, rim=0.25):
    h, w, _ = img.shape
    x0, x1 = max(0, int(cx - r - 2)), min(w, int(cx + r + 2))
    y0, y1 = max(0, int(cy - r - 2)), min(h, int(cy + r + 2))
    if x1 <= x0 or y1 <= y0:
        return
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32)
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
    a = np.clip((1 - d) / soft, 0, 1)
    a = a * (0.7 + rim * np.clip((d - 0.6) / 0.4, 0, 1))  # brighter rim, like real bokeh
    img[y0:y1, x0:x1] += (np.array(color, np.float32) * alpha)[None, None, :] * a[..., None]


def glow(img, cx, cy, r, color, k=1.0):
    h, w, _ = img.shape
    x, y = grid(w, h)
    d = np.sqrt((x * w - cx) ** 2 + (y * h - cy) ** 2) / r
    img += np.array(color, np.float32)[None, None, :] * (np.exp(-d * d) * k)[..., None]


def finish(img, grain=0.035, vignette=0.55, seed=0):
    h, w, _ = img.shape
    x, y = grid(w, h)
    d = np.sqrt((x - 0.5) ** 2 + (y - 0.5) ** 2)
    img = img * (1 - vignette * np.clip(d * 1.25, 0, 1) ** 2)[..., None]
    # filmic tone curve
    img = 1 - np.exp(-img * 1.35)
    g = np.random.default_rng(seed).normal(0, grain, (h, w, 1)).astype(np.float32)
    img = img + g * (0.6 + 0.4 * img)
    img = np.clip(img, 0, 1) ** 0.95
    return Image.fromarray((img * 255).astype(np.uint8))


def blur(img, r):
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
    im = im.filter(ImageFilter.GaussianBlur(r))
    return np.asarray(im).astype(np.float32) / 255


# scenes ---------------------------------------------------------------
def scene_bokeh(w, h, pal, seed):
    r = np.random.default_rng(seed)
    img = vgrad(h, w, [(0, (0.02, 0.03, 0.07)), (0.6, (0.06, 0.05, 0.10)), (1, (0.12, 0.07, 0.06))])
    for _ in range(70):
        c = pal[r.integers(len(pal))]
        disc(img, r.uniform(0, w), r.uniform(h * 0.15, h * 1.0), r.uniform(w * 0.02, w * 0.075), c, r.uniform(0.15, 0.55))
    return finish(blur(img, 2), seed=seed)


def scene_sunset(w, h, pal, seed):
    r = np.random.default_rng(seed)
    hz = r.uniform(0.55, 0.66)
    img = vgrad(h, w, [(0, (0.10, 0.12, 0.30)), (hz * 0.6, (0.55, 0.30, 0.38)), (hz, (1.0, 0.62, 0.35)),
                       (hz + 0.001, (0.18, 0.14, 0.22)), (1, (0.05, 0.05, 0.10))])
    sx = r.uniform(0.3, 0.7) * w
    glow(img, sx, hz * h, w * 0.25, (1.0, 0.55, 0.25), 0.55)
    disc(img, sx, hz * h - w * 0.02, w * 0.035, (1.0, 0.85, 0.6), 1.0, soft=0.05, rim=0)
    x, y = grid(w, h)
    waves = (np.sin(y * 420 + np.sin(x * 30) * 2) * 0.5 + 0.5) ** 6
    refl = np.exp(-((x * w - sx) / (w * 0.08)) ** 2) * (y > hz)
    img += (np.array([1.0, 0.6, 0.3]) * (refl * waves * 0.6)[..., None])
    return finish(blur(img, 1.2), seed=seed)


def scene_snow(w, h, pal, seed):
    r = np.random.default_rng(seed)
    img = vgrad(h, w, [(0, (0.06, 0.09, 0.18)), (0.7, (0.12, 0.16, 0.28)), (1, (0.22, 0.24, 0.32))])
    # building silhouettes with warm windows
    x = 0
    while x < w:
        bw = r.uniform(w * 0.08, w * 0.2)
        bh = r.uniform(h * 0.25, h * 0.55)
        img[int(h - bh):, int(x):int(x + bw)] *= 0.35
        for _ in range(int(r.integers(2, 7))):
            wx = x + r.uniform(0.1, 0.8) * bw
            wy = h - bh + r.uniform(0.1, 0.8) * bh
            disc(img, wx, wy, r.uniform(6, 12), (1.0, 0.7, 0.35), 0.9, soft=0.3)
            glow(img, wx, wy, 60, (1.0, 0.6, 0.3), 0.08)
        x += bw + r.uniform(4, 30)
    img = blur(img, 1.5)
    for _ in range(900):
        rr = r.uniform(1, 4.5) if r.random() < 0.9 else r.uniform(8, 22)
        disc(img, r.uniform(0, w), r.uniform(0, h), rr, (0.9, 0.93, 1.0), r.uniform(0.15, 0.6) if rr < 6 else 0.12, soft=0.5)
    return finish(img, seed=seed)


def scene_lake(w, h, pal, seed):
    r = np.random.default_rng(seed)
    c0, c1 = pal[0], pal[1]
    img = vgrad(h, w, [(0, tuple(np.array(c0) * 0.7)), (0.5, c1), (0.52, tuple(np.array(c1) * 0.8)), (1, tuple(np.array(c0) * 0.5))])
    x, y = grid(w, h)
    for k, a in enumerate([0.75, 0.55, 0.38]):
        base = 0.5 - 0.06 * (k + 1)
        ridge = base + 0.05 * np.sin(x * (5 + k * 3) + r.uniform(0, 6)) + 0.02 * np.sin(x * 23 + k)
        m = (y > ridge) & (y < 0.5)
        img = np.where(m[..., None], img * a + np.array(c0) * (1 - a) * 0.3, img)
        mr = (y < 1 - ridge + 0.0) & (y > 0.5)
        img = np.where(mr[..., None], img * (a * 0.95 + 0.05), img)
    glow(img, w * 0.5, h * 0.45, w * 0.6, (0.9, 0.85, 0.8), 0.18)
    return finish(blur(img, 2.5), grain=0.03, seed=seed)


def scene_lanterns(w, h, pal, seed):
    r = np.random.default_rng(seed)
    img = vgrad(h, w, [(0, (0.03, 0.02, 0.04)), (1, (0.10, 0.04, 0.04))])
    for row in range(4):
        yy = h * (0.18 + row * 0.2)
        n = 5 + row * 2
        for i in range(n):
            xx = w * (i + 0.5) / n + r.uniform(-20, 20)
            sag = math.sin(i / max(1, n - 1) * math.pi) * h * 0.04
            rad = w * (0.055 - row * 0.009)
            disc(img, xx, yy + sag, rad, (0.95, 0.25, 0.12), 0.75, soft=0.25)
            glow(img, xx, yy + sag, rad * 2.5, (1.0, 0.4, 0.15), 0.25)
    return finish(blur(img, 3 if seed % 2 else 1.5), seed=seed)


def scene_golden(w, h, pal, seed):
    r = np.random.default_rng(seed)
    img = vgrad(h, w, [(0, (0.55, 0.40, 0.22)), (0.5, (0.35, 0.25, 0.15)), (1, (0.12, 0.08, 0.06))])
    x, y = grid(w, h)
    # tree-shadow dapple
    n = np.zeros((h, w), np.float32)
    for gx, amp in [(5, 1.0), (11, 0.5), (23, 0.22)]:
        gy = max(2, int(gx * h / w))
        a = r.normal(0, 1, (gy, gx)).astype(np.float32)
        n += np.asarray(Image.fromarray(a).resize((w, h), Image.BICUBIC)) * amp
    dapple = np.clip(0.5 + n * 0.35, 0, 1) ** 1.5
    img = img * (0.55 + 0.7 * dapple[..., None])
    # a few warm, out-of-focus leaves silhouettes
    for _ in range(14):
        disc(img, r.uniform(0, w), r.uniform(0, h * 0.5), r.uniform(w * 0.05, w * 0.12), (-0.12, -0.1, -0.06), 1.0, soft=0.6, rim=0)
    glow(img, w * r.uniform(0.6, 0.95), h * 0.1, w * 0.45, (1.0, 0.75, 0.4), 0.45)
    for _ in range(25):
        disc(img, r.uniform(0, w), r.uniform(0, h * 0.6), r.uniform(10, 40), (1.0, 0.85, 0.55), r.uniform(0.05, 0.2))
    return finish(blur(img, 2), seed=seed)


def scene_stars(w, h, pal, seed):
    r = np.random.default_rng(seed)
    img = vgrad(h, w, [(0, (0.01, 0.02, 0.06)), (0.75, (0.05, 0.08, 0.18)), (0.8, (0.02, 0.02, 0.03)), (1, (0.01, 0.01, 0.02))])
    x, y = grid(w, h)
    band = np.exp(-((y - 0.35 - (x - 0.5) * 0.5) / 0.12) ** 2)
    img += np.array([0.25, 0.22, 0.35]) * (band * 0.25)[..., None]
    for _ in range(1500):
        sx, sy = r.uniform(0, w), r.uniform(0, h * 0.78)
        b = r.uniform(0.2, 1) ** 3
        disc(img, sx, sy, r.uniform(0.8, 2.2), (0.95, 0.95, 1.0), b, soft=0.6)
    glow(img, w * 0.5, h * 0.8, w * 0.5, (0.9, 0.5, 0.3), 0.12)
    return finish(img, grain=0.025, seed=seed)


SCENES = dict(bokeh=scene_bokeh, sunset=scene_sunset, snow=scene_snow, lake=scene_lake,
              lanterns=scene_lanterns, golden=scene_golden, stars=scene_stars)

WARM = [(1.0, 0.62, 0.28), (1.0, 0.8, 0.5), (0.95, 0.28, 0.22), (0.35, 0.8, 0.5), (0.75, 0.85, 1.0)]
MIST = [(0.20, 0.26, 0.34), (0.62, 0.66, 0.70)]
DUSK = [(0.18, 0.14, 0.26), (0.78, 0.56, 0.52)]


# ---------------------------------------------------------------- the demo story
# (file, local time, tz, lat, lon, scene, palette, portrait?, live?)
PLAN = [
    ('IMG_0520', '2024-05-20 19:42:11', '+08:00', 31.2398, 121.4906, 'bokeh', WARM, False, True),
    ('IMG_0521', '2024-05-20 20:15:03', '+08:00', 31.2412, 121.4889, 'bokeh', WARM, True, False),
    ('IMG_0611', '2024-06-08 17:31:40', '+08:00', 31.2051, 121.4379, 'golden', None, True, False),
    ('IMG_0702', '2024-07-13 18:52:19', '+08:00', 30.2588, 120.1482, 'lake', DUSK, False, False),
    ('IMG_0703', '2024-07-13 19:20:55', '+08:00', 30.2547, 120.1427, 'sunset', None, False, True),
    ('IMG_0912', '2024-09-14 15:06:02', '+08:00', 31.3152, 120.6281, 'golden', None, False, False),
    ('IMG_1003', '2024-10-03 11:12:44', '+08:00', 24.4472, 118.0668, 'sunset', None, True, False),
    ('IMG_1004', '2024-10-04 18:40:31', '+08:00', 24.4501, 118.0702, 'sunset', None, False, False),
    ('IMG_1224', '2024-12-24 21:03:09', '+08:00', 31.2318, 121.4752, 'bokeh', WARM, True, True),
    ('IMG_1225', '2024-12-25 00:01:47', '+08:00', 31.2321, 121.4760, 'snow', None, False, False),
    ('IMG_0131', '2025-01-31 20:22:18', '+08:00', 45.7752, 126.6178, 'snow', None, True, False),
    ('IMG_0201', '2025-02-01 10:48:05', '+08:00', 45.7801, 126.6230, 'snow', None, False, False),
    ('IMG_0405', '2025-04-05 16:30:12', '+08:00', 30.6541, 104.0832, 'lanterns', None, False, False),
    ('IMG_0406', '2025-04-06 13:02:41', '+08:00', 30.6603, 104.0410, 'golden', None, True, False),
    ('IMG_0520b', '2025-05-20 20:20:00', '+08:00', 31.2050, 121.4380, 'bokeh', WARM, False, False),
    ('IMG_0716', '2025-07-16 06:12:30', '+08:00', 25.6950, 100.1650, 'lake', MIST, False, True),
    ('IMG_0717', '2025-07-17 22:41:09', '+08:00', 25.6091, 100.2672, 'stars', None, False, False),
    ('IMG_1001', '2025-10-01 09:15:22', '+08:00', 39.9163, 116.3972, 'lanterns', None, True, False),
    ('IMG_1002', '2025-10-02 17:55:48', '+08:00', 39.9254, 116.3967, 'sunset', None, False, False),
    ('IMG_0811', '2026-08-11 18:33:16', '+08:00', 36.0532, 120.3561, 'sunset', None, False, False),
    ('IMG_1107', '2026-11-07 19:47:33', '+08:00', 31.2049, 121.4377, 'golden', None, True, False),
    ('IMG_1128', '2026-11-28 22:10:05', '+08:00', 31.2400, 121.4900, 'snow', None, False, True),
]


def to_dms(v):
    v = abs(v)
    d = int(v)
    m = int((v - d) * 60)
    s = round(((v - d) * 60 - m) * 60 * 100)
    return ((d, 1), (m, 1), (s, 100))


def write_exif(im, when, tz, lat, lon):
    from PIL.TiffImagePlugin import IFDRational
    ex = im.getexif()
    ex[0x010F] = 'Apple'
    ex[0x0110] = 'iPhone 15 Pro'
    ex[0x0131] = 'demo'
    ex[0x0132] = when.replace('-', ':')
    exif_ifd = ex.get_ifd(0x8769)
    exif_ifd[0x9003] = when.replace('-', ':')  # DateTimeOriginal
    exif_ifd[0x9011] = tz                     # OffsetTimeOriginal
    exif_ifd[0x829D] = IFDRational(178, 100)  # FNumber
    exif_ifd[0x829A] = IFDRational(1, random.choice([60, 120, 250, 500]))
    exif_ifd[0x8827] = random.choice([50, 64, 125, 400, 800])
    exif_ifd[0x920A] = IFDRational(6765, 1000)
    exif_ifd[0xA405] = 24
    exif_ifd[0xA434] = 'iPhone 15 Pro back triple camera 6.765mm f/1.78'
    gps = ex.get_ifd(0x8825)
    gps[1] = 'N' if lat >= 0 else 'S'
    gps[2] = tuple(IFDRational(a, b) for a, b in to_dms(lat))
    gps[3] = 'E' if lon >= 0 else 'W'
    gps[4] = tuple(IFDRational(a, b) for a, b in to_dms(lon))
    gps[5] = 0
    gps[6] = IFDRational(random.randint(400, 6000), 100)
    return ex


def make_live(jpg, mov, seconds=2.6):
    if not shutil.which('ffmpeg'):
        return False
    # a gentle push-in + light breathing, to stand in for a real Live Photo
    vf = ("scale=1280:-2,zoompan=z='1.0+0.0009*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)'"
          ":d=1:s=1280x{h}:fps=30,eq=brightness='0.03*sin(2*PI*t/1.3)':eval=frame,format=yuv420p")
    with Image.open(jpg) as im:
        hh = int(round(1280 * im.height / im.width / 2) * 2)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-loop', '1', '-i', jpg, '-t', str(seconds),
           '-vf', vf.format(h=hh), '-c:v', 'libx264', '-crf', '24', '-an', mov]
    subprocess.run(cmd, check=True)
    return True


def main():
    os.makedirs(OUT, exist_ok=True)
    for i, (name, when, tz, lat, lon, scene, pal, portrait, live) in enumerate(PLAN):
        w, h = (1200, 1600) if portrait else (1600, 1200)
        im = SCENES[scene](w, h, pal or WARM, seed=100 + i)
        ex = write_exif(im, when, tz, lat, lon)
        path = os.path.join(OUT, name + '.JPG')
        im.save(path, quality=90, exif=ex)
        if live:
            make_live(path, os.path.join(OUT, name + '.MOV'))
        print('  ✓', name, scene, '(live)' if live else '')
    print('demo photos ->', OUT)


if __name__ == '__main__':
    main()
