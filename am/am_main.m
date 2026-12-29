%% Li-Fi audio link, conventional AM (DSB-LC), CIE 337 Final Project Part II
% Runs all the simulations of the report and prints the numbers of Tables 1, 2, 3 and 5.
% The Monte Carlo part (section 5) is the slow one, give it a few minutes.

clear; clc; close all;
rng(1);  % same noise every run

%% Parameters
fc   = 100e3;     % carrier frequency (Hz)
fm   = 1e3;       % message tone frequency (Hz)
Ac   = 3;         % carrier amplitude (V)
W    = 2e3;       % message bandwidth = receiver LPF cutoff (Hz)
fs   = 4e6;       % simulation sampling rate (Hz)
T    = 20e-3;     % record length (s) = 20 message periods
tau0 = 100e-6;    % detector time constant R1*C1 = 10 kOhm * 10 nF

t  = (0:round(T*fs)-1)/fs;
mn = cos(2*pi*fm*t);  % message, min = -1
c  = cos(2*pi*fm*t);  sn = sin(2*pi*fm*t);  % for the SNR fit
tw = t <= 2e-3;  % plot two message periods

%% 1) AM signal and spectrum, mu = 0.5 (Fig. 2)
mu = 0.5;
s  = am_modulator(mn, mu, Ac, fc, t);
N  = numel(s);
S  = abs(fft(s))/N;  % two-sided
f  = (0:N-1)*fs/N;
Pc = Ac^2/2;  Psb = mu^2*Ac^2/4;
fprintf('mu = %.2f: Pc = %.3f W, Psb = %.4f W, efficiency = %.2f %%\n', ...
        mu, Pc, Psb, 100*Psb/(Pc + Psb));

figure(1); clf; set(gcf, 'Position', [60 60 790 300]);
subplot(1,2,1);
plot(t(tw)*1e3, s(tw), 'Color', [0.3 0.45 0.85]); hold on;
plot(t(tw)*1e3, Ac*(1 + mu*mn(tw)), 'k--', 'LineWidth', 1.2);
plot(t(tw)*1e3, -Ac*(1 + mu*mn(tw)), 'k--', 'LineWidth', 1.2); hold off;
grid on; xlabel('t (ms)'); ylabel('s(t) (V)');
title('AM signal, \mu = 0.5 (dashed: \pmA_c[1+\mu m_n(t)])');
subplot(1,2,2);
k = f >= 97e3 & f <= 103e3;
stem(f(k)/1e3, S(k), 'b', 'Marker', 'none', 'LineWidth', 2);
grid on; xlim([97 103]); ylim([0 1.2*Ac/2]);
xlabel('f (kHz)'); ylabel('|S(f)| (V)'); title('Amplitude spectrum (f > 0)');

%% 2) Different mu, RC = 100 us (Fig. 3, Table 1)
mu_set = [0.5 1 1.5];
figure(2); clf; set(gcf, 'Position', [60 60 790 280]);
for i = 1:3
    s  = am_modulator(mn, mu_set(i), Ac, fc, t);
    vd = env_detector(s, fs, tau0);
    [A1, thd] = tone_thd(vd, fs, fm, 9);
    fprintf('mu = %.1f: output tone %.3f V (ideal %.3f V), THD = %.2f %%\n', ...
            mu_set(i), A1, mu_set(i)*Ac, 100*thd);
    subplot(1,3,i);
    plot(t(tw)*1e3, s(tw), 'Color', [0.65 0.75 0.95]); hold on;
    plot(t(tw)*1e3, Ac*(1 + mu_set(i)*mn(tw)), 'k--', 'LineWidth', 1);
    plot(t(tw)*1e3, vd(tw), 'r', 'LineWidth', 1.3); hold off;
    grid on; xlabel('t (ms)'); ylabel('Voltage (V)');
    title(sprintf('\\mu = %g, THD = %.2f %%', mu_set(i), 100*thd));
end

