%% PCM simulator, CIE 337 Final Project Part I
% Chain: sampler, quantizer, encoder, channel, decoder, reconstruction LPF.

if ~exist('case_no', 'var')  % set by run_all_cases.m
    case_no = input('Test case (1-4), or 0 to enter your own parameters: ');
end

%% Settings
T = 1;  % record length (s)
t_view = 0.4;  % time window of the time plots (s)
A = 1;  % line-code amplitude (V)
spb = 100;  % samples per bit for drawing the line code (even)
sigma_n = 0;  % channel noise rms (V), 0 = ideal channel

switch case_no
    case 1, m_str = '5*cos(2*pi*10*t)'; fs = 40; mu = 0; L = 8;
        mp = 5; code = 'unipolar';
    case 2, m_str = '5*cos(2*pi*10*t)'; fs = 20; mu = 0; L = 32;
        mp = 5; code = 'polar';
    case 3, m_str = '5*cos(2*pi*10*t)'; fs = 20; mu = 100; L = 32;
        mp = 5; code = 'manchester';
    case 4, m_str = '5*cos(2*pi*10*t)'; fs = 15; mu = 0; L = 16;
        mp = 5; code = 'unipolar';
    otherwise
        m_str = input( ...
            'm(t) in terms of t (use .* ./ .^) [5*cos(2*pi*10*t)]: ', 's');
        if isempty(m_str), m_str = '5*cos(2*pi*10*t)'; end
        fs = input('Sampling frequency fs in Hz [40]: ');
        if isempty(fs), fs = 40; end
        mu = input('mu (0 = uniform mid-rise) [0]: ');
        if isempty(mu), mu = 0; end
        L = input('Number of levels L [8]: ');
        if isempty(L), L = 8; end
        mp = input('Peak quantization level mp [5]: ');
        if isempty(mp), mp = 5; end
        code = input( ...
            'Line code: unipolar / polar / manchester [unipolar]: ', 's');
        if isempty(code), code = 'unipolar'; end
        Tin = input('Record length T in s [1]: ');
        if ~isempty(Tin), T = Tin; end
        t_view = min(T, 20/fs);
end
m = str2func(['@(t) ' m_str]);

%% Dense grid for the analog signals (about 20 kHz, an integer multiple of fs)
K = max(20, ceil(20e3/fs));
fa = K*fs;
Ns = round(T*fs);
T = Ns/fs;
t = (0:Ns*K-1)/fa;
x = m(t) + zeros(size(t));

%% PCM chain
[xs, ts] = pcm_sampler(m, fs, T);
[xq, idx, Delta] = pcm_quantizer(xs, L, mp, mu);
[s, tb, bits] = pcm_encoder(idx, L, fs, code, A, spb);
r = s + sigma_n*randn(size(s));
[xq_hat, idx_hat, bits_hat] = pcm_decoder(r, L, mp, mu, code, A, spb);
y = pcm_recon_filter(xq_hat, fs, t);

%% Summary
n = max(1, ceil(log2(L)));
Rb = n*fs;
SQNR = 10*log10(sum(xs.^2)/sum((xq - xs).^2));
SNRy = 10*log10(sum(x.^2)/sum((y - x).^2));
fprintf('\n--- PCM simulation: m(t) = %s ---\n', m_str);
fprintf('fs = %g Hz, L = %d, mp = %g, mu = %g, line code = %s\n', ...
    fs, L, mp, mu, code);
fprintf('n = %d bits/sample, Rb = %g bit/s, step = %.4g V\n', n, Rb, Delta);
fprintf('SQNR of the quantized samples   = %.2f dB\n', SQNR);
fprintf('Bit errors after the decoder    = %d of %d\n', ...
    sum(bits ~= bits_hat), numel(bits));
fprintf('SNR of y(t) with respect to m(t) = %.2f dB\n', SNRy);

%% Figures
iv = t <= t_view + 1e-12;
isv = ts <= t_view + 1e-12;
lev = pcm_levels(L, mp, mu);
cname = lower(code);
cname(1) = upper(cname(1));

% Figure 1: source and sampled signal
figure(1); clf; set(gcf, 'Position', [60 60 790 310]);
plot(t(iv), x(iv), 'b-', 'LineWidth', 1.2); hold on;
stem(ts(isv), xs(isv), 'r', 'filled', 'MarkerSize', 4, 'LineWidth', 1);
hold off; grid on; box on;
xlabel('t (s)'); ylabel('Amplitude (V)');
title(sprintf('Source signal and sampled signal (f_s = %g Hz)', fs));
legend('m(t)', 'm(nT_s)', 'Location', 'northeast');

% Figure 2: sampled and quantized signal, quantizer levels dotted
figure(2); clf; set(gcf, 'Position', [60 60 790 310]); hold on;
for k = 1:L
    plot([0 t_view], [lev(k) lev(k)], ':', 'Color', [0.7 0.7 0.7]);
