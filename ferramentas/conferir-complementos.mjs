import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const SEM_FIM = '9999-12-31'
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..')
const ler = caminho => JSON.parse(readFileSync(caminho, 'utf8'))
const complementos = ler(process.argv[2] ?? join(raiz, 'dados/complementos.json'))
const { tabelas } = ler(process.argv[3] ?? join(raiz, 'dados/nucleo.json'))
const catalogo = ler(join(raiz, 'dados/catalogo.json'))
const DATA = complementos.cobranca?.inicio ?? ''

const registros = ({ colunas, linhas }) => linhas.map(l => Object.fromEntries(colunas.map((c, i) => [c, l[i]])))
const base = nome => registros(tabelas[nome])
const codigos = (nome, tamanho) => registros(catalogo[nome]).filter(l => l.codigo.length === tamanho && l.inicio <= DATA).map(l => l.codigo)
const tipos = { ncm: codigos('ncm', 8), nbs: codigos('nbs', 9) }
const unidades = new Set(base('unidadesMedida').map(u => u.sigla))
const sobrepoe = (a, b) => a.inicio <= (b.fim ?? SEM_FIM) && b.inicio <= (a.fim ?? SEM_FIM)

const erros = []
const avisos = []
const exigir = (ok, mensagem) => { if (!ok) erros.push(mensagem) }
const texto = v => typeof v === 'string' && v.trim() !== ''
const dia = v => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const decimal = v => typeof v === 'string' && /^\d+(\.\d+)?$/.test(v)
const percentual = (v, onde) => exigir(decimal(v) && Number(v) <= 100, `${onde}: percentual fora de 0 a 100 ou mal escrito: ${v}`)

