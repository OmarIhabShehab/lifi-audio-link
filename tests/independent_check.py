"""Work out the main numbers of both reports again, without the MATLAB code.

The methods differ from the MATLAB ones on purpose: Fourier coefficients for the PCM output,
a low-pass model for the noise, an adaptive solver for the diode and phasors for the light link.

Run:  pip install numpy scipy
      python tests/independent_check.py
"""
import math
import numpy as np
from scipy.integrate import solve_ivp

count, wrong = 0, []


def near(name, got, want, tol):
    global count
    count += 1
    ok = abs(got - want) <= tol
    print(f"   {name:<46}{got:10.3f}   report {want:8.3f}{'' if ok else '   <-- differs'}")
    if not ok:
        wrong.append(name)


db = lambda ratio: 10 * math.log10(ratio)

# ---------- PCM: m(t) = 5 cos(2 pi 10 t), one second
print("\nPCM simulator")
fm, mp = 10, 5
for case, (fs, L, mu, sqnr, snr) in enumerate([(40, 8, 0, 15.05, 15.63), (20, 32, 0, 30.10, 30.10), (20, 32, 100, 17.35, 17.35), (15, 16, 0, 21.07, -2.65)], 1):
    x = mp * np.cos(2 * np.pi * fm * np.arange(fs) / fs)
    squeeze = (lambda v: mp * np.sign(v) * np.log1p(mu * abs(v) / mp) / np.log1p(mu)) if mu else (lambda v: v)
    expand = (lambda v: mp * np.sign(v) * np.expm1(abs(v) / mp * np.log1p(mu)) / mu) if mu else (lambda v: v)
    step = 2 * mp / L
    k = np.clip(np.floor((squeeze(x) + mp) / step + 1e-9), 0, L - 1)
    q = expand((k + .5) * step - mp)
    # the ideal filter keeps the Fourier coefficients up to fs/2, so Parseval gives the error without drawing y(t)
    c = np.fft.rfft(q) / fs
    amp = np.where((np.arange(len(c)) == 0) | (2 * np.arange(len(c)) == fs), 1, 2) * c
    sent = np.zeros(max(len(c), fm + 1), complex)
    sent[fm] = mp
    error = np.append(amp, np.zeros(len(sent) - len(amp))) - sent
    power = abs(error[0]) ** 2 + (abs(error[1:]) ** 2).sum() / 2
    near(f"case {case}, SNR of the quantized samples [dB]", db((x ** 2).sum() / ((q - x) ** 2).sum()), sqnr, .006)
    near(f"case {case}, SNR of the output [dB]", db(mp ** 2 / 2 / power), snr, .006)
near("case 4, frequency that comes out [Hz]", abs(np.fft.rfftfreq(15, 1 / 15)[np.argmax(abs(c))]), 5, 0)

# ---------- AM theory
print("\nAM")
eta = lambda mu: mu ** 2 / (2 + mu ** 2)
near("power efficiency at mu 0.5 [%]", 100 * eta(.5), 11.11, .006)
near("largest RC at mu 0.5, 1 kHz [us]", 1e6 * math.sqrt(1 - .25) / (.5 * 2 * math.pi * 1e3), 276, .5)
near("extra input SNR against DSB-SC, mu 0.5 [dB]", -db(eta(.5)), 9.5, .06)
near("extra input SNR against DSB-SC, mu 1 [dB]", -db(eta(1)), 4.8, .06)

# ---------- output SNR: only the envelope and the noise around the carrier are simulated, 60 s for each point
print("\nOutput SNR, coherent detector and ideal envelope detector")
W, rate, seconds, Ac = 2000, 16000, 60, 3
N = rate * seconds
t = np.arange(N) / rate
f = np.fft.rfftfreq(N, 1 / rate)
rng = np.random.default_rng(337)


def low_pass(v):
    V = np.fft.rfft(v)
    V[f > W] = 0
    return np.fft.irfft(V, N)


def output_snr(y):
    Y = 2 * np.fft.rfft(y) / N
    tone, Y[0] = round(1000 * seconds), 0
    signal = abs(Y[tone]) ** 2 / 2
    return db(signal / ((abs(Y) ** 2).sum() / 2 - signal))


report = {.5: ((-9.38, -12.10), (.47, .44), (10.69, 10.67), (20.47, 20.47), (30.59, 30.59)),
          1: ((-4.81, -8.54), (5.27, 4.85), (15.16, 15.49), (25.05, 25.42), (35.14, 35.40))}
