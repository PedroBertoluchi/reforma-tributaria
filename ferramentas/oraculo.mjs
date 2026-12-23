import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as pausar } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { executar, pastaFonte, pastaSaida, raiz } from './comum.mjs'

const imagem = 'rtc-oraculo'
const contentor = process.env.RTC_CONTENTOR ?? 'rtc-oraculo'
const cpus = process.env.RTC_CPUS ?? '4'
const portas = { geral: process.env.RTC_PORTA_GERAL ?? '18080', simples: process.env.RTC_PORTA_SIMPLES ?? '18082' }
const portasAlteradas = { geral: process.env.RTC_PORTA_ALTERADA ?? '18081', simples: process.env.RTC_PORTA_ALTERADA_SIMPLES ?? '18083' }
const alterados = [
  { nome: 'geral', porta: 8081, memoria: '768m', jar: '/obra/calculadora-rtc-regime-regular/target/api-regime-geral.jar' },
  { nome: 'simples', porta: 8083, memoria: '512m', jar: '/obra/calculadora-rtc-simples-nacional/target/api-simples-nacional.jar' }
]

export const enderecosAlterados = {
  geral: `http://127.0.0.1:${portasAlteradas.geral}`,
  simples: `http://127.0.0.1:${portasAlteradas.simples}`
}

export const enderecos = {
  geral: process.env.RTC_URL_GERAL ?? `http://127.0.0.1:${portas.geral}`,
  simples: process.env.RTC_URL_SIMPLES ?? `http://127.0.0.1:${portas.simples}`
}

function docker(...argumentos) {
  return executar('docker', argumentos, { env: { ...process.env, MSYS_NO_PATHCONV: '1' } })
}

async function responde(url) {
  try {
    return (await fetch(url)).ok
  } catch {
    return false
  }
}

function ativo() {
  return docker('ps', '--filter', `name=^/${contentor}$`, '--format', '{{.ID}}') !== ''
}

function registros() {
  const { stdout, stderr } = spawnSync('docker', ['logs', '--tail', '40', contentor], { encoding: 'utf8', windowsHide: true })
  return [stdout, stderr].filter(Boolean).join('\n')
}

async function respondem(bases) {
  return await responde(`${bases.geral}/api/calculadora/dados-abertos/versao`)
    && await responde(`${bases.simples}/api/versao`)
}

export async function aguardarOraculo(limite = 45 * 60 * 1000) {
  const fim = Date.now() + limite
  while (Date.now() < fim) {
    if (await respondem(enderecos)) return
    if (!ativo()) throw new Error(`o oráculo parou\n${registros()}`)
    await pausar(3000)
  }
  throw new Error(`o oráculo não respondeu no prazo\n${registros()}`)
}

export async function subirOraculo({ testes = true } = {}) {
  docker('build', '-q', '-t', imagem, join(raiz, 'ferramentas'))
  rmSync(pastaSaida, { recursive: true, force: true })
  mkdirSync(pastaSaida, { recursive: true })
  docker('run', '-d', '--name', contentor, '--cpus', cpus,
    '-p', `127.0.0.1:${portas.geral}:8080`, '-p', `127.0.0.1:${portas.simples}:8082`,
    '-p', `127.0.0.1:${portasAlteradas.geral}:8081`, '-p', `127.0.0.1:${portasAlteradas.simples}:8083`,
    '-e', `RTC_TESTES=${testes ? 1 : 0}`,
    '-v', `${pastaFonte}:/fonte:ro`, '-v', `${pastaSaida}:/saida`, '-v', `${imagem}-m2:/root/.m2`, imagem)
  await aguardarOraculo()
}

export async function derrubarAlterado() {
  docker('exec', contentor, 'sh', '-c', 'for f in /alterada/*/pid; do [ -f "$f" ] && kill "$(cat "$f")" && rm "$f"; done; true')
  const fim = Date.now() + 60 * 1000
  while (await responde(`${enderecosAlterados.geral}/api/calculadora/dados-abertos/versao`)
    || await responde(`${enderecosAlterados.simples}/api/versao`)) {
    if (Date.now() > fim) throw new Error('o oráculo alterado não parou no prazo')
    await pausar(1000)
  }
}

export async function subirAlterado(banco, limite = 10 * 60 * 1000) {
  await derrubarAlterado()
  for (const { nome, porta, memoria, jar } of alterados) {
    const pasta = `/alterada/${nome}`
    docker('exec', contentor, 'mkdir', '-p', `${pasta}/calculadora/db`)
    docker('cp', banco, `${contentor}:${pasta}/calculadora/db/calculadora-pro.db`)
    docker('exec', '-d', '-w', pasta, contentor, 'sh', '-c',
      `echo $$ > pid; exec java -Xmx${memoria} -Duser.language=pt -Duser.country=BR -Dspring.profiles.active=offline -jar ${jar} `
      + `--server.port=${porta} --management.server.port=-1 --logging.level.root=ERROR --logging.level.br.gov.serpro=OFF > log 2>&1`)
  }
  const fim = Date.now() + limite
  while (!await respondem(enderecosAlterados)) {
    if (Date.now() > fim) {
      throw new Error(`o oráculo alterado não respondeu no prazo\n${docker('exec', contentor, 'sh', '-c', 'tail -n 20 /alterada/*/log')}`)
    }
    await pausar(3000)
  }
}

export function derrubarOraculo() {
  docker('rm', '-f', contentor)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === 'derrubar') derrubarOraculo()
  else await subirOraculo({ testes: !process.argv.includes('--sem-testes') })
}