end
h1 = stem(ts(isv), xs(isv), 'b', 'filled', 'MarkerSize', 4, 'LineWidth', 1);
h2 = stem(ts(isv), xq(isv), 'r--', 'Marker', 's', 'MarkerSize', 7, ...
    'LineWidth', 1);
hold off; grid on; box on;
xlabel('t (s)'); ylabel('Amplitude (V)');
if mu > 0
    qname = sprintf('\\mu-law, \\mu = %g', mu);
else
    qname = 'uniform mid-rise';
end
title(sprintf('Sampled and quantized signal (%s, L = %d, m_p = %g)', ...
    qname, L, mp));
legend([h1 h2], 'sampled m(nT_s)', 'quantized', 'Location', 'northeast');

% Figure 3: encoder output, whole words up to about 32 bits
Nb_show = min(numel(bits), n*max(1, floor(32/n)));
ib = 1:Nb_show*spb;
Tb = 1/Rb;
figure(3); clf; set(gcf, 'Position', [60 60 790 310]);
stairs([tb(ib) Nb_show*Tb], [s(ib) s(ib(end))], 'b', 'LineWidth', 1.4);
hold on;
if strcmpi(code, 'unipolar'), yl = [-0.4 1.6]*A; else, yl = [-1.6 1.6]*A; end
for k = 0:n:Nb_show  % word boundaries
    plot([k k]*Tb, yl, 'k--', 'Color', [0.5 0.5 0.5]);
end
for k = 1:Nb_show
    text((k - 0.5)*Tb, yl(2) - 0.15*A, sprintf('%d', bits(k)), ...
        'HorizontalAlignment', 'center', 'FontSize', 9);
end
hold off; grid on; box on; ylim(yl); xlim([0 Nb_show*Tb]);
xlabel('t (s)'); ylabel('Amplitude (V)');
title(sprintf( ...
    '%s line code: n = %d bits/sample, R_b = %g bit/s (first %d words)', ...
    cname, n, Rb, Nb_show/n));

% Figure 4: source and destination signal
figure(4); clf; set(gcf, 'Position', [60 60 790 310]);
plot(t(iv), x(iv), 'b-', 'LineWidth', 1.2); hold on;
plot(t(iv), y(iv), 'r--', 'LineWidth', 1.4); hold off;
grid on; box on;
xlabel('t (s)'); ylabel('Amplitude (V)');
title('Source signal and destination output');
legend('source m(t)', 'destination y(t)', 'Location', 'northeast');

% Figure 5: two-sided amplitude spectra
f_view = 3*fs;
N = numel(t);
df = 1/T;
kv = -round(f_view/df):round(f_view/df);
fv = kv*df;
X = abs(fft(x)/N);
X = X(mod(kv, N) + 1);
Xs = abs(fft(xs)/Ns);
Xs = Xs(mod(kv, Ns) + 1);  % DFT of the samples is periodic in f (period fs)
Y = abs(fft(y)/N);
Y = Y(mod(kv, N) + 1);
ymax = 1.15*max([X Xs Y]);
figure(5); clf; set(gcf, 'Position', [60 60 790 600]);
subplot(3,1,1);
stem(fv, X, 'b', 'Marker', 'none', 'LineWidth', 1.5);
grid on; xlim([-f_view f_view]); ylim([0 ymax]);
ylabel('|M(f)| (V)'); title('Source signal m(t)');
subplot(3,1,2);
stem(fv, Xs, 'b', 'Marker', 'none', 'LineWidth', 1.5); hold on;
plot(-fs/2*[1 1], [0 ymax], 'r--', fs/2*[1 1], [0 ymax], 'r--'); hold off;
grid on; xlim([-f_view f_view]); ylim([0 ymax]);
ylabel('|M_s(f)| (V)');
title(sprintf('Sampled signal (dashed: \\pm f_s/2 = \\pm%g Hz)', fs/2));
subplot(3,1,3);
stem(fv, Y, 'b', 'Marker', 'none', 'LineWidth', 1.5);
grid on; xlim([-f_view f_view]); ylim([0 ymax]);
xlabel('f (Hz)'); ylabel('|Y(f)| (V)'); title('Destination output y(t)');

% White background even if MATLAB is in dark mode (theme needs R2025a or newer)
for k = 1:5
    try theme(figure(k), 'light'); catch, end
end

%% Save figures when called from run_all_cases.m
if exist('save_figs', 'var') && save_figs
    if ~isfolder('figures'), mkdir('figures'); end
    for k = 1:5
        print(figure(k), sprintf('figures/case%d_fig%d.png', case_no, k), ...
            '-dpng', '-r200');
    end
end
clear case_no
