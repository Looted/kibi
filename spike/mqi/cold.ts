// Cold-start race: fresh server (indexes not built yet), 8 simultaneous first queries vs serial reference.
import { MqiConn, MqiServer } from "./mqi-client.ts";
const KBPL = `${process.cwd()}/packages/core/src/kb.pl`;
const W = ["prolog","process","engine","requirement","scenario","test","symbol","graph"];
const g = (w: string) => `kb_search_entities(none, '${w}', 20, 0, Rows, Count), format(string(Out), '~q', [Rows-Count])`;
const run = async (parallel: boolean) => {
  const srv = await MqiServer.start({ swipl: process.env.KIBI_SWIPL!, kbPl: KBPL, kbDir: process.env.KB_B! });
  const cs = await Promise.all(W.map(() => MqiConn.connect(srv.socketPath, srv.password)));
  const res: string[] = []; const errs: string[] = [];
  const one = async (i: number) => { try { res[i] = await cs[i].runText(g(W[i])); } catch (e: any) { errs.push(String(e.message).slice(0, 200)); res[i] = "ERR"; } };
  const t0 = performance.now();
  if (parallel) await Promise.all(W.map((_, i) => one(i))); else for (let i = 0; i < W.length; i++) await one(i);
  const ms = performance.now() - t0;
  for (const c of cs) await c.close(); await srv.stop(); await new Promise((r) => setTimeout(r, 1500));
  return { res, errs, ms };
};
const ser = await run(false);
const out: any[] = [];
for (let k = 0; k < 3; k++) { const p = await run(true); out.push({ ms: +p.ms.toFixed(0), mismatches: p.res.filter((r, i) => r !== ser.res[i]).length, errs: p.errs }); }
console.log(JSON.stringify({ serial_ms: +ser.ms.toFixed(0), parallel_cold_runs: out }));
process.exit(0);
