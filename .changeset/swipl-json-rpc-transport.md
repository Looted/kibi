---
"@getkibi/core": patch
"@getkibi/cli": patch
---

<!-- release: internal -->

**A typed `J`-frame RPC transport to SWI-Prolog, alongside the goal-string one.** The query server now also answers `J` frames that name a method on a fixed allow-list, and `PrologProcess.rpc()` sends them. No Kibi command, MCP tool or engine daemon request uses the transport yet: they all still send Prolog goals in `Q` frames.

- A `J` frame carries a method name and JSON parameters. The query server reads them as data and runs only the handler registered for that method name; any other name gets a structured error.
- In a returned entity, each relationship property is the list of its target ids, so an entity with several links of one type can be read. `list_entities` leaves out `proof_receipts` and `semantic_inventory` unless `includeHeavy` is true; `get_entity` includes them unless it is false. <!-- test: packages/core/tests/rpc_server.plt::repeated_properties_become_lists -->
