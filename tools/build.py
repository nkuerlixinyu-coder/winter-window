"""
圣诞网站 · 素材构建脚本
=========================

把 photos/ 里的原图（JPG / HEIC / PNG）、实况（同名 .MOV）、视频，处理成网页能直接用的素材：

  · 读取 EXIF：拍摄时间（含时区）、GPS、相机与镜头参数
  · 实况照片：HEIC/JPG + 同名 MOV（或相同 ContentIdentifier）自动配对，视频转成 H.264 MP4
  · 生成 2400px 大图、720px 缩略图（WebP）、28px 模糊占位图、主色调
  · 按 GPS 聚类成“地点”，离线反查城市名（GeoNames 数据，不联网、不外传你们的位置）
  · 统计：张数、实况数、地点数、城市数、一起走过的公里数
  · 把网页里用到的每一个汉字裁进字体文件（几十 KB，而不是几十 MB）

用法（在 christmas 目录下）：
  python tools/build.py              # 处理 photos/（为空时用 photos-demo/ 示例）
  python tools/build.py --fonts      # 只重新裁剪字体（改了 content.js 的文字后用）
  python tools/build.py --force      # 忽略缓存，全部重做

可编辑：
  content/captions.json   每张照片的一句话 / 隐藏 / 收藏
  content/places.json     每个地点的名字（自动生成，可改成“第一次约会的咖啡馆”）
"""
import argparse, base64, hashlib, io, json, math, os, re, shutil, subprocess, sys, zipfile
from datetime import datetime, timezone, timedelta

try:
    sys.stdout.reconfigure(encoding='utf-8')
except Exception:
    pass

from PIL import Image, ImageOps

try:
    import pillow_heif
    pillow_heif.register_heif_opener()
    HEIF = True
except Exception:
    HEIF = False

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOOLS = os.path.join(ROOT, 'tools')
CACHE_DIR = os.path.join(TOOLS, '.cache')
MEDIA = os.path.join(ROOT, 'assets', 'media')
DATA = os.path.join(ROOT, 'data')
CONTENT = os.path.join(ROOT, 'content')

IMG_EXT = {'.jpg', '.jpeg', '.png', '.heic', '.heif', '.webp', '.tif', '.tiff'}
VID_EXT = {'.mov', '.mp4', '.m4v'}

FULL_EDGE = 2400
THUMB_EDGE = 720
LIVE_EDGE = 1440
VIDEO_EDGE = 1600
PLACE_RADIUS_KM = 0.8


def log(*a):
    print(*a, flush=True)


# ============================================================ metadata
def have(cmd):
    return shutil.which(cmd) is not None


EXIF_TAGS = ['DateTimeOriginal', 'SubSecTimeOriginal', 'OffsetTimeOriginal', 'OffsetTime', 'CreateDate', 'CreationDate',
             'MediaCreateDate', 'GPSLatitude', 'GPSLongitude', 'GPSAltitude', 'Make', 'Model', 'LensModel',
             'FocalLength', 'FocalLengthIn35mmFormat', 'FNumber', 'ExposureTime', 'ISO', 'ImageWidth',
             'ImageHeight', 'Orientation', 'ContentIdentifier', 'Duration', 'Rotation', 'FileModifyDate']


def read_meta_exiftool(files):
    """one exiftool call for everything → {abs path: dict}"""
    out = {}
    if not files:
        return out
    os.makedirs(CACHE_DIR, exist_ok=True)
    argfile = os.path.join(CACHE_DIR, 'exiftool-args.txt')
    with open(argfile, 'w', encoding='utf-8') as f:
        for t in EXIF_TAGS:
            f.write('-' + t + '\n')
        for p in files:
            f.write(p + '\n')
    r = subprocess.run(['exiftool', '-charset', 'filename=utf8', '-j', '-n', '-q', '-q', '-@', argfile],
                       capture_output=True)
    try:
        arr = json.loads(r.stdout.decode('utf-8', 'replace') or '[]')
    except json.JSONDecodeError:
        arr = []
    for d in arr:
        out[os.path.normcase(os.path.abspath(d.get('SourceFile', '')))] = d
    return out


