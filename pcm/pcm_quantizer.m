function [xq, idx, Delta] = pcm_quantizer(x, L, mp, mu)
% Uniform mid-rise quantizer (mu = 0) or mu-law compander (mu > 0).
% Delta is the step in the compressed domain when mu > 0.

Delta = 2*mp/L;

if mu > 0
    xa = min(abs(x), mp);
    y = mp*sign(x).*log(1 + mu*xa/mp)/log(1 + mu);
else
    y = x;
end

% The 1e-9 offset sends a sample lying exactly on a decision level
% (e.g. 0 V) to the upper interval, so round-off in m(t) cannot flip it.
idx = floor((y + mp)/Delta + 1e-9);
idx = min(max(idx, 0), L-1);  % overload: clip to the outer levels

v = pcm_levels(L, mp, mu);
xq = v(idx + 1);
end
