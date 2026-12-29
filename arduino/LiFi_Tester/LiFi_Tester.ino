// CIE 337 - Li-Fi audio link
// Arduino Uno/Nano used as signal generator and simple analyser for the TX and RX boards
//
// D9 -> 1k  -> middle pin of JP1 on TX (take the jumper off)
// A0 <- 10k <- test point (TP3, TP6 or TP7 only, must stay between 0 and 5 V)
// A1 <- 10uF <- J8 pin 1 on RX, + side of the cap on A1
//       A1 also has 20k to 5V and 20k to GND, so it sits at 2.5 V
// GND of the Arduino goes to GND of both boards

const int outPin = 9;     // has to be pin 9, it is the Timer1 output
const int dcPin = A0;
const int audioPin = A1;

const float Vref = 5.00;  // change this to the real 5V pin voltage (multimeter)

const float minLevel = 0.0005;  // 0.5 mV, anything smaller is lost in the ADC noise

const int fs = 5000;     // sampling rate in Hz
const int N = 500;        // 0.1 s of samples, fits full cycles of both 100 Hz and 1 kHz
int samples[N];

char mode = 'o';


// Timer2 calls this 2000 times per second.
// Each call connects or disconnects the carrier from pin 9, which gives 1 kHz on/off.
ISR(TIMER2_COMPA_vect) {
  TCCR1A ^= (1 << COM1A0);
}

void outputOff() {
  TIMSK2 = 0;
  TCCR2A = 0;
  TCCR2B = 0;
  TCCR1A = 0;
  TCCR1B = 0;
  digitalWrite(outPin, LOW);
}

// Square wave on pin 9 using Timer1 in CTC mode
// f = 16 MHz / (2 * (top + 1))
void squareWave(int top) {
  TCNT1 = 0;
  OCR1A = top;
  TCCR1A = (1 << COM1A0);
  TCCR1B = (1 << WGM12) | (1 << CS10);
}

void carrierOnly() {
  outputOff();
  squareWave(79);         // 100 kHz
  Serial.println("Carrier only, 100 kHz");
}

void amTone() {
  outputOff();
  squareWave(79);         // 100 kHz carrier

  // Timer2: 16 MHz / 64 / 125 = 2 kHz
  TCNT2 = 0;
  OCR2A = 124;
  TCCR2A = (1 << WGM21);
  TCCR2B = (1 << CS22);
  TIMSK2 = (1 << OCIE2A);
  Serial.println("AM tone, 100 kHz carrier switched at 1 kHz");
}

void basebandTone() {
  outputOff();
  squareWave(7999);       // 1 kHz
  Serial.println("Baseband tone, 1 kHz square wave");
}


void readTestPoint() {
  long sum = 0;
  for (int i = 0; i < 256; i++) {
    sum += analogRead(dcPin);
  }
  float volts = (sum / 256.0) * Vref / 1023.0;
  Serial.print("Test point = ");
  Serial.print(volts, 3);
  Serial.println(" V");
}

void takeSamples() {
  unsigned long next = micros();
  for (int i = 0; i < N; i++) {
    while ((long)(micros() - next) < 0) {
      // wait for the next sample time
    }
    samples[i] = analogRead(audioPin);
    next += 1000000L / fs;
  }
}

// Goertzel algorithm: peak amplitude (in volts) of one frequency.
// A full FFT is not needed because we only look at 1 kHz and 100 Hz.
float amplitudeAt(float f) {
  float w = 2 * PI * f / fs;
  float k = 2 * cos(w);
  float s, s1 = 0, s2 = 0;

  for (int i = 0; i < N; i++) {
    s = samples[i] + k * s1 - s2;
    s2 = s1;
    s1 = s;
  }

  float re = s1 - s2 * cos(w);
  float im = s2 * sin(w);
  return 2 * sqrt(re * re + im * im) / N * Vref / 1023.0;
}

void measureAudio() {
  const int runs = 8;
  float toneSum = 0;
  float humSum = 0;
  bool clipped = false;

  for (int r = 0; r < runs; r++) {
    takeSamples();
    for (int i = 0; i < N; i++) {
      if (samples[i] < 5 || samples[i] > 1018) clipped = true;
    }
    float a = amplitudeAt(1000);
    float b = amplitudeAt(100);
    toneSum += a * a;
    humSum += b * b;
  }

  float tone = sqrt(toneSum / runs);   // rms average of the 8 runs
  float hum = sqrt(humSum / runs);

  Serial.print("mode ");
  Serial.print(mode);
  Serial.print(":  tone = ");
  Serial.print(tone * 1000, 1);
  Serial.print(" mV   hum = ");
  Serial.print(hum * 1000, 1);
  Serial.print(" mV   tone/hum = ");
  if (tone < minLevel) {
    Serial.println("no tone");
  } else if (hum < minLevel) {
    // hum is too small for the ADC, so this is only a lower limit
    Serial.print("> ");
    Serial.print(20 * log10(tone / minLevel), 1);
    Serial.println(" dB");
  } else {
    Serial.print(20 * log10(tone / hum), 1);
    Serial.println(" dB");
  }

  if (clipped) Serial.println("Input is clipping, turn down VR3 or the volume");
}

// Prints 0.1 s of the audio signal, one value every 0.2 ms (for Excel or the Serial Plotter)
void printWaveform() {
  takeSamples();
  for (int i = 0; i < N; i++) {
    Serial.println((samples[i] - 511.5) * Vref / 1023.0, 3);
  }
}

void printMenu() {
  Serial.println("a: AM tone   b: baseband tone   c: carrier   o: off");
  Serial.println("v: test point voltage   m: measure tone and hum   p: print waveform");
}


void setup() {
  pinMode(outPin, OUTPUT);
  Serial.begin(115200);
  Serial.println("Li-Fi tester");
  printMenu();
}

void loop() {
  if (Serial.available() == 0) return;

  char c = Serial.read();
  if (c == '\n' || c == '\r') return;

  if (c == 'a' || c == 'b' || c == 'c' || c == 'o') mode = c;

  if (c == 'a') amTone();
  else if (c == 'b') basebandTone();
  else if (c == 'c') carrierOnly();
  else if (c == 'o') {
    outputOff();
    Serial.println("Output off");
  }
  else if (c == 'v') readTestPoint();
  else if (c == 'm') measureAudio();
  else if (c == 'p') printWaveform();
  else printMenu();
}
