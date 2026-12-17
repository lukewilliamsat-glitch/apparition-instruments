import {execFileSync} from 'node:child_process';
execFileSync('git',['apply','--check','runtime/eternity/ui.patch'],{stdio:'inherit'});
execFileSync('git',['apply','runtime/eternity/ui.patch'],{stdio:'inherit'});
