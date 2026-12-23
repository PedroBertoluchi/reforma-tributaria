import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { extname, join, normalize, sep } from "node:path";

const raiz = fileURLToPath(new URL("..", import.meta.url));
const tipos = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };

export function servir(porta = 0) {
  const servidor = createServer(async (pedido, resposta) => {
    if (pedido.url === "/favicon.ico") return resposta.writeHead(204).end();
    const caminho = normalize(join(raiz, decodeURIComponent(new URL(pedido.url, "http://x").pathname)));
    try {
      if (!caminho.startsWith(raiz.endsWith(sep) ? raiz : raiz + sep)) throw new Error("fora");
      const corpo = await readFile(caminho);
      resposta.writeHead(200, {
        "content-type": (tipos[extname(caminho)] ?? "application/octet-stream") + "; charset=utf-8",
        "content-security-policy": "default-src 'self'; style-src 'self'",
      });
      resposta.end(corpo);
    } catch {
      resposta.writeHead(404).end();
    }
  });
  return new Promise((ok) =>
    servidor.listen(porta, "127.0.0.1", () =>
      ok({
        url: "http://127.0.0.1:" + servidor.address().port + "/testes/pagina.html",
        fechar: () => servidor.close(),
      }),
    ),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url))
  console.log((await servir(Number(process.argv[2]) || 4173)).url);
