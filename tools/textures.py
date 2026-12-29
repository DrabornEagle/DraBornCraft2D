#!/usr/bin/env python3
"""DraBornCraft2D doku üreticisi. Bütün dokular burada, sıfırdan ve kesintisiz döşenecek şekilde üretilir.
Çıktı: public/tex/hd/<ad>.webp + <ad>_n.webp (512) ve public/packs/fhd/ (1024, Full HD paket).
_n dokusu: R,G = normal, B = pürüzlülük (0-.8) ya da >.86 ise ışıma maskesi."""
import sys, os, json, zlib
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from PIL import Image, ImageDraw, ImageFilter
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, zoom

S = 1024
OUT = os.path.join(os.path.dirname(__file__), '..', 'public')
yy, xx = np.mgrid[0:S, 0:S].astype(np.float32) / S

def rng(seed): return np.random.default_rng(seed)
def norm(a): return (a - a.min()) / (a.max() - a.min() + 1e-9)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def fbm(seed, beta=1.8, lo=1, hi=400, ax=1., ay=1.):
    """Spektral sentez: doğası gereği periyodik gürültü."""
    r = rng(seed)
    f = np.fft.rfft2(r.standard_normal((S, S)).astype(np.float32))
    ky = np.fft.fftfreq(S, 1 / S)[:, None] * ay; kx = np.fft.rfftfreq(S, 1 / S)[None, :] * ax
    k = np.sqrt(kx * kx + ky * ky); k[0, 0] = 1
    f *= k ** (-beta) * (k >= lo) * (k <= hi)
    a = np.fft.irfft2(f, s=(S, S)).astype(np.float32)
    a = (a - a.mean()) / a.std()
    return np.clip(a * .2 + .5, 0, 1)
def worley(seed, n, k=2, jitter=None, wx=0, wy=0, sx=1., sy=1.):
    r = rng(seed); p = r.random((n, 2))
    if jitter is not None:
        g = int(round(n ** .5)); gx, gy = np.meshgrid(np.arange(g), np.arange(g))
        off = (gy % 2) * .5 if jitter < .3 else 0
        p = np.stack([(gx + off + .5 + (r.random((g, g)) - .5) * jitter) / g, (gy + .5 + (r.random((g, g)) - .5) * jitter) / g], -1).reshape(-1, 2) % 1
    n = len(p)
    q = np.concatenate([p + [i, j] for i in (-1, 0, 1) for j in (-1, 0, 1)]) * [sx, sy]
    d, idx = cKDTree(q).query(np.stack([((xx + wx) % 1).ravel() * sx, ((yy + wy) % 1).ravel() * sy], -1), k=k, workers=1)
    return [d[:, i].reshape(S, S).astype(np.float32) * n ** .5 for i in range(k)], (idx[:, 0] % n).reshape(S, S)
def pick(seed, idx, lo=0., hi=1.):
    return (rng(seed).random(idx.max() + 1) * (hi - lo) + lo)[idx].astype(np.float32)
def ramp(t, *cols):
    c = np.array([[int(h[i:i + 2], 16) for i in (0, 2, 4)] for h in cols], np.float32) / 255
    t = np.clip(t, 0, 1) * (len(c) - 1); i = np.clip(t.astype(int), 0, len(c) - 2); f = (t - i)[..., None]
    return c[i] * (1 - f) + c[i + 1] * f
def mix(a, b, t): return a * (1 - t[..., None]) + b * t[..., None]
def col(h): return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], np.float32) / 255 * np.ones((S, S, 1), np.float32)

