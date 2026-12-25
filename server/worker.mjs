// A match on its own thread, so one busy match never slows down the lobby or another match.
import { parentPort } from 'node:worker_threads';
import { run } from '../src/net/runner.js';

await run({ post: m => parentPort.postMessage(m), listen: f => parentPort.on('message', f) });
