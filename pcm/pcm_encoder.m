function [s, tb, bits] = pcm_encoder(idx, L, fs, code, A, spb)
% Natural binary PCM words (MSB first) followed by a line coder:
% 'unipolar', 'polar' or 'manchester', with spb samples per bit.

n = max(1, ceil(log2(L)));
Rb = n*fs;
spb = 2*ceil(spb/2);  % Manchester needs an even number of samples per bit

w = 2.^(n-1:-1:0);
B = rem(floor(idx(:)*(1./w)), 2);  % one row of n bits per sample
bits = reshape(B.', 1, []);

switch lower(code)
    case 'unipolar'
        p1 = A*ones(1, spb);
        p0 = zeros(1, spb);
    case 'polar'
        p1 = A*ones(1, spb);
        p0 = -A*ones(1, spb);
    case 'manchester'
        h = spb/2;
        p1 = A*[ones(1, h), -ones(1, h)];
        p0 = -p1;
    otherwise
        error('Unknown line code "%s".', code);
end

s = kron(bits, p1) + kron(1 - bits, p0);
tb = (0:numel(s)-1)/(Rb*spb);
end
