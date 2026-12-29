#!/usr/bin/env python3
"""DraBornCraft2D özgün müzikleri. Besteler bu dosyada nota olarak yazılıdır.
Orkestra örnekleri: MuseScore General (MIT). Braam, darbe ve yükselişler burada sentezlenir.
Her dosya = döngü uzunluğu + kuyruk; oyun bir sonraki kopyayı tam döngü anında üst üste başlatır."""
import sys, os, json, subprocess, tempfile
import numpy as np, mido
from scipy.signal import fftconvolve, butter, sosfilt
from scipy.io import wavfile
from concurrent.futures import ProcessPoolExecutor
SF = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'; SR = 44100; TAIL = 4.0
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'music')
MIN = [0, 2, 3, 5, 7, 8, 10]; HMIN = [0, 2, 3, 5, 7, 8, 11]; DOR = [0, 2, 3, 5, 7, 9, 10]; LYD = [0, 2, 4, 6, 7, 9, 11]; MAJ = [0, 2, 4, 5, 7, 9, 11]
PHD = [0, 1, 4, 5, 7, 8, 10]; PHR = [0, 1, 3, 5, 7, 8, 10]
P = dict(strings=48, slow=49, trem=44, pizz=45, choir=52, ooh=53, brass=61, horn=60, trumpet=56, trombone=57, tuba=58, timp=47, taiko=116, harp=46, flute=73,
         shaku=77, oboe=68, santur=15, celesta=8, box=10, bells=14, drive=29, dist=30, sbass=38, organ=19, bass=43, cello=42, violin=40, kalimba=108, pad=89, pad2=91, marimba=12, sitar=104, piano=0, eh=69)

class Song:
    def __init__(s, bpm, root, scale, beats, prog, bars):
        s.bpm, s.root, s.scale, s.beats, s.prog, s.bars = bpm, root, scale, beats, prog, bars
        s.ev, s.fx, s.ch, s.r = [], [], {}, np.random.default_rng(int(bpm * 7 + root))
    def n(s, deg, oct=0): return s.root + s.scale[deg % 7] + 12 * (deg // 7 + oct)
    def chan(s, inst, vol=100, pan=64):
        if inst not in s.ch: s.ch[inst] = ([c for c in range(16) if c != 9][len(s.ch)], P[inst], vol, pan)
        return s.ch[inst][0]
    def add(s, inst, note, t, d, v=90): s.ev.append((s.ch[inst][0], int(note), t + s.r.normal(0, .006), max(.05, d), int(np.clip(v + s.r.normal(0, 4), 1, 127))))
    def drum(s, note, t, v=100): s.ev.append((9, note, t + s.r.normal(0, .004), .2, int(np.clip(v + s.r.normal(0, 5), 1, 127))))
    def chord(s, bar): return s.prog[bar % len(s.prog)]
    # --- düzenleme kalıpları
    def pads(s, inst, b0, b1, oct=0, v=70, voic=(0, 2, 4)):
        for b in range(b0, b1):
            c = s.chord(b)
            for k in voic: s.add(inst, s.n(c + k, oct), b * s.beats, s.beats * 1.02, v)
    def bassl(s, inst, b0, b1, pat, oct=-2, v=95):
        for b in range(b0, b1):
            for t, d, k in pat: s.add(inst, s.n(s.chord(b) + k, oct), b * s.beats + t, d, v)
    def osti(s, inst, b0, b1, pat, step=.5, oct=0, v=80, acc=4):
        for b in range(b0, b1):
            for i in range(int(round(s.beats / step))):
                k = pat[i % len(pat)]
                if k is None: continue
                s.add(inst, s.n(s.chord(b) + k, oct), b * s.beats + i * step, step * .85, v + (16 if i % acc == 0 else 0))
    def mel(s, inst, b0, notes, oct=1, v=96, harm=None, leg=1.0):
        t = b0 * s.beats
        for deg, d in notes:
            if deg is not None:
                s.add(inst, s.n(deg, oct), t, d * leg, v)
                if harm is not None: s.add(inst, s.n(deg + harm, oct), t, d * leg, v - 12)
            t += d
    def beat(s, b0, b1, hits, v=100):
        for b in range(b0, b1):
            for note, ts in hits.items():
                for t in ts: s.drum(note, b * s.beats + t, v + (12 if t == 0 else 0))
    def tk(s, b0, b1, ts, v=112, oct=0):
        for b in range(b0, b1):
            for i, t in enumerate(ts): s.add('taiko', 41 + (i * 5) % 9 + oct, b * s.beats + t, .5, v + (14 if t == 0 else -8 * (i % 2)))
    def roll(s, bar, n=1):
        for i in range(int(8 * n * s.beats / 4)): s.add('timp', s.n(0, -2), (bar + 1) * s.beats - n * s.beats / 2 + i * .25, .25, 50 + i * 60 / (8 * n))
    def f(s, kind, bar, **k): s.fx.append((kind, bar * s.beats, k))
    def midi(s, path):
        m = mido.MidiFile(ticks_per_beat=480); t0 = mido.MidiTrack(); m.tracks.append(t0); t0.append(mido.MetaMessage('set_tempo', tempo=mido.bpm2tempo(s.bpm)))
        msgs = [(0, 0, mido.Message('program_change', channel=9, program=48))]
        for inst, (c, p, vol, pan) in s.ch.items():
            msgs += [(0, 0, mido.Message('program_change', channel=c, program=p)), (0, 0, mido.Message('control_change', channel=c, control=7, value=vol)),
                     (0, 0, mido.Message('control_change', channel=c, control=10, value=pan)), (0, 0, mido.Message('control_change', channel=c, control=91, value=70))]
        for c, n, t, d, v in s.ev:
            t = max(0, t); msgs += [(int(t * 480) + 1, 2, mido.Message('note_on', channel=c, note=min(127, max(0, n)), velocity=v)), (int((t + d) * 480) + 1, 1, mido.Message('note_off', channel=c, note=min(127, max(0, n))))]
        msgs.sort(key=lambda x: (x[0], x[1])); last = 0
        for t, _, msg in msgs: t0.append(msg.copy(time=t - last)); last = t
        m.save(path)

def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x, axis=0)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x, axis=0)
def braam(note, dur=2.6, g=.5):
    t = np.arange(int(dur * SR)) / SR; f0 = 440 * 2 ** ((note - 69) / 12); o = np.zeros((len(t), 2))
    for i, d in enumerate((-.11, -.05, 0, .06, .12)):
        for m, a in ((1, 1), (2, .5), (.5, .8)): ph = (t * f0 * m * 2 ** (d / 12)) % 1; o[:, i % 2] += (2 * ph - 1) * a; o[:, 1 - i % 2] += (2 * ph - 1) * a * .5
    env = np.minimum(1, t / .05) * np.exp(-t * 1.5); o = np.tanh(o * .5); return (lp(o, 420) * .8 + lp(o, 1500) * .35 * np.exp(-t * 4)[:, None]) * env[:, None] * g
