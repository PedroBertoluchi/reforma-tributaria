import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { comparar, pastaFonte } from './comum.mjs'

const simbolo = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|"""[\s\S]*?"""|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])+'|[A-Za-z_$][\w$]*|\d[\d_]*(?:\.\d+)?[LlDdFf]?|->|::|\S/g

function ler(projeto, caminho) {
  return readFileSync(join(pastaFonte, projeto, 'src/main/java/br/gov/serpro/rtc', caminho), 'utf8')
}

export function simbolos(projeto, caminho) {
  return (ler(projeto, caminho).match(simbolo) ?? []).filter(s => !s.startsWith('//') && !s.startsWith('/*'))
}

export function arquivos(projeto, pasta) {
  return readdirSync(join(pastaFonte, projeto, 'src/main/java/br/gov/serpro/rtc', pasta), { recursive: true })
    .map(f => f.replaceAll('\\', '/'))
    .filter(f => f.endsWith('.java'))
    .sort(comparar)
    .map(f => `${pasta}/${f}`)
}

export function texto(s) {
  return JSON.parse(s.replace(/\\'/g, "'"))
}

function fim(t, i) {
  let nivel = 0
  for (; i < t.length; i++) {
    if ('([{'.includes(t[i])) nivel++
    else if (')]}'.includes(t[i]) && --nivel === 0) return i
  }
  throw new Error('bloco sem fechamento')
}

function partes(t) {
  const saida = [[]]
  let nivel = 0
  for (const s of t) {
    if ('([{<'.includes(s)) nivel++
    else if (')]}>'.includes(s)) nivel--
    if (s === ',' && nivel === 0) saida.push([])
    else saida.at(-1).push(s)
  }
  return saida.filter(p => p.length)
}

function valor(t) {
  if (t.every((s, i) => i % 2 ? s === '+' : s.startsWith('"'))) return t.filter((_, i) => i % 2 === 0).map(texto).join('')
  if (t.length === 1) {
    if (t[0] === 'true') return true
    if (t[0] === 'false') return false
    if (t[0] === 'null') return null
    if (/^\d/.test(t[0])) return Number(t[0].replace(/[_LlDdFf]/g, ''))
    return t[0]
  }
  if (t[0] === 'Set' && t[2] === 'of') return partes(t.slice(4, -1)).map(valor)
  if (t[0] === 'new') {
    const abre = t.indexOf('(')
    if (t[abre - 1] === 'BigDecimal') return texto(t[abre + 1])
    return partes(t.slice(abre + 1, -1)).map(valor)
  }
  return t.join('')
}

export function enumeracao(projeto, caminho, nome = caminho.split('/').at(-1).replace('.java', '')) {
  const t = simbolos(projeto, caminho)
  let i = t.findIndex((s, p) => s === 'enum' && t[p + 1] === nome)
  if (i < 0) throw new Error(`enum ${nome} não encontrado em ${caminho}`)
  i = t.indexOf('{', i) + 1
  const constantes = []
  while (i < t.length && t[i] !== ';' && t[i] !== '}') {
    while (t[i] === '@') {
      const anotacao = t[i + 1]
      i += 2
      if (t[i] === '(') {
        const f = fim(t, i)
        if (anotacao === 'JsonProperty') constantes.json = texto(t[i + 1])
        i = f + 1
      }
    }
    const constante = { nome: t[i++], argumentos: [] }
    if (constantes.json !== undefined) {
      constante.json = constantes.json
      delete constantes.json
    }
    if (t[i] === '(') {
      const f = fim(t, i)
      constante.argumentos = partes(t.slice(i + 1, f)).map(valor)
      i = f + 1
    }
    if (t[i] === '{') {
      const f = fim(t, i)
      const retorno = t.indexOf('return', i)
      if (retorno > 0 && retorno < f) constante.equivalente = t[retorno + 1]
      i = f + 1
    }
    if (t[i] === ',') i++
    constantes.push(constante)
  }
  if (!constantes.length) throw new Error(`enum ${nome} vazio em ${caminho}`)
  const construtores = []
  for (let p = 0; p < t.length; p++) {
    if (t[p] !== nome || t[p + 1] !== '(' || t[p - 1] === 'new') continue
    const f = fim(t, p + 1)
    if (t[f + 1] === '{') construtores.push(partes(t.slice(p + 2, f)).map(a => a.at(-1)))
  }
  const finais = []
  for (let p = 0; p < t.length; p++) {
    if (t[p] === 'private' && t[p + 1] === 'final' && t[p + 4] === ';') finais.push(t[p + 3])
  }
  construtores.push(finais)
  const marcas = metodos(t)
  return constantes.map(c => {
    const parametros = construtores.find(a => a.length === c.argumentos.length)
    const campos = parametros
      ? Object.fromEntries(parametros.map((n, p) => [n, c.argumentos[p]]))
      : c.argumentos.length ? { argumentos: c.argumentos } : {}
    for (const [marca, decide] of Object.entries(marcas)) campos[marca] = decide(c.nome)
    if (c.json !== undefined) campos.json = c.json
    if (c.equivalente !== undefined && c.equivalente !== 'this') campos.equivalente = c.equivalente
    return { nome: c.nome, ...campos }
  })
}

function metodos(t) {
  const corpos = {}
  for (let p = 0; p < t.length; p++) {
    if (t[p] !== 'boolean' || t[p + 2] !== '(' || t[p + 3] !== ')' || t[p + 4] !== '{' || t[p + 5] !== 'return') continue
    corpos[t[p + 1]] = t.slice(p + 6, t.indexOf(';', p + 6))
  }
  const saida = {}
  const resolver = corpo => {
    const termos = corpo.join(' ').split(' | | ').map(x => x.split(' '))
    const testes = termos.map(x => {
      if (x.length === 4 && x[0] === 'this' && x[2] === '=') return c => (x[1] === '=') === (c === x[3])
      if (x.length === 3 && corpos[x[0]] && x[1] === '(') return resolver(corpos[x[0]])
      return null
    })
    return testes.includes(null) ? null : c => testes.some(f => f(c))
  }
  for (const [nome, corpo] of Object.entries(corpos)) {
    const decide = resolver(corpo)
    if (decide) saida[nome] = decide
  }
  return saida
}

export function constantes(projeto, caminho) {
  const t = simbolos(projeto, caminho)
  const saida = {}
  for (let i = 0; i < t.length; i++) {
    if (t[i] !== 'static' || t[i + 1] !== 'final') continue
    const f = t.indexOf(';', i)
    const igual = t.indexOf('=', i)
    if (igual < 0 || igual > f) continue
    const corpo = t.slice(igual + 1, f)
    if (corpo[0].startsWith('"') || /^\d/.test(corpo[0]) || (corpo[0] === 'Set' && corpo[2] === 'of') || (corpo[0] === 'new' && corpo[1] === 'BigDecimal')) {
      const formato = corpo.indexOf('formatted')
      saida[t[igual - 1]] = formato > 0
        ? corpo.slice(formato + 2, -1).filter(s => s !== ',').reduce((m, v) => m.replace(/%[sd]/, saida[v] ?? v), valor(corpo.slice(0, formato - 1)))
        : valor(corpo)
    }
  }
  return saida
}

export function excecao(projeto, caminho) {
  const t = simbolos(projeto, caminho)
  const classe = caminho.split('/').at(-1).replace('.java', '')
  const i = t.indexOf('extends')
  const mensagens = Object.fromEntries(Object.entries(constantes(projeto, caminho))
    .filter(([nome, v]) => typeof v === 'string' && /MESSAGE|MENSAGEM/.test(nome)))
  for (let p = 0; p < t.length; p++) {
    if (t[p] === 'super' && t[p + 1] === '(' && t[p + 2]?.startsWith('"')) {
      mensagens.padrao = valor(partes(t.slice(p + 2, fim(t, p + 1)))[0])
    }
  }
  return { classe, pai: i < 0 ? null : t[i + 1], mensagens }
}

function literais(t) {
  const saida = []
  for (let i = 0; i < t.length; i++) {
    if (!t[i].startsWith('"')) continue
    let junto = texto(t[i])
    while (t[i + 1] === '+' && t[i + 2]?.startsWith('"')) junto += texto(t[i += 2])
    saida.push(junto)
  }
  return saida
}

export function literaisLancados(projeto, caminho) {
  const t = simbolos(projeto, caminho)
  const saida = []
  for (let i = 0; i < t.length; i++) {
    const lancada = t[i] === 'new' && /^(ErroGenericoValidacaoException|CampoInvalidoException|ErroBaseCalculoNfse|NomenclaturaException|RuntimeException)$/.test(t[i + 1])
    const coletada = /^addErroValidacao/.test(t[i]) || (t[i] === 'de' && t[i - 2] === 'ErroGlobalSimples')
    const abre = lancada ? i + 2 : i + 1
    if (!(lancada || coletada) || t[abre] !== '(') continue
    const textos = literais(t.slice(abre + 1, fim(t, abre)))
    if (textos.length) saida.push({ excecao: lancada ? t[i + 1] : t[i], textos })
  }
  return saida
}

export function restricoes(projeto, caminho) {
  const t = simbolos(projeto, caminho)
  const campos = {}
  let anotacoes = []
  for (let i = t.indexOf('class'); i < t.length; i++) {
    if (t[i] === '@') {
      const nome = t[i + 1]
      let argumentos = []
      i++
      if (t[i + 1] === '(') {
        const f = fim(t, i + 1)
        argumentos = partes(t.slice(i + 2, f))
        i = f
      }
      if (/^(NotNull|NotBlank|NotEmpty|Size|Min|Max|DecimalMin|DecimalMax|Pattern|Digits|Positive|PositiveOrZero|Valid)$/.test(nome)) {
        const opcoes = {}
        for (const a of argumentos) {
          if (a[1] === '=') opcoes[a[0]] = valor(a.slice(2))
          else opcoes.value = valor(a)
        }
        anotacoes.push({ regra: nome, ...opcoes })
      }
      continue
    }
    if (t[i] !== 'private' || t[i + 1] === 'static') continue
    let f = i
    while (t[f] !== ';' && t[f] !== '=' && t[f] !== '(') f++
    if (t[f] !== '(') campos[t[f - 1]] = { tipo: t.slice(i + 1, f - 1).filter(s => s !== 'final').join(''), restricoes: anotacoes }
    anotacoes = []
  }
  return campos
}
