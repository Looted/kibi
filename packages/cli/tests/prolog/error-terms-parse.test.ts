import { describe, expect, test } from "bun:test";
import {
  PROLOG_ERROR_TERM_PREFIX,
  extractPrologErrorRecord,
  parsePrologErrorTerm,
} from "../../src/prolog/error-terms.js";

const PID = 2_147_000_000;
const parse = (text: string): unknown => parsePrologErrorTerm(text);
const extract = (text: string): unknown => extractPrologErrorRecord(text);
const STALE = {
  code: "stale_snapshot",
  message:
    "KB snapshot is stale; reattach or refresh the runtime before retrying (stale_snapshot)",
};
const refused = (action: string) => ({
  code: "permission_denied",
  message: `Prolog refused to ${action}; this is a permission_error, not a branch-store lock`,
});
const DENIED = {
  code: "permission_denied",
  message: "Access denied or KB locked",
};
const CONTRADICTION_DEFAULT =
  "Contradiction detected: conflicting requirements without a supersedes relationship";

describe("extractPrologErrorRecord", () => {
  test("uses the sentinel prefix at the start of a line", () => {
    expect(PROLOG_ERROR_TERM_PREFIX).toBe("__KIBI_ERROR__:");
    const term = "error(permission_error(x,y,stale_snapshot),_)";
    expect(extract(`noise\n__KIBI_ERROR__:${term}\nmore`)).toStrictEqual(STALE);
    expect(extract(`x __KIBI_ERROR__:${term}`)).toBeNull();
    expect(extract("__KIBI_ERROR__:")).toBeNull();
    expect(extract(`plain ${term}`)).toBeNull();
    expect(extract(`__KIBI_ERROR__:junk\n__KIBI_ERROR__:${term}`)).toBeNull();
  });
});

describe("parsePrologErrorTerm framing", () => {
  test("accepts surrounding whitespace and needs a whole error/2 term", () => {
    expect(
      parse("  error(permission_error(a,b,stale_snapshot), c)  "),
    ).toStrictEqual(STALE);
    expect(parse("xerror(permission_error(a,b,stale_snapshot),c)")).toBeNull();
    expect(parse("error(permission_error(a,b,stale_snapshot),c) x")).toBeNull();
    expect(parse("error()")).toBeNull();
    expect(parse("error(foo(a),c)")).toBeNull();
    expect(parse("error(Foo(a),c)")).toBeNull();
    expect(
      parse("error(  permission_error(a,b,stale_snapshot)  )"),
    ).toStrictEqual(STALE);
    expect(parse("error(xpermission_error(a,b,stale_snapshot))")).toBeNull();
    expect(parse("error(permission_error(a,b,stale_snapshot)x)")).toBeNull();
    expect(parse("error(perm1ssion_Error_2(a),c)")).toBeNull();
  });
});