function fonte(f, onde) {
  exigir(texto(f?.titulo) && dia(f?.data) && /^https:\/\//.test(f?.url ?? ''), `${onde}: falta fonte com título, data e url`)
}

function vigencia(c, onde) {
  exigir(dia(c.inicio) && (c.fim === null || (dia(c.fim) && c.inicio <= c.fim)), `${onde}: vigência inválida`)
}

function taxaEspecifica(c, onde) {
  if (c.adRem === null) return
  exigir(decimal(c.adRem), `${onde}: adRem mal escrito`)
  exigir(unidades.has(c.unidade), `${onde}: unidade fora da base oficial`)
}

const cobranca = complementos.cobranca ?? {}
exigir(dia(cobranca.inicio), 'cobranca: falta a data de início')
exigir(['provisoria', 'confirmada'].includes(cobranca.situacao), 'cobranca: situação desconhecida')
exigir(texto(cobranca.texto) && texto(cobranca.antes), 'cobranca: falta texto')
fonte(cobranca.fonte, 'cobranca')

function adiado(c, onde) {
  if (!c.inicio?.startsWith('2027')) return
  exigir(dia(c.inicioNaLei), `${onde}: falta a data original em inicioNaLei`)
  const esperado = c.inicioNaLei > cobranca.inicio ? c.inicioNaLei : cobranca.inicio
  exigir(c.inicio === esperado, `${onde}: início ${c.inicio} diferente de ${esperado}, o maior entre inicioNaLei e o início da cobrança`)
}

function comparar(tributo, nosso, oficial, campo, nossoValor, valorOficial) {
  const inicio = nosso.inicio > oficial.inicio ? nosso.inicio : oficial.inicio
  const fim = (nosso.fim ?? SEM_FIM) < (oficial.fim ?? SEM_FIM) ? nosso.fim : oficial.fim
  const periodo = `de ${inicio} ${fim && fim !== SEM_FIM ? `a ${fim}` : 'em diante'}`
  if (nossoValor !== null && Number(nossoValor) === Number(valorOficial)) {
    avisos.push(`${tributo} ${periodo}: a base oficial já traz ${campo} ${valorOficial}, igual ao complemento, que pode sair`)
  } else {
    erros.push(`${tributo} ${periodo}: ${campo} oficial ${valorOficial}, nosso ${nossoValor ?? 'sem valor'}; alguém precisa decidir qual vale antes de entregar`)
  }
}

const tributos = Object.fromEntries(base('tributos').map(t => [t.sigla, t.id]))
const referencias = base('aliquotasReferencia')
for (const a of complementos.aliquotas ?? []) {
  const onde = `aliquota ${a.tributo} ${a.inicio}`
  exigir(tributos[a.tributo] !== undefined, `${onde}: tributo desconhecido`)
  percentual(a.valor, onde)
  vigencia(a, onde)
  adiado(a, onde)
  fonte(a.fonte, onde)
  for (const r of referencias) {
    if (r.tributo === tributos[a.tributo] && r.valor !== null && sobrepoe(a, r)) comparar(a.tributo, a, r, 'valor', a.valor, r.valor)
  }
}

const oficiais = [
  ['aliquotasAdValoremProduto', 'aliquotasAdValorem', 'ncm', 'adValorem'],
  ['aliquotasAdRemProduto', 'aliquotasAdRem', 'ncm', 'adRem'],
  ['aliquotasAdValoremServico', 'aliquotasAdValorem', 'nbs', 'adValorem']
].map(([ligacao, valores, tipo, campo]) => {
  const porId = new Map(base(valores).map(v => [v.id, v]))
  return { tipo, campo, linhas: base(ligacao).map(l => ({ ...l, taxa: porId.get(l.aliquota) })).filter(l => l.taxa?.tributo === tributos.IS && l.taxa.valor !== null) }
})
const porClassificacao = [['aliquotasAdValorem', 'adValorem'], ['aliquotasAdRem', 'adRem']]
  .flatMap(([nome, campo]) => base(nome).filter(v => v.tributo === tributos.IS && v.valor !== null && v.classificacao != null).map(v => ({ ...v, campo })))

const seletivo = complementos.seletivo ?? []
exigir(seletivo.length > 0, 'seletivo: lista vazia')
const cobertura = new Map()
for (const s of seletivo) {
  const tipo = s.ncm === undefined ? 'nbs' : 'ncm'
  const prefixo = s[tipo]
  const onde = `seletivo ${tipo} ${prefixo}`
  const forma = tipo === 'ncm' ? /^\d{2,8}$/ : /^\d{9}$/
  exigir(typeof prefixo === 'string' && forma.test(prefixo), `${onde}: código mal escrito`)
  const existentes = tipos[tipo].filter(c => c.startsWith(prefixo))
  exigir(existentes.length > 0, `${onde}: código não existe no catálogo em ${DATA}`)
  for (const e of s.excecoes) exigir(e.startsWith(prefixo) && existentes.some(c => c.startsWith(e)), `${onde}: exceção ${e} não existe dentro do prefixo`)
  const cobertos = existentes.filter(c => !s.excecoes.some(e => c.startsWith(e)))
  exigir(cobertos.length > 0, `${onde}: exceções não deixam nenhum código`)
  vigencia(s, onde)
  adiado(s, onde)
  fonte(s.fonte, onde)
  exigir(texto(s.fonte?.trecho), `${onde}: fonte sem trecho`)
  exigir(texto(s.descricao), `${onde}: falta descrição`)
  exigir(s.condicional === texto(s.condicao), `${onde}: condicional e condicao não combinam`)
  for (const c of [s, ...(s.variantes ?? [])]) {
    percentual(c.adValorem, onde)
    taxaEspecifica(c, onde)
  }
  for (const c of cobertos) {
    const outro = (cobertura.get(c) ?? []).find(o => sobrepoe(o, s))
    exigir(!outro, `${onde}: ${c} também está em ${outro?.ncm ?? outro?.nbs}`)
    cobertura.set(c, [...(cobertura.get(c) ?? []), s])
  }
  for (const o of oficiais.filter(o => o.tipo === tipo)) {
    for (const l of o.linhas) {
      if (cobertos.some(c => c.startsWith(l[tipo])) && sobrepoe(s, l) && sobrepoe(s, l.taxa)) comparar(`Imposto Seletivo ${tipo} ${l[tipo]}`, s, l.taxa, o.campo, s[o.campo], l.taxa.valor)
    }
  }
  for (const v of porClassificacao.filter(v => sobrepoe(s, v))) comparar(`Imposto Seletivo ${tipo} ${prefixo}`, s, v, v.campo, s[v.campo], v.valor)
}

const semFixo = complementos.seletivoSemPercentualFixo ?? []
exigir(semFixo.length > 0, 'seletivoSemPercentualFixo: lista vazia')
for (const s of semFixo) {
  const onde = `seletivoSemPercentualFixo ${s.descricao}`
  vigencia(s, onde)
  adiado(s, onde)
  fonte(s.fonte, onde)
  exigir(texto(s.texto), `${onde}: falta o motivo`)
  exigir(Array.isArray(s.ncm) && s.ncm.length > 0 && Array.isArray(s.excecoes), `${onde}: faltam os códigos`)
  for (const prefixo of s.ncm ?? []) {
    const existentes = tipos.ncm.filter(c => c.startsWith(prefixo))
    exigir(/^\d{2,8}$/.test(prefixo) && existentes.length > 0, `${onde}: código ${prefixo} não existe no catálogo em ${DATA}`)
    for (const c of existentes) exigir(!(cobertura.get(c) ?? []).some(o => sobrepoe(o, s)), `${onde}: ${c} também tem percentual no seletivo`)
  }
}

function textos(valor, onde) {
  if (typeof valor === 'string') exigir(!/[\u2012-\u2015\u2212]|\p{Extended_Pictographic}|\uFE0F/u.test(valor), `${onde}: travessão ou emoji`)
  else if (valor && typeof valor === 'object') for (const [chave, v] of Object.entries(valor)) textos(v, `${onde}.${chave}`)
}
textos(complementos, 'complementos')

for (const aviso of new Set(avisos)) console.warn(`aviso: ${aviso}`)
if (erros.length) {
  console.error([...new Set(erros)].join('\n'))
  process.exit(1)
}
console.log(`complementos conferidos: ${complementos.aliquotas.length} alíquotas, ${seletivo.length} linhas do seletivo, ${cobertura.size} códigos cobertos`)
