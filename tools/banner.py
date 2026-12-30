# README için hareketli SVG bandı ve düğmeleri üretir. Yazılar yola çevrilir, böylece her yerde aynı görünür.
import math, sys, os
from fontTools.ttLib import TTFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
R = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); F = R + '/node_modules/@fontsource/grenze-gotisch/files/grenze-gotisch-%s-700-normal.woff2'; S = R + '/node_modules/@fontsource-variable/sofia-sans-condensed/files/sofia-sans-condensed-%s-wght-normal.woff2'
def load(p): return [TTFont(p % k) for k in ('latin', 'latin-ext')]
def inst(fs, w):
    from fontTools.varLib.instancer import instantiateVariableFont
    return [instantiateVariableFont(f, {'wght': w}) for f in fs]
G, U = load(F), inst(load(S), 600)
def text(fs, s, x, y, size, anchor='l', track=0):
    out, cx = [], 0
    for ch in s:
        f = next((f for f in fs if ord(ch) in f.getBestCmap()), fs[0]); n = f.getBestCmap().get(ord(ch)); k = size / f['head'].unitsPerEm
        if not n: cx += size * .3; continue
        out.append((f, n, cx, k)); cx += f['hmtx'][n][0] * k + track
    ox = x - (cx / 2 if anchor == 'm' else cx if anchor == 'r' else 0); d = ''
    for f, n, px, k in out:
        gs = f.getGlyphSet(); p = SVGPathPen(gs, ntos=lambda v: f'{v:.1f}'.rstrip('0').rstrip('.')); gs[n].draw(TransformPen(p, (k, 0, 0, -k, ox + px, y))); d += p.getCommands()
    return d, cx
def shade(h, k): r = [int(h[i:i + 2], 16) for i in (1, 3, 5)]; return '#' + ''.join('%02x' % max(0, min(255, int(v * k))) for v in r)
def cube(x, y, s, c, delay, amp, dur=5):
    a, b = s, s * .5; H = s * 1.5; top, l, r = c, shade(c, .62), shade(c, .4)
    g = f'<g><animateTransform attributeName="transform" type="translate" values="0 0;0 {-amp};0 0" keyTimes="0;.5;1" calcMode="spline" keySplines=".4 0 .6 1;.4 0 .6 1" dur="{dur}s" begin="{delay:.2f}s" repeatCount="indefinite"/>'
    return g + f'<path fill="{l}" d="M{x-a:.0f} {y:.0f}L{x:.0f} {y+b:.0f}V{y+b+H:.0f}L{x-a:.0f} {y+H:.0f}Z"/><path fill="{r}" d="M{x+a:.0f} {y:.0f}L{x:.0f} {y+b:.0f}V{y+b+H:.0f}L{x+a:.0f} {y+H:.0f}Z"/><path fill="{top}" d="M{x:.0f} {y-b:.0f}L{x+a:.0f} {y:.0f}L{x:.0f} {y+b:.0f}L{x-a:.0f} {y:.0f}Z"/></g>'
