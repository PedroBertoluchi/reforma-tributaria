import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const LIMITE_DE_ACHADOS = 50;
const EMAIL = "e-mail";
const ENDERECO_IP = "endereço IP";
const TERMO_PRIVADO = "termo privado";
const extensoesProibidas = /\.(?:env|pem|pfx|p12|key|sqlite|db|log|zip|jar|exe|dll)$|(?:^|\/)\.env/i;
const pastasDeDados = /(?:^|\/)(?:dados|vetores|gerado)\//;

const octeto = String.raw`(?:25[0-5]|2[0-4]\d|1?\d?\d)`;
const formatosDeChave = [
  /gh[pousr]_[A-Za-z0-9]{30,}/,
  /github_pat_\w{40,}/,
  /sk-[A-Za-z0-9_-]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /npm_[A-Za-z0-9]{36}/,
  /oy2[a-z0-9]{43}/,
  /sk_(?:live|test)_[A-Za-z0-9]{16,}/,
  /AIza[\w-]{35}/,
  /xox[abprs]-[\w-]{10,}/,
  /\d{8,10}:[\w-]{35}/,
];
const regrasFixas = [
  {
    nome: "caminho de máquina Windows",
    padrao: /(?<![\p{L}\p{N}])[A-Za-z]:(?:\\\\|\\(?!n)|\/)[A-Za-z][\w.\-]{2,}/u,
  },
  { nome: "pasta pessoal", padrao: /\/(?:home|Users)\/(?!runner\b)[\w.-]+/ },
  { nome: EMAIL, padrao: /[\w.+-]+@(?!users\.noreply\.github\.com)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i },
  {
    nome: ENDERECO_IP,
    padrao: new RegExp(String.raw`(?<![\d.])(?!127\.0\.0\.1|0\.0\.0\.0)(?:${octeto}\.){3}${octeto}(?![\d.])`),
  },
  { nome: "chave privada", padrao: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  {
    nome: "chave de acesso",
    padrao: new RegExp(String.raw`\b(?:${formatosDeChave.map((formato) => formato.source).join("|")})\b`),
  },
];

function lerTermosPrivados() {
  const listaLocal = git("rev-parse", "--git-path", "info/termos-privados").trim();
  const daListaLocal = () => (existsSync(listaLocal) ? readFileSync(listaLocal, "utf8") : "");
  return (process.env.TERMOS_PRIVADOS || daListaLocal())
    .split(/\r?\n/)
    .map((termo) => termo.trim())
    .filter(Boolean);
}

function regraDeTermos(termos) {
  const padrao = new RegExp(`(?<![\\p{L}\\p{N}])(?:${termos.join("|")})(?![\\p{L}\\p{N}])`, "iu");
  return { nome: TERMO_PRIVADO, padrao };
}

function git(...argumentos) {
  return execFileSync("git", argumentos, { encoding: "utf8", maxBuffer: 1 << 26 });
}

function lerLinhas(arquivo) {
  const conteudo = readFileSync(arquivo);
  const binario = conteudo.includes(0);
  const texto = binario ? conteudo.toString("latin1").replaceAll("\0", "") : conteudo.toString("utf8");
  return { binario, linhas: texto.split("\n") };
}

function dispensada(nome, arquivo, binario) {
  const comumEmDados = (nome === ENDERECO_IP || nome === TERMO_PRIVADO) && pastasDeDados.test(arquivo);
  return comumEmDados || (binario && nome === ENDERECO_IP);
}

function examinarArquivo(arquivo, regras) {
  const proibido = extensoesProibidas.test(arquivo) ? [`${arquivo}: tipo de arquivo proibido`] : [];
  const { binario, linhas } = lerLinhas(arquivo);
  const aplicaveis = regras.filter(({ nome }) => !dispensada(nome, arquivo, binario));
  const nasLinhas = linhas.flatMap((linha, indice) =>
    aplicaveis.filter(({ padrao }) => padrao.test(linha)).map(({ nome }) => `${arquivo}:${indice + 1}: ${nome}`),
  );
  return [...proibido, ...nasLinhas];
}

function examinarMensagensDeCommit(regras) {
  const semEmail = regras.filter(({ nome }) => nome !== EMAIL);
  return git("log", "--all", "--format=%B")
    .split("\n")
    .flatMap((linha) =>
      semEmail.filter(({ padrao }) => padrao.test(linha)).map(({ nome }) => `mensagem de commit: ${nome}`),
    );
}

function examinarAutores(regras) {
  const privada = regras.find(({ nome }) => nome === TERMO_PRIVADO);
  const autores = git("log", "--all", "--format=%an <%ae>%n%cn <%ce>").split("\n");
  const expostos = privada && autores.some((autor) => privada.padrao.test(autor));
  return expostos ? ["histórico do git: autor com termo privado"] : [];
}

const termos = lerTermosPrivados();
const regras = termos.length ? [...regrasFixas, regraDeTermos(termos)] : regrasFixas;
const arquivos = git("ls-files", "-z", "--cached", "--others", "--exclude-standard").split("\0").filter(Boolean);
const ressalva = termos.length ? "" : "; lista de termos vazia: só as regras gerais foram conferidas";
const achados = [
  ...arquivos.flatMap((arquivo) => examinarArquivo(arquivo, regras)),
  ...examinarMensagensDeCommit(regras),
  ...examinarAutores(regras),
];

if (achados.length) {
  console.error(achados.slice(0, LIMITE_DE_ACHADOS).join("\n"));
  console.error(`${achados.length} achado(s) em ${arquivos.length} arquivos${ressalva}`);
  process.exit(1);
}
console.log(`Nada indevido em ${arquivos.length} arquivos${ressalva}`);
if (!termos.length && process.env.EXIGIR_TERMOS === "sim") process.exit(1);
