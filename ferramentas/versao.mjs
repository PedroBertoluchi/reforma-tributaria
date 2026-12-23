import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gravar, lerJson, raiz } from "./arquivos.mjs";

const semver = /^\d+\.\d+\.\d+$/;
const LOCKFILE = "package-lock.json";
const manifestos = [
  "package.json",
  "pacotes/typescript/package.json",
  "pacotes/componente/package.json",
  "pacotes/react/package.json",
  "site/package.json",
];
const pacotesDoRepositorio = ["@bertoluchi/reforma-tributaria", "@bertoluchi/reforma-tributaria-componente"];
const gruposDeDependencia = ["dependencies", "devDependencies"];
const arquivosComVersao = [
  { caminho: "pacotes/dotnet/Directory.Build.props", padrao: /(<Version>)[^<]+(<\/Version>)/ },
  { caminho: "pacotes/rust/Cargo.toml", padrao: /(^version = ")[^"]+(")/m },
  { caminho: "pacotes/rust/Cargo.lock", padrao: /(name = "reforma-tributaria"\r?\nversion = ")[^"]+(")/ },
];
const guias = [
  "README.md",
  "site/dados/instalacao.json",
  "pacotes/typescript/README.md",
  "pacotes/componente/README.md",
  "pacotes/react/README.md",
  "pacotes/rust/README.md",
  "pacotes/dotnet/README.md",
  "pacotes/dotnet/src/Bertoluchi.ReformaTributaria.Blazor/README.md",
];
const prefixosDaVersao = [
  /releases\/download\/v/,
  /reforma-tributaria\/v/,
  /reforma-tributaria(?:-componente|-react)?-/,
  /ReformaTributaria(?:\.Blazor)?\./,
  /tag\s*=\s*\\?"v/,
  /--tag\s+v/,
  /--version\s+/,
  /Version=\\?"/,
];
const versaoCitada = new RegExp(
  `(${prefixosDaVersao.map((prefixo) => prefixo.source).join("|")})(\\d+\\.\\d+\\.\\d+)(?!\\d)`,
  "g",
);

const lerTexto = (caminho) => readFileSync(join(raiz, caminho), "utf8");
const gravarTexto = (caminho, texto) => gravar(join(raiz, caminho), texto);
const gravarManifesto = (caminho, conteudo) => gravarTexto(caminho, JSON.stringify(conteudo, null, 2) + "\n");
const atual = lerJson("package.json").version;

function dependenciasDoRepositorio(pacote) {
  return gruposDeDependencia.flatMap((grupo) =>
    pacotesDoRepositorio.filter((nome) => pacote[grupo]?.[nome]).map((nome) => ({ grupo, nome })),
  );
}

function mudarVersao(pacote, versao) {
  pacote.version = versao;
  for (const { grupo, nome } of dependenciasDoRepositorio(pacote)) pacote[grupo][nome] = versao;
}

function desatualizado(pacote) {
  return (
    pacote?.version !== atual ||
    dependenciasDoRepositorio(pacote).some(({ grupo, nome }) => pacote[grupo][nome] !== atual)
  );
}

function gravarManifestos(versao) {
  for (const caminho of manifestos) {
    const pacote = lerJson(caminho);
    mudarVersao(pacote, versao);
    gravarManifesto(caminho, pacote);
  }
}

function gravarLockfile(versao) {
  const lockfile = lerJson(LOCKFILE);
  lockfile.version = versao;
  for (const [pasta, pacote] of Object.entries(lockfile.packages)) {
    if (pasta === "" || manifestos.includes(`${pasta}/package.json`)) mudarVersao(pacote, versao);
  }
  gravarManifesto(LOCKFILE, lockfile);
}

function gravarArquivosComVersao(versao) {
  for (const { caminho, padrao } of arquivosComVersao) {
    const texto = lerTexto(caminho);
    if (!padrao.test(texto)) throw new Error(`versão não encontrada em ${caminho}`);
    const novoTexto = texto.replace(padrao, (_, antes, depois) => antes + versao + depois);
    gravarTexto(caminho, novoTexto);
  }
}

function gravarGuias(versao) {
  for (const caminho of guias) {
    const novoTexto = lerTexto(caminho).replace(versaoCitada, (_, antes) => antes + versao);
    gravarTexto(caminho, novoTexto);
  }
}

function gravarVersaoNova(versao) {
  if (!semver.test(versao)) throw new Error(`versão inválida: ${versao}`);
  gravarManifestos(versao);
  gravarLockfile(versao);
  gravarArquivosComVersao(versao);
  gravarGuias(versao);
}

function lockfileDesatualizado() {
  const { packages } = lerJson(LOCKFILE);
  return manifestos
    .map((caminho) => caminho.replace(/\/?package\.json$/, ""))
    .filter((pasta) => desatualizado(packages[pasta]))
    .map((pasta) => `${LOCKFILE} (${pasta || "raiz"})`);
}

const citaOutraVersao = (guia) => [...lerTexto(guia).matchAll(versaoCitada)].some(([, , versao]) => versao !== atual);

const semVersaoAtual = ({ caminho, padrao }) => lerTexto(caminho).match(padrao)?.[0].includes(atual) !== true;

function conferir() {
  const diferentes = [
    ...manifestos.filter((caminho) => desatualizado(lerJson(caminho))),
    ...lockfileDesatualizado(),
    ...guias.filter(citaOutraVersao),
    ...arquivosComVersao.filter(semVersaoAtual).map(({ caminho }) => caminho),
  ];
  if (diferentes.length) throw new Error(`versão diferente de ${atual} em ${diferentes.join(", ")}`);
}

function proximaCorrecao() {
  const [maior, menor, correcao] = atual.split(".").map(Number);
  return `${maior}.${menor}.${correcao + 1}`;
}

const [acao, informada] = process.argv.slice(2);
if (acao === "subir") {
  const nova = informada ?? proximaCorrecao();
  gravarVersaoNova(nova);
  console.log(nova);
} else {
  if (acao === "conferir") conferir();
  else if (acao) throw new Error(`ação desconhecida: ${acao} (use subir ou conferir)`);
  console.log(atual);
}