def read_meta_pillow(path):
    d = {}
    try:
        with Image.open(path) as im:
            ex = im.getexif()
            d['Make'] = ex.get(0x010F)
            d['Model'] = ex.get(0x0110)
            e = ex.get_ifd(0x8769)
            d['DateTimeOriginal'] = e.get(0x9003) or ex.get(0x0132)
            d['OffsetTimeOriginal'] = e.get(0x9011)
            d['FNumber'] = float(e[0x829D]) if 0x829D in e else None
            d['ExposureTime'] = float(e[0x829A]) if 0x829A in e else None
            d['ISO'] = e.get(0x8827)
            d['FocalLength'] = float(e[0x920A]) if 0x920A in e else None
            d['FocalLengthIn35mmFormat'] = e.get(0xA405)
            d['LensModel'] = e.get(0xA434)
            g = ex.get_ifd(0x8825)
            if 2 in g and 4 in g:
                def dms(v):
                    return float(v[0]) + float(v[1]) / 60 + float(v[2]) / 3600
                lat, lon = dms(g[2]), dms(g[4])
                if g.get(1) == 'S':
                    lat = -lat
                if g.get(3) == 'W':
                    lon = -lon
                d['GPSLatitude'], d['GPSLongitude'] = lat, lon
                if 6 in g:
                    d['GPSAltitude'] = float(g[6])
    except Exception as err:
        log('   ! 读取 EXIF 失败', os.path.basename(path), err)
    return d


def read_meta_ffprobe(path):
    d = {}
    if not have('ffprobe'):
        return d
    r = subprocess.run(['ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', path], capture_output=True)
    try:
        fmt = json.loads(r.stdout.decode('utf-8', 'replace')).get('format', {})
    except Exception:
        return d
    tags = {k.lower(): v for k, v in (fmt.get('tags') or {}).items()}
    d['CreationDate'] = tags.get('com.apple.quicktime.creationdate')
    d['CreateDate'] = tags.get('creation_time')
    d['ContentIdentifier'] = tags.get('com.apple.quicktime.content.identifier')
    loc = tags.get('com.apple.quicktime.location.iso6709') or tags.get('location')
    if loc:
        m = re.match(r'([+-]\d+\.?\d*)([+-]\d+\.?\d*)', loc)
        if m:
            d['GPSLatitude'], d['GPSLongitude'] = float(m.group(1)), float(m.group(2))
    try:
        d['Duration'] = float(fmt.get('duration'))
    except Exception:
        pass
    d['Model'] = tags.get('com.apple.quicktime.model')
    return d


DT_RE = re.compile(r'(\d{4})[:\-](\d{2})[:\-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?\s*(Z|[+\-]\d{2}:?\d{2})?')


def parse_tz(s):
    if not s:
        return None
    if s == 'Z':
        return timezone.utc
    m = re.match(r'([+\-])(\d{2}):?(\d{2})', s)
    if not m:
        return None
    sign = 1 if m.group(1) == '+' else -1
    return timezone(sign * timedelta(hours=int(m.group(2)), minutes=int(m.group(3))))


def parse_dt(s, offset=None, default_tz=None, assume_utc=False):
    if not s or not isinstance(s, str):
        return None
    m = DT_RE.search(s)
    if not m:
        return None
    y, mo, d, h, mi, se = map(int, m.groups()[:6])
    if y < 1990:
        return None
    tz = parse_tz(m.group(7)) or parse_tz(offset)
    dt = datetime(y, mo, d, h, mi, se)
    if tz:
        return dt.replace(tzinfo=tz)
    if assume_utc:  # QuickTime CreateDate is UTC by spec
        return dt.replace(tzinfo=timezone.utc).astimezone(default_tz)
    return dt.replace(tzinfo=default_tz)


def fmt_exposure(d):
    parts = []
    f = d.get('FNumber')
    if f:
        parts.append('f/%s' % ('%.2f' % float(f)).rstrip('0').rstrip('.'))
    e = d.get('ExposureTime')
    if e:
        e = float(e)
        parts.append('1/%d s' % round(1 / e) if e < 1 else '%gs' % e)
    if d.get('ISO'):
        parts.append('ISO %s' % d['ISO'])
    return ' · '.join(parts)


def fmt_lens(d):
    f35 = d.get('FocalLengthIn35mmFormat')
    if f35:
        return '%dmm' % round(float(f35))
    f = d.get('FocalLength')
    if f:
        return '%.1fmm' % float(f)
    return ''


