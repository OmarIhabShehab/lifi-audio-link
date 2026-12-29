function v = pcm_levels(L, mp, mu)
% Quantizer output levels, shared by the quantizer and the decoder.
% For mu > 0 the uniform levels are passed through the mu-law expander.

Delta = 2*mp/L;
v = -mp + ((0:L-1) + 0.5)*Delta;

if mu > 0
    v = sign(v).*(mp/mu).*((1 + mu).^(abs(v)/mp) - 1);
end
end
