function snr_data
%SNR_DATA  Run am_main and write the curves of its Fig. 5 to tools/snr.csv, for make_figures.py.
%   Takes about two minutes.
tools = fileparts(mfilename('fullpath'));
old = cd(fullfile(fileparts(tools), 'am')); back = onCleanup(@() cd(old));
[gam, SNR] = run_am();
names = {'input_dB', 'mu05_coherent', 'mu05_envelope', 'mu05_diode_rc', 'mu1_coherent', 'mu1_envelope', 'mu1_diode_rc'};
T = array2table(round([gam', squeeze(SNR(1,:,:)), squeeze(SNR(2,:,:))], 3), 'VariableNames', names);
writetable(T, fullfile(tools, 'snr.csv'));
end

function [gam, SNR] = run_am()
am_main;    % starts with clear, so it needs a workspace of its own
end