# ============================================================ geo
CN_ADMIN = {}
COUNTRY_CN = {
    'CN': '中国', 'JP': '日本', 'KR': '韩国', 'TH': '泰国', 'SG': '新加坡', 'MY': '马来西亚', 'VN': '越南',
    'ID': '印度尼西亚', 'PH': '菲律宾', 'US': '美国', 'GB': '英国', 'FR': '法国', 'IT': '意大利', 'ES': '西班牙',
    'DE': '德国', 'CH': '瑞士', 'AT': '奥地利', 'NL': '荷兰', 'AU': '澳大利亚', 'NZ': '新西兰', 'CA': '加拿大',
    'RU': '俄罗斯', 'TR': '土耳其', 'AE': '阿联酋', 'EG': '埃及', 'MV': '马尔代夫', 'LK': '斯里兰卡', 'IS': '冰岛',
    'NO': '挪威', 'FI': '芬兰', 'SE': '瑞典', 'DK': '丹麦', 'GR': '希腊', 'PT': '葡萄牙', 'CZ': '捷克', 'HU': '匈牙利',
    'KH': '柬埔寨', 'LA': '老挝', 'MM': '缅甸', 'NP': '尼泊尔', 'MN': '蒙古', 'HK': '中国香港', 'MO': '中国澳门', 'TW': '中国台湾',
}
CJK_RE = re.compile(r'^[一-鿿]+$')
# GeoNames sometimes only has a traditional / variant spelling
T2S = dict(zip('貴陽濱浜門廣東島灣蘭臺劉鄭漢遼寧瀋陽鎮縣區龍鳳愛華開關麗慶連亞', '贵阳滨滨门广东岛湾兰台刘郑汉辽宁沈阳镇县区龙凤爱华开关丽庆连亚'))


class Geo:
    def __init__(self):
        self.ok = False
        path = os.path.join(TOOLS, 'geo', 'cities1000.zip')
        if not os.path.exists(path):
            log('   · 没有找到 tools/geo/cities1000.zip，地点只显示坐标（可在 content/places.json 手动命名）')
            return
        import numpy as np
        self.np = np
        with zipfile.ZipFile(path) as z:
            text = z.read('cities1000.txt').decode('utf-8')
        rows = [l.split('\t') for l in text.splitlines() if l]
        self.rows = rows
        self.lat = np.array([float(r[4]) for r in rows])
        self.lon = np.array([float(r[5]) for r in rows])
        self.fcode = np.array([r[7] for r in rows])
        self.city_mask = np.isin(self.fcode, ['PPLC', 'PPLA', 'PPLA2'])
        self.ok = True

    def name_of(self, i):
        r = self.rows[i]
        alts = [a for a in r[3].split(',') if CJK_RE.match(a)]
        shi = [a[:-1] for a in alts if a.endswith('市') and len(a) >= 3]
        if shi:
            return min(shi, key=len)
        good = [a for a in alts if 2 <= len(a) <= 5 and not a.startswith('中国')]
        if good:
            return ''.join(T2S.get(ch, ch) for ch in good[0])
        return alts[0] if alts else r[1]

    def lookup(self, lat, lon):
        if not self.ok:
            return None
        np = self.np
        d = np.hypot(self.lat - lat, (self.lon - lon) * math.cos(math.radians(lat))) * 111.2
        w = np.where(np.isin(self.fcode, ['PPLC', 'PPLA']), 0.6, np.where(self.fcode == 'PPLA2', 1.0, 1e6))
        dm = d * w
        ci = int(np.argmin(dm))
        if dm[ci] > 150:
            ci = int(np.argmin(d))
        cc = self.rows[ci][8]
        return {'city': self.name_of(ci), 'country': COUNTRY_CN.get(cc, cc), 'cc': cc}


def haversine(a, b):
    R = 6371.0
    la1, lo1, la2, lo2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin((lo2 - lo1) / 2) ** 2
    return 2 * R * math.asin(min(1, math.sqrt(h)))


# ============================================================ media processing
def resized(im, edge):
    w, h = im.size
    s = min(1.0, edge / max(w, h))
    if s >= 1:
        return im.copy()
    return im.resize((max(1, round(w * s)), max(1, round(h * s))), Image.LANCZOS)


def hexc(c):
    return '#%02x%02x%02x' % tuple(int(v) for v in c[:3])


def palette(im):
    small = im.resize((64, 64), Image.BILINEAR)
    q = small.quantize(colors=6, method=Image.Quantize.MEDIANCUT)
    pal = q.getpalette()
    counts = sorted(q.getcolors(), reverse=True)
    cols = [tuple(pal[i * 3:i * 3 + 3]) for _, i in counts]

    def sat_val(c):
        mx, mn = max(c) / 255, min(c) / 255
        return (mx - mn) * (0.35 + mx)
    accent = max(cols, key=sat_val)
    px = list(small.convert('L').getdata())
    lum = sum(px) / len(px) / 255
    return [hexc(c) for c in cols], hexc(accent), round(lum, 3)


