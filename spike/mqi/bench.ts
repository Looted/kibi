import { PrologProcess } from "../../packages/cli/src/prolog.ts";
import { HELPERS, MqiConn, MqiServer, pstr } from "./mqi-client.ts";
import path from "node:path";

const SWIPL = process.env.KIBI_SWIPL!;
const ROOT = path.resolve(import.meta.dirname, "../..");
const KBPL = path.join(ROOT, "packages/core/src/kb.pl");
const CHECKS = path.join(ROOT, "packages/core/src/checks.pl");
const DIR_A = process.env.KB_A!; // PrologProcess copy
const DIR_B = process.env.KB_B!; // MQI copy
const ROUNDS = Number(process.env.ROUNDS ?? 7);
const WORDS = ["prolog","process","engine","requirement","scenario","test","symbol","graph","memo","query","search","timeout","windows","stderr","branch","manifest","telemetry","schema","derived","check"];
const sq = (w: string) => w.replace(/'/g, "\\'");
const searchBody = (w: string) => `kb_search_entities(none, '${sq(w)}', 20, 0, Rows, Count)`;
const searchMqi = (w: string) => `qtext(${pstr(`${searchBody(w)}-(Rows-Count)`)}, Out)`;
const stats = (xs: number[]) => { const s = [...xs].sort((a,b)=>a-b); const m = s.length%2 ? s[(s.length-1)/2] : (s[s.length/2-1]+s[s.length/2])/2; return { med: +m.toFixed(2), min: +s[0].toFixed(2), max: +s[s.length-1].toFixed(2), n: s.length }; };
const t = async (f: () => Promise<unknown>) => { const a = performance.now(); await f(); return performance.now() - a; };
const out: Record<string, unknown> = {};
const log = (k: string, v: unknown) => { out[k] = v; console.error(k, JSON.stringify(v)); };

const pp = new PrologProcess({ swiplPath: SWIPL, timeout: 300000, oneShot: false, maxOutputBytes: 256 * 1024 * 1024, saveAfterWrites: false });
await pp.start();
const inv = () => (pp as any).invalidateCache();
const ppq = async (g: string) => { inv(); const r = await pp.query(g); if (!r.success) throw new Error(`PP fail: ${r.error}`); return r; };
await ppq(`kb_attach('${DIR_A}')`);
for (const h of HELPERS) await ppq(`assertz((${h}))`);

const srv = await MqiServer.start({ swipl: SWIPL, kbPl: KBPL, kbDir: DIR_B });
const conns: MqiConn[] = [];
for (let i = 0; i < 8; i++) conns.push(await MqiConn.connect(srv.socketPath, srv.password));
await conns[0].run(`use_module('${CHECKS}')`);
// serial chain emulating the engine queue over one PrologProcess
let chain: Promise<unknown> = Promise.resolve();
const ppSerial = <T>(f: () => Promise<T>): Promise<T> => { const p = chain.then(f); chain = p.catch(() => {}); return p; };
await ppq(`use_module('${CHECKS}')`);

// warmup (builds indexes on both)
await ppq(searchBody("warm")); await conns[0].runText(searchMqi("warm"));

// a. trivial
const aPP: number[] = [], aMQ: number[] = [], N = 200;
for (let r = 0; r < ROUNDS; r++) {
  let d = await t(async () => { for (let i = 0; i < N; i++) await ppq("X = 1"); }); aPP.push(d / N);
  d = await t(async () => { for (let i = 0; i < N; i++) await conns[0].run("X = 1"); }); aMQ.push(d / N);
}
log("a_trivial_ms_per_query", { PrologProcess: stats(aPP), MQI: stats(aMQ) });

// b. single realistic search (cold memo: distinct word every time) and warm (same word)
const bPP: number[] = [], bMQ: number[] = [], bPPw: number[] = [], bMQw: number[] = [];
for (let r = 0; r < ROUNDS; r++) {
  let ms: number[] = [];
  for (let i = 0; i < 6; i++) ms.push(await t(() => ppq(searchBody(WORDS[(r*6+i)%WORDS.length]))));
  bPP.push(stats(ms).med);
  ms = [];
  for (let i = 0; i < 6; i++) ms.push(await t(() => conns[0].runText(searchMqi(WORDS[(r*6+i)%WORDS.length]))));
  bMQ.push(stats(ms).med);
  ms = []; for (let i = 0; i < 6; i++) ms.push(await t(() => ppq(searchBody("query")))); bPPw.push(stats(ms).med);
  ms = []; for (let i = 0; i < 6; i++) ms.push(await t(() => conns[0].runText(searchMqi("query")))); bMQw.push(stats(ms).med);
}
log("b_search_single_ms", { PP_distinctword: stats(bPP), MQI_distinctword: stats(bMQ), PP_sameword: stats(bPPw), MQI_sameword: stats(bMQw) });

// c. parallel
const cres: Record<string, unknown> = {};
for (const n of [4, 8]) {
  const pS: number[] = [], mS: number[] = [], mSer: number[] = [];
  for (let r = 0; r < ROUNDS; r++) {
    const ws = Array.from({ length: n }, (_, i) => WORDS[(r * n + i) % WORDS.length]);
    pS.push(await t(() => Promise.all(ws.map((w) => ppSerial(() => ppq(searchBody(w)))))));
    mS.push(await t(() => Promise.all(ws.map((w, i) => conns[i].runText(searchMqi(w))))));
    mSer.push(await t(async () => { for (const w of ws) await conns[0].runText(searchMqi(w)); }));
  }
  cres[`n${n}`] = { PP_serialized_wall_ms: stats(pS), MQI_parallel_wall_ms: stats(mS), MQI_one_conn_serial_wall_ms: stats(mSer) };
}
log("c_parallel_wall_ms", cres);

// d. large answers
const bigGoalPP = `kb_list_search_candidates(none, 100000, 0, Rows, Count)`;
const bigGoalMQ = `qtext(${pstr(`${bigGoalPP}-(Rows-Count)`)}, Out)`;
const chk = (target: string) => `checks:check_all_json_transport(none, false, Transport, Out), true`;
let ppBig = await ppq(bigGoalPP); let mqBig = await conns[0].runText(bigGoalMQ);
log("d_big_sizes_bytes", { listCandidates_PP: String(ppBig.bindings.Rows).length, listCandidates_MQI: mqBig.length });
const dPP: number[] = [], dMQ: number[] = [], eP: number[] = [], eM: number[] = [];
for (let r = 0; r < ROUNDS; r++) {
  dPP.push(await t(() => ppq(bigGoalPP)));
  dMQ.push(await t(() => conns[0].runText(bigGoalMQ)));
}
log("d_list_candidates_ms", { PP: stats(dPP), MQI: stats(dMQ) });
{ const g = `big_len(Len)`; const gm = `big_len(Out)`;
  const x: number[] = [], y: number[] = [];
  for (let r = 0; r < ROUNDS; r++) { x.push(await t(() => ppq(g))); y.push(await t(() => conns[0].runText(gm.replace('Out','Len').replace('Len','Out')))); }
  log("d_list_candidates_compute_only_ms (no big answer shipped)", { PP: stats(x), MQI: stats(y) }); }
let ppChk: any, mqChk = "";
ppChk = await ppq(`checks:check_all_json_transport(none, false, Transport, JsonString)`);
mqChk = await conns[0].runText(`check_text(Out)`);
log("d_check_all_sizes_bytes", { PP: String(ppChk.bindings.JsonString).length, MQI: mqChk.length });
for (let r = 0; r < Math.min(ROUNDS, 5); r++) {
  eP.push(await t(() => ppq(`checks:check_all_json_transport(none, false, Transport, JsonString)`)));
  eM.push(await t(() => conns[0].runText(`check_text(Out)`)));
}
log("d_check_all_ms", { PP: stats(eP), MQI: stats(eM) });

// 5. correctness under parallel load
const ref = new Map<string, string>();
const kinds: Array<[string, string]> = [
  ...WORDS.slice(0, 12).map((w): [string, string] => [`s:${w}`, searchMqi(w)]),
  ["list", bigGoalMQ],
  ["check", `check_text(Out)`],
];
for (const [k, g] of kinds) ref.set(k, await conns[0].runText(g));
let mismatches = 0, errors = 0, total = 0; const errMsgs = new Set<string>();
const ITER = Number(process.env.STRESS ?? 15);
for (let it = 0; it < ITER; it++) {
  const batch = Array.from({ length: 8 }, (_, i) => kinds[(it * 3 + i * 5) % kinds.length]);
  await Promise.all(batch.map(async ([k, g], i) => {
    total++;
    try { const o = await conns[i].runText(g); if (o !== ref.get(k)) mismatches++; }
    catch (e: any) { errors++; errMsgs.add(String(e.message).slice(0, 300)); }
  }));
}
log("e_parallel_correctness", { total, mismatches, errors, errMsgs: [...errMsgs] });
// PP vs MQI answer equality for searches
let eq = 0, neq = 0;
for (const w of WORDS.slice(0, 8)) {
  const a = await ppq(searchBody(w)); const b = await conns[0].runText(searchMqi(w));
  (`${a.bindings.Rows}`.length > 0 && b.startsWith(String(a.bindings.Rows).replace(/\s+$/,"").slice(0, 200)) ? eq++ : neq++);
}
log("e_pp_vs_mqi_prefix_equal", { eq, neq });
log("stray_bytes_total", conns.reduce((a, c) => a + c.strayBytes, 0));
log("server_stderr", srv.stderr.slice(0, 1000));
for (const c of conns) await c.close();
await srv.stop(); await pp.terminate?.();
(await import("node:fs")).writeFileSync(process.env.OUT ?? "/dev/null", JSON.stringify(out, null, 2));
process.exit(0);
