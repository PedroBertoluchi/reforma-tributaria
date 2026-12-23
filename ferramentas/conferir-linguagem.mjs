import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const DATA = '2027-01-15'
const VENDA_COMUM = 'Venda comum, sem redução'
const LEI = {
  '011002': [60, ['109101']],
  200009: [100, ['3004']],
  200010: [100, ['3004']],
  200013: [100, ['96190000']],
  200015: [100, ['8703']],
  200026: [80, ['11002']],
  200027: [70, ['11002']],
  200032: [60, ['3004']],
  200036: [60, ['03']],
  200041: [60, ['122051200']],
  200046: [50, ['101']],
  200047: [40, ['10301']],
  200048: [40, ['10303']],
  200049: [40, ['10402']],
  200050: [40, ['104023']],
  200052: [30, ['113', '11405', '126023']],
  400001: ['isento', ['10401']]
}
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = caminho => JSON.parse(readFileSync(caminho, 'utf8'))
const linguagem = ler(process.argv[2] ?? join(raiz, 'dados/linguagem.json'))
const { tabelas } = ler(join(raiz, 'dados/nucleo.json'))
const linhas = nome => tabelas[nome].linhas.map(l => Object.fromEntries(tabelas[nome].colunas.map((c, i) => [c, l[i]])))
const vigente = l => l.inicio <= DATA && (l.fim === null || DATA <= l.fim)
const vigentes = nome => linhas(nome).filter(vigente)

const classificacoes = vigentes('classificacoes')
const ligacoesTributo = vigentes('tributosSituacoes')
const tributo = c => ligacoesTributo.some(t => t.situacao === c.situacao && t.tributo === 1) ? 'IS' : 'CBS'
const classificacao = (codigo, t) => classificacoes.find(c => c.codigo === codigo && tributo(c) === t)
const tipos = Object.fromEntries(['ncm', 'nbs'].map(tipo => [tipo, {
  codigos: new Set(vigentes(tipo).map(l => l.codigo)),
  ligacoes: vigentes(tipo + 'Aplicavel'),
  excecoes: linhas(tipo === 'ncm' ? 'excecoesNcmAplicavel' : 'excecoesNbsAplicavel'),
  tamanho: tipo === 'ncm' ? 8 : 9
}]))

function aceita(tipo, codigo, c) {
  const { ligacoes, excecoes } = tipos[tipo]
  const daClasse = ligacoes.filter(l => l.classificacao === c.id)
  if (!daClasse.length) return true
  const casam = daClasse.filter(l => codigo.startsWith(l[tipo]))
  const excetuado = casam.some(l => excecoes.some(e => e.vinculo === l.id && vigente(e) && codigo.startsWith(e[tipo])))
  const livre = casam.some(l => {
    const es = excecoes.filter(e => e.vinculo === l.id)
    return !es.length || es.some(e => !vigente(e))
  })
  return casam.length > 0 && (!excetuado || livre)
}

const erros = []
const exigir = (ok, mensagem) => { if (!ok) erros.push(mensagem) }
const texto = v => typeof v === 'string' && v.trim() !== ''

function textos(valor, onde) {
  if (typeof valor === 'string') {
    exigir(!/[\u2012-\u2015\u2212]/.test(valor), `${onde}: travessão`)
    exigir(!/\p{Extended_Pictographic}|\uFE0F/u.test(valor), `${onde}: emoji`)
  } else if (valor && typeof valor === 'object') {
    for (const [chave, v] of Object.entries(valor)) {
      if (chave === 'nome' && typeof v === 'string') exigir([...v].length <= 60, `${onde}.nome: mais de 60 caracteres`)
      textos(v, `${onde}.${chave}`)
    }
  }
}
textos(linguagem, 'linguagem')