def boom(g=.8):
    t = np.arange(int(2.2 * SR)) / SR; ph = 2 * np.pi * np.cumsum(28 + 70 * np.exp(-t * 14)) / SR; x = np.sin(ph) * np.exp(-t * 2.6)
    n = lp(np.random.default_rng(1).standard_normal(len(t)), 900) * np.exp(-t * 16) * .8; return np.repeat((np.tanh((x + n) * 1.4))[:, None], 2, 1) * g
def riser(dur, g=.22):
    n = int(dur * SR); t = np.arange(n) / n; w = np.random.default_rng(2).standard_normal((n, 2)); o = np.zeros((n, 2))
    for k in range(12): a, b = int(k * n / 12), int((k + 1) * n / 12) + 400; o[a:b] += hp(w[a:b], 300 + 420 * k)[:len(o[a:b])]
    return o * (t ** 2.4)[:, None] * g
def hall(x, dec=2.4, wet=.24):
    n = int(dec * 1.2 * SR); t = np.arange(n) / SR; ir = np.random.default_rng(3).standard_normal((n, 2)) * np.exp(-t * 6.9 / dec)[:, None]; ir = hp(lp(ir, 5200), 180); ir[:int(.018 * SR)] = 0; ir /= np.sqrt((ir ** 2).sum(0))
    return x + wet * np.stack([fftconvolve(x[:, i], ir[:, i])[:len(x)] for i in (0, 1)], -1)

# ---------------------------------------------------------------- besteler
def menu():   # Katlanan Dünya: oyunun ana teması
    s = Song(80, 50, MIN, 4, [0, 5, 2, 6, 0, 5, 3, 4], 32); B = 4
    for i, v, p in (('strings', 96, 50), ('slow', 88, 76), ('cello', 100, 80), ('horn', 112, 44), ('choir', 104, 64), ('trumpet', 88, 60), ('trombone', 92, 74), ('harp', 104, 36), ('flute', 96, 56), ('taiko', 118, 64), ('timp', 112, 70), ('bass', 108, 72), ('violin', 90, 42)): s.chan(i, v, p)
    T = [(0, 1.5), (4, .5), (3, 1), (2, 1), (4, 3), (2, .5), (3, .5), (4, 1.5), (6, .5), (5, 1), (4, 1), (3, 3), (None, 1), (0, 1.5), (4, .5), (3, 1), (2, 1), (7, 2.5), (6, .5), (5, .5), (4, .5), (5, 1.5), (4, .5), (3, 1), (2, 1), (1, 1.5), (2, .5), (1, 2)]
    U = [(7, 2), (8, 1), (9, 1), (8, 1.5), (7, .5), (5, 2), (7, 1), (6, 1), (5, 1), (4, 1), (4, 3), (2, 1), (7, 2), (8, 1), (9, 1), (11, 1.5), (9, .5), (7, 2), (8, 1), (7, 1), (5, 1), (3, 1), (4, 4)]
    s.osti('harp', 0, 16, [0, 2, 4, 7, 9, 7, 4, 2], .5, 0, 66); s.pads('slow', 0, 32, 0, 62); s.mel('flute', 0, T, 1, 74); s.pads('choir', 4, 16, 0, 58)
    s.mel('cello', 8, T, 0, 92); s.mel('horn', 8, T, 0, 70); s.bassl('bass', 8, 32, [(0, 4, 0)]); s.osti('strings', 12, 32, [0, 4, 7, 4, 2, 4, 7, 4], .5, 0, 60); s.tk(12, 16, [0, 2.5, 3]); s.roll(15)
    s.mel('horn', 16, U, 0, 104, -2); s.mel('violin', 16, U, 1, 86); s.mel('trumpet', 24, T, 1, 92); s.mel('horn', 24, T, 0, 108, 2); s.mel('violin', 24, [(d + 4 if d is not None else None, l) for d, l in T], 1, 78)
    s.pads('choir', 16, 32, 0, 92, (0, 2, 4, 7)); s.pads('trombone', 16, 32, -1, 78, (0, 4)); s.tk(16, 32, [0, 1.5, 2, 3, 3.5]); s.beat(16, 32, {36: [0, 2.5], 49: []}); [s.drum(49, b * 4, 96) for b in (16, 20, 24, 28)]; s.roll(23); s.roll(31)
    s.f('riser', 14, bars=2); s.f('hit', 16); s.f('hit', 24); s.f('braam', 16, g=.32); s.f('braam', 24, g=.35); return s, -16
