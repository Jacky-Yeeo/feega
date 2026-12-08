export type Files = {
  read: (path: string) => Promise<string | null>;
  list: (dir: string) => Promise<string[]>;
};

export const exists = async (files: Files, path: string): Promise<boolean> => (await files.read(path)) !== null;