def strokes(seed, n, L, W, cols, ang=(-.5, .5), hv=.12):
    """Kısa fırça darbeleri: çim, saman, yosun. Döner: renk, yükseklik."""
    r = rng(seed); im = Image.new('RGB', (S, S), cols[0]); hm = Image.new('L', (S, S), 0)
    d, dh = ImageDraw.Draw(im), ImageDraw.Draw(hm)
    base = np.array([[int(h[i:i + 2], 16) for i in (1, 3, 5)] for h in cols], float)
    clump = fbm(seed + 9, 2.2, 1, 14)
    for i in range(n):
        x, y = r.random(2) * S; t = i / n
        a = r.uniform(*ang) - np.pi / 2; l = L * r.uniform(.6, 1.25); w = W * r.uniform(.7, 1.3)
        cl = clump[int(y), int(x)]
        ci = np.clip((t * .55 + cl * .6 + r.normal(0, hv)) * (len(base) - 1), 0, len(base) - 1.001)
        c0 = base[int(ci)] * (1 - ci % 1) + base[int(ci) + 1] * (ci % 1)
        dx, dy = np.cos(a), np.sin(a); bend = r.uniform(-.35, .35)
        mx, my = x + dx * l * .55 - dy * bend * l * .3, y + dy * l * .55 + dx * bend * l * .3
        tx, ty = x + dx * l - dy * bend * l, y + dy * l + dx * bend * l
        P = [(x - dy * w, y + dx * w), (mx - dy * w * .8, my + dx * w * .8), (tx, ty), (mx + dy * w * .8, my - dx * w * .8), (x + dy * w, y - dx * w)]
        for ox in (-S, 0, S):
            for oy in (-S, 0, S):
                if x + ox < -L * 2 or x + ox > S + L * 2 or y + oy < -L * 2 or y + oy > S + L * 2: continue
                Q = [(px + ox, py + oy) for px, py in P]
                d.polygon(Q, fill=tuple(int(v) for v in np.clip(c0 * .86, 0, 255)))
                d.polygon([Q[0], Q[1], Q[2], ((x + ox + mx + ox) / 2, (y + oy + my + oy) / 2)], fill=tuple(int(v) for v in np.clip(c0 * 1.1, 0, 255)))
                dh.polygon(Q, fill=int(70 + 180 * t))
    return np.asarray(im, np.float32) / 255, gaussian_filter(np.asarray(hm, np.float32) / 255, .8, mode='wrap')

def bricks(seed, rows, colsn, gap=.035, stag=.5, wob=.012):
    n1, n2 = fbm(seed + 1, 2, 1, 20) - .5, fbm(seed + 2, 2, 1, 20) - .5
    X, Y = (xx + n1 * wob * 2) % 1, (yy + n2 * wob * 2) % 1
    r = np.floor(Y * rows).astype(int) % rows; u = X * colsn + (r % 2) * stag
    c = np.floor(u).astype(int) % colsn; fu, fv = u % 1, (Y * rows) % 1
    asp = rows / colsn
    e = np.minimum(np.minimum(fu, 1 - fu) * asp, np.minimum(fv, 1 - fv))
    return ss(gap * .4, gap * 3.2, e), r * colsn + c

def cracked(seed, n, warp=.03, w=.09, jitter=None):
    a, b = (fbm(seed + 5, 2, 1, 30) - .5) * warp * 4, (fbm(seed + 6, 2, 1, 30) - .5) * warp * 4
    (f1, f2), i = worley(seed, n, 2, jitter, a, b)
    return ss(0, w * 4, f2 - f1), i, f1

def base_stone(seed, cols, n=26, amt=1.):
    e, i, f1 = cracked(seed, n); e2, i2, _ = cracked(seed + 40, n * 6, .02, .05)
    g = fbm(seed + 1, 1.5); fine = fbm(seed + 2, .9, 20)
    h = norm(e * .55 + pick(seed, i) * .28 + e2 * .12 + g * .42 + fine * .10)
    c = ramp(norm(h * .8 + pick(seed + 3, i) * .3 + (fine - .5) * .25), *cols) * (.72 + .28 * e[..., None])
    return c, h, .62 + .16 * (1 - g)

