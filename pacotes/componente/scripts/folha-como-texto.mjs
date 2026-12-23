import { transform } from "esbuild";
import { readFile } from "node:fs/promises";

export const folhaComoTexto = {
  name: "folha-como-texto",
  setup(montagem) {
    montagem.onLoad({ filter: /\.css$/ }, async ({ path }) => {
      const { code } = await transform(await readFile(path, "utf8"), { loader: "css", minify: true });
      return { contents: code, loader: "text" };
    });
  },
};