function tratamentos(lista, t, rotulo) {
  const vistos = new Set()
  for (const e of linguagem[lista] ?? []) {
    const onde = `${rotulo} ${e.cClassTrib}`
    exigir(!vistos.has(e.cClassTrib), `${onde}: repetido`)
    vistos.add(e.cClassTrib)
    const c = classificacao(e.cClassTrib, t)
    exigir(c, `${onde}: cClassTrib não existe ou não vigora em ${DATA}`)
    exigir(e.nome === null || texto(e.nome), `${onde}: nome inválido`)
    exigir(typeof e.condicional === 'boolean', `${onde}: condicional ausente`)
    if (e.condicional) exigir(texto(e.pergunta), `${onde}: condicional sem pergunta`)
    if (e.base === null) exigir(e.nome === null, `${onde}: nome sem base legal`)
    else exigir(texto(e.base?.artigo) && e.base.link?.startsWith('https://www.planalto.gov.br/'), `${onde}: base sem artigo ou sem link do planalto`)
    for (const prefixo of e.direto ?? []) {
      exigir(e.condicional, `${onde}: direto só vale para condicional`)
      const serve = c && Object.entries(tipos).some(([tipo, d]) =>
        d.ligacoes.some(l => l.classificacao === c.id && prefixo.startsWith(l[tipo])) &&
        [...d.codigos].some(k => k.length === d.tamanho && k.startsWith(prefixo) && aceita(tipo, k, c)))
      exigir(serve, `${onde}: direto ${prefixo} não está ligado na base`)
    }
  }
  return vistos
}
const cbs = tratamentos('tratamentos', 'CBS', 'tratamento')
const seletivo = tratamentos('tratamentosSeletivo', 'IS', 'tratamento seletivo')

for (const codigo of ['000001', '200047']) exigir(cbs.has(codigo), `tratamento ${codigo}: sem entrada`)
for (const [tipo, d] of Object.entries(tipos)) {
  for (const l of d.ligacoes) {
    const c = classificacoes.find(x => x.id === l.classificacao)
    if (!c) continue
    const lista = tributo(c) === 'IS' ? seletivo : cbs
    exigir(lista.has(c.codigo), `cClassTrib ${c.codigo} (${tributo(c)}) ligado a ${tipo} sem entrada`)
    exigir(!classificacao(c.codigo, 'CBS') || cbs.has(c.codigo), `cClassTrib ${c.codigo} ligado a ${tipo} sem entrada em tratamentos`)
  }
}

function item(onde, tipo, codigo, cClassTrib) {
  const d = tipos[tipo]
  exigir(d, `${onde}: tipo inválido`)
  if (!d) return
  const existe = codigo?.length === d.tamanho && d.codigos.has(codigo)
  exigir(existe, `${onde}: código ${codigo} não existe ou não vigora em ${DATA}`)
  if (cClassTrib === undefined) return
  const c = classificacao(cClassTrib, 'CBS')
  exigir(c && cbs.has(cClassTrib), `${onde}: cClassTrib ${cClassTrib} sem tratamento vigente`)
  if (!c || !existe) return
  const restrita = Object.values(tipos).some(x => x.ligacoes.some(l => l.classificacao === c.id))
  const desteTipo = d.ligacoes.some(l => l.classificacao === c.id)
  exigir((!restrita || desteTipo) && aceita(tipo, codigo, c), `${onde}: cClassTrib ${cClassTrib} não vale para o código ${codigo}`)
}

const populares = linguagem.populares ?? []
exigir(populares.length >= 60 && populares.length <= 90, `populares: ${populares.length} nomes, fora de 60 a 90`)
const nomes = new Set()
for (const p of populares) {
  const onde = `popular ${p.nome}`
  exigir(texto(p.nome) && !nomes.has(p.nome?.toLowerCase()), `${onde}: nome vazio ou repetido`)
  nomes.add(p.nome?.toLowerCase())
  exigir(Array.isArray(p.termos) && p.termos.length > 0 && p.termos.every(texto), `${onde}: sem termos`)
  exigir((p.codigo === undefined) !== (p.opcoes === undefined), `${onde}: precisa de codigo ou de opcoes`)
  if (p.opcoes) {
    exigir(p.opcoes.length >= 2 && p.opcoes.length <= 4, `${onde}: opcoes fora de 2 a 4`)
    for (const o of p.opcoes) {
      exigir(texto(o.rotulo), `${onde}: opção sem rótulo`)
      item(onde, p.tipo, o.codigo, o.cClassTrib)
    }
  } else item(onde, p.tipo, p.codigo, p.cClassTrib)
}

const motor = join(raiz, 'pacotes/typescript/dist/index.js')
exigir(existsSync(motor), 'motor: pacote TypeScript não compilado em pacotes/typescript/dist')
const calculadora = existsSync(motor) ? new (await import(pathToFileURL(motor).href)).Calculadora() : null
const situacoes = linhas('situacoesTributarias')