def still_outputs(im, outdir):
    im = im.convert('RGB')
    w, h = im.size
    os.makedirs(outdir, exist_ok=True)
    resized(im, FULL_EDGE).save(os.path.join(outdir, 'full.webp'), 'WEBP', quality=84, method=5)
    resized(im, THUMB_EDGE).save(os.path.join(outdir, 'thumb.webp'), 'WEBP', quality=78, method=5)
    tiny = resized(im, 28)
    buf = io.BytesIO()
    tiny.save(buf, 'WEBP', quality=55)
    lqip = 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()
    cols, accent, lum = palette(im)
    return dict(w=w, h=h, lqip=lqip, colors=cols, accent=accent, lum=lum)


def transcode(src, dst, edge, crf=23):
    if not have('ffmpeg'):
        shutil.copyfile(src, dst.rsplit('.', 1)[0] + os.path.splitext(src)[1].lower())
        return False
    vf = 'scale=%d:%d:force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2' % (edge, edge)
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-threads', '4', '-i', src, '-map', '0:v:0', '-map', '0:a:0?', '-map_metadata', '-1', '-vf', vf,
           '-c:v', 'libx264', '-preset', 'medium', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-profile:v', 'high',
           '-movflags', '+faststart', '-c:a', 'aac', '-b:a', '96k', dst]
    r = subprocess.run(cmd, capture_output=True)
    if r.returncode != 0:
        log('   ! 视频转码失败（先放原视频，有的手机可能放不了）', os.path.basename(src), r.stderr.decode('utf-8', 'replace')[-300:])
        # the page then points at the original file: it has to be there
        try:
            os.remove(dst)
        except OSError:
            pass
        shutil.copyfile(src, dst.rsplit('.', 1)[0] + os.path.splitext(src)[1].lower())
        return False
    return True


def video_frame(src, at=0.4):
    if not have('ffmpeg'):
        return None
    r = subprocess.run(['ffmpeg', '-loglevel', 'error', '-ss', str(at), '-i', src, '-frames:v', '1', '-f', 'image2pipe',
                        '-vcodec', 'png', '-'], capture_output=True)
    if r.returncode != 0 or not r.stdout:
        return None
    return Image.open(io.BytesIO(r.stdout))


def sig(path):
    st = os.stat(path)
    return '%d-%d' % (st.st_size, int(st.st_mtime))


def stable_id(rel):
    return hashlib.sha1(rel.replace('\\', '/').lower().encode('utf-8')).hexdigest()[:10]


def load_json(path, default):
    try:
        with open(path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except Exception:
        return default


def save_json(path, obj):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)


