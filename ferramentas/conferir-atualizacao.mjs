import { lstatSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { lerJson, raiz, sha256, tentarJson } from "./arquivos.mjs";
import { executar } from "./processo.mjs";

const PASTAS_GERADAS = ["dados", "vetores"];
const MANTIDOS_A_MAO = ["dados/linguagem.json", "dados/complementos.json"];
const LIMITE_DE_QUEDA = 0.7;
const nomeNoPadrao = /^(?:dados|vetores\/[a-z-]+)\/[a-z-]+\.json$/;
const falhas = [];

const git = (...argumentos) => executar("git", ["-C", raiz, ...argumentos]);

function listar(pasta) {
  return readdirSync(join(raiz, pasta), { withFileTypes: true }).flatMap((entrada) => {
    const caminho = `${pasta}/${entrada.name}`;
    if (entrada.isDirectory()) return listar(caminho);
    if (!lstatSync(join(raiz, caminho)).isFile()) falhas.push(`${caminho}: não é arquivo comum`);
    return [caminho];
  });
}

function conferirTamanho(caminho, tamanho) {
  const anterior = Number(git("cat-file", "-s", `HEAD:${caminho}`));
  if (tamanho < anterior * LIMITE_DE_QUEDA) {
    falhas.push(`${caminho}: encolheu de ${anterior} para ${tamanho} bytes`);
  }
}

function conferirArquivo(caminho, jaExistia) {
  if (!nomeNoPadrao.test(caminho)) {
    falhas.push(`${caminho}: nome fora do padrão`);
    return;
  }
  const texto = readFileSync(join(raiz, caminho), "utf8");
  if (tentarJson(texto) === undefined) falhas.push(`${caminho}: JSON inválido`);
  if (jaExistia) conferirTamanho(caminho, Buffer.byteLength(texto));
}

function conferirSomas() {
  const { arquivos } = lerJson("dados/versao.json");
  for (const [caminho, soma] of Object.entries(arquivos)) {
    if (sha256(join(raiz, caminho)) !== soma) falhas.push(`${caminho}: soma diferente da registrada`);
  }
}

function conferirMantidosAMao() {
  for (const caminho of MANTIDOS_A_MAO) {
    if (git("status", "--porcelain", "--", caminho)) falhas.push(`${caminho}: a atualização não pode alterar`);
  }
}

const atuais = PASTAS_GERADAS.flatMap(listar).sort();
const anteriores = git("ls-tree", "-r", "--name-only", "HEAD", ...PASTAS_GERADAS)
  .split("\n")
  .filter(Boolean);

for (const caminho of anteriores) if (!atuais.includes(caminho)) falhas.push(`${caminho}: sumiu`);
for (const caminho of atuais) conferirArquivo(caminho, anteriores.includes(caminho));
conferirSomas();
conferirMantidosAMao();

if (falhas.length) {
  console.error(falhas.join("\n"));
  process.exit(1);
}
console.log(`${atuais.length} arquivos conferidos`);