%% 3) Different RC, mu = 0.5 (Fig. 4, Table 2)
mu = 0.5;
s  = am_modulator(mn, mu, Ac, fc, t);
tau_set = [10e-6 100e-6 1e-3];
mid = t > 5e-3 & t < 15e-3;
figure(3); clf; set(gcf, 'Position', [60 60 790 280]);
for i = 1:3
    vd  = env_detector(s, fs, tau_set(i));
    [A1, thd] = tone_thd(vd, fs, fm, 9);
    rip = vd - ideal_filter(vd, fs, 0, 20e3);  % what is above 20 kHz
    fprintf('RC = %g us: output tone %.3f V, THD = %.2f %%, ripple = %.3f Vpp\n', ...
            tau_set(i)*1e6, A1, 100*thd, max(rip(mid)) - min(rip(mid)));
    subplot(1,3,i);
    plot(t(tw)*1e3, s(tw), 'Color', [0.65 0.75 0.95]); hold on;
    plot(t(tw)*1e3, Ac*(1 + mu*mn(tw)), 'k--', 'LineWidth', 1);
    plot(t(tw)*1e3, vd(tw), 'r', 'LineWidth', 1.3); hold off;
    grid on; xlabel('t (ms)'); ylabel('Voltage (V)');
    if tau_set(i) >= 1e-3, lab = sprintf('%g ms', tau_set(i)*1e3);
    else, lab = sprintf('%g \\mus', tau_set(i)*1e6); end
    title(sprintf('RC = %s, THD = %.2f %%', lab, 100*thd));
end

%% 4) Clean and noisy case, mu = 0.5 (Fig. 5)
mu = 0.5;
s  = am_modulator(mn, mu, Ac, fc, t);
g_show = [30 6];
figure(4); clf; set(gcf, 'Position', [60 60 790 430]);
for i = 1:2
    r  = am_channel(s, g_show(i), W, fs);
    rb = ideal_filter(r, fs, fc - W, fc + W);  % receiver BPF
    ye = ideal_filter(env_detector(rb, fs, tau0), fs, 0, W);
    ye = ye - mean(ye);
    subplot(2,2,i);
    plot(t(tw)*1e3, rb(tw), 'Color', [0.3 0.45 0.85]); grid on;
    xlabel('t (ms)'); ylabel('Voltage (V)');
    title(sprintf('BPF output, \\gamma = %d dB', g_show(i)));
    subplot(2,2,i+2);
    plot(t(tw)*1e3, mu*Ac*mn(tw), 'k--', 'LineWidth', 1.2); hold on;
    plot(t(tw)*1e3, ye(tw), 'r', 'LineWidth', 1.2); hold off; grid on;
    xlabel('t (ms)'); ylabel('Voltage (V)');
    title(sprintf('Detector output, \\gamma = %d dB', g_show(i)));
    ylim([-2.6 4.8]);
    legend('\muA_c m_n(t)', 'y_D(t)', 'Location', 'northeast', 'Orientation', 'horizontal');
end

%% 5) Output SNR versus gamma (Fig. 6, Table 3)
% The fit also picks up a bit of noise (2 out of K = 2*W*T5 degrees of freedom),
% so Ps and Pn are corrected for it below.
T5  = 0.1;  % longer record, less spread
t5  = (0:round(T5*fs)-1)/fs;
mn5 = cos(2*pi*fm*t5);  c5 = mn5;  sn5 = sin(2*pi*fm*t5);
gam = -6:2:40;  ntr = 12;  mu_list = [0.5 1];
K   = 2*round(W*T5);
SNR = zeros(numel(mu_list), numel(gam), 3);  % coherent, ideal envelope, RC
for a = 1:numel(mu_list)
    s = am_modulator(mn5, mu_list(a), Ac, fc, t5);
    for g = 1:numel(gam)
        Ps = zeros(1,3);  Pn = zeros(1,3);
        for tr = 1:ntr
            r  = am_channel(s, gam(g), W, fs);
            rb = ideal_filter(r, fs, fc - W, fc + W);  % receiver BPF
            Y  = {coherent_detector(rb, fc, t5, fs, W), ...
                  ideal_filter(envelope_ideal(rb), fs, 0, W), ...
                  ideal_filter(env_detector(rb, fs, tau0), fs, 0, W)};
            for d = 1:3
                [~, p_s, p_n] = snr_measure(Y{d}, c5, sn5);
                Ps(d) = Ps(d) + p_s;  Pn(d) = Pn(d) + p_n;
            end
        end
        Pn_c = Pn*K/(K - 2);
        Ps_c = Ps - Pn*2/(K - 2);
        Ps_c(Ps_c <= 0) = NaN;  % message lost in the noise
        SNR(a, g, :) = 10*log10(Ps_c./Pn_c);
    end
end
fprintf('\nOutput SNR (dB): theory, coherent, ideal envelope, RC detector\n');
for a = 1:numel(mu_list)
    th_dB = 10*log10(mu_list(a)^2/(2 + mu_list(a)^2));
    for g = find(ismember(gam, 0:10:40))
        fprintf('mu = %.1f, gamma = %2d dB: %6.2f %6.2f %6.2f %6.2f\n', ...
                mu_list(a), gam(g), gam(g) + th_dB, SNR(a,g,:));
    end
