# Li-Fi Audio Link

Two circuit boards that send sound across a table on a beam of light. One drives an LED with the sound on a 100 kHz carrier. The other catches the light with a photodiode and plays it on a speaker. The project also has a digital half: a PCM simulator in MATLAB.

<p align="center"><img src="docs/bench.jpg" width="804" alt="Both green boards on a lab table with a breadboard, an Arduino, a 9 V battery, a power supply set to 12 V and an oscilloscope that shows a 100 kHz square wave."></p>

<p align="center"><sub>Our two boards with their wiring. The picture is put together from several lab photos: the oscilloscope and the power supply were photographed separately, and parts of their cables are drawn. The screen shows the carrier we measured on the transmitter.</sub></p>

**[Put a probe on the boards and listen, in your browser](https://omarihabshehab.github.io/lifi-audio-link/)** &nbsp;·&nbsp; **[Li-Fi report, 16 pages](reports/LiFi_AM_Report.pdf)** &nbsp;·&nbsp; **[PCM report, 21 pages](reports/PCM_Report.pdf)** &nbsp;·&nbsp; **[Slides](reports/Slides.pdf)**

## Why the light needs a carrier

Lamps on the mains flicker 100 times per second, and the photodiode turns that into a hum. If the LED follows the sound directly, the hum is as loud as the sound. On a 100 kHz carrier the sound is far away from 100 Hz, so two high-pass filters can remove the lamp before the sound is recovered.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/link-dark.svg"><img src="docs/link-light.svg" width="804" alt="Two simulated signals over 20 milliseconds. With the carrier the test signal has the same height all the time. Without it the signal is small and rides on the slow wave of the room lamp."></picture></p>

| At the volume control | 1 kHz tone | 100 Hz hum | Tone above hum |
|---|---|---|---|
| **With the carrier** | 1.11 V | 0.1 mV | **over 60 dB** |
| Without it | 63 mV | 67 mV | −0.5 dB |

The real link was tested and works. The chart and the table are simulations of the same circuit at 30 cm. They assume how much of the light arrives, 32 µA in the photodiode for each ampere in the LED, so the levels on the boards are different.

## The two boards

| Transmitter, 120 × 85 mm | Receiver, 150 × 95 mm |
|---|---|
| <img src="docs/tx.jpg" width="390" alt="The transmitter board from above, with its op-amp in the middle and the LED transistor on a heatsink."> | <img src="docs/rx.jpg" width="390" alt="The receiver board from above, with the photodiode in the top left corner and the speaker amplifier at the bottom."> |

Both were drawn in KiCad. The sound takes this path:

1. The phone plugs into the transmitter, and U1 amplifies its signal.
2. The function generator in the lab puts the sound on the 100 kHz carrier. This is AM, amplitude modulation.
3. U1 and the transistor Q1 turn the voltage into LED current. The signal rides on a steady 150 mA, because light cannot be negative.
4. On the receiver, the BPW34 photodiode and U3 turn the light back into a voltage.
5. The two stages of U4 remove the room lamp and amplify the carrier.
6. A diode, a capacitor and a resistor follow the peaks of the carrier, which gives the sound back. A low-pass filter takes out what is left of the carrier.
7. An LM386 drives the speaker.

One jumper on each board, JP1 and JP2, skips the carrier so that both ways can be compared.

## Getting the sound back with one diode

The capacitor charges on each peak of the carrier and discharges through the resistor in between. The product RC decides how well that works. Here the tone is 1 kHz and the modulation index µ is 0.5:

| RC | Tone | Distortion | Carrier left over |
|---|---|---|---|
| 10 µs, too fast | 1.07 V | 0.01% | 2.46 V peak to peak |
| **100 µs** | **1.43 V** | **0.01%** | 0.42 V peak to peak |
| 1 ms, too slow | 0.91 V | 28.89% | 0.12 V peak to peak |

The longest RC that still follows this tone is 276 µs. The board uses 47 µs, because music has higher notes than the test tone. A model of the board with a real diode and the low-pass filter gives a tone of 1.33 V with 0.19% distortion.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/snr-dark.svg"><img src="docs/snr-light.svg" width="804" alt="Signal-to-noise ratio of the sound against that of the received signal. The diode detector follows the coherent one between 10 and 30 dB, falls behind below that and levels off near 30 dB."></picture></p>

<p align="center"><sub>Simulation at µ = 1 with RC = 100 µs.</sub></p>

The diode does as well as a coherent detector over most of the range. In strong noise it loses the sound sooner. With a very clean signal it stops improving near 30 dB, because at µ = 1 the capacitor cannot follow the envelope down to zero. At µ = 0.5 this limit does not appear.

AM pays for its simple receiver. For the same quality of sound it needs 9.5 dB more signal than DSB-SC at µ = 0.5, and 4.8 dB more at µ = 1.

## The digital half: PCM

The simulator samples a signal, rounds each sample to a level, sends the levels as bits and builds the signal again. These are the four cases of the report, all with a 10 Hz tone:

| Case | Samples per second | Levels | Line code | Bit rate | SNR of the output |
|---|---|---|---|---|---|
| 1 | 40 | 8 | Unipolar NRZ | 120 bit/s | 15.63 dB |
| 2 | 20 | 32 | Polar NRZ | 100 bit/s | 30.10 dB |
| 3 | 20 | 32, µ-law | Manchester | 100 bit/s | 17.35 dB |
| 4 | 15 | 16 | Unipolar NRZ | 60 bit/s | −2.65 dB |

The channel has no noise here, so every bit arrives. Case 3 is worse than case 2 because µ-law spends its fine levels on quiet signals, and this tone is at full volume. Case 4 fails for another reason. It takes 15 samples per second, and a 10 Hz tone needs at least 20:

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/alias-dark.svg"><img src="docs/alias-light.svg" width="804" alt="A 10 Hz tone and its samples, 15 per second. The same samples also lie on a 5 Hz tone, and that is the one the receiver builds."></picture></p>

## On the bench

| The carrier, 99.82 kHz | The LED, driven by the transmitter |
|---|---|
| <img src="docs/scope.jpg" width="390" alt="Oscilloscope screen with a square wave, 6.60 V peak to peak, 99.82 kHz, dated 28 December 2026."> | <img src="docs/led.jpg" width="390" alt="A small yellow LED lit at the output terminal of the transmitter."> |

The transmitter did not work at first. We found four faults and fixed them:

- Pin 8 of U1 had no +12 V. A wire link brings it there now.
- The ground wire at J5 was loose.
- The base of Q1 had a cold solder joint.
- The LED bias stood at 4.97 V. The trimmer VR2 brings it down.

The supply rails measured +11.7 V and −9.6 V. The negative one is a 9 V battery. After these fixes the whole link worked.

The Li-Fi report was handed in before the bench test, so its measurement tables still say "pending". It is here as we submitted it.

## Checks

| What | Compared with | Numbers |
|---|---|---|
| PCM simulator in MATLAB | PCM report | 20 |
| AM, detector and noise in MATLAB | Li-Fi report | 80 |
| JavaScript version on the web page | Both reports | 67 |
| Python version, written without the MATLAB code | Both reports | 53 |

GitHub repeats all of them after every change to the code, and compiles the Arduino sketch.

```matlab
addpath('tests')
check_results            % about two minutes
```

## Run it

MATLAB R2025a or newer, without toolboxes:

```matlab
cd pcm
run_all_cases            % the four cases, with their figures in pcm/figures
pcm_main                 % one case, or your own signal and settings

cd ../am
am_main                  % every table and figure of the Li-Fi report, about two minutes
```

An Arduino UNO can test the boards without a function generator. [`LiFi_Tester.ino`](arduino/LiFi_Tester/LiFi_Tester.ino) makes the test signal and measures the tone and the hum at the receiver.

1. Take the jumper off JP1. Connect pin 9 through 1 kΩ to its middle pin.
2. Connect J8 pin 1 on the receiver through 10 µF to A1, with the + side at A1. Add 20 kΩ from A1 to 5 V and 20 kΩ from A1 to ground.
3. Join the grounds of the Arduino and both boards.
4. Open the Serial Monitor at 115200 baud. Send `a` for the carrier or `b` for no carrier, and then `m` to measure.

## Files

| Path | Contents |
|---|---|
| `am/` | AM, the envelope detector, noise, and the model of the detector on the board |
| `pcm/` | The PCM simulator, one file for each block |
| `arduino/` | The tester |
| `reports/` | Both reports and the slides |
| `site/` | The web page. `sim.js` holds the calculations |
| `tests/`, `tools/` | The checks, and the scripts that made the charts |

## Team

Communications Theory and Systems (CIE 337), Zewail City, Fall 2026.

[Mohamed Tamer](https://github.com/MohamedO6), Omar Ihab and Mazen Adel.