def world():  # Yeşim Sabahı
    s = Song(92, 55, MAJ, 4, [0, 4, 5, 3, 0, 2, 3, 4], 32)
    for i, v, p in (('harp', 100, 40), ('flute', 100, 58), ('slow', 82, 70), ('pizz', 96, 84), ('cello', 92, 80), ('horn', 88, 48), ('oboe', 84, 60), ('celesta', 84, 30), ('bass', 90, 70), ('violin', 82, 44)): s.chan(i, v, p)
    A = [(4, 1), (7, 1), (8, .5), (9, 1.5), (8, 2), (6, 1), (4, 1), (5, 1.5), (7, .5), (9, 1), (7, 1), (5, 2), (3, 2), (4, 1), (7, 1), (9, .5), (11, 1.5), (9, 2), (8, 1), (6, 1), (5, 1.5), (7, .5), (5, 1), (3, 1), (4, 4)]
    C = [(9, 3), (8, 1), (8, 3), (6, 1), (7, 3), (5, 1), (7, 4), (9, 2), (11, 2), (9, 2), (6, 2), (7, 1), (8, 1), (7, 1), (5, 1), (6, 4)]
    s.osti('harp', 0, 32, [0, 4, 7, 9, 11, 9, 7, 4], .5, -1, 64); s.pads('slow', 0, 32, 0, 56); s.mel('flute', 4, A, 0, 82); s.osti('pizz', 8, 32, [0, None, 4, None, 2, 4, None, 4], .5, 0, 66); s.mel('oboe', 12, C, 0, 78)
    s.mel('violin', 16, A, 1, 74); s.mel('cello', 20, C, -1, 84); s.bassl('bass', 8, 32, [(0, 2, 0), (2, 2, 4)]); s.mel('horn', 24, C, -1, 76); s.mel('flute', 24, A, 0, 80); s.osti('celesta', 16, 32, [7, None, None, 11, None, 9, None, None], .5, 1, 54); s.beat(16, 32, {82: [0, 1, 2, 3], 54: [1, 3]}, 40); return s, -19
def night():  # Taşın Altındaki Yıldızlar
    s = Song(64, 45, DOR, 4, [0, 3, 0, 6, 5, 3, 1, 4], 24)
    for i, v, p in (('pad', 88, 64), ('celesta', 96, 40), ('ooh', 84, 70), ('shaku', 96, 54), ('cello', 92, 80), ('harp', 90, 34), ('bass', 90, 70), ('bells', 60, 60)): s.chan(i, v, p)
    A = [(4, 3), (3, .5), (2, .5), (3, 4), (4, 2), (7, 1), (6, 1), (4, 4), (5, 2), (4, 1), (3, 1), (2, 3), (1, 1), (0, 8)]
    s.pads('pad', 0, 24, 0, 70, (0, 4, 8)); s.osti('celesta', 0, 24, [0, None, 4, 9, None, 7, None, 11], .5, 2, 52); s.mel('shaku', 4, A, 1, 80); s.pads('ooh', 8, 24, 0, 58); s.mel('cello', 12, A, 0, 80); s.osti('harp', 16, 24, [0, 4, 7, 11], 1, 0, 58)
    s.bassl('bass', 4, 24, [(0, 4, 0)], -1, 72); s.mel('shaku', 16, A, 1, 66); [s.add('bells', s.n(0, 1), b * 4, 4, 46) for b in (0, 8, 16)]; return s, -20
