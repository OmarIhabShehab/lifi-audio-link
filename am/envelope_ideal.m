function e = envelope_ideal(x)
% Envelope as the magnitude of the analytic signal (Hilbert transform by FFT).

N = numel(x);
H = zeros(1, N);
H(1) = 1;  % DC
if mod(N, 2) == 0
    H(2:N/2) = 2;  H(N/2 + 1) = 1;  % positive side and Nyquist bin
else
    H(2:(N + 1)/2) = 2;
end
e = abs(ifft(fft(x).*H));
end
