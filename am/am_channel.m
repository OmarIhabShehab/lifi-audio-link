function [r, N0] = am_channel(s, gamma_dB, W, fsim)
% Adds white Gaussian noise so that Si/(N0*W) equals gamma_dB.

Si = mean(s.^2);
N0 = Si/(10^(gamma_dB/10)*W);
sigma = sqrt(N0*fsim/2);
r = s + sigma*randn(size(s));
end