def kok():    # Ulukök
    s = Song(118, 48, MIN, 4, [0, 0, 5, 6, 0, 0, 3, 4], 40)
    for i, v, p in (('cello', 112, 78), ('strings', 100, 50), ('trombone', 112, 74), ('tuba', 112, 66), ('horn', 116, 44), ('choir', 104, 64), ('taiko', 124, 64), ('timp', 116, 70), ('marimba', 100, 34), ('trem', 88, 54), ('trumpet', 90, 58), ('bass', 112, 70)): s.chan(i, v, p)
    M = [(0, 1), (0, .5), (2, .5), (3, 1), (2, 1), (0, 1.5), (-1, .5), (0, 2), (5, 1), (4, .5), (3, .5), (4, 1), (2, 1), (3, 1.5), (4, .5), (6, 2), (7, 1), (7, .5), (6, .5), (4, 1), (3, 1), (4, 1.5), (2, .5), (0, 2), (3, 1), (4, .5), (5, .5), (3, 1), (5, 1), (4, 4)]
    drm = [0, .75, 1.5, 2, 2.75, 3.5]
    s.osti('cello', 0, 40, [0, 0, 7, 0, 3, 0, 4, 0], .5, -1, 88); s.tk(0, 40, drm); s.osti('marimba', 4, 40, [0, 4, 7, 4, 8, 7, 4, 2], .5, 0, 74); s.pads('trem', 4, 40, 0, 60); s.mel('horn', 8, M, 0, 104, -3); s.bassl('tuba', 8, 40, [(0, 1.5, 0), (2, 1.5, 0)], -2, 98)
    s.osti('strings', 16, 40, [0, 2, 4, 7, 4, 2, 4, 2], .5, 1, 76); s.mel('trombone', 16, M, -1, 108); s.mel('horn', 16, M, 0, 100); s.pads('choir', 16, 24, 0, 86, (0, 4, 7)); s.pads('choir', 28, 40, 0, 104, (0, 2, 4, 7)); s.mel('trumpet', 32, M, 1, 94); s.mel('horn', 32, M, 0, 110, 2); s.mel('trombone', 24, M, -1, 96)
    s.beat(16, 40, {36: [0, 1.5, 2.5], 41: [3, 3.5], 45: [3.25]}, 98); s.bassl('bass', 0, 40, [(0, 4, 0)]); [s.drum(49, b * 4, 104) for b in (8, 16, 24, 32, 36)]; [s.roll(b) for b in (7, 15, 23, 31, 39)]
    for b in (0, 16, 32): s.f('hit', b); s.f('braam', b, g=.5)
    s.f('riser', 14, bars=2); s.f('riser', 30, bars=2); return s, -14
def sarmal(): # Kum Ejderi
    s = Song(136, 52, PHD, 4, [0, 0, 1, 0, 3, 3, 1, 0], 48)
    for i, v, p in (('santur', 116, 40), ('oboe', 108, 60), ('strings', 104, 52), ('cello', 108, 80), ('sitar', 96, 88), ('horn', 108, 44), ('choir', 98, 64), ('taiko', 122, 64), ('trombone', 108, 76), ('bass', 110, 70), ('violin', 104, 46), ('timp', 108, 70)): s.chan(i, v, p)
    M = [(0, .5), (1, .5), (2, 1), (1, .5), (2, .5), (3, 1), (4, 1.5), (3, .5), (2, 1), (1, 1), (2, .5), (3, .5), (4, 1), (5, .5), (4, .5), (3, 1), (2, 1.5), (1, .5), (0, 2), (7, 1), (6, .5), (5, .5), (4, 1), (5, .5), (4, .5), (3, 1.5), (4, .5), (3, .5), (2, .5), (1, 1), (4, .5), (3, .5), (2, .5), (1, .5), (2, 1), (1, 1), (0, 4)]
    da = {63: [0, 1.5, 3], 64: [.5, 2, 2.5], 62: [1, 3.5], 54: [.5, 1.5, 2.5, 3.5]}
    s.osti('santur', 0, 48, [0, 4, 7, 8, 7, 4, 2, 4], .25, 0, 72); s.beat(0, 48, da, 92); s.bassl('cello', 4, 48, [(0, 1.4, 0), (1.5, .5, 0), (2, 1, 4), (3, 1, 0)], -1, 94); s.mel('oboe', 8, M, 1, 98); s.mel('violin', 16, M, 1, 96, 2); s.mel('sitar', 16, M, 0, 88)
    s.tk(8, 48, [0, 1.5, 2.5, 3], 108); s.osti('strings', 16, 48, [0, 0, 7, 0, 0, 5, 0, 4], .5, 0, 78); s.mel('horn', 24, M, 0, 104); s.mel('trombone', 24, M, -1, 104); s.pads('choir', 24, 48, 0, 94, (0, 4, 7)); s.mel('oboe', 32, M, 1, 104); s.mel('violin', 40, M, 1, 104, 2); s.mel('horn', 40, M, 0, 110); s.bassl('bass', 8, 48, [(0, 4, 0)])
    s.beat(24, 48, {36: [0, 1.5, 2.5], 41: [3.5]}, 100); [s.drum(49, b * 4, 100) for b in (8, 16, 24, 32, 40)]; [s.roll(b) for b in (15, 23, 39, 47)]; [s.f('hit', b) for b in (8, 24, 40)]; s.f('braam', 24, g=.42); s.f('braam', 40, g=.42); s.f('riser', 22, bars=2); s.f('riser', 38, bars=2); return s, -14
