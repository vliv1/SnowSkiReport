import {runCollection} from './collector.mjs'
if (!await runCollection()) process.exitCode = 1