describe("permission errors", () => {
  test("classifies by operation, resource and detail", () => {
    expect(
      parse("error(permission_error( x , y , stale_snapshot ),c)"),
    ).toStrictEqual(STALE);
    expect(
      parse("error(permission_error( lock , audit_log ),c)"),
    ).toStrictEqual({
      code: "audit_locked",
      message:
        "Audit journal is locked by another Kibi runtime; restart the stale MCP/CLI session before retrying",
    });
    for (const [term, action] of [
      ["permission_error(lock,other)", "lock other"],
      ["permission_error(other,audit_log)", "other audit_log"],
      ["permission_error(attach,other)", "attach other"],
      ["permission_error(other,kb_store)", "other kb_store"],
    ])
      expect(parse(`error(${term},c)`)).toStrictEqual(refused(action));
    for (const term of ["permission_error()", "permission_error(  )"])
      expect(parse(`error(${term},c)`)).toStrictEqual(DENIED);
  });

  test("adds the context message on one line, cut to 240 characters", () => {
    const term = (context: string) =>
      parse(`error(permission_error(load,source,f),${context})`);
    expect(term("context(a/1, 'two\\n  lines ')")).toStrictEqual(
      refused("load source f (two lines)"),
    );
    expect(term(`context(a/1,'${"x".repeat(240)}')`)).toStrictEqual(
      refused(`load source f (${"x".repeat(240)})`),
    );
    expect(term(`context(a/1,'${"x".repeat(241)}')`)).toStrictEqual(
      refused(`load source f (${"x".repeat(239)}…)`),
    );
    for (const context of [
      "context(a/1,_)",
      "context(a/1,'')",
      "context(a/1,' ')",
      "context(a/1)",
      "a/1",
      "_",
    ])
      expect(term(context)).toStrictEqual(refused("load source f"));
  });

  test("reads a context and a culprit with the whitespace around them dropped, and only a whole one", () => {
    const term = (context: string) =>
      parse(`error(permission_error(load,source,f),${context})`);
    expect(term("  context(a/1,'msg')  ")).toStrictEqual(
      refused("load source f (msg)"),
    );
    for (const context of [
      "x_context(a/1,'msg')",
      "context(a/1,'msg') trailing",
      "context(a/1,abc')",
    ])
      expect(term(context)).toStrictEqual(refused("load source f"));
    expect(term("context(a/1,'msg' x)")).toStrictEqual(
      refused("load source f ('msg' x)"),
    );
    expect(parse("error(permission_error(load,source,f))")).toStrictEqual(
      refused("load source f"),
    );
    expect(
      parse("error(permission_error(open,source_sink, f ),c)"),
    ).toStrictEqual(refused("open source_sink f"));
  });

  test("names the refused operation, never a culprit that is not a plain atom", () => {
    expect(
      parse(
        "error(permission_error(redefine,module,discovery),context(module/2,'Already loaded from /x/discovery.pl'))",
      ),
    ).toStrictEqual(
      refused(
        "redefine module discovery (Already loaded from /x/discovery.pl)",
      ),
    );
    expect(
      parse("error(permission_error(open,source_sink,'/etc/x'),_)"),
    ).toStrictEqual(refused("open source_sink"));
    expect(
      parse("error(permission_error(open, source_sink , Culprit9),_)"),
    ).toStrictEqual(refused("open source_sink"));
    for (const term of [
      "permission_error('Open x',source_sink,f)",
      "permission_error(open,'Source sink',f)",
      "permission_error(Open,source_sink,f)",
      `permission_error(${"o".repeat(65)},source_sink,f)`,
      "permission_error(open)",
    ])
      expect(parse(`error(${term},c)`)).toStrictEqual(DENIED);
    expect(
      parse(`error(permission_error(open,source_sink,${"f".repeat(64)}),c)`),
    ).toStrictEqual(refused(`open source_sink ${"f".repeat(64)}`));
    expect(
      parse(`error(permission_error(open,source_sink,${"f".repeat(65)}),c)`),
    ).toStrictEqual(refused("open source_sink"));
  });
});