# ============================================================ main build
def build_media(src_dir, demo, default_tz, force):
    log('▸ 扫描', os.path.relpath(src_dir, ROOT))
    files = []
    for base, _, names in os.walk(src_dir):
        for n in names:
            if n.startswith('.'):
                continue
            ext = os.path.splitext(n)[1].lower()
            if ext in IMG_EXT or ext in VID_EXT:
                files.append(os.path.join(base, n))
    files.sort()
    if not files:
        return None
    stills = [f for f in files if os.path.splitext(f)[1].lower() in IMG_EXT]
    videos = [f for f in files if os.path.splitext(f)[1].lower() in VID_EXT]
    if any(f.lower().endswith(('.heic', '.heif')) for f in stills) and not HEIF:
        log('   ! 有 HEIC 照片，但缺少 pillow-heif：请先运行  pip install pillow-heif')

    # Apple edited copies (IMG_E1234) replace their originals
    stems = {os.path.splitext(os.path.basename(f))[0].upper(): f for f in stills}
    drop = set()
    for s in stems:
        m = re.match(r'^IMG_E(\d+)$', s)
        if m and ('IMG_' + m.group(1)) in stems:
            drop.add(stems['IMG_' + m.group(1)])
    stills = [f for f in stills if f not in drop]

    meta = read_meta_exiftool(files) if have('exiftool') else {}
    if not meta:
        log('   · 未检测到 exiftool，使用内置读取（HEIC/MOV 的部分信息可能缺失）')

    def M(path):
        d = meta.get(os.path.normcase(os.path.abspath(path)))
        if d is None:
            d = read_meta_ffprobe(path) if os.path.splitext(path)[1].lower() in VID_EXT else read_meta_pillow(path)
        return d

    # ---- pair live photos: same folder + same stem, or same ContentIdentifier
    vid_by_key = {}
    vid_by_cid = {}
    for v in videos:
        vid_by_key[(os.path.dirname(v).lower(), os.path.splitext(os.path.basename(v))[0].upper())] = v
        cid = M(v).get('ContentIdentifier')
        if cid:
            vid_by_cid[cid] = v
    used_vids = set()
    entries = []
    for s in stills:
        stem = os.path.splitext(os.path.basename(s))[0].upper()
        v = vid_by_key.get((os.path.dirname(s).lower(), stem))
        if not v:
            m = re.match(r'^IMG_E(\d+)$', stem)
            if m:
                v = vid_by_key.get((os.path.dirname(s).lower(), 'IMG_' + m.group(1)))
        if not v:
            cid = M(s).get('ContentIdentifier')
            v = vid_by_cid.get(cid) if cid else None
        if v:
            used_vids.add(v)
        entries.append(('live' if v else 'photo', s, v))
    for v in videos:
        if v not in used_vids:
            entries.append(('video', v, v))

    captions_path = os.path.join(CONTENT, 'demo-captions.json' if demo else 'captions.json')
    captions = load_json(captions_path, {})
    cache_path = os.path.join(CACHE_DIR, 'media-%s.json' % ('demo' if demo else 'real'))
    cache = {} if force else load_json(cache_path, {})
    new_cache = {}

    # ---- phase 1: heavy media work, in parallel (HEIC decode / WebP encode / ffmpeg)
    from concurrent.futures import ThreadPoolExecutor
    jobs = []
    for kind, still, vid in entries:
        rel = os.path.relpath(still, src_dir).replace(os.sep, '/')
        mid = stable_id(('demo/' if demo else '') + rel)
        outdir = os.path.join(MEDIA, mid)
        signature = sig(still) + ('|' + sig(vid) if vid and vid != still else '')
        jobs.append((kind, still, vid, rel, mid, outdir, signature))

    def work(job):
        kind, still, vid, rel, mid, outdir, signature = job
        c = cache.get(rel)
        if c and c.get('sig') == signature and os.path.exists(os.path.join(outdir, 'thumb.webp')):
            return c['info'], True
        try:
            if kind == 'video':
                frame = video_frame(still) or Image.new('RGB', (1280, 720), (20, 20, 30))
                info = still_outputs(frame, outdir)
            else:
                with Image.open(still) as im:
                    im = ImageOps.exif_transpose(im)
                    info = still_outputs(im, outdir)
        except Exception as err:
            log('   ! 无法处理', rel, err)
            return None, False
        if vid:
            ok = transcode(vid, os.path.join(outdir, 'motion.mp4'), LIVE_EDGE if kind == 'live' else VIDEO_EDGE,
                           crf=22 if kind == 'live' else 24)
            info['video'] = 'motion.mp4' if ok else 'motion' + os.path.splitext(vid)[1].lower()
            vd = M(vid)
            if vd.get('Duration'):
                try:
                    info['dur'] = round(float(vd['Duration']), 2)
                except Exception:
                    pass
        return info, False

    workers = max(2, min(12, (os.cpu_count() or 4) // 2))
    results = {}
    done_n = 0
    with ThreadPoolExecutor(max_workers=workers) as ex:
        for job, res in zip(jobs, ex.map(work, jobs)):
            results[job[3]] = res
            done_n += 1
            if not res[1]:
                log('   ▸ [%d/%d] %s %s' % (done_n, len(jobs), job[3], {'live': '实况', 'video': '视频'}.get(job[0], '')))
    log('   · 处理完成 %d 项（%d 项来自缓存）' % (len(jobs), sum(1 for r in results.values() if r[1])))

    items = []
    for kind, still, vid, rel, mid, outdir, signature in jobs:
        info, _ = results.get(rel, (None, False))
        if info is None:
            continue
        d = M(still)
        new_cache[rel] = {'sig': signature, 'info': info}

        # ---- time
        vd = M(vid) if vid else {}
        t = (parse_dt(d.get('DateTimeOriginal'), d.get('OffsetTimeOriginal') or d.get('OffsetTime'), default_tz)
             or parse_dt(d.get('CreationDate'), None, default_tz)
             or parse_dt(vd.get('CreationDate'), None, default_tz)
             or parse_dt(d.get('CreateDate'), d.get('OffsetTime'), default_tz, assume_utc=kind == 'video')
             or parse_dt(d.get('MediaCreateDate'), None, default_tz, assume_utc=True))
        guessed = False
        if t is None:
            t = datetime.fromtimestamp(os.path.getmtime(still), default_tz)
            guessed = True

        # ---- gps
        lat, lon = d.get('GPSLatitude'), d.get('GPSLongitude')
        if (lat is None or lon is None) and vd:
            lat, lon = vd.get('GPSLatitude'), vd.get('GPSLongitude')
        try:
            lat, lon = float(lat), float(lon)
            if abs(lat) < 1e-6 and abs(lon) < 1e-6:
                lat = lon = None
        except (TypeError, ValueError):
            lat = lon = None
        alt = d.get('GPSAltitude')

        cap = captions.get(rel) or {}
        if rel not in captions:
            captions[rel] = {'note': '', 'title': '', 'star': False, 'hide': False}
        if cap.get('hide'):
            continue
        base_url = 'assets/media/%s/' % mid
        it = {
            'id': mid, 'kind': kind, 'file': os.path.basename(still),
            'src': base_url + 'full.webp', 'thumb': base_url + 'thumb.webp',
            'w': info['w'], 'h': info['h'], 'lqip': info['lqip'],
            'colors': info['colors'], 'accent': info['accent'], 'lum': info['lum'],
            't': t.isoformat(), 'ts': int(t.timestamp() * 1000), 'tz': t.strftime('%z')[:3] + ':' + t.strftime('%z')[3:],
            'guessed': guessed,
            'lat': round(lat, 6) if lat is not None else None,
            'lon': round(lon, 6) if lon is not None else None,
            'alt': round(float(alt)) if isinstance(alt, (int, float)) else None,
            'cam': ' '.join(x for x in [d.get('Model') or vd.get('Model') or ''] if x).strip(),
            'lens': fmt_lens(d), 'exp': fmt_exposure(d),
            'title': cap.get('title', ''), 'note': cap.get('note', ''), 'star': bool(cap.get('star')),
        }
        if info.get('video'):
            it['video'] = base_url + info['video']
        if info.get('dur'):
            it['dur'] = info['dur']
        items.append(it)

    save_json(cache_path, new_cache)
    if not demo or not os.path.exists(captions_path):
        captions = {'_说明': '每张照片可写一句话(note)、标题(title)，star=收藏(会更常出现)，hide=不展示', **{k: v for k, v in captions.items() if k != '_说明'}}
        save_json(captions_path, captions)
    items.sort(key=lambda x: x['ts'])
    return items


def build_places(items, demo):
    geo = Geo()
    places_path = os.path.join(CONTENT, 'demo-places.json' if demo else 'places.json')
    named = load_json(places_path, [])
    if isinstance(named, dict):
        named = named.get('places', [])
    clusters = []
    for it in items:
        if it['lat'] is None:
            it['place'] = -1
            continue
        p = (it['lat'], it['lon'])
        best, bd = None, 1e9
        for c in clusters:
            dd = haversine(p, (c['lat'], c['lon']))
            if dd < bd:
                best, bd = c, dd
        if best and bd <= PLACE_RADIUS_KM:
            n = len(best['items'])
            best['lat'] = (best['lat'] * n + p[0]) / (n + 1)
            best['lon'] = (best['lon'] * n + p[1]) / (n + 1)
            best['items'].append(it)
        else:
            clusters.append({'lat': p[0], 'lon': p[1], 'items': [it]})

    out = []
    changed = False
    for i, c in enumerate(clusters):
        entry, bd = None, 1e9
        for e in named:
            try:
                dd = haversine((c['lat'], c['lon']), (float(e['lat']), float(e['lon'])))
            except Exception:
                continue
            if dd < bd:
                entry, bd = e, dd
        if entry is None or bd > 0.6:
            g = geo.lookup(c['lat'], c['lon']) or {}
            entry = {'lat': round(c['lat'], 5), 'lon': round(c['lon'], 5),
                     'name': '', 'city': g.get('city', ''), 'country': g.get('country', '')}
            named.append(entry)
            changed = True
        city = entry.get('city') or ''
        country = entry.get('country') or ''
        name = entry.get('name') or city or ('%.3f, %.3f' % (c['lat'], c['lon']))
        for it in c['items']:
            it['place'] = i
        ts = [it['ts'] for it in c['items']]
        out.append({'id': i, 'name': name, 'city': city, 'country': country,
                    'lat': round(c['lat'], 5), 'lon': round(c['lon'], 5),
                    'count': len(c['items']), 'first': min(ts), 'last': max(ts),
                    'cover': max(c['items'], key=lambda x: (x['star'], x['kind'] == 'live', -abs(x['lum'] - 0.45)))['id']})
    if changed or not os.path.exists(places_path):
        save_json(places_path, named)
    return out


def build_stats(items, places):
    visits = []
    for it in items:
        if it['place'] < 0:
            continue
        if not visits or visits[-1]['place'] != it['place']:
            visits.append({'place': it['place'], 't0': it['ts'], 't1': it['ts']})
        else:
            visits[-1]['t1'] = it['ts']
    km = 0.0
    for a, b in zip(visits, visits[1:]):
        pa, pb = places[a['place']], places[b['place']]
        km += haversine((pa['lat'], pa['lon']), (pb['lat'], pb['lon']))
    cities = {p['city'] or p['name'] for p in places}
    return visits, {
        'photos': sum(1 for i in items if i['kind'] != 'video'),
        'lives': sum(1 for i in items if i['kind'] == 'live'),
        'videos': sum(1 for i in items if i['kind'] == 'video'),
        'places': len(places), 'cities': len(cities), 'km': round(km),
        'first': items[0]['ts'] if items else None, 'last': items[-1]['ts'] if items else None,
    }


# ============================================================ fonts
FONTS = [
    # (source, out, family, weight, style, scope)
    ('NotoSerifSC-Light.otf', 'serif-300.woff2', 'XSerif', 300, 'normal', 'cjk'),
    ('NotoSerifSC-Regular.otf', 'serif-400.woff2', 'XSerif', 400, 'normal', 'cjk'),
    ('NotoSerifSC-SemiBold.otf', 'serif-600.woff2', 'XSerif', 600, 'normal', 'cjk'),
    ('LXGWWenKai-Regular.ttf', 'kai-400.woff2', 'XKai', 400, 'normal', 'cjk'),
    ('LongCang-Regular.ttf', 'hand-400.woff2', 'XHand', 400, 'normal', 'cjk'),
    ('Sacramento-Regular.ttf', 'script-400.woff2', 'XScript', 400, 'normal', 'latin'),
    ('CormorantGaramond.ttf', 'display.woff2', 'XDisplay', '300 700', 'normal', 'latin'),
    ('CormorantGaramond-Italic.ttf', 'display-italic.woff2', 'XDisplay', '300 700', 'italic', 'latin'),
    ('IBMPlexMono-Light.ttf', 'mono-300.woff2', 'XMono', 300, 'normal', 'latin'),
    ('IBMPlexMono-Regular.ttf', 'mono-400.woff2', 'XMono', 400, 'normal', 'latin'),
]
BASE_PUNCT = '，。、！？：；“”‘’（）《》〈〉【】—…·～「」『』 ０１２３４５６７８９'
LATIN = ''.join(chr(c) for c in range(0x20, 0x7F)) + ''.join(chr(c) for c in range(0xA0, 0x100)) + '‘’“”–—…·•°′″→←↑↓×♥♡★☆✦✧◎'


def collect_text():
    chars = set()
    paths = [os.path.join(ROOT, 'index.html')]
    intro = os.path.join(ROOT, 'intro', 'index.html')   # the public copy's introduction page uses the same fonts
    if os.path.exists(intro):
        paths.append(intro)
    for d in ('js', 'data'):
        p = os.path.join(ROOT, d)
        if os.path.isdir(p):
            paths += [os.path.join(p, f) for f in os.listdir(p) if f.endswith('.js')]
    for p in paths:
        try:
            with open(p, 'r', encoding='utf-8') as f:
                chars |= set(f.read())
        except Exception:
            pass
    return chars


def build_fonts():
    src_dir = os.path.join(TOOLS, 'fonts-src')
    out_dir = os.path.join(ROOT, 'assets', 'fonts')
    os.makedirs(out_dir, exist_ok=True)
    chars = collect_text()
    cjk = {c for c in chars if ord(c) >= 0x2E80} | set(BASE_PUNCT)
    text_cjk = ''.join(sorted(cjk)) + LATIN
    text_latin = LATIN + ''.join(sorted(c for c in chars if 0x100 <= ord(c) < 0x2E80))
    log('▸ 裁剪字体：%d 个汉字/符号' % len(cjk))
    css = ['/* generated by tools/build.py — 网页用到的字才会被打包进来 */']
    for src, out, fam, weight, style, scope in FONTS:
        sp = os.path.join(src_dir, src)
        op = os.path.join(out_dir, out)
        if not os.path.exists(sp):
            if not os.path.exists(op):
                log('   ! 缺少字体', src, '（跳过，网页会用系统字体代替）')
                continue
            # no source font (e.g. a fresh copy from GitHub): keep the cut that is already there
            log('   ! 缺少字体', src, '（沿用现有的 %s；新写的字可能会用系统字体显示，下载方法见 tools/dl.txt）' % out)
        else:
            cut_font(sp, op, text_cjk if scope == 'cjk' else text_latin)
            log('   · %-22s %6.1f KB' % (out, os.path.getsize(op) / 1024))
        # ?v=… changes whenever the cut changes, so a phone that saved the old font (offline copy) fetches the new one
        with open(op, 'rb') as fh:
            ver = hashlib.sha1(fh.read()).hexdigest()[:8]
        css.append("@font-face{font-family:'%s';src:url('../assets/fonts/%s?v=%s') format('woff2');font-weight:%s;font-style:%s;font-display:swap}"
                   % (fam, out, ver, weight, style))
    os.makedirs(os.path.join(ROOT, 'css'), exist_ok=True)
    with open(os.path.join(ROOT, 'css', 'fonts.css'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(css) + '\n')


def cut_font(sp, op, text):
    """subset one source font to the given characters, saved as woff2"""
    from fontTools import subset
    from fontTools.ttLib import TTFont
    opts = subset.Options()
    opts.flavor = 'woff2'
    opts.layout_features = ['*']
    opts.name_IDs = ['*']
    opts.notdef_outline = True
    opts.hinting = False
    opts.desubroutinize = True
    font = TTFont(sp, lazy=False)
    sub = subset.Subsetter(opts)
    sub.populate(text=text)
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(op)


# ============================================================ entry
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--src', help='照片目录（默认 photos/，为空则用 photos-demo/）')
    ap.add_argument('--tz', default='+08:00', help='照片没有时区信息时假定的时区，默认 +08:00')
    ap.add_argument('--fonts', action='store_true', help='只重新裁剪字体')
    ap.add_argument('--force', action='store_true', help='忽略缓存')
    ap.add_argument('--coarse', action='store_true', help='公开部署用：坐标只保留到约 1 公里，去掉海拔')
    a = ap.parse_args()

    if not a.fonts:
        default_tz = parse_tz(a.tz) or timezone(timedelta(hours=8))
        src = a.src and os.path.abspath(a.src)
        demo = False
        if not src:
            real = os.path.join(ROOT, 'photos')
            has_real = os.path.isdir(real) and any(
                os.path.splitext(n)[1].lower() in IMG_EXT | VID_EXT for _, _, ns in os.walk(real) for n in ns)
            src = real if has_real else os.path.join(ROOT, 'photos-demo')
            demo = not has_real
        items = build_media(src, demo, default_tz, a.force) or []
        places = build_places(items, demo)
        visits, stats = build_stats(items, places)
        if a.coarse:
            # precise GPS can point at someone's front door; keep only ~1 km
            for it in items:
                if it.get('lat') is not None:
                    it['lat'], it['lon'] = round(it['lat'], 2), round(it['lon'], 2)
                it['alt'] = None
            for p in places:
                p['lat'], p['lon'] = round(p['lat'], 2), round(p['lon'], 2)
            log('▸ --coarse：坐标已模糊到约 1 公里')
        os.makedirs(DATA, exist_ok=True)
        payload = {'demo': demo, 'coarse': bool(a.coarse), 'built': datetime.now().isoformat(timespec='seconds'),
                   'items': items, 'places': places, 'visits': visits, 'stats': stats}
        with open(os.path.join(DATA, 'memories.js'), 'w', encoding='utf-8') as f:
            f.write('/* generated by tools/build.py — 不要手改，改 content/*.json 后重新运行 */\n')
            f.write('window.MEMORIES = ')
            json.dump(payload, f, ensure_ascii=False, separators=(',', ':'))
            f.write(';\n')
        # clean media folders that are no longer referenced
        keep = {it['id'] for it in items}
        if os.path.isdir(MEDIA):
            for d in os.listdir(MEDIA):
                if d not in keep:
                    shutil.rmtree(os.path.join(MEDIA, d), ignore_errors=True)
        log('▸ %d 张照片 · %d 段实况 · %d 个视频 · %d 个地点 · %d 座城市 · %d 公里'
            % (stats['photos'], stats['lives'], stats['videos'], stats['places'], stats['cities'], stats['km']))
    build_fonts()
    log('✓ 完成')


if __name__ == '__main__':
    main()