def ayaz():   # Ayaz Kraliçesi, 6/8 vals
    s = Song(132, 47, HMIN, 6, [0, 5, 3, 4, 0, 5, 1, 4], 32)
    for i, v, p in (('celesta', 112, 36), ('choir', 112, 64), ('trem', 100, 54), ('strings', 104, 48), ('violin', 108, 42), ('cello', 106, 80), ('horn', 108, 46), ('organ', 84, 64), ('taiko', 118, 64), ('timp', 112, 70), ('bells', 92, 60), ('trombone', 100, 76), ('bass', 104, 70)): s.chan(i, v, p)
    M = [(4, 2), (5, 1), (4, 1), (2, 1), (3, 1), (5, 3), (4, 2), (3, 1), (3, 2), (4, 1), (5, 2), (7, 1), (6, 3), (4, 3), (7, 2), (8, 1), (9, 2), (7, 1), (8, 3), (5, 3), (8, 2), (7, 1), (5, 1), (4, 1), (3, 1), (4, 6)]
    s.osti('celesta', 0, 32, [0, 4, 7, 9, 7, 4], .5, 1, 72, 6); s.pads('trem', 0, 32, 0, 66); s.mel('violin', 4, M, 1, 92); s.osti('cello', 8, 32, [0, None, 4, 7, None, 4], .5, -1, 84, 6); s.pads('choir', 8, 32, 0, 94, (0, 2, 4)); s.mel('choir', 12, M, 1, 104); s.mel('horn', 16, M, 0, 104, -2)
    s.osti('strings', 16, 32, [7, 4, 2, 0, 2, 4], .5, 0, 80, 6); s.pads('organ', 16, 32, 0, 80, (0, 4, 7)); s.mel('violin', 24, M, 1, 104, 2); s.mel('trombone', 24, M, -1, 98); s.mel('choir', 24, M, 1, 112); s.tk(8, 32, [0, 2, 3, 5]); s.beat(16, 32, {36: [0, 3], 38: [], 41: [4.5, 5]}, 96); s.bassl('bass', 8, 32, [(0, 6, 0)])
    [s.add('bells', s.n(s.chord(b), 0), b * 6, 6, 92) for b in range(0, 32, 2)]; [s.drum(49, b * 6, 100) for b in (8, 16, 24)]; [s.f('hit', b) for b in (8, 16, 24)]; s.f('braam', 16, g=.38); s.f('braam', 24, g=.4); s.f('riser', 14, bars=2); s.f('riser', 22, bars=2); s.roll(15); s.roll(23); return s, -14
def magmor(): # Kor Demircisi
    s = Song(148, 41, HMIN, 4, [0, 0, 5, 4, 0, 0, 1, 4], 48)
    for i, v, p in (('dist', 92, 34), ('drive', 88, 94), ('sbass', 104, 64), ('trombone', 118, 74), ('horn', 116, 46), ('strings', 104, 52), ('choir', 108, 64), ('taiko', 124, 64), ('trumpet', 104, 58), ('tuba', 116, 66), ('timp', 116, 70)): s.chan(i, v, p)
    M = [(0, 1.5), (0, .5), (2, 1), (1, 1), (0, 2), (4, 2), (5, 1.5), (4, .5), (3, 1), (2, 1), (4, 4), (7, 1.5), (6, .5), (7, 1), (4, 1), (5, 2), (4, 1), (2, 1), (3, 1), (2, 1), (1, 1), (3, 1), (4, 4)]
    chug = [0, 0, None, 0, 0, None, 0, 0, None, 0, 0, None, 0, 0, 0, 0]
    for g in ('dist', 'drive'):
        s.osti(g, 0, 48, chug, .25, 0, 92, 3); s.osti(g, 8, 48, [4 if k == 0 else None for k in chug], .25, 0, 84, 3)
    s.osti('sbass', 0, 48, chug, .25, -1, 98, 3); s.mel('trombone', 8, M, 0, 112, 4); s.mel('tuba', 8, M, -1, 104); s.mel('horn', 16, M, 1, 112); s.osti('strings', 16, 48, [0, 2, 4, 7, 4, 2, 1, 2], .25, 2, 74); s.pads('choir', 16, 24, 1, 96, (0, 2, 4)); s.pads('choir', 32, 48, 1, 110, (0, 2, 4, 7))
    s.mel('trombone', 24, M, 0, 108); s.mel('trumpet', 32, M, 2, 98); s.mel('horn', 32, M, 1, 114, 2); s.mel('trombone', 40, M, 0, 114, 4); s.mel('trumpet', 40, M, 2, 100)
    s.beat(0, 48, {36: [0, .75, 1.5, 2, 2.75, 3.5], 40: [1, 3]}, 104); s.beat(0, 48, {80: [1, 3], 81: [2.5], 56: [0, 2]}, 78); s.tk(8, 48, [0, .75, 1.5, 2.25, 3, 3.5]); [s.drum(49, b * 4, 110) for b in range(0, 48, 8)]; [s.roll(b) for b in (15, 31, 47)]
    [s.f('hit', b) for b in (0, 16, 32)]; [s.f('braam', b, g=.55) for b in (0, 16, 32, 40)]; s.f('riser', 14, bars=2); s.f('riser', 30, bars=2); return s, -13.5
