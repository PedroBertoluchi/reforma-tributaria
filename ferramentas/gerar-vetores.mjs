import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { Agent, request } from 'node:http'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { comparar, gravar, gravarJson, pastaFonte, pastaSaida, raiz, repositorios, trabalho } from './comum.mjs'
import { carregar, serializar } from './casos/apoio.mjs'
import { casosAlterados, linhasAlteradas, primeiroId } from './casos/base-alterada.mjs'
import { contexto } from './casos/base.mjs'
import { casosExtras, casosGerais } from './casos/geral.mjs'
import { casosBase, casosObservabilidade, casosPedagio, casosSimples } from './casos/outros.mjs'
import { extrair, gravarVersao, nucleo } from './exportar-dados.mjs'
import { derrubarAlterado, enderecos, enderecosAlterados, subirAlterado } from './oraculo.mjs'

const pastas = ['regime-geral', 'observabilidade', 'pedagio', 'base-calculo', 'simples-nacional']
const agente = new Agent({ keepAlive: true, maxSockets: 8 })
const amostraDoLote = 100

function minificar(texto) {
  return texto.replace(/("(?:\\.|[^"\\])*")|\s+/g, (_, cadeia) => cadeia ?? '')
}

function ordenarErros(corpo) {
  const marca = /"(?:errors|erros)":\[\{/g
  let saida = ''
  let copiado = 0
  for (let m = marca.exec(corpo); m; m = marca.exec(corpo)) {
    const inicio = m.index + m[0].length - 2
    const partes = /"(?:\\.|[^"\\])*"|[[\]]/g
    partes.lastIndex = inicio
    let nivel = 0
    let fim = inicio
    for (let p = partes.exec(corpo); p; p = partes.exec(corpo)) {
      if (p[0] === '[') nivel++
      else if (p[0] === ']' && --nivel === 0) {
        fim = p.index + 1
        break
      }
    }
    const lista = JSON.parse(corpo.slice(inicio, fim))
    const chave = e => `${e.pointer ?? ''}|${e.code ?? e.codigo ?? ''}|${e.detail ?? e.mensagem ?? ''}`
    if (!lista.every(e => e.code?.startsWith('VAL-'))) continue
    lista.sort((a, b) => comparar(chave(a), chave(b)))
    saida += corpo.slice(copiado, inicio) + JSON.stringify(lista)
    copiado = fim
  }
  return saida + corpo.slice(copiado)
}