function calcular(tipo, codigo, c) {
  const nova = {
    numero: 1, [tipo]: codigo, cst: situacoes.find(s => s.id === c.situacao).cst, cClassTrib: c.codigo,
    baseCalculo: '1000.00', quantidade: '1', unidade: 'UN',
    aliquotasNominais: { cbs: '10.4', ibsEstadual: '0.05', ibsMunicipal: '0.05' }
  }
  const rodar = () => calculadora.executar('regime-geral', JSON.stringify({
    id: 'conferencia', versao: '1.0.0', dhFatoGerador: `${DATA}T10:00:00-03:00`, municipio: 4314902, uf: 'RS', itens: [nova]
  }))
  let r = rodar()
  if (r.status !== 200 && /Seletivo/.test(r.corpo.detail)) {
    nova.impostoSeletivo = { cst: '000', cClassTrib: '000001', baseCalculo: '1000.00', quantidade: '1', unidade: 'UN' }
    nova.aliquotasNominais.impostoSeletivo = { adValorem: '10' }
    delete nova.baseCalculo
    r = rodar()
  }
  return r
}

for (const p of populares) {
  const onde = `popular ${p.nome}`
  exigir(p.cClassTrib === undefined, `${onde}: tratamento fora de opcoes seria aplicado sozinho`)
  if (!p.opcoes?.some(o => o.cClassTrib !== undefined)) continue
  const ultima = p.opcoes.at(-1)
  exigir(ultima.rotulo === VENDA_COMUM && ultima.cClassTrib === '000001', `${onde}: a última opção precisa ser "${VENDA_COMUM}"`)
  for (const o of p.opcoes) {
    if (o.cClassTrib === undefined) continue
    const c = classificacao(o.cClassTrib, 'CBS')
    if (!c || !tipos[p.tipo]?.codigos.has(o.codigo)) continue
    let reducao = null
    if (o.cClassTrib !== '000001') {
      const lei = LEI[o.cClassTrib]
      exigir(lei, `${onde}: cClassTrib ${o.cClassTrib} sem redução da lei conferida`)
      if (!lei) continue
      exigir(lei[1].some(prefixo => o.codigo.startsWith(prefixo)), `${onde}: a lei não dá o cClassTrib ${o.cClassTrib} ao código ${o.codigo}`)
      const e = linguagem.tratamentos.find(t => t.cClassTrib === o.cClassTrib)
      exigir(e?.condicional === true && !e.direto, `${onde}: cClassTrib ${o.cClassTrib} seria aplicado sozinho`)
      reducao = lei[0]
    }
    if (!calculadora) continue
    const r = calcular(p.tipo, o.codigo, c)
    exigir(r.status === 200, `${onde}: motor recusou ${o.cClassTrib} no código ${o.codigo}: ${r.corpo?.detail}`)
    if (r.status !== 200) continue
    const g = r.corpo.objetos[0].tribCalc.IBSCBS.gIBSCBS
    if (reducao === 'isento') {
      exigir(!g, `${onde}: ${o.cClassTrib} deveria sair sem CBS e IBS`)
      continue
    }
    for (const grupo of ['gCBS', 'gIBSUF', 'gIBSMun']) {
      const obtida = g?.[grupo]?.gRed ? Number(g[grupo].gRed.pRedAliq) : null
      exigir(g && obtida === reducao, `${onde}: ${o.cClassTrib} com redução ${obtida} em ${grupo}, a lei diz ${reducao}`)
    }
  }
}

const exemplos = linguagem.exemplos ?? []
exigir(exemplos.length === 3, `exemplos: ${exemplos.length} em vez de 3`)
for (const e of exemplos) {
  item(`exemplo ${e.nome}`, e.tipo, e.codigo, e.cClassTrib)
  exigir(e.cClassTrib !== undefined && /^\d+\.\d{2}$/.test(e.valor), `exemplo ${e.nome}: sem cClassTrib ou valor`)
  if (e.impostoSeletivo) exigir(classificacao(e.impostoSeletivo.cClassTrib, 'IS'), `exemplo ${e.nome}: cClassTrib do Imposto Seletivo não vigora`)
}

if (erros.length) {
  console.error([...new Set(erros)].join('\n'))
  console.error(`${new Set(erros).size} erro(s)`)
  process.exit(1)
}
console.log(`linguagem.json: ${cbs.size} tratamentos, ${seletivo.size} do Imposto Seletivo, ${populares.length} populares, ${exemplos.length} exemplos conferidos em ${DATA}`)
