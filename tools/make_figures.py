"""Draw the README charts in docs/ for light and dark pages.

tools/link.csv comes from link_data.mjs and tools/snr.csv from snr_data.m. The PCM chart is worked out here.

Run:  pip install numpy
      python tools/make_figures.py
"""
import pathlib
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
FONT = "-apple-system,'Segoe UI',Helvetica,Arial,sans-serif"
THEMES = {"light": dict(ink="#191919", mute="#5d635f", grid="#e6e4de", a="#f47230", b="#257de0", ring="#ffffff"),
          "dark": dict(ink="#f0f0f0", mute="#9da5a0", grid="#2a302e", a="#e76624", b="#338ced", ring="#0d1117")}
W, L, R = 804, 58, 16


class Panel:
    """One plot area inside a chart: x range, y range, top and bottom in pixels."""
    def __init__(self, c, xr, yr, top, bottom):
        self.c, self.xr, self.yr, self.top, self.bottom, self.out = c, xr, yr, top, bottom, []

    def X(self, v): return L + (v - self.xr[0]) / (self.xr[1] - self.xr[0]) * (W - L - R)
    def Y(self, v): return self.bottom - (v - self.yr[0]) / (self.yr[1] - self.yr[0]) * (self.bottom - self.top)

    def text(self, s, x, y, fill="mute", size=16, anchor="start", weight=400):
        self.out.append(f'<text x="{x:.1f}" y="{y:.1f}" fill="{self.c[fill]}" font-size="{size}" text-anchor="{anchor}" font-weight="{weight}">{s}</text>')

    def line(self, x, y, col, width=2.6, extra=""):
        pts = " ".join(f"{self.X(p):.1f},{self.Y(q):.1f}" for p, q in zip(x, y))
        self.out.append(f'<polyline fill="none" stroke="{self.c[col]}" stroke-width="{width}" stroke-linejoin="round" points="{pts}" {extra}/>')

    def dots(self, x, y, col, r=4.5):
        self.out += [f'<circle cx="{self.X(p):.1f}" cy="{self.Y(q):.1f}" r="{r}" fill="{self.c[col]}" stroke="{self.c["ring"]}" stroke-width="2"/>' for p, q in zip(x, y)]

    def axes(self, xt, yt, yl, xl=None):
        for v in yt:
            self.out.append(f'<path d="M{L} {self.Y(v):.1f}H{W - R}" stroke="{self.c["grid"]}"/>')
            self.text(f"{v:g}".replace("-", "\u2212"), L - 10, self.Y(v) + 5, anchor="end")
        self.text(yl, 6, self.top - 22, "ink")
        if xl:
            for v in xt:
                self.text(f"{v:g}".replace("-", "\u2212"), self.X(v), self.bottom + 24, anchor="middle")
            self.text(xl, W - R, self.bottom + 46, "ink", anchor="end")


def chart(file, h, title, desc, draw):
    for theme, c in THEMES.items():
        body = "".join(sum((p.out for p in draw(c)), []))
        svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {h}" width="{W}" height="{h}" role="img" font-family="{FONT}"><title>{title}</title><desc>{desc}</desc>{body}</svg>'
        (ROOT / "docs" / f"{file}-{theme}.svg").write_text(svg, encoding="utf-8", newline="\n")


# 1. what reaches the volume control, 20 ms
ms, am, bb = np.loadtxt(ROOT / "tools" / "link.csv", delimiter=",", skiprows=1, unpack=True)
part = lambda y, f: 2 * abs(np.fft.rfft(y)[round(f / 100)]) / len(y)          # the record is 10 ms long
print("tone and hum at J8: %.3f V and %.2f mV with the carrier, %.1f mV and %.1f mV without" % (part(am, 1000), 1e3 * part(am, 100), 1e3 * part(bb, 1000), 1e3 * part(bb, 100)))
t2 = np.concatenate([ms, ms + 10])
hum = 1e3 * part(bb, 100) * np.cos(2 * np.pi * t2 / 10 + np.angle(np.fft.rfft(bb)[1]))


