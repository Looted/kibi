/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * A number that moves whenever a catalog row Kibi reads is added, rewritten or
 * dropped, so a migration that changes no object is not read again.
 */
export const CATALOG_STAMP_QUERY = [
  "pg_aggregate",
  "pg_attrdef",
  "pg_attribute",
  "pg_authid",
  "pg_class",
  "pg_collation",
  "pg_constraint",
  "pg_depend",
  "pg_enum",
  "pg_foreign_server",
  "pg_foreign_table",
  "pg_index",
  "pg_inherits",
  "pg_namespace",
  "pg_policy",
  "pg_proc",
  "pg_rewrite",
  "pg_sequence",
  "pg_trigger",
  "pg_type",
]
  .map(
    (table) =>
      `select '${table}' || ':' || count(*) || ':' || coalesce(max(xmin::text::bigint), 0) as stamp from pg_catalog.${table}`,
  )
  .join(" union all ");

/** `name`, quoted only when it would be read as more than one part. */
const part = (name: string) =>
  `case when ${name} ~ '[.(), "]|->' then quote_ident(${name}) else ${name}::text end`;

/** `name` under its schema, which `public` leaves out. */
const scoped = (name: string) =>
  `case when n.nspname = 'public' then '' else ${part("n.nspname")} || '.' end || ${part(name)}`;

const OWN_SCHEMA = "n.nspname <> 'information_schema' and n.nspname !~ '^pg_'";

const notFromExtension = (catalog: string, oid: string) =>
  `not exists (select 1 from pg_catalog.pg_depend d where d.classid = 'pg_catalog.${catalog}'::regclass and d.objid = ${oid} and d.deptype = 'e')`;

/**
 * The privileges granted to others than the owner, in a fixed order, and those
 * taken from the owner.
 */
const grants = (acl: string, kind: string, owner: string) =>
  `coalesce((select string_agg(distinct g.entry, ', ' order by g.entry) from (select case when a.grantee = 0 then 'public' else pg_get_userbyid(a.grantee)::text end || ':' || a.privilege_type || case when a.is_grantable then '*' else '' end as entry from aclexplode(coalesce(${acl}, acldefault('${kind}', ${owner}))) a where a.grantee <> ${owner}) g), 'none') || coalesce('; owner lacks ' || (select string_agg(d.privilege_type, ', ' order by d.privilege_type) from aclexplode(acldefault('${kind}', ${owner})) d where d.grantee = ${owner} and d.privilege_type not in (select a.privilege_type from aclexplode(coalesce(${acl}, acldefault('${kind}', ${owner}))) a where a.grantee = ${owner})), '')`;

/** The privileges granted on single columns of the relation `c`. */
const COLUMN_GRANTS = `coalesce('; column grants ' || (select string_agg(a.attname || ' (' || ${grants("a.attacl", "c", "c.relowner")} || ')', ', ' order by a.attname) from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attacl is not null and not a.attisdropped), '')`;

/** The owner, when it is not the user that runs the migrations (OID 10). */
const ownedBy = (owner: string) =>
  `case when ${owner} <> 10 then '; owner ' || pg_get_userbyid(${owner}) else '' end`;

/** How a trigger or rule that does not always fire is marked. */
const firing = (state: string) =>
  `case ${state} when 'D' then ' (disabled)' when 'R' then ' (replica only)' when 'A' then ' (always)' else '' end`;

/**
 * The collation `oid` by its full name, marked when unequal text compares equal.
 * One the project declares also says how it compares.
 */
const collation = (oid: string) =>
  `(select ${oid}::regcollation::text || case when l.collisdeterministic then '' else ' (nondeterministic)' end || case when l.collnamespace <> 'pg_catalog'::regnamespace then ' (' || concat_ws(' ', case l.collprovider when 'i' then 'icu' when 'c' then 'libc' else 'builtin' end, coalesce(l.colllocale, l.collcollate || ' ' || l.collctype), 'rules ' || quote_literal(l.collicurules)) || ')' else '' end from pg_catalog.pg_collation l where l.oid = ${oid})`;

/** Whether the column `a` compares by another collation than the database's. */
const OWN_COLLATION = "a.attcollation not in (0, 100)";

