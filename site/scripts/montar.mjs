import { build, transform } from "esbuild";
import { access, cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dadosEstruturados } from "./dados-estruturados.mjs";
import { lerExemplos } from "./exemplos.mjs";
import { dataBr, escapar, preencher } from "./html.mjs";
import { htmlDasAbas, htmlDosPaineis } from "./paineis.mjs";
import { htmlDasPerguntas, listarPerguntas } from "./perguntas.mjs";
import { contarVetores, linhasDosConjuntos, totalDosConjuntos } from "./vetores.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const raiz = fileURLToPath(new URL("../..", import.meta.url));
const destino = process.env.SAIDA ? process.env.SAIDA.replace(/[\\/]?$/, "/") : site + "dist/";
const componente = raiz + "pacotes/componente/dist/";
const ENDERECO = "https://pedrobertoluchi.github.io/reforma-tributaria/";

const ler = (caminho) => readFile(caminho, "utf8");
const lerJson = async (caminho) => JSON.parse(await ler(caminho));

async function carregarRealce() {
  const { code } = await transform(await ler(site + "src/realce.ts"), { loader: "ts", format: "esm" });
  return (await import("data:text/javascript," + encodeURIComponent(code))).realcar;
}

async function montarPagina() {
  const [versao, instalacao, complementos, conjuntos, realcar] = await Promise.all([
    lerJson(raiz + "dados/versao.json"),
    lerJson(site + "dados/instalacao.json"),
    lerJson(raiz + "dados/complementos.json"),
    contarVetores(raiz + "vetores/"),
    carregarRealce(),
  ]);
  const exemplos = await lerExemplos(raiz, instalacao);
  const perguntas = listarPerguntas(complementos);
  return preencher(await ler(site + "pagina/index.html"), {
    URL: ENDERECO,
    JSONLD: dadosEstruturados(ENDERECO, perguntas),
    DATA_BASE: dataBr(versao.dataBase),
    ABAS: htmlDasAbas(exemplos),
    PAINEIS: htmlDosPaineis(exemplos, instalacao.nugetConfig, realcar),
    CASOS: linhasDosConjuntos(conjuntos),
    TOTAL_DE_CASOS: totalDosConjuntos(conjuntos),
    PERGUNTAS: htmlDasPerguntas(perguntas),
  });
}

async function copiarArquivos() {
  await mkdir(destino + "v1", { recursive: true });
  await cp(site + "publico", destino, { recursive: true });
  await cp(componente + "index.js", destino + "v1/calculadora.js");
  await cp(componente + "partes", destino + "v1/partes", { recursive: true });
  for (const nome of ["LICENSE", "AVISOS.md"]) await cp(raiz + nome, destino + "v1/" + nome);
}

async function empacotar() {
  const comum = { absWorkingDir: site, outdir: destino, bundle: true, minify: true, charset: "utf8" };
  await build({ ...comum, entryPoints: { site: "src/principal.ts" }, format: "esm", target: "es2022" });
  await build({ ...comum, entryPoints: ["pagina/estilo.css"], external: ["*.woff2"] });
}

const mapaDoSite = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${ENDERECO}</loc></url>
</urlset>
`;

const robos = `User-agent: *
Allow: /
Sitemap: ${ENDERECO}sitemap.xml
`;

await access(componente + "index.js").catch(() => {
  throw new Error("Construa o componente antes: npm run build");
});
const pagina = await montarPagina();
await rm(destino, { recursive: true, force: true });
await copiarArquivos();
await empacotar();
await writeFile(destino + "index.html", pagina);
await writeFile(
  destino + "404.html",
  preencher(await ler(site + "pagina/404.html"), { CAMINHO: new URL(ENDERECO).pathname }),
);
await writeFile(destino + "sitemap.xml", mapaDoSite);
await writeFile(destino + "robots.txt", robos);
await writeFile(destino + ".nojekyll", "");