def ore(seed, cols, stone=('2f3a3f', '566268', '8a979a'), n=30, glow=0., size=.33):
    c, h, r = base_stone(77, stone)
    (f1, f2), i = worley(seed, n, 2); sz = pick(seed + 1, i, .4, 1.) * size
    a = np.maximum(0, 1 - f1 / sz)
    (g1, g2), j = worley(seed + 2, n * 9, 2)                     # yüzeyli külçeler
    m = ss(.02, .16, a - (1 - ss(0, .2, g2 - g1)) * .12)
    facet = pick(seed + 3, j)
    oc = ramp(np.clip(facet * .75 + (1 - g1) * .35, 0, 1), *cols)
    c = mix(c * (1 - ss(-.12, .1, a - .02)[..., None] * .35), oc, m); h = h * (1 - m) * .8 + m * (.75 + facet * .25) + 0
    r = r * (1 - m) + m * .22
    em = m * glow * (.55 + facet * .45)
    return c, h, r, em

def T_grass():
    c, h = strokes(1, 15000, 58, 4.2, ['#0f4a34', '#1a6e40', '#2f9447', '#5cb94a', '#a3dc5e'])
    fl = fbm(8, 2.2, 1, 12)[..., None]; return c * (.86 + fl * .3), h, .74, 0, 1.6
def T_dirt():
    g = fbm(11, 1.7); f = fbm(12, .8, 30); (a, b), i = worley(13, 240); s = pick(14, i, .12, .42)
    peb = ss(0, .14, s - a) * (pick(15, i) > .45)
    c = ramp(g * .75 + f * .3, '3a2118', '5b3524', '7d4c30', 'a3693f')
    c = mix(c, ramp(pick(16, i) * .6 + (1 - a) * .4, '6b5a4c', 'a08a72', 'cdb797'), peb)
    return c, norm(g * .5 + f * .16 + peb * (.6 - a)), .78, 0, 2.2
def T_stone(): return (*base_stone(21, ('39454c', '5c6b72', '8493a0', 'b4c0c6')), 0, 3.)
def T_ruin():
    b, i = bricks(31, 6, 4); c, h, r = base_stone(32, ('4a5450', '72807a', 'a3b0a2', 'cbd3c2'), 40)
    c = c * (.72 + pick(33, i)[..., None] * .4) * (.35 + .65 * b[..., None]); H = norm(b * .8 + h * .3)
    m = ss(.52, .68, fbm(34, 1.8, 2) + (1 - b) * .16); mc, mh = strokes(35, 9000, 24, 3, ['#154a34', '#2c7a45', '#63ad4d'])
    return mix(c, mc, m), norm(H + m * mh * .5), .72, 0, 3.
def T_sand():
    w = fbm(41, 2.4, 1, 10); r = np.sin((yy * 13 + (w - .5) * 3.2 + np.sin(xx * 2 * np.pi) * .35) * 2 * np.pi) * .5 + .5
    r = r ** 1.6; f = fbm(42, .5, 60); g = fbm(43, 2, 1, 20)
    return ramp(r * .42 + g * .5 + f * .14, 'b8662a', 'dd8f3c', 'f3b75a', 'ffdc94'), norm(r * .7 + g * .5 + f * .06), .7, 0, 1.5
def T_sandstone():
    w = (fbm(51, 2.2, 1, 24) - .5) * .09; r = rng(52).random(24); y = (yy + w) % 1 * 12
    i = np.floor(y).astype(int) % 12; e = ss(0, .16, np.minimum(y % 1, 1 - y % 1)); f = fbm(53, 1.1, 8, 400, .35, 1.)
    c = ramp(r[i] * .7 + f * .35, '8f4a26', 'c0713a', 'e39a55', 'f7c98a') * (.62 + .38 * e[..., None])
    return c, norm(e * .5 + r[i] * .5 + f * .3), .74, 0, 3.
def T_snow():
    g = fbm(61, 2.2, 1, 60); f = fbm(62, .4, 80); sp = (rng(63).random((S, S)) > .9992).astype(np.float32); sp = np.clip(gaussian_filter(sp, .8, mode='wrap') * 5, 0, 1)
    return np.clip(ramp(g * .9 + f * .12, '9fc4e2', 'cfe5f5', 'f1f9ff', 'ffffff') + sp[..., None] * .3, 0, 1), norm(g + f * .06), .5, 0, 1.4