/**
 * The type of the column `a` as data rules see it: its collation, and the
 * default and constraints of a domain it is, or is an array or range of.
 */
const COLUMN_TYPE = `format_type(a.atttypid, a.atttypmod)
     || case when ${OWN_COLLATION} then ' collate ' || ${collation("a.attcollation")} else '' end
     || coalesce(case when (select t.typtype in ('d', 'r', 'm') or t.typcategory = 'A' from pg_catalog.pg_type t where t.oid = a.atttypid) then ' (domain ' || (
       with recursive chain(oid) as (
         select a.atttypid union
         select case when t.typtype = 'd' then t.typbasetype when t.typtype in ('r', 'm') then (select r.rngsubtype from pg_catalog.pg_range r where t.oid in (r.rngtypid, r.rngmultitypid)) else t.typelem end
         from pg_catalog.pg_type t join chain on t.oid = chain.oid where t.typtype in ('d', 'r', 'm') or t.typcategory = 'A')
       select string_agg(rule.text, ', ' order by rule.text) from (
         select pg_get_constraintdef(o.oid) as text from pg_catalog.pg_constraint o join chain on o.contypid = chain.oid where o.contype = 'c'
         union all select 'not null' from pg_catalog.pg_type t join chain on t.oid = chain.oid where t.typnotnull
         union all select 'default ' || pg_get_expr(t.typdefaultbin, 0) from pg_catalog.pg_type t where t.oid = a.atttypid and t.typdefaultbin is not null
       ) rule) || ')' end, '')`;

/** The rules of the relation `c`, besides the one that makes a view. */
const RULES = `coalesce('; rules ' || (select string_agg(pg_get_ruledef(w.oid) || ${firing("w.ev_enabled")}, ' ' order by w.rulename) from pg_catalog.pg_rewrite w where w.ev_class = c.oid and w.rulename <> '_RETURN'), '')`;

/** `relation` as data: its schema and name, unquoted. */
const tableRef = (namespace: string, relation: string) =>
  `json_build_object('schema', ${namespace}, 'name', ${relation})`;

/** The names of the columns numbered `numbers` of `relation`, in that order. */
const columnNames = (relation: string, numbers: string) =>
  `(select json_agg(a.attname order by k.position) from unnest(${numbers}) with ordinality as k(attnum, position) join pg_catalog.pg_attribute a on a.attrelid = ${relation} and a.attnum = k.attnum)`;

/** Whether the column's type is, or is built on, a domain declared NOT NULL. */
const NOT_NULL_DOMAIN = `exists (with recursive chain(oid) as (select a.atttypid union all select t.typbasetype from pg_catalog.pg_type t join chain on t.oid = chain.oid where t.typtype = 'd') select 1 from chain join pg_catalog.pg_type t on t.oid = chain.oid where t.typnotnull)`;

/** Whether a default, identity or domain default fills a left out value. */
const HAS_DEFAULT = `d.adbin is not null or a.attidentity <> '' or exists (select 1 from pg_catalog.pg_type t where t.oid = a.atttypid and t.typdefault is not null)`;

const RELATION =
  "pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace";
const OWN_RELATION = `${OWN_SCHEMA} and ${notFromExtension("pg_class", "c.oid")}`;
/** A table, or a partition of one: each has its own readers and rules. */
const TABLE = `c.relkind in ('r', 'p', 'f') and ${OWN_RELATION}`;
const COLUMNS = `pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
     left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum`;
const CONSTRAINTS =
  "pg_catalog.pg_constraint o join pg_catalog.pg_class c on c.oid = o.conrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace";
/**
 * Not the extra rows a foreign key to a partitioned table adds beside itself,
 * one for each partition it reaches.
 */
const DECLARED =
  "not exists (select 1 from pg_catalog.pg_constraint p where p.oid = o.conparentid and p.conrelid = o.conrelid)";
/** The relations on the other side of the inheritance of `c`, partitions apart. */
const inheritance = (label: string, mine: string, other: string) =>
  `coalesce('; ${label} ' || (select string_agg(h.${other}::regclass::text, ', ' order by h.${other}::regclass::text) from pg_catalog.pg_inherits h join pg_catalog.pg_class k on k.oid = h.inhrelid where h.${mine} = c.oid and not k.relispartition), '')`;