def medusya():# Işık Anası
    s = Song(104, 54, MIN, 4, [0, 5, 2, 4, 3, 5, 6, 4], 32)
    for i, v, p in (('kalimba', 116, 36), ('pad', 100, 64), ('pad2', 96, 70), ('ooh', 112, 58), ('choir', 104, 64), ('sbass', 104, 64), ('strings', 98, 50), ('cello', 108, 80), ('harp', 104, 90), ('taiko', 116, 64), ('violin', 104, 44), ('horn', 100, 46), ('bells', 80, 60)): s.chan(i, v, p)
    M = [(4, 1.5), (6, .5), (7, 2), (9, 1), (8, 1), (7, 2), (6, 1.5), (4, .5), (6, 2), (4, 4), (5, 1.5), (6, .5), (7, 1), (5, 1), (9, 2), (7, 2), (8, 1.5), (7, .5), (6, 1), (8, 1), (8, 4)]
    s.osti('kalimba', 0, 32, [0, 4, None, 7, 9, None, 7, 4, 0, 11, None, 9, 7, None, 4, 2], .25, 0, 78, 4); s.pads('pad', 0, 32, 0, 76, (0, 4, 8)); s.pads('pad2', 8, 32, 0, 72); s.mel('ooh', 4, M, 0, 100); s.osti('sbass', 8, 32, [0, None, None, 0, None, None, 0, None], .5, -2, 100); s.osti('harp', 8, 32, [0, 2, 4, 7, 9, 11, 9, 7], .25, 0, 64)
    s.mel('violin', 12, M, 1, 92); s.mel('cello', 16, M, 0, 100); s.pads('choir', 16, 32, 0, 98, (0, 2, 4, 7)); s.osti('strings', 16, 32, [0, 7, 4, 7, 2, 7, 4, 7], .25, 0, 72); s.mel('ooh', 24, M, 1, 104); s.mel('horn', 24, M, 0, 104, -2); s.tk(8, 32, [0, 1.5, 3, 3.5], 104); s.beat(16, 32, {36: [0, 1.5, 3], 39: [1, 3], 82: [.5, 1.5, 2.5, 3.5]}, 86)
    [s.add('bells', s.n(0, 0), b * 4, 6, 74) for b in range(0, 32, 4)]; [s.f('hit', b) for b in (8, 16, 24)]; s.f('braam', 16, g=.3); s.f('braam', 24, g=.34); s.f('riser', 14, bars=2); s.f('riser', 22, bars=2); return s, -14.5
def draegar():# Fırtına Kartalı
    s = Song(160, 57, MIN, 4, [0, 0, 5, 5, 2, 2, 6, 6, 0, 0, 3, 3, 5, 5, 4, 4], 48)
    for i, v, p in (('strings', 112, 50), ('cello', 112, 80), ('horn', 120, 44), ('trumpet', 110, 58), ('trombone', 110, 76), ('choir', 104, 64), ('violin', 100, 42), ('taiko', 122, 64), ('timp', 114, 70), ('bass', 110, 70), ('flute', 96, 56), ('drive', 74, 92)): s.chan(i, v, p)
    M = [(0, 2), (4, 3), (3, 1), (2, 1), (1, 1), (2, 2), (5, 3), (4, 1), (3, 2), (4, 3), (6, 1), (8, 2), (7, 2), (6, 4), (4, 2), (7, 2), (7, 3), (8, 1), (9, 2), (7, 2), (7, 3), (5, 1), (6, 2), (5, 2), (9, 3), (7, 1), (5, 2), (8, 4), (4, 4)]
    gal = [0, None, 0, 0, 0, None, 0, 0]
    s.osti('cello', 0, 48, gal, .25, -1, 96, 4); s.osti('strings', 0, 48, [0, 2, 4, 7, 4, 2, 4, 2], .25, 0, 80); s.osti('drive', 16, 48, gal, .25, -2, 84); s.mel('horn', 0, M, 0, 104); s.mel('horn', 16, M, 0, 114, -3); s.mel('trumpet', 16, M, 0, 100); s.mel('violin', 16, M, 1, 90); s.mel('flute', 8, M[:14], 1, 84)
    s.mel('trombone', 32, M, -1, 112); s.mel('trumpet', 32, M, 0, 110, 2); s.mel('horn', 32, M, 0, 116); s.mel('violin', 32, [(d + 2, l) for d, l in M], 1, 92); s.pads('choir', 16, 48, 0, 100, (0, 2, 4, 7)); s.bassl('bass', 0, 48, [(0, 2, 0), (2, 2, 0)]); s.tk(0, 48, [0, 1, 1.5, 2, 3, 3.5]); s.beat(16, 48, {36: [0, .5, 1.5, 2, 2.5, 3.5], 38: [1, 3]}, 98)
    [s.drum(49, b * 4, 108) for b in range(0, 48, 8)]; [s.roll(b) for b in (15, 31, 47)]; [s.f('hit', b) for b in (0, 16, 32)]; s.f('braam', 16, g=.42); s.f('braam', 32, g=.46); s.f('riser', 14, bars=2); s.f('riser', 30, bars=2); return s, -13.5