def T_ice():
    e, i, _ = cracked(71, 18, .05, .035); e2, _, _ = cracked(72, 90, .05, .02); g = fbm(73, 2, 1, 40)
    c = ramp(g * .7 + pick(74, i) * .3, '1f6fa8', '45a5d6', '8bd8f2', 'd8f8ff'); cr = 1 - e * (.65 + .35 * e2)
    return np.clip(mix(c, col('f2fdff'), cr * .7), 0, 1), norm(e * .5 + g * .3 + e2 * .1), .1, 0, 1.2
def T_frostrock():
    c, h, r = base_stone(81, ('1d2c44', '34506e', '5a7d9c', '93b6cd')); m = ss(.55, .75, h * .6 + fbm(82, 1.6, 2) * .55)
    return mix(c, ramp(fbm(83, 1.5), 'c6e2f2', 'ffffff'), m * .85), h, .55, 0, 3.
def T_basalt():
    e, i, f1 = cracked(91, 49, .012, .06, .28); g = fbm(92, 1.3, 4); 
    c = ramp(pick(93, i) * .5 + g * .5, '15151b', '2a2a33', '45444e', '6b6670') * (.4 + .6 * e[..., None])
    return c, norm(e * .7 + pick(94, i) * .5 + g * .15), .58, 0, 3.4
def T_lava():
    e, i, f1 = cracked(101, 30, .06, .07); e2, _, _ = cracked(102, 120, .05, .03); g = fbm(103, 1.5, 3)
    hot = 1 - e; hot = np.clip(hot * 1.1 + (1 - e2) * .28 * (g > .5), 0, 1)
    c = ramp(g * .7, '140c0c', '2c1613', '4b2119'); c = mix(c, ramp(hot, 'c81e04', 'ff5a0a', 'ffb02e', 'fff2a6'), ss(.12, .6, hot))
    return c, norm(e + g * .3), .6, ss(.15, .7, hot), 3.
def T_ash():
    g = fbm(111, 1.8); f = fbm(112, .7, 40); (a, b), i = worley(113, 160); em = ss(0, .05, .07 - a) * (pick(114, i) > .55)
    c = ramp(g * .8 + f * .25, '241d1e', '40343a'[:6], '5d4d4c', '84706a'); c = mix(c, col('ff7a22'), em)
    return c, norm(g + f * .1), .76, em * .9, 2.
def T_marsh():
    c, h = strokes(121, 13000, 34, 4.4, ['#06302f', '#0c5650', '#17857a', '#3db99b', '#9af0c2'], (-3.1, 3.1))
    (a, b), i = worley(122, 90); em = ss(0, .07, .085 - a) * (pick(123, i) > .4); c = mix(c, col('7dffe0'), em)
    return c, h, .55, em, 1.8
def T_mud():
    g = fbm(131, 2.1, 1, 60); e, i, _ = cracked(132, 40, .06, .05); f = fbm(133, .9, 30)
    return ramp(g * .7 + e * .2 + f * .15, '1d2420', '33413a', '4f5f4c', '73805e'), norm(g * .6 + e * .3), .34, 0, 2.
def T_fungus():
    g = fbm(141, 1.6, 2, 200, .25, 1.6); (a, b), i = worley(142, 60); s = pick(143, i, .1, .38); sp = ss(0, .06, s - a)
    c = ramp(g, 'b8325e', 'e2587c', 'f58c96', 'ffc0a8'); return mix(c, col('ffeccb'), sp), norm(g * .3 + sp * .6), .45, sp * .35, 1.8
def T_voidstone():
    c, h, r = base_stone(151, ('081416', '10282b', '1c4144', '2f6462'), 20); e, i, _ = cracked(152, 9, .09, .02)
    v = np.clip(1 - e, 0, 1); return mix(c, ramp(v, 'a8431a', 'ff9a3c', 'ffe2a0'), ss(.3, .8, v)), h, .42, ss(.35, .85, v) * .9, 3.
def T_voidcrystal():
    (a, b), i = worley(161, 70, 2); fa = pick(162, i); e = ss(0, .14, b - a); g = fbm(163, 2, 1, 30)
    gx = pick(164, i, -1, 1) * xx + pick(165, i, -1, 1) * yy
    c = ramp(norm(fa * .5 + (gx % .3) * 1.2 + g * .4), '064a58', '0c98a0', '3fe6cf', 'd9ffe9') * (.6 + .4 * e[..., None])
    return c, norm(fa + gx * .5), .12, .55 * e * fa, 2.4
