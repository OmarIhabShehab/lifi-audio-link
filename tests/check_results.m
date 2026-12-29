function check_results(part)
%CHECK_RESULTS  Run both simulations and compare every printed number with the reports.
%   check_results        both parts
%   check_results pcm    the four PCM test cases
%   check_results am     AM, the envelope detector and the output SNR (about two minutes)
%   Stops with an error if any number is off by more than its tolerance.
if nargin < 1, part = 'both'; end
root = fileparts(fileparts(mfilename('fullpath')));
old = pwd; back = onCleanup(@() cd(old));
vis = get(groot, 'DefaultFigureVisible'); show = onCleanup(@() set(groot, 'DefaultFigureVisible', vis));
set(groot, 'DefaultFigureVisible', 'off');
n = 0;

if ~strcmp(part, 'am')
    cd(fullfile(root, 'pcm'));
    fprintf('\n--- PCM against PCM_Report.pdf\n');
    %         bit/s  step V  SQNR   errors  SNR of y(t)
    want = [  120    1.25    15.05  0       15.63
              100    0.3125  30.10  0       30.10
              100    0.3125  17.35  0       17.35
               60    0.625   21.07  0       -2.65];
    for k = 1:4
        v = str2double(regexp(run_case(k), '(?<== *)-?[\d.]+', 'match'));
        near(sprintf('case %d', k), v(7:11), want(k,:), 0.0051, 0);
    end
end

if ~strcmp(part, 'pcm')
    cd(fullfile(root, 'am'));
    out = run_am();
    fprintf('\n--- AM and the detector against LiFi_AM_Report.pdf\n');
    near('efficiency at mu 0.5 [%]', rows(out, 'efficiency = ([\d.]+)'), 11.11, 0.0051, 0);
    % Table 1: mu, tone [V], THD [%]
    near('Table 1', rows(out, 'mu = ([\d.]+): output tone ([\d.]+) V \(ideal [\d.]+ V\), THD = ([\d.]+)'), ...
        [0.5 1.43 0.01; 1 2.79 3.67; 1.5 3.27 25.67], 0.0051, 1);
    % Table 2: RC [us], tone [V], THD [%], ripple [Vpp]
    near('Table 2', rows(out, 'RC = (\d+) us: output tone ([\d.]+) V, THD = ([\d.]+) %, ripple = ([\d.]+)'), ...
        [10 1.07 0.01 2.46; 100 1.43 0.01 0.42; 1000 0.91 28.89 0.12], 0.0051, 1);
    % Table 3: input SNR, then theory, coherent, ideal envelope, RC detector [dB]
    near('Table 3', rows(out, 'gamma = +(\d+) dB: +(-?[\d.]+) +(-?[\d.]+) +(-?[\d.]+) +(-?[\d.]+)'), ...
        [ 0 -9.54 -9.38 -12.10 -12.14; 10  0.46  0.47  0.44  0.45; 20 10.46 10.69 10.67 10.67; 30 20.46 20.47 20.47 20.47; 40 30.46 30.59 30.59 30.59
          0 -4.77 -4.81  -8.54  -8.58; 10  5.23  5.27  4.85  4.86; 20 15.23 15.16 15.49 15.55; 30 25.23 25.05 25.42 24.90; 40 35.23 35.14 35.40 30.40], 0.021, 1);
    % Table 5: RC [us], mu, tone [V], THD [%], ripple [mVpp]
    near('Table 5', rows(out, 'RC = +(\d+) us, mu = ([\d.]+): tone ([\d.]+) V \(ideal [\d.]+ V\), THD = ([\d.]+) %, ripple = ([\d.]+)'), ...
        [100 0.3 0.832 0.15 12.0; 100 0.5 1.384 0.40 14.5; 100 0.8 2.138 3.91 18.3; 100 1 2.495 9.15 21.0
          47 0.3 0.796 0.09 23.3;  47 0.5 1.325 0.19 27.6;  47 0.8 2.097 1.35 34.2;  47 1 2.488 6.40 38.7], 0.0011, 2);
end
fprintf('\n%d numbers match the reports.\n', n);

    function near(name, got, want, tol, settings)    % the first columns are settings and not results
        assert(isequal(size(got), size(want)), '%s: %d by %d numbers found', name, size(got));
        worst = max(abs(got(:) - want(:)));
        results = numel(want(:, settings+1:end));
        fprintf('   %-26s %3d numbers, largest difference %.4f\n', name, results, worst);
        assert(worst <= tol, '%s: a number is off by %g', name, worst);
        n = n + results;
    end
end

function v = rows(txt, pattern)
t = regexp(txt, pattern, 'tokens');
v = str2double(vertcat(t{:}));
end

function txt = run_case(k)
case_no = k; %#ok<NASGU>  read by pcm_main
txt = evalc('pcm_main');
end

function txt = run_am()
txt = evalc('am_main');
end
