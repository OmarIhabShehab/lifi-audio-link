function [v1, v2] = hw_detector(vin, fsim, R1, C1, R2, C2, Is, nVT)
% Detector on the RX board: 1N4148 (Shockley), R1-C1 (R20, C13), then R2-C2 (R21, C14).
% Eq. (14) of the report, solved with backward Euler + Newton at every step.

dt = 1/fsim;
N = numel(vin);
v1 = zeros(1, N);  v2 = zeros(1, N);
c1 = C1/dt;  c2 = C2/dt;  g1 = 1/R1;  g2 = 1/R2;
a2 = g2/(c2 + g2);        % v2(k) = b2*v2(k-1) + a2*v1(k)
b2 = c2/(c2 + g2);

for k = 2:N
    x = v1(k-1);  % start from the last value
    for it = 1:50
        ex = exp((vin(k) - x)/nVT);
        iD = Is*(ex - 1);
        gD = Is*ex/nVT;
        F = c1*(x - v1(k-1)) + g1*x + g2*(x - (b2*v2(k-1) + a2*x)) - iD;
        dF = c1 + g1 + g2*(1 - a2) + gD;
        dx = -F/dF;
        dx = max(min(dx, 0.1), -0.1);  % keeps Newton stable (the exponential blows up)
        x = x + dx;
        if abs(dx) < 1e-10, break; end
    end
    v1(k) = x;
    v2(k) = b2*v2(k-1) + a2*x;
end
end
