import { build, transform } from "esbuild";
import { cp, mkdir, readFile, rm, writeFile, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { lerExemplos, NOMES } from "./exemplos.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const raiz = fileURLToPath(new URL("../..", import.meta.url));
const destino = process.env.SAIDA ? process.env.SAIDA.replace(/[\\/]?$/, "/") : site + "dist/";
const componente = raiz + "pacotes/componente/dist/";
const URL_PUBLICA = "https://pedrobertoluchi.github.io/reforma-tributaria/";
const CAMINHO = new URL(URL_PUBLICA).pathname;

const ler = (caminho) => readFile(caminho, "utf8");
const lerJson = async (caminho) => JSON.parse(await ler(caminho));
const escapar = (texto) => texto.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const dataBr = (iso) => iso.split("-").reverse().join("/");
const trocar = (modelo, valores) => modelo.replace(/\{\{(\w+)\}\}/g, (_, nome) => {
  if (!(nome in valores)) throw new Error("sem valor para " + nome);
  return valores[nome];
});

await access(componente + "index.js").catch(() => {
  throw new Error("Construa o componente antes: npm run build");
});

const { code: codigoRealce } = await transform(await ler(site + "src/realce.ts"), { loader: "ts", format: "esm" });
const { realcar } = await import("data:text/javascript," + encodeURIComponent(codigoRealce));

const versao = await lerJson(raiz + "dados/versao.json");
const instalacao = await lerJson(site + "dados/instalacao.json");
const exemplos = await lerExemplos(raiz, instalacao);

const abas = exemplos
  .map((e, i) => `<button type="button" role="tab" id="aba-${e.id}" aria-controls="painel-${e.id}" aria-selected="${i === 0}" tabindex="${i === 0 ? 0 : -1}">${NOMES[e.id]}</button>`)
  .join("");

function blocoDeCodigo(e, parte, titulo, texto, extra = "") {
  const id = `${parte}-${e.id}`;
  const linguagem = { instalar: "comando", configurar: "xml" }[parte] ?? e.id;
  return `<div class="bloco">
  <div class="bloco-topo"><h3>${titulo}</h3><span class="dica-rolar">role para o lado</span><button type="button" data-copiar="${id}">Copiar<span class="so-leitor"> ${{ instalar: "o comando de instalação", configurar: "o nuget.config", usar: "o código" }[parte]} de ${NOMES[e.id]}</span></button></div>
  <pre tabindex="0" role="region" aria-label="${titulo} ${NOMES[e.id]}"${parte === "instalar" ? ' class="dobra"' : " data-rola-de-lado"}><code id="${id}" data-linguagem="${linguagem}"${extra}>${realcar(texto, linguagem)}</code></pre>
</div>`;
}

const REQUISITOS = {
  react: "Precisa de React 18 ou mais novo.",
  blazor: "Precisa de .NET 10. Blazor Server ou WebAssembly; a conta roda no navegador nos dois.",
  dotnet: "Precisa de .NET 8 ou mais novo.",
  rust: "Precisa da edição 2024 do Rust.",
  typescript: "Precisa de Node 20 ou mais novo, ou de um navegador.",
};

const paineis = exemplos
  .map((e, i) => {
    const modelo = e.estilo ? ` data-estilo="${e.estilo}" data-modelo="${escapar(e.usar)}"` : "";
    return `<div class="painel" role="tabpanel" id="painel-${e.id}" aria-labelledby="aba-${e.id}"${i === 0 ? "" : " hidden"}>
${e.estilo ? "" : '<p class="etiqueta">Motor, sem tela</p>'}
${REQUISITOS[e.id] ? `<p class="requisito">${REQUISITOS[e.id]}</p>` : ""}
${e.instalar.startsWith("dotnet add") ? `<p class="requisito">Antes, salve este nuget.config na pasta do projeto: ele busca os pacotes Bertoluchi.* neste endereço e o resto no nuget.org. Já tem um? Junte os dois trechos a ele.</p>
${blocoDeCodigo(e, "configurar", "nuget.config", instalacao.nugetConfig)}` : ""}
${blocoDeCodigo(e, "instalar", "Instale", e.instalar)}
${blocoDeCodigo(e, "usar", "Use", e.usar, modelo)}
<p><a href="https://github.com/PedroBertoluchi/reforma-tributaria/blob/main/${e.documentacao}">Documentação de ${NOMES[e.id]}</a></p>
</div>`;
  })
  .join("\n");

const lei = "https://www.planalto.gov.br/ccivil_03/leis/lcp/lcp214.htm";
const { cobranca } = await lerJson(raiz + "dados/complementos.json");
const perguntas = [
  ["Quando a CBS, o IBS e o Imposto Seletivo começam a ser cobrados?", "Em " + dataBr(cobranca.inicio) + (cobranca.situacao === "confirmada" ? ". A data está confirmada." : ". A data é provisória e ainda depende de confirmação do Plenário do STF.") + " Fonte: " + cobranca.fonte.titulo + ", " + dataBr(cobranca.fonte.data) + "."],
  ["Quanto é o Imposto Seletivo?", "Depende do produto. A Lei 15.588/2026 fixa o percentual de bebidas alcoólicas e açucaradas, fumo, aeronaves, embarcações e apostas. Veículos não têm um percentual único: ele depende da potência, do peso e das emissões de cada modelo. Caminhão não paga (art. 21)."],
  ["Qual é a alíquota da CBS em 2027?", "10,4% cobrada. A Resolução do Senado 61/2026 fixou a referência em 10,5% e o art. 347 da LC 214/2025 reduz 0,1 ponto em 2027 e 2028, exceto para combustíveis do regime específico. Reduções por produto ou serviço se aplicam sobre esse valor."],
  ["Qual é a alíquota do IBS em 2027?", "0,1% no total: 0,05% estadual e 0,05% municipal, em 2027 e 2028 (LC 214/2025, art. 344)."],
  ["Quais são as alíquotas em 2026?", "2026 é o ano de teste: CBS de 0,9% e IBS de 0,1% (LC 214/2025, arts. 343 e 346)."],
  ["Cesta básica paga CBS e IBS?", "Não. Os produtos da Cesta Básica Nacional de Alimentos, listados no Anexo I da LC 214/2025, têm alíquota zero de CBS e de IBS (art. 125)."],
];

const jsonLd = JSON.stringify({
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "SoftwareApplication",
      name: "Calculadora da Reforma Tributária",
      description: "Simulador da reforma tributária: calculadora de CBS, IBS e Imposto Seletivo no navegador.",
      url: URL_PUBLICA,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      inLanguage: "pt-BR",
      isAccessibleForFree: true,
      license: "https://opensource.org/licenses/MIT",
      offers: { "@type": "Offer", price: "0", priceCurrency: "BRL" },
      author: { "@type": "Organization", name: "Bertoluchi Software", url: "https://bertoluchi.dev" },
    },
    {
      "@type": "FAQPage",
      mainEntity: perguntas.map(([nome, texto]) => ({ "@type": "Question", name: nome, acceptedAnswer: { "@type": "Answer", text: texto } })),
    },
  ],
}).replace(/</g, "\\u003c");

