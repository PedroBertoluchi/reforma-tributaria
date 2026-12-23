import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";

const regras = [
  ["caminho de máquina Windows", /(?<![\p{L}\p{N}])[A-Za-z]:(?:\\\\|\\(?!n)|\/)[A-Za-z][\w.\-]{2,}/u],
  ["pasta pessoal", /\/(?:home|Users)\/(?!runner\b)[\w.-]+/],
  ["e-mail", /[\w.+-]+@(?!users\.noreply\.github\.com)[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}\b/i],
  ["endereço IP", /(?<![\d.])(?!127\.0\.0\.1|0\.0\.0\.0)(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)(?![\d.])/],
  ["chave privada", /-----BEGIN [A-Z ]*PRIVATE KEY-----/],
  ["chave de acesso", /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,}|sk-[A-Za-z0-9_-]{20,}|AKIA[0-9A-Z]{16}|npm_[A-Za-z0-9]{36}|oy2[a-z0-9]{43}|sk_(?:live|test)_[A-Za-z0-9]{16,}|AIza[\w-]{35}|xox[abprs]-[\w-]{10,}|\d{8,10}:[\w-]{35})\b/],
];
const listaLocal = ".git/info/termos-privados";
const termos = (process.env.TERMOS_PRIVADOS || (existsSync(listaLocal) ? readFileSync(listaLocal, "utf8") : "")).split(/\r?\n/).map((termo) => termo.trim()).filter(Boolean);
if (termos.length) regras.push(["termo privado", new RegExp(`(?<![\\p{L}\\p{N}])(?:${termos.join("|")})(?![\\p{L}\\p{N}])`, "iu")]);
const extensoesProibidas = /\.(?:env|pem|pfx|p12|key|sqlite|db|log|zip|jar|exe|dll)$|(?:^|\/)\.env/i;
const soDados = /(?:^|\/)(?:dados|vetores|gerado)\//;
const dispensa = (nome, arquivo) => (nome === "endereço IP" || nome === "termo privado") && soDados.test(arquivo);

const arquivos = execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], { encoding: "utf8", maxBuffer: 1 << 26 })
  .split("\0")
  .filter(Boolean);
const achados = [];
for (const arquivo of arquivos) {
  if (extensoesProibidas.test(arquivo)) achados.push(`${arquivo}: tipo de arquivo proibido`);
  const conteudo = readFileSync(arquivo);
  const binario = conteudo.includes(0);
  const linhas = (binario ? conteudo.toString("latin1").replaceAll("\0", "") : conteudo.toString("utf8")).split("\n");
  linhas.forEach((linha, indice) => {
    for (const [nome, regra] of regras) {
      if (dispensa(nome, arquivo) || (binario && nome === "endereço IP")) continue;
      if (regra.test(linha)) achados.push(`${arquivo}:${indice + 1}: ${nome}`);
    }
  });
}
const mensagens = execFileSync("git", ["log", "--all", "--format=%B"], { encoding: "utf8", maxBuffer: 1 << 26 });
for (const linha of mensagens.split("\n"))
  for (const [nome, regra] of regras) if (regra.test(linha)) achados.push(`mensagem de commit: ${nome}`);
const autores = execFileSync("git", ["log", "--all", "--format=%ae%n%ce"], { encoding: "utf8" })
  .split("\n")
  .filter((email) => email && !/@users\.noreply\.github\.com$|^noreply@github\.com$/.test(email));
for (const email of new Set(autores)) achados.push(`histórico do git: e-mail de autor que não é noreply (${email.replace(/^(.).*@/, "$1***@")})`);

if (achados.length) {
  console.error(achados.slice(0, 50).join("\n"));
  console.error(`${achados.length} achado(s) em ${arquivos.length} arquivos`);
  process.exit(1);
}
console.log(`Nada indevido em ${arquivos.length} arquivos`);
