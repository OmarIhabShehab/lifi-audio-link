function y = coherent_detector(x, fc, t, fsim, W)
% Multiply by 2cos(wc*t), then low-pass at W. Reference for the envelope detectors.

y = ideal_filter(2*x.*cos(2*pi*fc*t), fsim, 0, W);
end
