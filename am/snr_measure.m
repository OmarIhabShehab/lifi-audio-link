function [snr_dB, Ps, Pn, amp] = snr_measure(y, c, s)
% Fit a*c + b*s to the output (DC removed). The fit is the signal,
% what is left is noise + distortion.

y = y(:) - mean(y);
M = [c(:) s(:)];
ab = M\y;
yf = M*ab;
Ps = mean(yf.^2);
Pn = mean((y - yf).^2);
snr_dB = 10*log10(Ps/Pn);
amp = norm(ab);
end