describe("store_locked errors", () => {
  const locked = (context: string) =>
    parse(`error(permission_error( attach , kb_store ,'/s'),${context})`);
  const message = (holder: string) =>
    `Branch store is locked by ${holder}; close that session or, if it is dead, retry so Kibi can break the stale lock (store_locked)`;

  test("describes every recorded owner field", () => {
    expect(
      locked(
        ` kb_store_locked( '{"pid":${PID},"workspaceRoot":"/ws","bootId":"b","startedAt":"t"}' , ' /lock ' , 'orig' ) `,
      ),
    ).toStrictEqual({
      code: "permission_denied",
      storeLocked: {
        owner: { pid: PID, workspaceRoot: "/ws", bootId: "b", startedAt: "t" },
        lockDirectory: " /lock ",
        originalError: "orig",
      },
      message: message(`pid ${PID} for /ws since t`),
    });
  });

  test("an owner without fields is summarized without them", () => {
    expect(
      locked('kb_store_locked(\'{"pid":"7","bootId":1}\',\'/l\')'),
    ).toStrictEqual({
      code: "permission_denied",
      storeLocked: { owner: {}, lockDirectory: "/l" },
      message: message("pid ?"),
    });
  });

  test("a missing, empty or non-object owner is unidentified", () => {
    for (const owner of ["''", '""', "'  '", "'null'", "'5'", "'{bad'"])
      expect(locked(`kb_store_locked(${owner},'/l','')`)).toStrictEqual({
        code: "permission_denied",
        storeLocked: { owner: null, lockDirectory: "/l" },
        message: message("an unidentified holder"),
      });
  });

  test("missing parts of the context leave empty details", () => {
    const unidentified = (lockDirectory: string) => ({
      code: "permission_denied",
      storeLocked: { owner: null, lockDirectory },
      message: message("an unidentified holder"),
    });
    expect(parse("error(permission_error(attach,kb_store,x))")).toStrictEqual(
      unidentified(""),
    );
    expect(locked("other(x)")).toStrictEqual(unidentified(""));
    expect(locked("xkb_store_locked('','/l')")).toStrictEqual(unidentified(""));
    expect(locked("kb_store_locked('','/l')x")).toStrictEqual(unidentified(""));
    expect(locked("kb_store_locked()")).toStrictEqual(unidentified(""));
    expect(locked("kb_store_locked('{}')")).toStrictEqual({
      code: "permission_denied",
      storeLocked: { owner: {}, lockDirectory: "" },
      message: message("pid ?"),
    });
    expect(locked("kb_store_locked('',  )")).toStrictEqual(unidentified(""));
    expect(locked("kb_store_locked(\n'',\n'/l'\n)")).toStrictEqual(
      unidentified("/l"),
    );
  });
});

describe("entity_not_found errors", () => {
  test("names the role from the context message", () => {
    expect(
      parse(
        "error(existence_error( entity , 'REQ-1' ), context(kb_assert_relationship/3, 'Target entity does not exist: REQ-1'))",
      ),
    ).toStrictEqual({
      code: "entity_not_found",
      entityId: "REQ-1",
      message: "Target entity does not exist: REQ-1",
      role: "target",
    });
    expect(
      parse(
        "error(existence_error(entity,x),' Source entity does not exist: x ')",
      ),
    ).toStrictEqual({
      code: "entity_not_found",
      entityId: "x",
      message: "Source entity does not exist: x",
      role: "source",
    });
  });

  test("without a role message it is a plain entity", () => {
    for (const context of ["", ",_", ",context(p)", ",context()", ",'other'"])
      expect(
        parse(`error(existence_error(entity,"e1")${context})`),
      ).toStrictEqual({
        code: "entity_not_found",
        entityId: "e1",
        message: "Entity does not exist: e1",
      });
  });

  test("other existence errors are not entity errors", () => {
    expect(parse("error(existence_error(procedure,x),c)")).toBeNull();
    expect(parse("error(existence_error(relationship,x),c)")).toBeNull();
    expect(parse("error(type_error(entity,x),c)")).toBeNull();
    expect(parse("error(validation_error('m',x),c)")).toStrictEqual({
      code: "validation_error",
      message: "m",
    });
    expect(parse("error(Xvalidation_error('m'),c)")).toBeNull();
    expect(parse("error(existence_error(entity),c)")).toBeNull();
    expect(parse("error(existence_error(),c)")).toBeNull();
  });
});

