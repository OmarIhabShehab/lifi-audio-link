function [xq_hat, idx_hat, bits_hat] = pcm_decoder(r, L, mp, mu, code, A, spb)
% Integrate-and-dump bit detection, then n-bit words back to quantizer levels.
% L, mp, mu and code, A, spb must match the quantizer and the encoder.

n = max(1, ceil(log2(L)));
spb = 2*ceil(spb/2);
Nb = floor(numel(r)/spb);
R = reshape(r(1:Nb*spb), spb, Nb);  % one column per bit

switch lower(code)
    case 'unipolar'
        bits_hat = mean(R, 1) > A/2;
    case 'polar'
        bits_hat = mean(R, 1) > 0;
    case 'manchester'
        h = spb/2;
        bits_hat = (mean(R(1:h, :), 1) - mean(R(h+1:end, :), 1)) > 0;
end
bits_hat = double(bits_hat);

Nw = floor(Nb/n);
W = reshape(bits_hat(1:Nw*n), n, Nw).';
idx_hat = (W*(2.^(n-1:-1:0)).').';
idx_hat = min(idx_hat, L-1);  % unused codes exist when L is not a power of 2

v = pcm_levels(L, mp, mu);
xq_hat = v(idx_hat + 1);
end