def plank(seed, cols, n=4):
    x = xx * n; i = np.floor(x).astype(int); r = rng(seed); off = r.random(n)[i]; e = ss(0, .05, np.minimum(x % 1, 1 - x % 1))
    cut = (yy + off) % 1; e = e * ss(0, .012, np.minimum(cut, 1 - cut)); w = fbm(seed + 1, 2, 1, 16)
    g = fbm(seed + 2, 1.2, 3, 400, 1., .06); ring = np.sin(((x % 1 - .5) * 3 + (w - .5) * 6 + off * 9) * 6) * .5 + .5
    return ramp(g * .55 + ring * .22 + r.random(n)[i] * .25, *cols) * (.35 + .65 * e[..., None]), norm(e * .7 + g * .35 + ring * .1), .56, 0, 2.6
def T_plank(): return plank(171, ('4f2c18', '7f4a26', 'b1713b', 'd99d5c'))
def T_bark():
    w = (fbm(181, 2.2, 1, 20) - .5) * .12; g = fbm(182, 1.1, 4, 300, 1., .12); (a, b), i = worley(183, 90, 2, None, w, 0, 3.4, 1.)
    e = ss(0, .5, b - a); return ramp(g * .5 + e * .4, '2b1a14', '4d3123', '765039', 'a27b58'), norm(e * .8 + g * .3), .8, 0, 3.6
def T_brick():
    b, i = bricks(191, 6, 3, .03); c, h, r = base_stone(192, ('56616a', '7e8b92', 'a9b5b8', 'd3dbd8'), 50)
    return c * (.7 + pick(193, i)[..., None] * .42) * (.32 + .68 * b[..., None]), norm(b + h * .22), .66, 0, 3.
def T_skygrass():
    c, h = strokes(201, 15000, 52, 4.4, ['#1f7a6d', '#3bab7c', '#86d57d', '#dcef8f', '#fff6c4']); return c, h, .7, 0, 1.6
def T_marble():
    w = fbm(211, 2, 1, 40); v = np.abs(np.sin((xx * 2 + yy * 3 + (w - .5) * 5) * np.pi)); v = ss(0, .16, v); b, i = bricks(212, 4, 2, .018, .5, 0)
    c = mix(col('c79a55'), ramp(w * .8 + pick(213, i) * .2, 'd8dfe2', 'f3f3ec', 'fffdf6'), v) * (.6 + .4 * b[..., None])
    return c, norm(b + v * .06), .2, 0, 1.8
def T_cobble():
    e, i, f1 = cracked(221, 64, .02, .11); g = fbm(222, 1.3, 4); return ramp(pick(223, i) * .6 + g * .4, '4d463f', '7d7265', 'a99c88', 'd4c7ab') * (.35 + .65 * e[..., None]), norm(e * (1.2 - f1 * .8) + g * .12), .64, 0, 3.4
def T_obsidian():
    (a, b), i = worley(231, 34); gx = pick(232, i, -1, 1) * xx + pick(233, i, -1, 1) * yy; g = fbm(234, 2.2, 1, 20)
    c = ramp(norm(pick(235, i) * .6 + gx + g * .4), '05080d', '0f1b26', '1f3a48', '4e7f86'); return c, norm(pick(236, i) + gx * 1.4), .08, 0, 1.6
def T_copper():
    b, i = bricks(241, 4, 4, .02, 0, 0); g = fbm(242, 1.6, 2); p = ss(.5, .72, g + (1 - b) * .2)
    fu, fv = (xx * 4) % 1, (yy * 4) % 1; riv = np.minimum.reduce([np.hypot(fu - u, fv - v) for u in (.13, .87) for v in (.13, .87)]); rv = ss(.055, .035, riv)
    c = mix(ramp(fbm(243, 1, 8) * .5 + pick(244, i) * .4, '7a3716', 'c3692c', 'f0a35c'), ramp(g, '1f7566', '5cc7a4'), p); return c * (.45 + .55 * b[..., None]) + rv[..., None] * .12, norm(b + rv * .5), .3, 0, 2.6