describe("invalid_relationship errors", () => {
  const generic = {
    code: "invalid_relationship",
    message: "Invalid relationship type or direction",
  };
  const rel = (context: string) =>
    parse(`error(type_error( relationship , x ),${context})`);

  test("fills the relationship triple from the format arguments", () => {
    expect(
      rel(
        " context(kb_assert/3, 'Invalid relationship: ~w from ~w to ~w'-[ depends_on , 'req' , test ] ) ",
      ),
    ).toStrictEqual({
      code: "invalid_relationship",
      relationship: { relType: "depends_on", fromType: "req", toType: "test" },
      message: "Invalid relationship: depends_on from req to test",
    });
    expect(
      rel("context(p,'Invalid relationship:a  from  b  to  c~w'-[x,y,z])"),
    ).toStrictEqual({
      code: "invalid_relationship",
      relationship: { relType: "a", fromType: "b", toType: "cx" },
      message: "Invalid relationship: a from b to cx",
    });
    expect(
      rel("context(p,'Invalid relationship: ~w from ~w to ~w~w'-[r,f,t])"),
    ).toStrictEqual({
      code: "invalid_relationship",
      relationship: { relType: "r", fromType: "f", toType: "t" },
      message: "Invalid relationship: r from f to t",
    });
  });

  test("falls back to the generic message when the context does not fit", () => {
    for (const context of [
      "",
      ",'Invalid relationship: a from b to c'",
      ",xcontext(p,'Invalid relationship: ~w from ~w to ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~w to ~w'-[a,b,c]) x",
      ",context(p)",
      ",context(p,'Invalid relationship: ~w from ~w to ~w')",
      ",context(p,'Invalid relationship: ~w from ~w to ~w'-[a,b])",
      ",context(p,'Invalid relationship: ~w from ~w to ~w'-[a,b,c]x)",
      ",context(p,'Invalid relationship: ~w from ~w to ~w'-x[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~w to ~w'-[  ])",
      ",context(p,'Invalid relationship: ~w from ~w to'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~w to ~w x'-[a,b,c])",
      ",context(p,'xInvalid relationship: ~w from ~w to ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w fromx ~w to ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~wto ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w x from ~w to ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~w x to ~w'-[a,b,c])",
      ",context(p,'Invalid relationship: ~w from ~w to c'-[a,b])",
    ])
      expect(rel(context.replace(/^,/, "") || "_")).toStrictEqual(generic);
    expect(parse("error(type_error(relationship,x))")).toStrictEqual(generic);
    expect(parse("error(type_error(integer,x),c)")).toBeNull();
    expect(parse("error(type_error(),c)")).toBeNull();
  });

  test("trailing whitespace inside the format is allowed", () => {
    expect(
      rel("context(p, 'Invalid relationship: ~w from ~w to ~w  '-[a,b,c]  )"),
    ).toStrictEqual({
      code: "invalid_relationship",
      relationship: { relType: "a", fromType: "b", toType: "c" },
      message: "Invalid relationship: a from b to c",
    });
  });
});

describe("contradiction errors", () => {
  test("lists every complete conflict pair", () => {
    expect(
      parse(
        "error(kb_contradiction( [ 'same claim' - 'REQ-2' , \"why\"-'REQ-3', -x, y, '' - z, a - '' , -  ] ), context(p, 'Two requirements conflict'))",
      ),
    ).toStrictEqual({
      code: "contradiction",
      conflicts: [
        { reason: "same claim", otherId: "REQ-2" },
        { reason: "why", otherId: "REQ-3" },
      ],
      message: "Two requirements conflict",
    });
  });

  test("a missing or malformed list has no pairs and the default message", () => {
    for (const term of [
      "kb_contradiction()",
      "kb_contradiction(x)",
      "kb_contradiction([a-b] x)",
      "kb_contradiction(xa-b])",
      "kb_contradiction(a-b])",
      "kb_contradiction([])",
      "kb_contradiction([  ])",
    ])
      for (const context of ["", ",''", ",context(p)", ",context(p,'')"])
        expect(parse(`error(${term}${context})`)).toStrictEqual({
          code: "contradiction",
          conflicts: [],
          message: CONTRADICTION_DEFAULT,
        });
  });
});