export function normalizar(caminho, corpo) {
  let saida = corpo.replace(/,"timestamp":"[^"]*"/g, '').replace(/"timestamp":"[^"]*",/g, '')
  saida = saida.replace(/(Um ou mais campos são inválidos - )((?:\[(?:\\.|\[\d*\]|[^\[\]"\\])*\] )+)/g,
    (_, inicio, lista) => inicio + lista.match(/\[(?:\\.|\[\d*\]|[^\[\]"\\])*\] /g).sort(comparar).join(''))
  if (caminho.endsWith('/base-calculo-unificada')) {
    saida = saida.replace(/"avisos":\[((?:"(?:\\.|[^"\\])*",?)+)\]/, (_, lista) =>
      `"avisos":[${lista.match(/"(?:\\.|[^"\\])*"/g).sort(comparar).join(',')}]`)
  }
  return ordenarErros(saida)
}

function enviar(caminho, corpo, bases) {
  const base = caminho.includes('simples-nacional') ? bases.simples : bases.geral
  const { hostname, port } = new URL(base)
  return new Promise((aceitar, recusar) => {
    const pedido = request({
      hostname, port, path: caminho, method: 'POST', agent: agente, timeout: 60000,
      headers: { host: 'localhost', 'content-type': 'application/json', 'accept-language': 'pt-BR', 'content-length': Buffer.byteLength(corpo) }
    }, resposta => {
      const pedacos = []
      resposta.on('data', p => pedacos.push(p))
      resposta.on('end', () => {
        const texto = Buffer.concat(pedacos).toString('utf8')
        aceitar({ status: resposta.statusCode, saida: texto ? normalizar(caminho, texto) : 'null' })
      })
    })
    pedido.on('timeout', () => pedido.destroy(new Error(`tempo esgotado em ${caminho}`)))
    pedido.on('error', recusar)
    pedido.end(corpo)
  })
}

async function resolverCaso(caso, bases = enderecos) {
  let primeiro
  for (const entrada of caso.entradas) {
    const texto = typeof entrada === 'string' ? entrada : serializar(entrada)
    const resposta = await enviar(caso.caminho, texto, bases)
    primeiro ??= { ...caso, entrada: texto, ...resposta }
    if (resposta.status === 200) return { ...caso, entrada: texto, ...resposta }
  }
  return primeiro
}

async function emParalelo(itens, limite, fazer) {
  const saida = new Array(itens.length)
  let proximo = 0
  await Promise.all(Array.from({ length: limite }, async () => {
    while (proximo < itens.length) {
      const i = proximo++
      saida[i] = await fazer(itens[i])
    }
  }))
  return saida
}

function ehJson(texto) {
  try {
    JSON.parse(texto)
    return true
  } catch {
    return false
  }
}

function destinoDe(caminho) {
  if (caminho === '/api/calculadora/regime-geral') return 'regime-geral'
  if (caminho === '/api/calculadora/observabilidade/regime-geral') return 'observabilidade'
  if (caminho === '/api/calculadora/pedagio') return 'pedagio'
  if (caminho.startsWith('/api/calculadora/base-calculo/')) return 'base-calculo'
  if (caminho.startsWith('/api/calculadora/observabilidade/simples-nacional')) return 'simples-nacional'
  return null
}

function capturados() {
  if (!existsSync(pastaSaida)) return []
  return readdirSync(pastaSaida).filter(f => f.startsWith('captura-')).sort(comparar).flatMap(f =>
    readFileSync(join(pastaSaida, f), 'utf8').split('\n').filter(Boolean).map(linha => {
      const [caminho, corpo = ''] = linha.split(' ')
      return { caminho: `/api${caminho.replace(/^\/api(?=\/)/, '')}`, texto: Buffer.from(corpo, 'base64').toString('utf8') }
    }))
}

function arquivosDeTeste() {
  return repositorios.flatMap(r => {
    const pasta = join(pastaFonte, r.nome, 'src/test/resources')
    if (!existsSync(pasta)) return []
    return readdirSync(pasta, { recursive: true }).filter(f => f.endsWith('.json')).map(f => join(pasta, f)).sort(comparar)
  }).flatMap(arquivo => {
    const texto = readFileSync(arquivo, 'utf8').replace(/^﻿/, '')
    if (!ehJson(texto)) return []
    const j = JSON.parse(texto)
    const caminho = j.trechos ? '/api/calculadora/pedagio'
      : j.situacao !== undefined && j.anoFatoGerador ? '/api/calculadora/base-calculo/base-calculo-unificada-nfse'
        : j.natureza !== undefined && j.anoFatoGerador ? '/api/calculadora/base-calculo/base-calculo-unificada'
          : j.itens && j.municipio !== undefined && !j.objetos ? '/api/calculadora/regime-geral' : null
    return caminho ? [{ caminho, texto }] : []
  })
}

export function oficiais(completos) {
  const uuid = /"[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"/gi
  const vistos = new Map()
  for (const { caminho, texto } of [...capturados(), ...arquivosDeTeste()]) {
    const pasta = destinoDe(caminho)
    if (!pasta || !ehJson(texto)) continue
    const entrada = minificar(texto).replace(uuid, '"00000000-0000-4000-8000-000000000000"')
    const semId = `${caminho} ${entrada.replace(/"id":"(?:\\.|[^"\\])*",?/, '')}`
    const atual = vistos.get(semId)
    if (!atual || comparar(entrada, atual.entrada) < 0) vistos.set(semId, { pasta, caminho, entrada })
  }
  const todos = [...vistos.values()].sort((a, b) => comparar(a.caminho, b.caminho) || comparar(a.entrada, b.entrada))
  const doLote = c => /"id":"lote-\d+"/.test(c.entrada)
  const lote = todos.filter(doLote)
  const passo = Math.max(1, Math.floor(lote.length / amostraDoLote))
  const escolhidos = completos ? lote : lote.filter((_, i) => i % passo === 0).slice(0, amostraDoLote)
  const casos = todos.filter(c => !doLote(c)).concat(escolhidos)
    .map((c, i) => ({ pasta: c.pasta, nome: `${doLote(c) ? 'lote' : 'oficial'} ${i}`, caminho: c.caminho, entradas: [c.entrada] }))
  return { casos, lote: lote.length, loteIncluido: escolhidos.length }
}

function linhaDe(c) {
  const caminho = c.pasta === 'regime-geral' ? '' : `,"caminho":${JSON.stringify(c.caminho)}`
  const entrada = ehJson(c.entrada) ? c.entrada : JSON.stringify(c.entrada)
  const saida = ehJson(c.saida) ? c.saida : JSON.stringify(c.saida)
  return `{"nome":${JSON.stringify(c.nome)}${caminho},"entrada":${entrada},"status":${c.status},"saida":${saida}}`
}

function resumir(resultados, dados, motivos) {
  const tipos = {}
  const com200 = new Set()
  for (const c of resultados) {
    const x = tipos[`${c.pasta}/${c.arquivo}`] ??= { casos: 0, ok: 0, erro: 0 }
    x.casos++
    c.status === 200 ? x.ok++ : x.erro++
    if (c.status !== 200 || !c.pasta.match(/^(regime-geral|observabilidade)$/)) continue
    const saida = JSON.parse(c.saida)
    for (const objeto of saida.objetos ?? []) {
      const tributos = objeto.tribCalc
      if (!tributos) continue
      com200.add(tributos.IBSCBS?.cClassTrib)
      com200.add(tributos.IS?.cClassTribIS)
      com200.add(tributos.IBSCBS?.gIBSCBS?.gTribRegular?.cClassTribReg)
    }
  }
  const vigentes = [...new Set(dados.t.classificacoes.filter(x => (!x.fim || x.fim >= '2026-01-01') && x.inicio <= '2033-12-31').map(x => x.codigo))].sort()
  return {
    total: resultados.length,
    ok: resultados.filter(c => c.status === 200).length,
    erro: resultados.filter(c => c.status !== 200).length,
    porStatus: resultados.reduce((s, c) => (s[c.status] = (s[c.status] ?? 0) + 1, s), {}),
    tipos,
    classificacoesVigentes: vigentes.length,
    semSucesso: vigentes.filter(k => !com200.has(k)).map(k => ({ cClassTrib: k, motivo: motivos.get(k) ?? 'sem caso' }))
  }
}

function alterarBanco(caminho, linhas) {
  const banco = new DatabaseSync(caminho)
  const tabelas = {}
  for (const [chave, novas] of Object.entries(linhas)) {
    const [origem, { colunas }] = nucleo[chave]
    const colunaDe = campo => colunas[campo]?.split(':')[1] ?? campo
    for (const nova of novas) {
      const campos = Object.keys(nova)
      banco.prepare(`INSERT INTO ${origem} (${campos.map(colunaDe).join(', ')}) VALUES (${campos.map(() => '?').join(', ')})`)
        .run(...campos.map(c => nova[c]))
    }
    tabelas[chave] = extrair(banco, `(SELECT * FROM ${origem} WHERE ${colunaDe('id')} >= ${primeiroId})`, colunas)
  }
  banco.close()
  return tabelas
}

export async function gerarBaseAlterada(contextoDosCasos, saida = join(raiz, 'vetores')) {
  const banco = join(trabalho, 'alterada', 'calculadora-pro.db')
  mkdirSync(join(trabalho, 'alterada'), { recursive: true })
  copyFileSync(join(pastaSaida, 'calculadora-pro.db'), banco)
  const linhas = alterarBanco(banco, linhasAlteradas(contextoDosCasos))
  await subirAlterado(banco)
  let resultados
  try {
    resultados = await emParalelo(casosAlterados(), 6, caso => resolverCaso({ ...caso, caminho: caso.rota }, enderecosAlterados))
  } finally {
    await derrubarAlterado()
  }
  gravarJson(join(saida, 'base-alterada', 'linhas.json'), linhas)
  gravar(join(saida, 'base-alterada', 'casos.json'), `[\n${resultados.map(r =>
    `{"nome":${JSON.stringify(r.nome)},"rota":${JSON.stringify(r.rota)},"entrada":${r.entrada},"status":${r.status},"saida":${r.saida}}`).join(',\n')}\n]\n`)
  return {
    casos: resultados.length,
    porStatus: resultados.reduce((s, c) => (s[c.status] = (s[c.status] ?? 0) + 1, s), {}),
    linhas: Object.fromEntries(Object.entries(linhas).map(([chave, t]) => [chave, t.linhas.length]))
  }
}

export async function gerarVetores({ saida = join(raiz, 'vetores'), semente = 20261222, extras = 0, completos = false } = {}) {
  const dados = carregar()
  const c = contexto(dados, semente)
  const doOraculo = oficiais(completos)
  const grupos = {
    'regime-geral': casosGerais(c),
    observabilidade: { gerados: casosObservabilidade(c) },
    pedagio: { gerados: casosPedagio(c) },
    'base-calculo': { gerados: casosBase(c) },
    'simples-nacional': { gerados: casosSimples(c, dados) }
  }
  if (extras) grupos['regime-geral'].sorteados = casosExtras(c, extras)
  const planejados = []
  for (const pasta of pastas) {
    for (const caso of doOraculo.casos.filter(x => x.pasta === pasta)) planejados.push({ ...caso, arquivo: 'oficiais' })
    for (const [arquivo, lista] of Object.entries(grupos[pasta])) {
      for (const caso of lista) planejados.push({ ...caso, arquivo })
    }
  }
  const resultados = await emParalelo(planejados, 6, caso => resolverCaso(caso))

  const motivos = new Map()
  for (const r of resultados) {
    const k = r.arquivo === 'cclasstrib' && r.nome.match(/(\d{6})/)?.[1]
    if (!k || r.status === 200) continue
    const corpo = JSON.parse(r.saida)
    if (!motivos.has(k)) motivos.set(k, `${r.status} ${corpo.detail ?? corpo.title ?? ''}`)
  }

  const arquivos = new Map()
  for (const r of resultados) {
    const nome = join(r.pasta, `${r.arquivo}.json`)
    if (!arquivos.has(nome)) arquivos.set(nome, [])
    arquivos.get(nome).push(linhaDe(r))
  }
  for (const pasta of pastas) {
    const destino = join(saida, pasta)
    if (!existsSync(destino)) continue
    for (const f of readdirSync(destino).filter(f => f.endsWith('.json'))) rmSync(join(destino, f))
  }
  let bytes = 0
  for (const [nome, linhas] of arquivos) {
    gravar(join(saida, nome), `[\n${linhas.join(',\n')}\n]\n`)
    bytes += statSync(join(saida, nome)).size
  }
  const baseAlterada = await gerarBaseAlterada(c, saida)
  const resumo = { ...resumir(resultados, dados, motivos), arquivos: arquivos.size, bytes, lote: doOraculo.lote, loteIncluido: doOraculo.loteIncluido, baseAlterada }
  gravar(join(trabalho, 'resumo-vetores.json'), JSON.stringify(resumo, null, 2) + '\n')
  if (resolve(saida) === resolve(raiz, 'vetores')) gravarVersao()
  agente.destroy()
  return resumo
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string' },
      semente: { type: 'string' },
      extras: { type: 'string' },
      completos: { type: 'boolean' }
    }
  })
  console.log(JSON.stringify(await gerarVetores({
    saida: values.saida && resolve(values.saida),
    semente: values.semente ? Number(values.semente) : undefined,
    extras: values.extras ? Number(values.extras) : undefined,
    completos: values.completos
  }), null, 2))
}
