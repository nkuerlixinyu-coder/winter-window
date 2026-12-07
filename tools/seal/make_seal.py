# render a wax seal from a line-art stamp design: python make_seal.py <design.webp> <out.png>
import sys, math
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

src_path, out_path = sys.argv[1], sys.argv[2]
S = 1024                      # working size
OUT = 512
rng = np.random.default_rng(7)

# ---------- the design (dark lines on white) + a small heart the boy is peeking at ----------
d = Image.open(src_path).convert('L').resize((S, S), Image.LANCZOS)
# find the design's own outer circle (its extent) to map it into the stamp
arr = 1.0 - np.asarray(d, dtype=np.float32) / 255.0
ys, xs = np.nonzero(arr > 0.5)
cx0, cy0 = (xs.min() + xs.max()) / 2, (ys.min() + ys.max()) / 2
r0 = max(xs.max() - xs.min(), ys.max() - ys.min()) / 2

big = Image.new('L', (S * 2, S * 2), 0)
g = ImageDraw.Draw(big)
# heart in the empty half, left of the wall, at about the boy's eye line
hx, hy, hs = (cx0 - r0 * 0.56) * 2, (cy0 - r0 * 0.08) * 2, r0 * 0.24 * 2
pts = []
for i in range(0, 241):
    t = i / 240 * 2 * math.pi
    x = 16 * math.sin(t) ** 3
    y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
    a = -0.18
    X, Y = x / 17 * hs, -y / 17 * hs
    pts.append((hx + X * math.cos(a) - Y * math.sin(a), hy + X * math.sin(a) + Y * math.cos(a)))
g.line(pts, fill=255, width=int(S * 0.016), joint='curve')
heart = np.asarray(big.resize((S, S), Image.LANCZOS), dtype=np.float32) / 255.0
design = np.clip(arr + heart, 0, 1)

# ---------- geometry ----------
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
u, v = (xx - S / 2) / S, (yy - S / 2) / S
rr = np.sqrt(u * u + v * v)
th = np.arctan2(v, u)
ph = rng.uniform(0, 6.283, 6)
Rw = (0.468 + 0.010 * np.sin(3 * th + ph[0]) + 0.008 * np.sin(5 * th + ph[1]) + 0.006 * np.sin(8 * th + ph[2])
      + 0.004 * np.sin(13 * th + ph[3]) + 0.0025 * np.sin(23 * th + ph[4]))
Rs = 0.372                    # the pressed circle

# the design, placed into the pressed circle
scale = (2 * Rs * S * 0.985) / (2 * r0)
dimg = Image.fromarray((design * 255).astype(np.uint8))
dw = int(S * scale)
dimg = dimg.resize((dw, dw), Image.LANCZOS)
canvas = Image.new('L', (S, S), 0)
ox = int(S / 2 - cx0 * scale); oy = int(S / 2 - cy0 * scale)
canvas.paste(dimg, (ox, oy))
D = np.asarray(canvas, dtype=np.float32) / 255.0
Db = np.asarray(canvas.filter(ImageFilter.GaussianBlur(2.2)), dtype=np.float32) / 255.0
D = np.clip(np.maximum(D * 0.9, Db * 1.25), 0, 1)

def ss(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)

inside = 1 - ss(Rs - 0.004, Rs + 0.004, rr)
# wax body: thick in the middle, rolling off at the free edge
body = ss(Rw, Rw - 0.09, rr) ** 0.7
lip = np.exp(-((rr - Rs - 0.016) / 0.02) ** 2) * 0.55
h = body * 0.75 + lip
h = h * (1 - inside) + inside * (0.42 + 0.05 * (rr / Rs) ** 2 + D * 0.36)
# a little unevenness
n = rng.normal(0, 1, (S // 28, S // 28)).astype(np.float32)
n = np.asarray(Image.fromarray(((n * 20) + 128).clip(0, 255).astype(np.uint8)).resize((S, S), Image.BICUBIC), dtype=np.float32) / 255.0 - 0.5
h = h + n * 0.012 * body * (1 - inside)
def fblur(a, sig):
    r = int(sig * 3 + 1); ks = np.exp(-(np.arange(-r, r + 1) ** 2) / (2 * sig * sig)); ks /= ks.sum()
    for ax in (0, 1):
        a = sum(w * np.roll(a, k - r, axis=ax) for k, w in enumerate(ks))
    return a
hb = fblur(h.astype(np.float32), 1.1)

alpha = ss(Rw + 0.0016, Rw - 0.0016, rr)

# ---------- shading ----------
k = S * 0.045
gy, gx = np.gradient(hb * k)
N = np.stack([-gx, -gy, np.ones_like(gx)], -1)
N /= np.linalg.norm(N, axis=-1, keepdims=True)
L = np.array([-0.55, -0.62, 0.56]); L /= np.linalg.norm(L)
Hh = L + np.array([0, 0, 1.0]); Hh /= np.linalg.norm(Hh)
diff = np.clip(N @ L, 0, 1)
spec = np.clip(N @ Hh, 0, 1) ** 38
spec2 = np.clip(N @ Hh, 0, 1) ** 8
# occlusion inside the pressed bowl, near its wall
ao = 1 - 0.35 * inside * ss(Rs * 0.7, Rs, rr)

wax = np.array([0.44, 0.06, 0.065])
deep = np.array([0.20, 0.02, 0.025])
gold = np.array([0.86, 0.64, 0.32])
col = deep[None, None] + (wax - deep)[None, None] * (0.25 + 0.95 * diff[..., None])
col = col * ao[..., None]
col += spec[..., None] * np.array([1.0, 0.86, 0.78]) * 0.55 + spec2[..., None] * np.array([0.5, 0.12, 0.1]) * 0.12
# the raised design catches a little gold
gl = (D * inside)[..., None]
gcol = gold * (0.35 + 0.85 * diff[..., None]) + spec[..., None] * 0.7
col = col * (1 - gl * 0.55) + gcol * gl * 0.55
# the free edge is thinner: a touch translucent and darker
edge = ss(Rw - 0.03, Rw, rr)[..., None]
col = col * (1 - edge * 0.35)
col = np.clip(col, 0, 1)

rgba = np.dstack([col, alpha[..., None]])
img = Image.fromarray((rgba * 255).astype(np.uint8), 'RGBA').resize((OUT, OUT), Image.LANCZOS)
img.save(out_path, optimize=True)
print('saved', out_path, img.size)
