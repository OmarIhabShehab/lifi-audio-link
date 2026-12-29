function [xs, ts] = pcm_sampler(m, fs, T, t)
% Ideal sampling of m(t) at fs over 0 <= t < T.
% m is a function handle of t, or a data vector on the grid t.

Ns = round(T*fs);
ts = (0:Ns-1)/fs;

if isa(m, 'function_handle')
    xs = m(ts) + zeros(size(ts));  % also works when m(t) is a constant
else
    xs = interp1(t, m, ts, 'linear');
end
end
