import {spawn} from "node:child_process"; import net from "node:net";
const sock="/tmp/claude-0/spk/r.sock"; 
const p = spawn("/tmp/spike/s11/bin/swipl",["-g",`assertz(user:file_search_path(library,'/tmp/spike/swipl-11.0.2/packages/pengines')), use_module('/tmp/spike/swipl-11.0.2/packages/mqi/mqi.pl'), mqi_start([unix_domain_socket('${sock}'),password(abc),run_server_on_thread(false)])`,"--quiet","-t","halt"],{stdio:["ignore","ignore","inherit"]});
await new Promise(r=>setTimeout(r,2500));
const s=net.createConnection(sock); const send=t=>{const b=Buffer.from(t+".\n");s.write(Buffer.concat([Buffer.from(b.length+".\n"),b]))};
let tot=0,first=true; s.on("data",d=>{tot+=d.length; if(first||d.length<20)console.log("RX",JSON.stringify(d.toString("latin1")).slice(0,80), d.length); first=false;});
send("abc"); await new Promise(r=>setTimeout(r,300));
for (const n of [1000,100000,1000000,9000000]) { first=true; tot=0; send(`run((length(L,${n}),maplist(=(0'a),L),string_codes(Out,L)),-1)`); await new Promise(r=>setTimeout(r,2500)); console.log("size",n,"rx total",tot);}
send("run(atom_length(abc,L),-1)"); await new Promise(r=>setTimeout(r,300));
send("close"); await new Promise(r=>setTimeout(r,300)); p.kill(); process.exit();
