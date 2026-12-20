// spike/mqi/mqi-client.ts
import { spawn } from "node:child_process";
import net from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
var HELPERS = [
  "user:check_text(Out) :- checks:check_all_json_transport(none, false, _, Out)",
  "user:big_len(Len) :- kb_list_search_candidates(none, 100000, 0, Rows, Count), format(string(S), '~q', [Rows-Count]), string_length(S, Len)"
];

class MqiConn {
  sock;
  buf = Buffer.alloc(0);
  waiter = null;
  pending = [];
  strayBytes = 0;
  constructor(sock) {
    this.sock = sock;
    sock.on("data", (c) => {
      if (process.env.MQI_TRACE)
        console.error("CHUNK", c.length, JSON.stringify(c.subarray(0, 16).toString("latin1")));
      this.buf = Buffer.concat([this.buf, c]);
      this.drain();
    });
  }
  drain() {
    for (;; ) {
      let skip = 0;
      while (skip < this.buf.length && (this.buf[skip] < 48 || this.buf[skip] > 57))
        skip++;
      if (skip > 0) {
        this.strayBytes += skip;
        this.buf = this.buf.subarray(skip);
      }
      const nl = this.buf.indexOf(10);
      if (nl < 0)
        return;
      const len = Number.parseInt(this.buf.subarray(0, nl).toString("ascii"), 10);
      if (Number.isNaN(len))
        throw new Error("MQI framing error: header=" + this.buf.subarray(0, 24).toString("hex") + " " + JSON.stringify(this.buf.subarray(0, 24).toString("latin1")) + " total=" + this.buf.length);
      const start = nl + 1;
      if (process.env.MQI_TRACE)
        console.error("MSG len", len, "bufLen", this.buf.length, JSON.stringify(this.buf.subarray(0, 30).toString("latin1")));
      if (this.buf.length < start + len)
        return;
      const body = this.buf.subarray(start, start + len).toString("utf8").replace(/\.\n$/, "");
      this.buf = this.buf.subarray(start + len);
      if (this.waiter) {
        const w = this.waiter;
        this.waiter = null;
        w(body);
      } else
        this.pending.push(body);
    }
  }
  send(text) {
    const body = Buffer.from(`${text}.
`, "utf8");
    this.sock.write(Buffer.concat([Buffer.from(`${body.length}.
`), body]));
  }
  recv() {
    const p = this.pending.shift();
    if (p !== undefined)
      return Promise.resolve(p);
    return new Promise((r) => {
      this.waiter = r;
    });
  }
  static async connect(socketPath, password) {
    const sock = await new Promise((res, rej) => {
      const s = net.createConnection(socketPath, () => res(s));
      s.once("error", rej);
    });
    sock.setNoDelay?.(true);
    const c = new MqiConn(sock);
    c.send(password);
    const hello = JSON.parse(await c.recv());
    if (hello.functor !== "true")
      throw new Error(`MQI auth failed: ${JSON.stringify(hello)}`);
    return c;
  }
  async run(goal) {
    this.send(`run((${goal}), -1)`);
    return JSON.parse(await this.recv());
  }
  async runText(goal) {
    const r = await this.run(`${goal}`);
    if (r.functor !== "true")
      throw new Error(`MQI: ${JSON.stringify(r).slice(0, 500)}`);
    const sol = r.args[0][0];
    for (const b of sol)
      if (b.args[0] === "Out")
        return b.args[1];
    return "";
  }
  async close() {
    this.send("close");
    try {
      await this.recv();
    } catch {}
    this.sock.destroy();
  }
}

class MqiServer {
  proc;
  socketPath;
  password;
  stderr = "";
  static async start(opts) {
    const s = new MqiServer;
    const dir = mkdtempSync(path.join(tmpdir(), "mqi-"));
    s.socketPath = path.join(dir, "s.sock");
    s.password = `pw${Math.random().toString(36).slice(2)}`;
    const q = (x) => x.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const goal = [
      "set_prolog_flag(encoding, utf8)",
      `use_module('${q(opts.kbPl)}')`,
      "use_module(library(semweb/rdf_db))",
      "assertz(user:file_search_path(library, '/tmp/spike/swipl-11.0.2/packages/pengines'))",
      "use_module('/tmp/spike/swipl-11.0.2/packages/mqi/mqi.pl')",
      "assertz((user:qtext(S, Out) :- term_string(G-T, S), once(G), format(string(Out), '~q', [T])))",
      ...HELPERS.map((h) => `assertz((${h}))`),
      `kb_attach('${q(opts.kbDir)}')`,
      `mqi_start([unix_domain_socket('${q(s.socketPath)}'), password('${s.password}'), run_server_on_thread(false), write_connection_values(false), pending_connections(32)])`
    ].join(", ");
    s.proc = spawn(opts.swipl, ["-g", goal, "--quiet", "-t", "halt"], { stdio: ["ignore", "pipe", "pipe"] });
    s.proc.stderr.on("data", (d) => {
      s.stderr += d.toString();
    });
    s.proc.stdout.resume();
    const t0 = Date.now();
    for (;; ) {
      try {
        const c = await MqiConn.connect(s.socketPath, s.password);
        await c.close();
        break;
      } catch {
        if (Date.now() - t0 > 120000)
          throw new Error(`MQI server did not start: ${s.stderr}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    return s;
  }
  async stop() {
    this.proc.kill("SIGTERM");
  }
}

// spike/mqi/cold.ts
var KBPL = `${process.cwd()}/packages/core/src/kb.pl`;
var W = ["prolog", "process", "engine", "requirement", "scenario", "test", "symbol", "graph"];
var g = (w) => `kb_search_entities(none, '${w}', 20, 0, Rows, Count), format(string(Out), '~q', [Rows-Count])`;
var run = async (parallel) => {
  const srv = await MqiServer.start({ swipl: process.env.KIBI_SWIPL, kbPl: KBPL, kbDir: process.env.KB_B });
  const cs = await Promise.all(W.map(() => MqiConn.connect(srv.socketPath, srv.password)));
  const res = [];
  const errs = [];
  const one = async (i) => {
    try {
      res[i] = await cs[i].runText(g(W[i]));
    } catch (e) {
      errs.push(String(e.message).slice(0, 200));
      res[i] = "ERR";
    }
  };
  const t0 = performance.now();
  if (parallel)
    await Promise.all(W.map((_, i) => one(i)));
  else
    for (let i = 0;i < W.length; i++)
      await one(i);
  const ms = performance.now() - t0;
  for (const c of cs)
    await c.close();
  await srv.stop();
  await new Promise((r) => setTimeout(r, 1500));
  return { res, errs, ms };
};
var ser = await run(false);
var out = [];
for (let k = 0;k < 3; k++) {
  const p = await run(true);
  out.push({ ms: +p.ms.toFixed(0), mismatches: p.res.filter((r, i) => r !== ser.res[i]).length, errs: p.errs });
}
console.log(JSON.stringify({ serial_ms: +ser.ms.toFixed(0), parallel_cold_runs: out }));
process.exit(0);