EMB_T = ['M60 8 108 34 60 60 12 34Z', 'M12 12 108 12 108 60 12 60Z']; EMB_L = ['M12 34 60 60 60 114 12 86Z', 'M12 60 60 60 60 108 12 108Z']; EMB_R = ['M108 34 60 60 60 114 108 86Z', 'M108 60 60 60 60 108 108 108Z']
def morph(v, fill): a, b = v; return f'<path fill="{fill}" d="{a}"><animate attributeName="d" dur="7s" repeatCount="indefinite" calcMode="spline" keyTimes="0;.42;.5;.92;1" keySplines="0 0 1 1;.7 0 .2 1;0 0 1 1;.7 0 .2 1" values="{a};{a};{b};{b};{a}"/></path>'
def banner():
    W, Hh = 1200, 460; o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {Hh}" width="{W}" height="{Hh}" role="img" aria-label="DraBornCraft2D: Dünyayı katla, koruyucuları yen">']
    o.append('<defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#071514"/><stop offset=".55" stop-color="#0e3a3a"/><stop offset="1" stop-color="#1d6a5c"/></linearGradient><radialGradient id="sun"><stop offset="0" stop-color="#ffd58a" stop-opacity=".95"/><stop offset=".28" stop-color="#ffb347" stop-opacity=".5"/><stop offset="1" stop-color="#ff8a3c" stop-opacity="0"/></radialGradient><linearGradient id="t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff0c4"/><stop offset=".5" stop-color="#ffb84d"/><stop offset="1" stop-color="#e2661f"/></linearGradient><linearGradient id="j" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b6ffe6"/><stop offset="1" stop-color="#14b48e"/></linearGradient><linearGradient id="a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffe2a0"/><stop offset=".5" stop-color="#ffb347"/><stop offset="1" stop-color="#e06a24"/></linearGradient><linearGradient id="sh" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>')
    d1, w1 = text(G, 'DraBornCraft', 0, 0, 118); d2, w2 = text(G, '2D', 0, 0, 84); x0 = (W - (w1 + w2 + 22 + 150)) / 2 + 150; y0 = 190
    o.append(f'<clipPath id="r"><rect width="{W}" height="{Hh}" rx="22"/></clipPath><clipPath id="tc"><path transform="translate({x0:.0f} {y0})" d="{d1}"/></clipPath></defs><g clip-path="url(#r)"><rect width="{W}" height="{Hh}" fill="url(#bg)"/><circle cx="1010" cy="330" r="330" fill="url(#sun)"><animate attributeName="r" values="310;350;310" dur="9s" repeatCount="indefinite"/></circle>')
    for i in range(34): # kıvılcımlar
        x, y, s, t = (i * 353) % W, 60 + (i * 197) % 300, 1.4 + i % 3, 6 + i % 5; o.append(f'<rect x="{x}" y="{y}" width="{s*2:.1f}" height="{s*2:.1f}" fill="{"#ffd58a" if i % 3 else "#8dffd6"}" opacity="0"><animate attributeName="opacity" values="0;.9;0" dur="{t}s" begin="{-i*.7:.1f}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 40;{(-1)**i*24} -70" dur="{t}s" begin="{-i*.7:.1f}s" repeatCount="indefinite"/></rect>')
    pal = ['#d7f1fb', '#a9dcf0', '#7ccf5a', '#58b347', '#3f9a45', '#2fbf9a', '#1f9d8b', '#e8b14c', '#d9973a', '#c9612c', '#8c3a24', '#3a4a4a']; s = 40; k = 0
    for row in range(5):
        for col in range(-1, 32):
            x = col * s + (row % 2) * s; y = 352 + row * s * .5
            if (col + row) % 2 if False else col % 2: continue
            c = pal[min(len(pal) - 1, max(0, int((x / W) * len(pal) + math.sin(col * 1.7 + row * 2.3) * .9)))]; h = 10 * math.sin(col * .55 + row) + 6 * math.sin(col * 1.3); o.append(cube(x, y - h, s, c, -((x / W) * 5 + row * .35), 9 + 5 * math.sin(col))); k += 1
    o.append(f'<g transform="translate({x0-158:.0f} {y0-112}) scale(1.15)"><g>{morph(EMB_T, "url(#a)")}{morph(EMB_L, "#24c79f")}{morph(EMB_R, "#123f42")}</g><path d="M26 62C38 44 50 40 62 42 78 44 90 52 98 58 88 60 84 64 80 70 72 80 48 82 26 62Z" fill="#06100f" stroke="#ffd58a" stroke-width="2.5" stroke-linejoin="round"/><circle cx="61" cy="61" r="13.5" fill="url(#a)"/><path d="M61 47c4 8 4 20 0 28-4-8-4-20 0-28Z" fill="#06100f"><animateTransform attributeName="transform" type="translate" values="0 0;5 0;-4 0;0 0" keyTimes="0;.3;.7;1" dur="6s" repeatCount="indefinite"/></path><path d="M20 52C34 34 52 30 70 32L104 46 68 39C50 37 34 42 20 52Z" fill="url(#a)"/></g>')
    o.append(f'<path transform="translate({x0+3:.0f} {y0+5})" d="{d1}" fill="#04100f" opacity=".55"/><path transform="translate({x0:.0f} {y0})" d="{d1}" fill="url(#t)"/><g clip-path="url(#tc)"><rect x="-260" y="60" width="220" height="180" fill="url(#sh)" transform="skewX(-18)"><animate attributeName="x" values="-260;1500;1500" keyTimes="0;.45;1" dur="6.5s" repeatCount="indefinite"/></rect></g>')
    o.append(f'<g transform="translate({x0+w1+20:.0f} {y0-8}) rotate(-8)"><path d="{d2}" fill="url(#j)"><animateTransform attributeName="transform" type="skewX" values="0;0;-26;-26;0" keyTimes="0;.42;.5;.92;1" dur="7s" repeatCount="indefinite"/></path></g>')
    d3, _ = text(U, 'Bir an 2.5D izometrik, bir an 2D kesit. Dünyayı katla, sekiz koruyucuyu yen.', W / 2, 262, 34, 'm'); o.append(f'<path d="{d3}" fill="#f3ead2"/></g></svg>'); return ''.join(o)
