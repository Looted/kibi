export type MarkerFiles = Readonly<{
  set: (name: string) => void;
  done: (name: string) => void;
  inverted: () => void;
}>;

export declare const markTests: <T extends object>(
  target: T,
  files: MarkerFiles,
  chain?: readonly string[],
) => T;
