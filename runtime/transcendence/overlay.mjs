import {execFileSync} from 'node:child_process';
import {copyFileSync,readFileSync} from 'node:fs';
execFileSync('git',['apply','--check','runtime/transcendence/ui.patch'],{stdio:'inherit'});
execFileSync('git',['apply','runtime/transcendence/ui.patch'],{stdio:'inherit'});
copyFileSync('runtime/transcendence/commercial-summary.mjs','static/admin/omniscience/commercial-summary.mjs');