def nihil():  # Boyut Dokuyucusu, 7/8: iki dünya arasında aksayan vuruş
    s = Song(150, 49, HMIN, 3.5, [0, 0, 1, 1, 0, 0, 5, 4], 64)
    for i, v, p in (('box', 116, 30), ('organ', 104, 64), ('strings', 106, 50), ('cello', 112, 80), ('choir', 110, 64), ('sbass', 110, 64), ('horn', 112, 46), ('trombone', 110, 78), ('taiko', 122, 64), ('celesta', 104, 98), ('trem', 96, 54), ('violin', 104, 42), ('bells', 90, 60)): s.chan(i, v, p)
    M = [(0, 1), (2, 1), (4, 1.5), (3, 1), (2, 1), (-1, 1.5), (1, 1), (3, 1), (5, 1.5), (4, 2), (3, 1.5), (7, 1), (6, 1), (4, 1.5), (5, 1), (4, 1), (2, 1.5), (5, 1), (7, 1), (8, 1.5), (6, 3.5)]
    s.osti('box', 0, 64, [0, 4, 7, 9, 7, 4, 2], .5, 1, 82, 7); s.osti('celesta', 8, 64, [9, 7, 4, 2, 4, 7, 11], .5, 1, 66, 7); s.osti('cello', 8, 64, [0, 0, 7, 0, 5, 0, 4], .5, -1, 98, 2); s.pads('trem', 0, 64, 0, 70); s.mel('organ', 8, M, 0, 92, -3); s.mel('horn', 16, M, 0, 110); s.mel('violin', 24, M, 1, 100, 2)
    s.osti('sbass', 16, 64, [0, None, 0, None, 0, None, 0], .5, -2, 108, 2); s.pads('choir', 24, 64, 0, 104, (0, 2, 4, 7)); s.osti('strings', 24, 64, [0, 2, 4, 7, 9, 7, 4, 2, 0, 4, 7, 4, 2, 4], .25, 0, 80, 7); s.mel('organ', 32, M, 0, 108, -3); s.mel('trombone', 32, M, -1, 112); s.mel('horn', 40, M, 0, 116, 2); s.mel('violin', 48, M, 1, 108); s.mel('organ', 48, M, 0, 104); s.mel('trombone', 48, M, -1, 114); s.mel('horn', 56, M, 0, 116, 2)
    s.tk(8, 64, [0, 1, 2, 2.5, 3]); s.beat(16, 64, {36: [0, 1, 2], 38: [2.5], 42: [.5, 1.5, 3]}, 100); [s.add('bells', s.n(0, 0), b * 3.5, 4, 90) for b in range(0, 64, 8)]; [s.drum(49, b * 3.5, 106) for b in range(16, 64, 8)]; [s.f('hit', b) for b in (8, 24, 32, 48)]; [s.f('braam', b, g=.46) for b in (24, 32, 48)]; s.f('riser', 21, bars=3); s.f('riser', 45, bars=3); return s, -13.5
