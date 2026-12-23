import { spawnSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { comparar, gravar, raiz } from './comum.mjs'
import { normalizar } from './gerar-vetores.mjs'

const nomes = { typescript: 'TypeScript', rust: 'Rust', dotnet: '.NET' }
const leitura = /^(JSON parse error|Cannot |Unexpected |Required request body|Numeric value|Number value|Invalid numeric|Illegal |Unrecognized |Duplicate |Campo '|Document nesting|Aninhamento|Número fora|Corpo da requisição|Trailing token|No content)/
const ponteiroNulo = /^Cannot (invoke|read field) /

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    motores: { type: 'string', default: 'typescript,rust,dotnet' },
    alvo: { type: 'string' },
    gravar: { type: 'boolean' },
    'sem-compilar': { type: 'boolean' }
  }
})

if (!positionals[0]) throw new Error('uso: node ferramentas/conferir-grande.mjs <pasta dos casos> [--motores typescript,rust,dotnet] [--alvo pasta] [--gravar] [--sem-compilar]')

const pasta = resolve(positionals[0])
const alvo = resolve(values.alvo ?? join(pasta, '..', 'alvo'))
const motores = values.motores.split(',')

function canonico(texto) {
  return JSON.stringify(JSON.parse(texto, (_, valor, contexto) => {
    if (typeof valor !== 'number') return valor
    const [, sinal, inteiro, fracao = '', expoente = '0'] = contexto.source.match(/^(-?)(\d+)(?:\.(\d+))?(?:[eE]([+-]?\d+))?$/)
    const digitos = (inteiro + fracao).replace(/^0+/, '')
    const curto = digitos.replace(/0+$/, '')
    return curto ? `numero ${sinal}${curto}e${Number(expoente) - fracao.length + digitos.length - curto.length}` : 'numero 0'
  }))
}

function ler(texto) {
  try {
    return JSON.parse(texto)
  } catch {
    return undefined
  }
}

function comparavel(texto) {
  const corpo = ler(texto)
  if (corpo === undefined) return `cru ${texto}`
  if (corpo?.title !== 'Campos inválidos.') return canonico(texto)
  return JSON.stringify({ ...corpo, detail: corpo.detail.replace(/\] $/, '').split(/\] (?=\[)/).sort(comparar) })
}

function soTexto(status, oficial, nosso) {
  const a = ler(oficial)
  const b = ler(nosso)
  if (!a?.detail || !b) return false
  const deLeitura = status === 400 && leitura.test(a.detail) && b.detail
  const deNulo = status === 500 && ponteiroNulo.test(a.detail) && !b.detail
  if (!deLeitura && !deNulo) return false
  const semDetalhe = ({ detail, ...resto }) => JSON.stringify(resto)
  return semDetalhe(a) === semDetalhe(b)
}

function julgar(caso, r) {
  const corpo = r.corpo ? normalizar(caso.rota, r.corpo) : 'null'
  const forma = comparavel(corpo)
  const bate = x => r.status === x.status && comparavel(x.saida) === forma
  if (bate(caso)) return 'igual'
  if (caso.alternativas?.some(bate)) return 'outro'
  return r.status === caso.status && soTexto(r.status, caso.saida, corpo) ? 'texto' : 'diverge'
}

function rodar(comando, argumentos, opcoes = {}) {
  const r = spawnSync(comando, argumentos, { maxBuffer: 1 << 30, windowsHide: true, ...opcoes })
  if (r.error) throw r.error
  if (r.status !== 0) throw new Error(`${comando} ${argumentos.join(' ')} falhou (${r.status})\n${String(r.stderr ?? '').slice(-3000)}\n${String(r.stdout ?? '').slice(-3000)}`)
  return String(r.stdout ?? '')
}

function porLinha(comando, argumentos, casos) {
  const entrada = casos.map(c => JSON.stringify({ rota: c.rota, entrada: c.entrada })).join('\n') + '\n'
  const linhas = rodar(comando, argumentos, { input: entrada }).split('\n').filter(Boolean)
  if (linhas.length !== casos.length) throw new Error(`${comando}: ${linhas.length} respostas para ${casos.length} casos`)
  return linhas.map(l => JSON.parse(l))
}

