import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { lerExemplos } from "../scripts/exemplos.mjs";
import { listarPerguntas } from "../scripts/perguntas.mjs";

const site = fileURLToPath(new URL("..", import.meta.url));
const raiz = fileURLToPath(new URL("../..", import.meta.url));
const tsc = raiz + "node_modules/typescript/bin/tsc";
const executar = (argumentos, ambiente = {}) =>
  execFileSync(process.execPath, argumentos, { cwd: raiz, encoding: "utf8", env: { ...process.env, ...ambiente } });

async function montar() {
  const pasta = await mkdtemp(join(tmpdir(), "reforma-site-"));
  try {
    executar([site + "scripts/montar.mjs"], { SAIDA: join(pasta, "dist") });
    return await readFile(join(pasta, "dist", "index.html"), "utf8");
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
}

test("a página tem CSP, busca, dados estruturados, versão da base e nada embutido executável", async () => {
  const html = await montar();
  const versao = JSON.parse(await readFile(raiz + "dados/versao.json", "utf8"));
  assert.match(html, /default-src 'self'/);
  assert.match(html, /<title>Simulador da reforma tributária: calculadora CBS e IBS 2027<\/title>/);
  const dataDaBase = versao.dataBase.split("-").reverse().join("/");
  assert.ok(html.includes(`<dt>Regras da Receita</dt><dd>${dataDaBase}</dd>`));
  assert.doesNotMatch(html, /<style|\sstyle=|\son\w+=|<script(?![^>]*(src=|application\/ld\+json))/);
  const dados = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  assert.deepEqual(
    dados["@graph"].map((n) => n["@type"]),
    ["SoftwareApplication", "FAQPage"],
  );
  assert.equal(dados["@graph"][1].mainEntity.length, 6);
  const { cobranca } = JSON.parse(await readFile(raiz + "dados/complementos.json", "utf8"));
  const quando = dados["@graph"][1].mainEntity[0].acceptedAnswer.text;
  assert.ok(quando.startsWith(`Em ${cobranca.inicio.split("-").reverse().join("/")}.`), quando);
  assert.equal(/ainda depende de confirmação/.test(quando), cobranca.situacao !== "confirmada", quando);
});

test("o total de casos da página é a soma dos vetores", async () => {
  const arquivos = (await readdir(raiz + "vetores", { recursive: true })).filter(
    (nome) => /\.json$/.test(nome) && !/linhas\.json$/.test(nome),
  );
  const conteudos = await Promise.all(arquivos.map((nome) => readFile(raiz + "vetores/" + nome, "utf8")));
  const casos = conteudos.reduce((soma, conteudo) => soma + JSON.parse(conteudo).length, 0);
  const celula = `<dt>Contas conferidas com as da Receita</dt><dd>${casos.toLocaleString("pt-BR")} casos</dd>`;
  assert.ok((await montar()).includes(celula));
});

const respostaNaPagina = (html, pergunta) =>
  JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])["@graph"][1].mainEntity.find(
    ({ name }) => name === pergunta,
  ).acceptedAnswer.text;

test("as perguntas trazem o Seletivo dos dados, a CBS cobrada na frente e a fonte em link", async () => {
  const { cobranca, seletivo } = JSON.parse(await readFile(raiz + "dados/complementos.json", "utf8"));
  const html = await montar();
  const doSeletivo = respostaNaPagina(html, "Quanto é o Imposto Seletivo?");
  for (const [nome, ncm] of [
    ["cerveja", "2203"],
    ["refrigerante", "22021000"],
    ["vinho", "2204"],
  ]) {
    const percentual = Number(seletivo.find((regra) => regra.ncm === ncm).adValorem).toLocaleString("pt-BR");
    assert.ok(doSeletivo.includes(`${nome} paga ${percentual}%`), doSeletivo);
  }
  assert.doesNotMatch(doSeletivo, /cigarro paga/);
  const outraCerveja = { ncm: "2203", adValorem: "9.9", adRem: null, inicio: cobranca.inicio, fim: null };
  const outras = listarPerguntas({ cobranca, seletivo: [outraCerveja] });
  assert.match(outras[1].resposta, /cerveja paga 9,9%\./);
  assert.match(respostaNaPagina(html, "Qual é a alíquota da CBS em 2027?"), /^A CBS cobrada é de 10,4%\./);
  assert.ok(html.includes(`<a href="${cobranca.fonte.url}">${cobranca.fonte.titulo}</a>`));
});

test("o exemplo TypeScript do README executa", async () => {
  const instalacao = JSON.parse(await readFile(site + "dados/instalacao.json", "utf8"));
  const exemplo = (await lerExemplos(raiz, instalacao)).find((e) => e.id === "typescript").usar;
  const { outputFiles } = await build({
    stdin: { contents: exemplo + "\nconsole.log(typeof roc);", resolveDir: raiz, loader: "ts" },
    bundle: true,
    write: false,
    format: "esm",
    platform: "node",
  });
  const pasta = await mkdtemp(join(tmpdir(), "reforma-exemplo-"));
  try {
    await writeFile(join(pasta, "exemplo.mjs"), outputFiles[0].text);
    assert.equal(
      executar([join(pasta, "exemplo.mjs")])
        .trim()
        .split("\n")
        .at(-1),
      "object",
    );
  } finally {
    await rm(pasta, { recursive: true, force: true });
  }
});

test("o exemplo React compila e o site passa na conferência de tipos", () => {
  executar([tsc, "-p", raiz + "exemplos/react/tsconfig.json"]);
  executar([raiz + "exemplos/react/montar.mjs"]);
  executar([tsc, "-p", site + "tsconfig.json"]);
});
