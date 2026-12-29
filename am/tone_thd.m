function [A1, thd] = tone_thd(y, fsim, fm, kmax)
% Fundamental amplitude and THD from harmonics 2 to kmax.
% y must hold a whole number of message periods.

N = numel(y);
Y = fft(y - mean(y))/N;
kb = round((1:kmax)*fm*N/fsim) + 1;
Ak = 2*abs(Y(kb));
A1 = Ak(1);
thd = sqrt(sum(Ak(2:end).^2))/A1;
end