def T_tile():
    rows = 8; r = np.floor(yy * rows).astype(int); u = (xx * 8 + (r % 2) * .5); i = r * 8 + np.floor(u).astype(int) % 8; fu, fv = u % 1 - .5, (yy * rows) % 1
    e = ss(.0, .12, 1 - np.hypot(fu * 1.9, np.maximum(0, fv - .45) * 1.7)); g = fbm(251, 1.4, 4)
    return ramp(pick(252, i) * .45 + g * .4 + (1 - fv) * .15, '8f2b22', 'd1503a', 'f08455') * (.4 + .6 * e[..., None]), norm(e * (.4 + fv * .6) + g * .08), .5, 0, 3.
def T_oreCopper(): return (*ore(301, ('8c3d17', 'e07b35', 'ffc98a')), 3.)
def T_oreIron(): return (*ore(311, ('6f7f8c', 'c5d3da', 'ffffff'), n=26), 3.)
def T_oreAmber(): return (*ore(321, ('d86a00', 'ffb01f', 'fff0a0'), ('8f4a26', 'c0713a', 'e8a868'), 24, .7), 3.)
def T_oreFrost(): return (*ore(331, ('1da2ea', '7fe6ff', 'f0ffff'), ('1d2c44', '34506e', '6f93b0'), 24, .7), 3.)
def T_oreEmber(): return (*ore(341, ('d61a05', 'ff6a14', 'ffd34d'), ('15151b', '2a2a33', '565058'), 24, .95), 3.)
def T_orePrism(): return (*ore(351, ('0aa58f', '4dffd2', 'f4ffe0'), ('081416', '14363a', '2f6462'), 26, .95, .36), 3.)
def T_leaf():
    c, h = strokes(261, 5200, 78, 11, ['#123f2a', '#1f6b38', '#3f9a42', '#8acb52'], (-3.1, 3.1)); return c, h, .66, 0, 2.2

ORDER = ['grass', 'dirt', 'stone', 'ruin', 'sand', 'sandstone', 'snow', 'ice', 'frostrock', 'basalt', 'lava', 'ash', 'marsh', 'mud', 'fungus',
         'voidstone', 'voidcrystal', 'plank', 'bark', 'brick', 'skygrass', 'marble', 'cobble', 'obsidian', 'copper', 'tile',
         'oreCopper', 'oreIron', 'oreAmber', 'oreFrost', 'oreEmber', 'orePrism', 'leaf']

def build(name):
    c, h, r, em, k = globals()['T_' + name]()
    h = np.asarray(h, np.float32); cav = h - gaussian_filter(h, 14, mode='wrap')
    c = np.clip(c * (1 + np.clip(cav * .9, -.35, .3))[..., None], 0, 1)
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k * 9; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * k * 9
    l = np.sqrt(gx * gx + gy * gy + 1)
    r = np.ones((S, S)) * r; em = np.ones((S, S)) * em
    B = np.clip(r + (.5 - h) * .12, .04, 1) * .8; B = np.where(em > .12, .86 + .14 * np.clip(em, 0, 1), B)
    n = np.stack([.5 - gx / l * .5, .5 - gy / l * .5, B], -1)
    for d, s, q in ((f'{OUT}/tex/hd', 512, 84), (f'{OUT}/packs/fhd', 1024, 88)):
        os.makedirs(d, exist_ok=True)
        for suf, a in (('', c), ('_n', n)):
            im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8))
            if s != S: im = im.resize((s, s), Image.BOX)
            im.save(f'{d}/{name}{suf}.webp', quality=q, method=5)
    return name

if __name__ == '__main__':
    names = sys.argv[1:] or ORDER
    with ProcessPoolExecutor(4) as ex:
        for n in ex.map(build, names): print(n, end=' ', flush=True)
    json.dump(ORDER, open(f'{OUT}/tex/order.json', 'w'))
