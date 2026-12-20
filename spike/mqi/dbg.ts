import { MqiConn, MqiServer } from "./mqi-client.ts";
const srv = await MqiServer.start({ swipl: process.env.KIBI_SWIPL!, kbPl: process.cwd()+"/packages/core/src/kb.pl", kbDir: process.env.KB_B! });
const c = await MqiConn.connect(srv.socketPath, srv.password);
console.log(JSON.stringify(await c.run(`use_module('${process.cwd()}/packages/core/src/checks.pl')`)).slice(0,300));
const rr = await c.run(`qtext("checks:check_all_json_transport(none, false, _Tr, J)-J", Out)`); console.log(JSON.stringify(rr).slice(0,200));
const r2 = await c.run(`checks:check_all_json_transport(none, false, Tr, J), string_length(J,L)`); console.log(JSON.stringify(r2).slice(0,300));
const r3 = await c.run(`term_string(G-T, "checks:check_all_json_transport(none, false, _Tr, J)-J"), write(G), nl`); console.log(JSON.stringify(r3).slice(0,300));
const r4 = await c.run(`qtext("atom_length(abc,L)-L", Out)`); console.log(JSON.stringify(r4).slice(0,300));
await c.close(); await srv.stop(); process.exit(0);
