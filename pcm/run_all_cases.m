%% Runs the four test cases and saves the figures as figures/caseX_figY.png

save_figs = true;
for case_loop = 1:4
    case_no = case_loop;
    pcm_main;
end
clear save_figs case_loop
