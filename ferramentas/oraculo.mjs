import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { setTimeout as pausar } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { raiz } from "./arquivos.mjs";
import { pastaFonte, pastaSaida } from "./motor-oficial.mjs";
import { executar } from "./processo.mjs";

const imagem = "rtc-oraculo";
const conteiner = "rtc-oraculo";
const processadores = "4";
const portas = { geral: 18080, simples: 18082 };
const portasAlteradas = { geral: 18081, simples: 18083 };
const rotasDeSaude = { geral: "/api/calculadora/dados-abertos/versao", simples: "/api/versao" };
const PASTA_ALTERADA = "/alterada";
const motoresAlterados = [
  {
    nome: "geral",
    porta: 8081,
    memoria: "768m",
    jar: "/obra/calculadora-rtc-regime-regular/target/api-regime-geral.jar",
  },
  {
    nome: "simples",
    porta: 8083,
    memoria: "512m",
    jar: "/obra/calculadora-rtc-simples-nacional/target/api-simples-nacional.jar",
  },
];
const encerrarAlterados = [
  `for f in ${PASTA_ALTERADA}/*/pid;`,
  'do [ -f "$f" ] && kill "$(cat "$f")" && rm "$f";',
  "done; true",
].join(" ");
const PRAZO_PARA_SUBIR = 45 * 60 * 1000;
const PRAZO_PARA_SUBIR_ALTERADO = 10 * 60 * 1000;
const PRAZO_PARA_PARAR_ALTERADO = 60 * 1000;

const local = (porta) => `http://127.0.0.1:${porta}`;

export const enderecos = { geral: local(portas.geral), simples: local(portas.simples) };

export const enderecosAlterados = { geral: local(portasAlteradas.geral), simples: local(portasAlteradas.simples) };

function docker(...argumentos) {
  return executar("docker", argumentos, { env: { ...process.env, MSYS_NO_PATHCONV: "1" } });
}

async function responde(url) {
  try {
    return (await fetch(url)).ok;
  } catch {
    return false;
  }
}

async function ambosRespondem(bases) {
  return (
    (await responde(`${bases.geral}${rotasDeSaude.geral}`)) &&
    (await responde(`${bases.simples}${rotasDeSaude.simples}`))
  );
}

async function algumResponde(bases) {
  return (
    (await responde(`${bases.geral}${rotasDeSaude.geral}`)) ||
    (await responde(`${bases.simples}${rotasDeSaude.simples}`))
  );
}

function ativo() {
  return docker("ps", "--filter", `name=^/${conteiner}$`, "--format", "{{.ID}}") !== "";
}

function ultimosLogs() {
  const argumentos = ["logs", "--tail", "40", conteiner];
  const { stdout, stderr } = spawnSync("docker", argumentos, { encoding: "utf8", windowsHide: true });
  return [stdout, stderr].filter(Boolean).join("\n");
}

async function aguardarOraculo() {
  const prazo = Date.now() + PRAZO_PARA_SUBIR;
  while (Date.now() < prazo) {
    if (await ambosRespondem(enderecos)) return;
    if (!ativo()) throw new Error(`o oráculo parou\n${ultimosLogs()}`);
    await pausar(3000);
  }
  throw new Error(`o oráculo não respondeu no prazo\n${ultimosLogs()}`);
}

function iniciarConteiner() {
  const publicar = (porta, interna) => ["-p", `127.0.0.1:${porta}:${interna}`];
  docker(
    ...["run", "-d", "--name", conteiner, "--cpus", processadores],
    ...publicar(portas.geral, 8080),
    ...publicar(portas.simples, 8082),
    ...publicar(portasAlteradas.geral, 8081),
    ...publicar(portasAlteradas.simples, 8083),
    ...["-v", `${pastaFonte}:/fonte:ro`, "-v", `${pastaSaida}:/saida`, "-v", `${imagem}-m2:/root/.m2`],
    imagem,
  );
}

export async function subirOraculo() {
  docker("build", "-q", "-t", imagem, join(raiz, "ferramentas"));
  rmSync(pastaSaida, { recursive: true, force: true });
  mkdirSync(pastaSaida, { recursive: true });
  iniciarConteiner();
  await aguardarOraculo();
}

export async function derrubarAlterado() {
  docker("exec", conteiner, "sh", "-c", encerrarAlterados);
  const prazo = Date.now() + PRAZO_PARA_PARAR_ALTERADO;
  while (await algumResponde(enderecosAlterados)) {
    if (Date.now() > prazo) throw new Error("o oráculo alterado não parou no prazo");
    await pausar(1000);
  }
}

function comandoDoMotor({ porta, memoria, jar }) {
  return [
    "echo $$ > pid;",
    `exec java -Xmx${memoria} -Duser.language=pt -Duser.country=BR -Dspring.profiles.active=offline -jar ${jar}`,
    `--server.port=${porta} --management.server.port=-1`,
    "--logging.level.root=ERROR --logging.level.br.gov.serpro=OFF > log 2>&1",
  ].join(" ");
}

function iniciarAlterado(motor, banco) {
  const pasta = `${PASTA_ALTERADA}/${motor.nome}`;
  docker("exec", conteiner, "mkdir", "-p", `${pasta}/calculadora/db`);
  docker("cp", banco, `${conteiner}:${pasta}/calculadora/db/calculadora-pro.db`);
  docker("exec", "-d", "-w", pasta, conteiner, "sh", "-c", comandoDoMotor(motor));
}

export async function subirAlterado(banco) {
  await derrubarAlterado();
  for (const motor of motoresAlterados) iniciarAlterado(motor, banco);
  const prazo = Date.now() + PRAZO_PARA_SUBIR_ALTERADO;
  while (!(await ambosRespondem(enderecosAlterados))) {
    if (Date.now() > prazo) {
      const logs = docker("exec", conteiner, "sh", "-c", `tail -n 20 ${PASTA_ALTERADA}/*/log`);
      throw new Error(`o oráculo alterado não respondeu no prazo\n${logs}`);
    }
    await pausar(3000);
  }
}

export function derrubarOraculo() {
  docker("rm", "-f", conteiner);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === "derrubar") derrubarOraculo();
  else await subirOraculo();
}