end

figure(5); clf; set(gcf, 'Position', [60 60 790 330]);
for a = 1:numel(mu_list)
    mu  = mu_list(a);
    eta = mu^2/(2 + mu^2);
    subplot(1,2,a);
    plot(gam, gam, 'k:', 'LineWidth', 1); hold on;
    plot(gam, gam + 10*log10(eta), 'k-', 'LineWidth', 1.2);
    plot(gam, SNR(a,:,1), 'bo', 'MarkerSize', 5);
    plot(gam, SNR(a,:,2), 'rx', 'MarkerSize', 6);
    plot(gam, SNR(a,:,3), 'g^', 'MarkerSize', 5); hold off;
    grid on; xlim([gam(1) gam(end)]);
    xlabel('\gamma = S_i/(N_0W) (dB)'); ylabel('SNR_o (dB)');
    title(sprintf('\\mu = %g', mu));
    legend('DSB-SC/SSB: SNR_o = \gamma', 'AM theory', 'coherent (sim.)', ...
           'ideal envelope (sim.)', 'RC detector (sim.)', 'Location', 'southeast', 'FontSize', 7);
end

%% 6) Circuit model of the detector on the RX board (Fig. 12, Table 5)
% Input is the AM signal at TP5, Ac = 3 V (set with VR3 on the board).
% C1 = 10 nF is the 100 us design, C1 = 4.7 nF (47 us) is what we soldered.
fs_hw = 20e6;  T_hw = 4e-3;
th  = (0:round(T_hw*fs_hw)-1)/fs_hw;
ss  = th >= T_hw - 2e-3;  % last two periods only
R1 = 10e3; R2 = 47e3; C2 = 680e-12;
Is = 4.352e-9;  nVT = 1.906*0.02585;  % 1N4148, Nexperia model
H2 = 1/abs(1 + 1j*2*pi*fm*R2*C2);  % gain of the output LPF at fm
C1_set = [10e-9 4.7e-9];  mu_hw = [0.3 0.5 0.8 1];
fprintf('\nCircuit-level model, Ac = %g V at TP5\n', Ac);
for i = 1:2
    for mu = mu_hw
        vch = am_modulator(cos(2*pi*fm*th), mu, Ac, fc, th);
        [v1, v2] = hw_detector(vch, fs_hw, R1, C1_set(i), R2, C2, Is, nVT);
        x    = v2(ss) - mean(v2(ss));
        [A1, thd] = tone_thd(x, fs_hw, fm, 9);
        rip  = x - ideal_filter(x, fs_hw, 0, 20e3);
        fprintf('RC = %3.0f us, mu = %.1f: tone %.3f V (ideal %.3f V), THD = %.2f %%, ripple = %.1f mVpp\n', ...
                R1*C1_set(i)*1e6, mu, A1, mu*Ac*H2, 100*thd, 1e3*(max(rip) - min(rip)));
    end
end
% Board case, mu = 0.5
mu  = 0.5;
vch = am_modulator(cos(2*pi*fm*th), mu, Ac, fc, th);
[v1, v2] = hw_detector(vch, fs_hw, R1, 4.7e-9, R2, C2, Is, nVT);
vout = v2 - mean(v2(ss));
figure(6); clf; set(gcf, 'Position', [60 60 790 280]);
tt = (th(ss) - th(find(ss, 1)))*1e3;
subplot(1,3,1); plot(tt, vch(ss), 'Color', [0.3 0.45 0.85]); grid on;
xlabel('t (ms)'); ylabel('Voltage (V)'); title('Detector input at TP5');
subplot(1,3,2); plot(tt, v1(ss), 'r', tt, v2(ss), 'k', 'LineWidth', 1.1); grid on;
xlabel('t (ms)'); ylabel('Voltage (V)'); title('v_1 (C_{13}) and v_2 (C_{14})');
legend('v_1', 'v_2', 'Location', 'north', 'Orientation', 'horizontal'); ylim([0.6 4.9]);
subplot(1,3,3); plot(tt, vout(ss), 'r', 'LineWidth', 1.3); hold on;
plot(tt, mu*Ac*cos(2*pi*fm*th(ss)), 'k--'); hold off; grid on;
xlabel('t (ms)'); ylabel('Voltage (V)'); title('Output after DC block');
legend('v_{out}', '\muA_c m_n(t)', 'Location', 'north', 'Orientation', 'horizontal'); ylim([-1.7 2.5]);

% White background even if MATLAB is in dark mode (theme needs R2025a or newer)
for k = 1:6
    try theme(figure(k), 'light'); catch, end
end
