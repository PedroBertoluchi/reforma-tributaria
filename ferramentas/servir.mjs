import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const PREFIXO = "/reforma-tributaria/";
const tipos = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".xml": "application/xml; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
};

function arquivoPedido(raiz, url) {
  let caminho = decodeURIComponent(new URL(url, "http://local").pathname);
  if (caminho.startsWith(PREFIXO)) caminho = caminho.slice(PREFIXO.length - 1);
  const arquivo = join(raiz, caminho.endsWith("/") ? caminho + "index.html" : caminho);
  if (!arquivo.startsWith(raiz + sep)) throw new Error("fora da pasta");
  return arquivo;
}

async function localizar(raiz, url) {
  try {
    const arquivo = arquivoPedido(raiz, url);
    const tipo = tipos[extname(arquivo)] ?? "application/octet-stream";
    return { status: 200, tipo, corpo: await readFile(arquivo) };
  } catch {
    const corpo = await readFile(join(raiz, "404.html")).catch(() => "Não encontrado");
    return { status: 404, tipo: tipos[".html"], corpo };
  }
}

export function servir(pasta, porta) {
  const raiz = resolve(pasta);
  const servidor = createServer(async (pedido, resposta) => {
    const { status, tipo, corpo } = await localizar(raiz, pedido.url);
    resposta.writeHead(status, {
      "content-type": tipo,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    });
    resposta.end(pedido.method === "HEAD" ? undefined : corpo);
  });
  return new Promise((pronto, falhou) => {
    servidor.once("error", falhou);
    servidor.listen(porta, "127.0.0.1", () => pronto(servidor));
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const pasta = process.argv[2] ?? "site/dist";
  const porta = Number(process.argv[3] ?? 4173);
  await servir(pasta, porta);
  console.log(`http://127.0.0.1:${porta}`);
}
