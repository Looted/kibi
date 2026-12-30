/**
 * The Objective-C declarations that C has no form for: classes, categories,
 * protocols, methods by their whole selector, and properties.
 */
import type { Node } from "web-tree-sitter";
import type { CFamilyDeclaration } from "./declarations-cfamily.js";

export const OBJC_NODES = [
  "class_interface",
  "class_implementation",
  "protocol_declaration",
  "method_declaration",
  "method_definition",
  "property_declaration",
];

const childOfType = (node: Node, type: string): Node | undefined =>
  (node.namedChildren as Node[]).find((child) => child.type === type);

/** The class or protocol name of a container; a missing one has no text. */
const containerName = (node: Node): Node =>
  childOfType(node, "identifier") as Node;

/** `Class` or `protocol.Name` around a member, from the nodes around it. */
export function objcScopes(ancestors: readonly Node[]): string[] {
  return ancestors
    .filter((at) => OBJC_NODES.includes(at.type) && containerName(at).text)
    .map((at) => {
      const { text } = containerName(at);
      return at.type === "protocol_declaration" ? `protocol.${text}` : text;
    });
}

// `- (void)add:(int)x to:(id)y` is `add:to:`; `- (id)name` is `name`.
function method(node: Node): CFamilyDeclaration {
  let selector = "";
  let word: Node | undefined;
  let first: Node | undefined;
  for (const child of node.namedChildren as Node[]) {
    if (child.type === "identifier") word = child;
    else if (child.type === "method_parameter") {
      first ??= word ?? child;
      selector += `${word?.text ?? ""}:`;
      word = undefined;
    }
  }
  const nameNode = first ?? word ?? node;
  return {
    kind: "method",
    name: selector || nameNode.text,
    node,
    nameNode,
    sign: node.text.startsWith("+") ? "+" : "-",
  };
}

/** The names a property declaration gives, as a field declaration would. */
function properties(node: Node): CFamilyDeclaration[] {
  return (node.descendantsOfType("struct_declarator") as Node[]).flatMap(
    (declarator) => {
      let at: Node | null = declarator;
      while (at !== null && at.type !== "identifier")
        at =
          (at.childForFieldName("declarator") as Node | null) ??
          (at.namedChildren.find(
            (child) => child?.type !== "type_qualifier",
          ) as Node | null) ??
          null;
      return at === null
        ? []
        : [{ kind: "property" as const, name: at.text, node, nameNode: at }];
    },
  );
}

export function objcDeclarations(node: Node): CFamilyDeclaration[] {
  if (node.type === "property_declaration") return properties(node);
  if (node.type.startsWith("method_")) return [method(node)];
  const nameNode = containerName(node);
  if (node.type === "protocol_declaration")
    return [
      {
        kind: "interface",
        name: nameNode.text,
        prefix: "protocol.",
        node,
        nameNode,
      },
    ];
  // A class extension, `()`, is part of its class.
  const category = node.childForFieldName("category") as Node | null;
  return [
    {
      kind: "class",
      name: nameNode.text,
      ...(category === null
        ? {}
        : { locatorName: `${nameNode.text}(${category.text})` }),
      node,
      nameNode,
    },
  ];
}
