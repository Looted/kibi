/** One contender for a lock, started by the race test: `lock start-time`. */
import { acquireLock } from "../src/store.js";

const [lock, at] = process.argv.slice(2) as [string, string];
while (Date.now() < Number(at)) {}
if (acquireLock(lock)) process.stdout.write("held");
