/**
 * Single source of truth: re-export builtin ontology rule tables so CLI
 * coverage/tests cannot drift from kibi-plugin-builtin.
 */
import { PRODUCT_TAIL_PREDICATE_RULES as BUILTIN_PRODUCT_TAIL_PREDICATE_RULES } from "@getkibi/plugin-builtin";

export const PRODUCT_TAIL_PREDICATE_RULES =
  BUILTIN_PRODUCT_TAIL_PREDICATE_RULES;