async function lerConformidade() {
  let dados;
  try {
    dados = await lerJson(process.env.CONFORMIDADE ?? site + "dados/conformidade.json");
  } catch (falha) {
    if (falha.code === "ENOENT") return null;
    throw falha;
  }
  const { casosDaConferenciaGrande: casos, iguais, diferencasSoDeTexto: soTexto, data } = dados;
  if (![casos, iguais, soTexto].every((n) => Number.isInteger(n) && n >= 0) || casos === 0 || iguais + soTexto !== casos || !/^\d{4}-\d{2}-\d{2}$/.test(data)) return null;
  return { numero: casos.toLocaleString("pt-BR"), data: dataBr(data) };
}

const conformidade = await lerConformidade();
const fatos = ["Roda no seu navegador", "Código aberto"]
  .map((fato) => `<li>${fato}</li>`)
  .join("");
const conferido = conformidade ? `<p class="conferido" id="conferido">${conformidade.numero} casos comparados com o motor oficial em ${conformidade.data}: nenhum valor diferente.</p>` : "";

await rm(destino, { recursive: true, force: true });
await mkdir(destino + "v1", { recursive: true });
await cp(site + "publico", destino, { recursive: true });
await cp(componente + "index.js", destino + "v1/calculadora.js");
await cp(componente + "partes", destino + "v1/partes", { recursive: true });
for (const nome of ["LICENSE", "AVISOS.md"]) await cp(raiz + nome, destino + "v1/" + nome);
await build({
  absWorkingDir: site,
  entryPoints: { site: "src/principal.ts" },
  outdir: destino,
  bundle: true,
  format: "esm",
  target: "es2022",
  minify: true,
  charset: "utf8",
});
await build({ absWorkingDir: site, entryPoints: ["pagina/estilo.css"], outdir: destino, minify: true, charset: "utf8" });

const pergunta = ([nome, texto]) => `<details class="pergunta" open><summary><h3>${nome}</h3></summary><p>${escapar(texto).replace(/LC 214\/2025/, `<a href="${lei}">LC 214/2025</a>`)}</p></details>`;

await writeFile(destino + "index.html", trocar(await ler(site + "pagina/index.html"), {
  URL: URL_PUBLICA,
  JSONLD: jsonLd,
  ABAS: abas,
  PAINEIS: paineis,
  FATOS: fatos,
  CONFERIDO: conferido,
  PERGUNTAS: perguntas.map(pergunta).join("\n    "),
  BASE: escapar(versao.base),
  DATA_BASE: dataBr(versao.dataBase),
}));
await writeFile(destino + "404.html", trocar(await ler(site + "pagina/404.html"), { CAMINHO }));
await writeFile(destino + "sitemap.xml", `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${URL_PUBLICA}</loc></url>
</urlset>
`);
await writeFile(destino + "robots.txt", `User-agent: *
Allow: /
Sitemap: ${URL_PUBLICA}sitemap.xml
`);
await writeFile(destino + ".nojekyll", "");
