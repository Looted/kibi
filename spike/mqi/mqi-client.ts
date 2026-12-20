// Minimal MQI client (SPIKE). Wire: "<byteLen>.\n<utf8 bytes>.\n" where byteLen includes the ".\n" suffix.
import { spawn, type ChildProcess } from "node:child_process";
import net from "node:net";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

export const pstr = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
export const HELPERS = [
  "user:check_text(Out) :- checks:check_all_json_transport(none, false, _, Out)",
  "user:big_len(Len) :- kb_list_search_candidates(none, 100000, 0, Rows, Count), format(string(S), '~q', [Rows-Count]), string_length(S, Len)",
];
export class MqiConn {
  private buf = Buffer.alloc(0);
  private waiter: ((m: string) => void) | null = null;
  private pending: string[] = [];
  strayBytes = 0;
  private constructor(private sock: net.Socket) {
    sock.on("data", (c) => { if (process.env.MQI_TRACE) console.error("CHUNK", c.length, JSON.stringify(c.subarray(0,16).toString("latin1"))); this.buf = Buffer.concat([this.buf, c]); this.drain(); });
  }
  private drain() {
    for (;;) {
      // SPIKE FINDING: the server emitted stray ".." bytes before a large reply; skip any non-digit prefix.
      let skip = 0; while (skip < this.buf.length && (this.buf[skip] < 0x30 || this.buf[skip] > 0x39)) skip++;
      if (skip > 0) { this.strayBytes += skip; this.buf = this.buf.subarray(skip); }
      const nl = this.buf.indexOf(0x0a);
      if (nl < 0) return;
      const len = Number.parseInt(this.buf.subarray(0, nl).toString("ascii"), 10); // "123." -> 123
      if (Number.isNaN(len)) throw new Error("MQI framing error: header=" + this.buf.subarray(0, 24).toString("hex") + " " + JSON.stringify(this.buf.subarray(0, 24).toString("latin1")) + " total=" + this.buf.length);
      const start = nl + 1; if (process.env.MQI_TRACE) console.error("MSG len", len, "bufLen", this.buf.length, JSON.stringify(this.buf.subarray(0,30).toString("latin1")));
      if (this.buf.length < start + len) return;
      const body = this.buf.subarray(start, start + len).toString("utf8").replace(/\.\n$/, "");
      this.buf = this.buf.subarray(start + len);
      if (this.waiter) { const w = this.waiter; this.waiter = null; w(body); } else this.pending.push(body);
    }
  }
  private send(text: string) {
    const body = Buffer.from(`${text}.\n`, "utf8");
    this.sock.write(Buffer.concat([Buffer.from(`${body.length}.\n`), body]));
  }
  private recv(): Promise<string> {
    const p = this.pending.shift();
    if (p !== undefined) return Promise.resolve(p);
    return new Promise((r) => { this.waiter = r; });
  }
  static async connect(socketPath: string, password: string): Promise<MqiConn> {
    const sock = await new Promise<net.Socket>((res, rej) => {
      const s = net.createConnection(socketPath, () => res(s)); s.once("error", rej);
    });
    sock.setNoDelay?.(true);
    const c = new MqiConn(sock);
    c.send(password);
    const hello = JSON.parse(await c.recv());
    if (hello.functor !== "true") throw new Error(`MQI auth failed: ${JSON.stringify(hello)}`);
    return c;
  }
  /** Run a goal; returns the raw JSON reply (parsed). Timeout -1 = none. */
  async run(goal: string): Promise<any> {
    this.send(`run((${goal}), -1)`);
    return JSON.parse(await this.recv());
  }
  /** Run goal that binds `Out` to a string; returns that string (mirrors PrologProcess' text payload). */
  async runText(goal: string): Promise<string> {
    const r = await this.run(`${goal}`);
    if (r.functor !== "true") throw new Error(`MQI: ${JSON.stringify(r).slice(0, 500)}`);
    // r.args[0] = list of solutions; each solution = list of Var=Val
    const sol = r.args[0][0];
    for (const b of sol) if (b.args[0] === "Out") return b.args[1] as string;
    return "";
  }
  async close() { this.send("close"); try { await this.recv(); } catch {} this.sock.destroy(); }
}

export class MqiServer {
  proc!: ChildProcess;
  socketPath!: string;
  password!: string;
  stderr = "";
  static async start(opts: { swipl: string; kbPl: string; kbDir: string; stdoutExtra?: string }): Promise<MqiServer> {
    const s = new MqiServer();
    const dir = mkdtempSync(path.join(tmpdir(), "mqi-"));
    s.socketPath = path.join(dir, "s.sock");
    s.password = `pw${Math.random().toString(36).slice(2)}`;
    const q = (x: string) => x.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const goal = [
      "set_prolog_flag(encoding, utf8)",
      `use_module('${q(opts.kbPl)}')`,
      "use_module(library(semweb/rdf_db))",
      "assertz(user:file_search_path(library, '/tmp/spike/swipl-11.0.2/packages/pengines'))", // mqi needs library(term_to_json) from the pengines package
      "use_module('/tmp/spike/swipl-11.0.2/packages/mqi/mqi.pl')",
      "assertz((user:qtext(S, Out) :- term_string(G-T, S), once(G), format(string(Out), '~q', [T])))", // answer = one string; hides other bindings from MQI's JSON conversion
      ...HELPERS.map((h) => `assertz((${h}))`),
      `kb_attach('${q(opts.kbDir)}')`,
      `mqi_start([unix_domain_socket('${q(s.socketPath)}'), password('${s.password}'), run_server_on_thread(false), write_connection_values(false), pending_connections(32)])`,
    ].join(", ");
    s.proc = spawn(opts.swipl, ["-g", goal, "--quiet", "-t", "halt"], { stdio: ["ignore", "pipe", "pipe"] });
    s.proc.stderr!.on("data", (d) => { s.stderr += d.toString(); });
    s.proc.stdout!.resume();
    // wait for the socket to accept
    const t0 = Date.now();
    for (;;) {
      try { const c = await MqiConn.connect(s.socketPath, s.password); await c.close(); break; } catch {
        if (Date.now() - t0 > 120000) throw new Error(`MQI server did not start: ${s.stderr}`);
        await new Promise((r) => setTimeout(r, 50));
      }
    }
    return s;
  }
  async stop() { this.proc.kill("SIGTERM"); }
}