for mu, rows in report.items():
    envelope = Ac * (1 + mu * np.cos(2 * np.pi * 1000 * t))
    for gamma, (coherent, ideal) in zip(range(0, 50, 10), rows):
        N0 = Ac ** 2 / 2 * (1 + mu ** 2 / 2) / 10 ** (gamma / 10) / W
        nc, ns = (low_pass(rng.normal(0, math.sqrt(N0 * rate), N)) for _ in range(2))
        tol = 1 if gamma == 0 else .5                          # the report's own runs are 1.2 s long
        near(f"mu {mu}, input {gamma} dB, coherent [dB]", output_snr(envelope + nc), coherent, tol)
        near(f"mu {mu}, input {gamma} dB, envelope [dB]", output_snr(low_pass(np.hypot(envelope + nc, ns))), ideal, tol)

# ---------- the detector on the receiver board: 1N4148, R20 10 k, C13, then R21 47 k, C14 680 pF
print("\nDetector on the receiver board")
IS, NVT, wc, wm = 4.352e-9, 1.906 * .02585, 2 * math.pi * 1e5, 2 * math.pi * 1e3


def board(mu, C13):
    def slope(s, v):
        diode = IS * (math.exp(min((3 * (1 + mu * math.cos(wm * s)) * math.cos(wc * s) - v[0]) / NVT, 60)) - 1)
        i = (v[0] - v[1]) / 47e3
        return (diode - v[0] / 1e4 - i) / C13, i / 680e-12
    s = np.arange(4000) * 1e-3 / 4000 + 2e-3                  # the third message period, 4 MHz
    v2 = solve_ivp(slope, (0, 3e-3), (0, 0), "LSODA", s, rtol=1e-7, atol=1e-9, max_step=1e-6).y[1]
    A = 2 * abs(np.fft.rfft(v2)) / len(v2)
    return A[1], 100 * math.sqrt((A[2:10] ** 2).sum()) / A[1]


for C13, rows in {4.7e-9: ((.3, .796, .09), (.5, 1.325, .19), (.8, 2.097, 1.35), (1, 2.488, 6.40)),
                  10e-9: ((.3, .832, .15), (.5, 1.384, .40), (.8, 2.138, 3.91), (1, 2.495, 9.15))}.items():
    for mu, tone, thd in rows:
        a, b = board(mu, C13)
        near(f"RC {C13 * 1e10:.0f} us, mu {mu}, tone [V]", a, tone, .01 * tone)
        near(f"RC {C13 * 1e10:.0f} us, mu {mu}, THD [%]", b, thd, .1 + .03 * thd)

# ---------- the light link with phasors
print("\nLight link, 1 kHz tone from the Arduino and 100 Hz from the lamp")
jw = lambda freq: 2j * math.pi * freq
x = 1.5 / 12 * 57e3                                            # VR2 at 1.5 V, fed through R7 47 k
wiper = lambda s: 1 / (1 / x + 1 / (57e3 - x) + s * 100e-9)    # with C5
tia = lambda s: 47e3 / (1 + s * 47e3 * 10e-12)                 # R13 and C8
volume = lambda s: s * 1e4 * 470e-9 / (1 + s * 1e4 * 470e-9)   # C15 and the volume control
gain = lambda s, Rf: s * 1e-4 / (1 + s * 1e-4) * (1 + Rf / 1e3 * s * 1e-5 / (1 + s * 1e-5))
s = jw(1000)
square = 5 * 2 / math.pi                                       # first harmonic of a 0 to 5 V square wave
driver = (10e3 + wiper(s)) / (79e3 + 1 / (s * 470e-9) + wiper(s))
tone = abs(square * driver / 10 * 32e-6 * tia(s) * volume(s))
s = jw(100)
hum = abs(1.5e-6 * tia(s) * volume(s))
near("no carrier, tone at J8 [mV]", 1e3 * tone, 63, .5)
near("no carrier, hum at J8 [mV]", 1e3 * hum, 67, .5)
near("no carrier, tone above hum [dB]", 2 * db(tone / hum), -.5, .05)
left = abs(1.5e-6 * tia(s) * gain(s, 10e3) * gain(s, 3e3) * volume(s))
count += 1
print(f"   with the carrier, at most {1e3 * left:.2f} mV of hum passes the two gain stages, {2 * db(1.11 / left):.0f} dB below the 1.11 V tone")
if 2 * db(1.11 / left) < 60:
    wrong.append("hum with the carrier")

print(f"\n{count - len(wrong)} of {count} numbers agree with the reports.")
if wrong:
    raise SystemExit("Different: " + ", ".join(wrong))