def link(c):
    p = Panel(c, (0, 20), (-1.5, 1.5), 46, 176)
    p.axes((), (-1, 0, 1), "With the carrier (V)")
    p.line(t2, np.tile(am, 2), "b", 2.2)
    q = Panel(c, (0, 20), (-150, 150), 240, 370)
    q.axes(range(0, 21, 5), (-100, 0, 100), "Without the carrier (mV)", "milliseconds")
    q.line(t2, 1e3 * np.tile(bb, 2), "b", 2.2)
    q.line(t2, hum, "a", 3)
    q.text("hum of the room lamp", q.X(12), q.Y(112), "ink", 18, "middle", 600)
    return p, q


chart("link", 424, "The signal at the volume control, with and without the carrier",
      "With the carrier the 1 kHz test signal comes out with the same height all the time. Without it the signal is 63 mV and rides on a 67 mV wave at 100 Hz from the room lamp.", link)

# 2. output SNR of the two detectors at mu = 1
snr = np.genfromtxt(ROOT / "tools" / "snr.csv", delimiter=",", names=True)
g = snr["input_dB"]


def noise(c):
    p = Panel(c, (-6, 40), (-20, 40), 46, 308)
    p.axes(range(0, 41, 10), range(-20, 41, 10), "SNR of the sound (dB)", "SNR at the receiver input (dB)")
    p.line(g, snr["mu1_coherent"], "a", 2.6)
    p.line(g, snr["mu1_diode_rc"], "b", 3)
    p.text("Coherent detector", p.X(30.6), p.Y(33), "ink", 18, "end", 600)
    p.text("Diode detector", p.X(40), p.Y(20.5), "ink", 18, "end", 600)
    return p,


chart("snr", 362, "Signal-to-noise ratio of the sound against that of the received signal, modulation index 1",
      "Both detectors follow the same line between 10 and 25 dB. Below that the diode detector falls behind quickly. Above it the diode detector levels off near 30 dB, because its capacitor cannot follow the envelope down to zero.", noise)

# 3. PCM test case 4: a 10 Hz tone sampled 15 times per second
fs, levels, mp = 15, 16, 5
k = np.arange(fs + 1)
x = mp * np.cos(2 * np.pi * 10 * k / fs)
step = 2 * mp / levels
quantized = (np.clip(np.floor((x + mp) / step + 1e-9), 0, levels - 1) + .5) * step - mp
C = np.fft.rfft(quantized[:fs]) / fs
tt = np.linspace(0, .4, 801)
back = C[0].real + sum(2 * (C[n] * np.exp(2j * np.pi * n * tt)).real for n in range(1, len(C)))
assert np.argmax(abs(C)) == 5


def alias(c):
    p = Panel(c, (0, .4), (-7, 7), 46, 246)
    p.axes((0, .1, .2, .3, .4), (-5, 0, 5), "Volts", "seconds")
    p.line(tt, mp * np.cos(2 * np.pi * 10 * tt), "b", 2.2)
    p.line(tt, back, "a", 3)
    keep = k / fs <= .4 + 1e-9
    p.dots(k[keep] / fs, quantized[keep], "a", 5.5)
    p.text("10 Hz tone sent", p.X(.1), p.Y(5.6), "ink", 18, "middle", 600)
    p.text("5 Hz tone received", p.X(.3), p.Y(-6.3), "ink", 18, "middle", 600)
    return p,


chart("alias", 300, "PCM test case 4: a 10 Hz tone sampled 15 times per second",
      "The samples of the 10 Hz tone also lie on a 5 Hz tone, and the receiver rebuilds that one.", alias)
print("docs:", ", ".join(sorted(p.name for p in (ROOT / "docs").glob("*.svg"))))
