---
"@getkibi/core": patch
"@getkibi/cli": patch
---

<!-- release: internal -->

**A typed `J`-frame RPC transport to SWI-Prolog, alongside the goal-string one.** The query server now also answers `J` frames that name a method on a fixed allow-list, and `PrologProcess.rpc()` sends them. No Kibi command, MCP tool or engine daemon request uses the transport yet: they all still send Prolog goals in `Q` frames.

- A `J` frame carries a method name and JSON parameters. Its text is never run as a Prolog goal, and an unknown method is refused with a structured error code. <!-- test: packages/cli/tests/prolog/rpc-transport.test.ts::round-trips typed RPCs, paginates summary entities, lists repeated links, and refuses goal injection -->
- In a returned entity, each relationship property is the list of its target ids, so an entity with several links of one type can be read. `list_entities` leaves out `proof_receipts` and `semantic_inventory` unless `includeHeavy` is true; `get_entity` includes them unless it is false. <!-- test: packages/core/tests/rpc_server.plt::repeated_properties_become_lists -->