const preparos = {
  async typescript() {
    const { Calculadora } = await import(pathToFileURL(join(raiz, 'pacotes/typescript/dist/simples/index.js')).href)
    const calculadora = new Calculadora()
    return casos => casos.map(c => {
      try {
        const r = calculadora.executar(c.rota, c.entrada)
        return { status: r.status, corpo: JSON.stringify(r.corpo) ?? '' }
      } catch (erro) {
        return { status: 0, corpo: String(erro) }
      }
    })
  },
  async rust() {
    const destino = join(alvo, 'rust')
    if (!values['sem-compilar']) {
      rodar('cargo', ['build', '--quiet', '--release', '--example', 'conferir'], { cwd: join(raiz, 'pacotes/rust'), env: { ...process.env, CARGO_TARGET_DIR: destino } })
    }
    const binario = join(destino, 'release', 'examples', process.platform === 'win32' ? 'conferir.exe' : 'conferir')
    return casos => porLinha(binario, [], casos)
  },
  async dotnet() {
    const destino = join(alvo, 'dotnet')
    if (!values['sem-compilar']) {
      rodar('dotnet', ['build', join(raiz, 'pacotes/dotnet/ferramentas/Conferir/Conferir.csproj'), '-c', 'Release', '--artifacts-path', destino, '--disable-build-servers', '--nologo', '-v', 'quiet'])
    }
    const biblioteca = join(destino, 'bin', 'Conferir', 'release', 'Conferir.dll')
    if (!existsSync(biblioteca)) throw new Error(`sem ${biblioteca}`)
    return casos => porLinha('dotnet', [biblioteca], casos)
  }
}

function casosNoRepositorio() {
  const vetores = join(raiz, 'vetores')
  return readdirSync(vetores, { recursive: true }).filter(f => f.endsWith('.json') && !f.endsWith('linhas.json'))
    .reduce((total, f) => total + JSON.parse(readFileSync(join(vetores, f), 'utf8')).length, 0)
}

const rodadas = {}
for (const motor of motores) rodadas[motor] = await preparos[motor]()

const familias = readdirSync(pasta).filter(f => f.endsWith('.jsonl')).sort(comparar)
const divergencias = []
const tabela = []
const total = { casos: 0, iguais: 0, texto: 0, outro: 0, entreSi: 0 }
for (const motor of motores) total[motor] = { igual: 0, outro: 0, texto: 0, diverge: 0 }

for (const arquivo of familias) {
  const casos = readFileSync(join(pasta, arquivo), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l))
  const respostas = Object.fromEntries(motores.map(m => [m, rodadas[m](casos)]))
  const linha = { familia: arquivo.replace(/\.jsonl$/, ''), casos: casos.length, iguais: 0, texto: 0, outro: 0, entreSi: 0 }
  for (const motor of motores) linha[motor] = { igual: 0, outro: 0, texto: 0, diverge: 0 }
  casos.forEach((caso, i) => {
    const juizos = motores.map(motor => {
      const r = respostas[motor][i]
      const juizo = julgar(caso, r)
      linha[motor][juizo]++
      total[motor][juizo]++
      if (juizo === 'texto' || juizo === 'diverge') divergencias.push({ juizo, motor, familia: linha.familia, nome: caso.nome, rota: caso.rota, entrada: caso.entrada, statusOficial: caso.status, status: r.status, oficial: caso.saida, nosso: r.corpo })
      return juizo
    })
    if (juizos.every(j => j === 'igual' || j === 'outro')) linha.iguais++
    else if (juizos.every(j => j !== 'diverge')) linha.texto++
    if (juizos.every(j => j === 'igual' || j === 'outro') && juizos.includes('outro')) linha.outro++
    const formas = motores.map(m => {
      const r = respostas[m][i]
      const corpo = r.corpo ? normalizar(caso.rota, r.corpo) : 'null'
      return `${r.status} ${juizos.includes('texto') && soTexto(r.status, caso.saida, corpo) ? 'leitura' : comparavel(corpo)}`
    })
    if (new Set(formas).size === 1) linha.entreSi++
  })
  for (const chave of ['casos', 'iguais', 'texto', 'outro', 'entreSi']) total[chave] += linha[chave]
  tabela.push(linha)
}

const mostrar = linha => [linha.familia ?? 'TOTAL', `casos ${linha.casos}`,
  ...motores.map(m => `${nomes[m]} ${linha[m].igual + linha[m].outro} iguais, ${linha[m].texto} só texto, ${linha[m].diverge} divergentes`),
  `iguais em todos ${linha.iguais}`, `destes, erro de outro item ${linha.outro}`, `só texto ${linha.texto}`, `iguais entre si ${linha.entreSi}`].join(' | ')

for (const linha of tabela) console.log(mostrar(linha))
console.log(mostrar(total))
console.log(`casos no repositório: ${casosNoRepositorio()}`)

writeFileSync(join(pasta, '..', 'divergencias.jsonl'), divergencias.map(d => JSON.stringify(d)).join('\n') + '\n')

if (values.gravar) {
  if (motores.length !== Object.keys(nomes).length) throw new Error('--gravar exige os três motores')
  const versao = JSON.parse(readFileSync(join(raiz, 'dados/versao.json'), 'utf8'))
  gravar(join(raiz, 'site/dados/conformidade.json'), JSON.stringify({
    casosNoRepositorio: casosNoRepositorio(),
    casosDaConferenciaGrande: total.casos,
    iguais: total.iguais,
    diferencasSoDeTexto: total.texto,
    data: new Date().toLocaleDateString('sv-SE'),
    motor: versao.motor,
    base: versao.base
  }, null, 2) + '\n')
}

process.exitCode = total.iguais + total.texto === total.casos ? 0 : 1
