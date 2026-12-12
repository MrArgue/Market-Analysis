import {readFileSync} from 'node:fs';
import {compareHistoricalBenchmark} from '../src/historical-benchmark-overlap.js';

const [symbol, input] = process.argv.slice(2);
if (!input) throw new Error('Provide an ETF symbol and a local JSON file with verified early, late and bridge evidence.');
const result = compareHistoricalBenchmark(symbol, JSON.parse(readFileSync(input, 'utf8')));
console.log(JSON.stringify(result, null, 2));
if (!result.compatible) process.exitCode = 1;
