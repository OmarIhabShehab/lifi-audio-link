function y = pcm_recon_filter(xq, fs, t)
% Ideal LPF reconstruction, y(t) = sum xq(n) sinc(fs*t - n), via the FFT.
% t is the record's uniform grid, at an integer multiple of fs.

dt = t(2) - t(1);
N = numel(t);
K = round(1/(fs*dt));  % grid points per Ts

v = zeros(1, N);
v(1:K:end) = xq/dt;  % impulses of area xq(n) at t = n*Ts

df = 1/(N*dt);
f = (0:N-1)*df;
f(f >= 1/(2*dt)) = f(f >= 1/(2*dt)) - 1/dt;

% Gain Ts in the passband; a line exactly at fs/2 gets Ts/2,
% the value of an ideal rectangular response at its jump.
Ts = 1/fs;
H = Ts*(abs(f) < fs/2 - 1e-6*df);
H(abs(abs(f) - fs/2) <= 1e-6*df) = Ts/2;

y = real(ifft(fft(v).*H));
end
