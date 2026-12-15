// node:worker_threads host for the AI worker, used by tools/ai-bench.js and the tests.
import { parentPort } from 'node:worker_threads';
import { handleAi } from '../src/app/ai-worker.js';
parentPort?.on('message', m => parentPort?.postMessage(handleAi(m)));
