function y = ideal_filter(x, fsim, f1, f2)
% Brick-wall filter by FFT, keeps f1 <= |f| <= f2 (f1 = 0 gives a low-pass).

N = numel(x);
f = (0:N-1)*fsim/N;
f(f >= fsim/2) = f(f >= fsim/2) - fsim;
H = (abs(f) >= f1) & (abs(f) <= f2);
y = real(ifft(fft(x).*H));
end