describe("fact contradiction errors", () => {
  test("lists each complete conflict with the requirement on both sides", () => {
    expect(
      parse(
        "error(kb_fact_contradiction('FACT-1', [conflict('REQ-A', 'REQ-B', \"lte 2 vs gte 3\"), conflict(x, y), other(a, b, c), conflict('', b, c)]), 'Contradiction detected for fact FACT-1: listed')",
      ),
    ).toStrictEqual({
      code: "contradiction",
      entityId: "FACT-1",
      conflicts: [
        { reason: "lte 2 vs gte 3", otherId: "REQ-B", requirementId: "REQ-A" },
      ],
      message: "Contradiction detected for fact FACT-1: listed",
    });
  });

  test("lists every conflict of a list whose items are spaced, and only whole ones", () => {
    const conflict = (a: string) => `conflict('${a}', 'REQ-B', "why")`;
    expect(
      parse(
        `error(kb_fact_contradiction('F', [${conflict("REQ-A")} ,  ${conflict("REQ-C")}  , x${conflict("REQ-D")}, ${conflict("REQ-E")} junk]), 'm')`,
      ),
    ).toMatchObject({
      conflicts: [
        { requirementId: "REQ-A", otherId: "REQ-B", reason: "why" },
        { requirementId: "REQ-C", otherId: "REQ-B", reason: "why" },
      ],
    });
  });

  test("a list needs both its brackets", () => {
    const item = "conflict('REQ-A', 'REQ-B', \"why\")";
    for (const list of [
      `[${item}] x`,
      `x [${item}]`,
      `x${item}]`,
      `x${item}x`,
      item,
    ])
      expect(
        parse(`error(kb_fact_contradiction('F', ${list}), 'm')`),
      ).toMatchObject({ conflicts: [] });
    expect(
      parse(`error(kb_fact_contradiction('F',  [${item}] ), 'm')`),
    ).toMatchObject({ conflicts: [{ requirementId: "REQ-A" }] });
  });

  test("a fact contradiction without arguments names no fact", () => {
    expect(parse("error(kb_fact_contradiction(),c)")).toMatchObject({
      code: "contradiction",
      entityId: "",
      conflicts: [],
    });
  });

  test("a missing list has no conflicts and names the fact", () => {
    for (const term of [
      "kb_fact_contradiction('FACT-1')",
      "kb_fact_contradiction('FACT-1', x)",
    ])
      expect(parse(`error(${term})`)).toStrictEqual({
        code: "contradiction",
        entityId: "FACT-1",
        conflicts: [],
        message:
          "Contradiction detected for fact FACT-1: the write makes current requirements conflict",
      });
  });
});

describe("validation errors", () => {
  test("carry their unquoted message", () => {
    expect(
      parse("error(validation_error( 'bad \\'x\\' value' ),c)"),
    ).toStrictEqual({
      code: "validation_error",
      message: "bad 'x' value",
    });
    expect(parse("error(validation_error(  ),c)")).toBeNull();
    expect(parse("error(validation_error(),c)")).toBeNull();
  });
});

describe("quoted atoms", () => {
  const message = (atom: string) =>
    parsePrologErrorTerm(`error(validation_error(${atom}),c)`)?.message;

  test("strip matching quotes and unescape", () => {
    expect(message("'a\\nb\\tc\\\\d\\qe'")).toBe("a\nb\tc\\dqe");
    expect(message('"x\\ny"')).toBe("x\ny");
    expect(message("'a\\\nb'")).toBe("a\nb");
    expect(message("''")).toBe("");
    const contextMessage = (context: string) =>
      parsePrologErrorTerm(`error(kb_contradiction([]),${context})`)?.message;
    expect(contextMessage("'a\"")).toBe("'a\"");
    expect(contextMessage("'")).toBe("'");
    expect(contextMessage("xcontext(p,'m')")).toBe("xcontext(p,'m')");
    expect(contextMessage("context(p,'m') x")).toBe("context(p,'m') x");
    expect(contextMessage("\"a'")).toBe("\"a'");
    expect(message("plain")).toBe("plain");
    expect(message("x'y'")).toBe("x'y'");
  });
});
