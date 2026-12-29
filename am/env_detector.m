function v = env_detector(x, fsim, tau)
% Diode + RC with an ideal diode: C follows the input when the diode conducts,
% otherwise it discharges with time constant tau = R*C.

a = exp(-1/(fsim*tau));
v = zeros(size(x));
v(1) = max(x(1), 0);
for k = 2:numel(x)
    v(k) = max(x(k), a*v(k-1));
end
end