/**
 * Every object Kibi names, with its definition from Postgres's own deparsers.
 * Run with an empty search_path, so every reference is written in full.
 * A table's definition holds what decides who reads and writes its rows, not
 * its columns.
 */
export const CATALOG_QUERY = [
  `select 'table ' || ${scoped("c.relname")} as name,
     case c.relkind when 'p' then 'partitioned table' when 'f' then 'foreign table' else 'table' end
     || case c.relpersistence when 'u' then ' (unlogged)' else '' end
     || '; row level security ' || case when c.relrowsecurity then 'enabled' else 'disabled' end
     || case when c.relforcerowsecurity then ' and forced' else '' end
     || '; grants ' || ${grants("c.relacl", "r", "c.relowner")}
     || ${COLUMN_GRANTS}
     || ${ownedBy("c.relowner")}
     || coalesce('; server ' || (select s.srvname || ' options ' || coalesce(f.ftoptions::text, '{}') from pg_catalog.pg_foreign_table f join pg_catalog.pg_foreign_server s on s.oid = f.ftserver where f.ftrelid = c.oid), '')
     || case when c.relkind = 'p' then '; partition by ' || pg_get_partkeydef(c.oid) else '' end
     || coalesce('; partition of ' || (select h.inhparent::regclass::text from pg_catalog.pg_inherits h where h.inhrelid = c.oid and c.relispartition) || ' ' || pg_get_expr(c.relpartbound, c.oid), '')
     || ${inheritance("inherits", "inhrelid", "inhparent")}
     || ${inheritance("inherited by", "inhparent", "inhrelid")}
     || coalesce('; constraint triggers ' || (select string_agg(distinct o.conname || ${firing("t.tgenabled")}, ', ') from pg_catalog.pg_trigger t join pg_catalog.pg_constraint o on o.oid = t.tgconstraint where t.tgrelid = c.oid and t.tgisinternal and t.tgenabled <> 'O'), '')
     || ${RULES} as definition
   from ${RELATION} where ${TABLE}`,
  `select 'column ' || ${scoped("c.relname")} || '.' || ${part("a.attname")},
     ${COLUMN_TYPE}
     || case when a.attnotnull then ' not null' else '' end
     || case a.attidentity when 'a' then ' generated always as identity' when 'd' then ' generated by default as identity' else '' end
     || coalesce(case when a.attgenerated <> '' then ' generated always as (' else ' default (' end || pg_get_expr(d.adbin, d.adrelid) || ')', '')
   from ${COLUMNS}
   where a.attnum > 0 and not a.attisdropped and ${TABLE}`,
  `select 'constraint ' || ${scoped("c.relname")} || '.' || ${part("o.conname")},
     pg_get_constraintdef(o.oid)
     || coalesce('; collation ' || (select string_agg(a.attname || ' ' || ${collation("a.attcollation")}, ', ' order by a.attname) from pg_catalog.pg_attribute a where a.attrelid = o.conrelid and a.attnum = any(o.conkey) and ${OWN_COLLATION}), '')
     || coalesce('; triggers' || (select string_agg(distinct ${firing("t.tgenabled")}, '') from pg_catalog.pg_trigger t where t.tgconstraint = o.oid and t.tgisinternal and t.tgenabled <> 'O'), '')
   from ${CONSTRAINTS}
   where o.contype in ('c', 'f', 'p', 't', 'u', 'x') and ${DECLARED} and ${TABLE}`,
  `select 'unique index ' || ${scoped("i.relname")},
     pg_get_indexdef(x.indexrelid) || case when x.indisvalid then '' else ' (invalid)' end
     || coalesce('; collation ' || (select string_agg(${collation("k.oid")}, ', ' order by k.position) from unnest(x.indcollation::oid[]) with ordinality as k(oid, position) where k.oid not in (0, 100)), '')
   from pg_catalog.pg_index x join pg_catalog.pg_class i on i.oid = x.indexrelid join pg_catalog.pg_class c on c.oid = x.indrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where x.indisunique and not exists (select 1 from pg_catalog.pg_constraint o where o.conindid = x.indexrelid) and c.relkind in ('r', 'p', 'f', 'm') and ${OWN_RELATION}`,
  `select 'policy ' || ${scoped("c.relname")} || '.' || ${part("p.polname")},
     case when p.polpermissive then 'permissive' else 'restrictive' end
     || ' for ' || case p.polcmd when 'r' then 'select' when 'a' then 'insert' when 'w' then 'update' when 'd' then 'delete' else 'all' end
     || ' to ' || (select string_agg(g.name, ', ' order by g.name) from (select case when r.oid = 0 then 'public' else pg_get_userbyid(r.oid)::text end as name from unnest(p.polroles) as r(oid)) g)
     || coalesce(' using (' || pg_get_expr(p.polqual, p.polrelid) || ')', '')
     || coalesce(' with check (' || pg_get_expr(p.polwithcheck, p.polrelid) || ')', '')
   from pg_catalog.pg_policy p join pg_catalog.pg_class c on c.oid = p.polrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where ${TABLE}`,
  `select 'trigger ' || ${scoped("c.relname")} || '.' || ${part("t.tgname")},
     pg_get_triggerdef(t.oid) || ${firing("t.tgenabled")}
   from pg_catalog.pg_trigger t join pg_catalog.pg_class c on c.oid = t.tgrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where not t.tgisinternal and c.relkind in ('r', 'p', 'f', 'v') and ${OWN_RELATION}`,
  `select 'function ' || ${scoped("p.proname")} || '(' || pg_get_function_identity_arguments(p.oid) || ')',
     pg_get_functiondef(p.oid) || 'grants ' || ${grants("p.proacl", "f", "p.proowner")} || ${ownedBy("p.proowner")}
   from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where p.prokind in ('f', 'p') and ${OWN_SCHEMA} and ${notFromExtension("pg_proc", "p.oid")}`,
  `select 'aggregate ' || ${scoped("p.proname")} || '(' || pg_get_function_identity_arguments(p.oid) || ')',
     concat_ws(', ',
       'kind ' || g.aggkind::text,
       'sfunc ' || g.aggtransfn::text,
       'stype ' || format_type(g.aggtranstype, null),
       'finalfunc ' || nullif(g.aggfinalfn::text, '-'),
       'combinefunc ' || nullif(g.aggcombinefn::text, '-'),
       'serialfunc ' || nullif(g.aggserialfn::text, '-'),
       'deserialfunc ' || nullif(g.aggdeserialfn::text, '-'),
       'msfunc ' || nullif(g.aggmtransfn::text, '-'),
       'minvfunc ' || nullif(g.aggminvtransfn::text, '-'),
       'mfinalfunc ' || nullif(g.aggmfinalfn::text, '-'),
       'mstype ' || case when g.aggmtranstype <> 0 then format_type(g.aggmtranstype, null) end,
       'initcond ' || quote_literal(g.agginitval),
       'minitcond ' || quote_literal(g.aggminitval),
       'sortop ' || case when g.aggsortop <> 0 then g.aggsortop::regoperator::text end,
       case when g.aggfinalextra then 'finalfunc_extra' end,
       'finalfunc_modify ' || g.aggfinalmodify::text,
       'parallel ' || p.proparallel::text)
     || '; grants ' || ${grants("p.proacl", "f", "p.proowner")} || ${ownedBy("p.proowner")}
   from pg_catalog.pg_aggregate g join pg_catalog.pg_proc p on p.oid = g.aggfnoid join pg_catalog.pg_namespace n on n.oid = p.pronamespace
   where ${OWN_SCHEMA} and ${notFromExtension("pg_proc", "p.oid")}`,
  `select 'enum ' || ${scoped("t.typname")},
     coalesce((select string_agg(quote_literal(e.enumlabel), ', ' order by e.enumsortorder) from pg_catalog.pg_enum e where e.enumtypid = t.oid), 'no values')
     || ${ownedBy("t.typowner")}
   from pg_catalog.pg_type t join pg_catalog.pg_namespace n on n.oid = t.typnamespace
   where t.typtype = 'e' and ${OWN_SCHEMA} and ${notFromExtension("pg_type", "t.oid")}`,
  `select 'composite type ' || ${scoped("t.typname")},
     '(' || coalesce((select string_agg(a.attname || ' ' || ${COLUMN_TYPE}, ', ' order by a.attnum) from pg_catalog.pg_attribute a where a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped), '') || ')'
     || ${ownedBy("t.typowner")}
   from pg_catalog.pg_type t join pg_catalog.pg_class c on c.oid = t.typrelid join pg_catalog.pg_namespace n on n.oid = t.typnamespace
   where c.relkind = 'c' and ${OWN_SCHEMA} and ${notFromExtension("pg_type", "t.oid")}`,
  `select 'sequence ' || ${scoped("c.relname")},
     'as ' || format_type(q.seqtypid, null) || ' increment ' || q.seqincrement || ' min ' || q.seqmin || ' max ' || q.seqmax
     || ' start ' || q.seqstart || ' cache ' || q.seqcache || case when q.seqcycle then ' cycle' else '' end
     || case c.relpersistence when 'u' then ' unlogged' else '' end
     || '; grants ' || ${grants("c.relacl", "s", "c.relowner")}
     || ${ownedBy("c.relowner")}
     || coalesce('; owned by ' || (select o.refobjid::regclass::text || '.' || quote_ident(a.attname) from pg_catalog.pg_depend o join pg_catalog.pg_attribute a on a.attrelid = o.refobjid and a.attnum = o.refobjsubid where o.classid = 'pg_catalog.pg_class'::regclass and o.objid = c.oid and o.deptype in ('a', 'i')), '')
   from pg_catalog.pg_sequence q join pg_catalog.pg_class c on c.oid = q.seqrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace
   where ${OWN_RELATION}`,
  `select 'view ' || ${scoped("c.relname")},
     case c.relkind when 'm' then 'materialized view' else 'view' end
     || coalesce(' with (' || array_to_string(c.reloptions, ', ') || ')', '')
     || ' as ' || pg_get_viewdef(c.oid)
     || ' grants ' || ${grants("c.relacl", "r", "c.relowner")}
     || ${COLUMN_GRANTS}
     || ${ownedBy("c.relowner")}
     || coalesce('; defaults ' || (select string_agg(a.attname || ' (' || pg_get_expr(d.adbin, d.adrelid) || ')', ', ' order by a.attname) from pg_catalog.pg_attrdef d join pg_catalog.pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum where d.adrelid = c.oid), '')
     || ${RULES}
   from ${RELATION} where c.relkind in ('v', 'm') and ${OWN_RELATION}`,
].join("\nunion all\n");