def gokyutan():# Dünya Yiyen: ana temanın karanlık hali
    s = Song(152, 38, MIN, 4, [0, 0, 5, 5, 3, 3, 1, 4], 64)
    for i, v, p in (('choir', 120, 64), ('organ', 96, 64), ('strings', 108, 50), ('cello', 112, 80), ('horn', 120, 44), ('trumpet', 110, 58), ('trombone', 118, 76), ('tuba', 116, 66), ('dist', 84, 30), ('drive', 80, 98), ('taiko', 126, 64), ('timp', 118, 70), ('violin', 104, 42), ('bells', 100, 60), ('sbass', 106, 64)): s.chan(i, v, p)
    T = [(0, 3), (4, 1), (3, 2), (2, 2), (4, 6), (2, 1), (3, 1), (4, 3), (6, 1), (5, 2), (4, 2), (3, 4), (5, 4)]
    U = [(7, 3), (8, 1), (9, 2), (8, 2), (9, 6), (7, 2), (10, 3), (9, 1), (7, 2), (5, 2), (8, 4), (4, 4)]
    s.pads('choir', 0, 64, 1, 108, (0, 2, 4, 7)); s.osti('cello', 0, 64, [0, 0, 1, 0, 0, 3, 0, 1], .25, 0, 100, 4); s.pads('organ', 0, 64, 1, 84, (0, 4, 7)); s.osti('strings', 8, 64, [0, 2, 4, 7, 9, 7, 4, 2], .25, 2, 84); s.mel('trombone', 8, T, 0, 116, 4); s.mel('tuba', 8, T, -1, 108); s.mel('horn', 16, T, 1, 116, 2); s.mel('choir', 16, T, 2, 116)
    chug = [0, 0, 0, None, 0, 0, None, 0]
    for g in ('dist', 'drive'): s.osti(g, 16, 32, chug, .25, 0, 92); s.osti(g, 40, 64, chug, .25, 0, 96)
    s.mel('trumpet', 24, U, 1, 106); s.mel('horn', 24, U, 1, 114, -2); s.mel('violin', 24, U, 2, 100); s.mel('trombone', 24, T, 0, 112); s.mel('cello', 32, T, 1, 104); s.mel('violin', 32, U, 1, 96); s.mel('trombone', 40, T, 0, 120, 4); s.mel('horn', 40, T, 1, 120, 2); s.mel('trumpet', 48, T, 2, 112); s.mel('horn', 48, U, 1, 118); s.mel('violin', 48, U, 2, 106, 2); s.mel('trombone', 56, T, 0, 120); s.mel('trumpet', 56, U, 1, 114, 2); s.mel('horn', 56, U, 1, 120, -2)
    s.osti('sbass', 8, 64, [0, 0, None, 0], .25, 0, 100); s.tk(0, 32, [0, .5, 1, 1.75, 2.5, 3, 3.5]); s.tk(40, 64, [0, .5, .75, 1.5, 2, 2.5, 3, 3.25, 3.5]); s.tk(32, 40, [0, 2]); s.beat(8, 32, {36: [0, .5, 1.5, 2, 2.5, 3.5], 40: [1, 3]}, 104); s.beat(40, 64, {36: [0, .25, .5, 1.5, 2, 2.25, 2.5, 3.5], 40: [1, 3]}, 108)
    [s.drum(49, b * 4, 114) for b in range(0, 64, 8)]; [s.add('bells', s.n(0, 1), b * 4, 6, 104) for b in range(0, 64, 4)]; [s.roll(b) for b in (7, 23, 39, 47, 63)]; [s.f('hit', b) for b in (0, 8, 16, 24, 40, 48, 56)]; [s.f('braam', b, g=.6) for b in (0, 8, 16, 24, 32, 40, 48, 56)]; s.f('riser', 6, bars=2); s.f('riser', 37, bars=3); s.f('riser', 62, bars=2); return s, -13
TR = dict(menu=menu, world=world, night=night, kok=kok, sarmal=sarmal, ayaz=ayaz, magmor=magmor, medusya=medusya, draegar=draegar, nihil=nihil, gokyutan=gokyutan)

def render(name):
    s, lufs = TR[name](); L = s.bars * s.beats * 60 / s.bpm; d = tempfile.mkdtemp(); s.midi(f'{d}/a.mid')
    subprocess.run(['fluidsynth', '-ni', '-g', '.42', '-r', str(SR), '-o', 'synth.reverb.active=1', '-o', 'synth.reverb.level=.35', '-o', 'synth.reverb.room-size=.7', '-o', 'synth.polyphony=512', '-F', f'{d}/a.wav', SF, f'{d}/a.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    _, w = wavfile.read(f'{d}/a.wav'); w = w.astype(np.float32) / 32768; N = int((L + TAIL) * SR); x = np.zeros((N, 2), np.float32); x[:min(N, len(w))] = w[:N]
    for kind, b, k in s.fx:
        t = b * 60 / s.bpm; y = {'hit': lambda: boom(k.get('g', .5)), 'braam': lambda: braam(s.n(0, -1) if s.root > 45 else s.n(0), g=k['g'] * .6), 'riser': lambda: riser(k['bars'] * s.beats * 60 / s.bpm)}[kind]()
        i = int(t * SR); y = y[:N - i]; x[i:i + len(y)] += y
    x = hall(hp(x, 28)); x += hp(x, 7000) * .22
    env = np.ones(N); f = int(TAIL * .9 * SR); env[-f:] = np.linspace(1, 0, f) ** 1.4; x *= env[:, None]; x /= np.abs(x).max() / .9; x = np.tanh(x * 1.5) / np.tanh(1.5)
    wavfile.write(f'{d}/b.wav', SR, (x * 32000).astype(np.int16)); os.makedirs(OUT, exist_ok=True)
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{d}/b.wav', '-af', f'acompressor=threshold=-16dB:ratio=2.2:attack=18:release=180,loudnorm=I={lufs}:TP=-1.2:LRA=11', '-ar', str(SR), '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', f'{OUT}/{name}.m4a'], check=True)
    return name, round(L, 4)
if __name__ == '__main__':
    names = sys.argv[1:] or list(TR)
    with ProcessPoolExecutor(4) as ex: r = dict(ex.map(render, names))
    p = f'{OUT}/loops.json'; o = json.load(open(p)) if os.path.exists(p) else {}; o.update(r); json.dump(o, open(p, 'w')); print(r)
