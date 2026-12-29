function s = am_modulator(mn, mu, Ac, fc, t)
% DSB-LC: s(t) = Ac*[1 + mu*mn(t)]*cos(2*pi*fc*t)

s = Ac*(1 + mu*mn).*cos(2*pi*fc*t);
end