/**
 * The facts of tables, columns and foreign keys as data, under the names
 * CATALOG_QUERY gives them. Read once, after the last file.
 */
export const SHAPE_QUERY = [
  `select 'table ' || ${scoped("c.relname")} as name,
     json_build_object('kind', 'table', 'table', ${tableRef("n.nspname", "c.relname")}) as shape
   from ${RELATION} where ${TABLE}`,
  `select 'column ' || ${scoped("c.relname")} || '.' || ${part("a.attname")},
     json_build_object('kind', 'column', 'table', ${tableRef("n.nspname", "c.relname")}, 'column', a.attname,
       'nullable', not (a.attnotnull or ${NOT_NULL_DOMAIN}),
       'hasDefault', ${HAS_DEFAULT})
   from ${COLUMNS}
   where a.attnum > 0 and not a.attisdropped and ${TABLE}`,
  `select 'constraint ' || ${scoped("c.relname")} || '.' || ${part("o.conname")},
     json_strip_nulls(json_build_object('kind', 'foreignKey', 'table', ${tableRef("n.nspname", "c.relname")},
       'columns', ${columnNames("o.conrelid", "o.conkey")},
       'target', (select ${tableRef("tn.nspname", "tc.relname")} from pg_catalog.pg_class tc join pg_catalog.pg_namespace tn on tn.oid = tc.relnamespace where tc.oid = o.confrelid),
       'targetColumns', ${columnNames("o.confrelid", "o.confkey")},
       'onDelete', case o.confdeltype when 'r' then 'restrict' when 'c' then 'cascade' when 'n' then 'set null' when 'd' then 'set default' else 'no action' end,
       'onDeleteColumns', ${columnNames("o.conrelid", "o.confdelsetcols")}))
   from ${CONSTRAINTS}
   where o.contype = 'f' and ${DECLARED} and ${TABLE}`,
].join("\nunion all\n");