def button(label, sub, c1, c2, ink, icon):
    d, w = text(U, label, 78, 40, 30); d2, w2 = text(U, sub, 78, 63, 17); W = int(max(w, w2) + 110); return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W+8} 92" width="{W+8}" height="92" role="img" aria-label="{label}, {sub}"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{shade(c1,1.25)}"/><stop offset="1" stop-color="{c1}"/></linearGradient></defs><path d="M8 8H{W+8}V92H8Z" fill="{c2}"/><path d="M0 0H{W}V80H0Z" fill="{c2}"/><path d="M0 80 8 92H{W+8}L{W} 80ZM{W} 0 {W+8} 8V92L{W} 80Z" fill="{shade(c2,.7)}"/><path d="M0 0H{W}V80H0Z" fill="url(#g)"/><g fill="none" stroke="{ink}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" transform="translate(22 22)">{icon}</g><path d="{d}" fill="{ink}"/><path d="{d2}" fill="{ink}" opacity=".78"/></svg>'
def line():
    W = 1200; seg = ['#7ccf5a', '#2fbf9a', '#e8b14c', '#a9dcf0', '#c9612c', '#7fe6ff', '#2ee6c0', '#ffb347']; o = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} 26" width="{W}" height="26" role="presentation">']
    for i in range(40):
        x = 15 + i * 30; c = seg[i * len(seg) // 40]; o.append(f'<g transform="translate({x} 13)"><path fill="{c}" d="M0 -8 14 0 0 8 -14 0Z"><animateTransform attributeName="transform" type="scale" values="1 1;1 .1;1 1" dur="4s" begin="{-4+i*.1:.1f}s" repeatCount="indefinite"/></path></g>')
    return ''.join(o) + '</svg>'
O = R + '/docs/gorsel/'
open(O + 'bant.svg', 'w').write(banner()); open(O + 'cizgi.svg', 'w').write(line())
open(O + 'web.svg', 'w').write(button('Tarayıcıda oyna', 'Kurulum yok, hemen başla', '#ffb347', '#a04a12', '#2a1204', '<path d="M4 4 34 18 4 34Z"/>'))
open(O + 'apk.svg', 'w').write(button('Android için indir', 'İmzalı APK, sürüm 0.1', '#2ecfa2', '#0c5a49', '#03231c', '<path d="M18 2V24M8 15 18 25 28 15M3 34H33"/>'))
print({f: os.path.getsize(O + f) // 1024 for f in ('bant.svg', 'cizgi.svg', 'web.svg', 'apk.svg')}, 'KB')
