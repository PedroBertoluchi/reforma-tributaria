import { aliquota, decimal, dinheiro, n, vizinho } from './apoio.mjs'
import { rota } from './base.mjs'

const caso = (nome, ...entradas) => ({ pasta: 'regime-geral', nome, caminho: rota.geral, entradas })

const sondar = (vezes, criar) => Array.from({ length: vezes }, (_, i) => criar(i))

function porClassificacao(c) {
  const r = c.sorteio('cclasstrib')
  const casos = []
  const codigos = [...new Set(c.classificacoesEm('2027-03-15').concat(c.classificacoesEm('2026-03-15')).map(x => x.codigo))].sort()
  for (const codigo of codigos) {
    for (const data of ['2026-03-15', '2027-03-15', '2033-07-01']) {
      const cl = c.porCodigo(codigo, data)
      if (!cl || (data === '2033-07-01' && r.talvez(0.7))) continue
      casos.push(caso(`${codigo} em ${data}`, ...sondar(8, i => c.operacao(r, data, [
        c.item(r, cl, data, { nomenclatura: ['vinculada', 'vinculada', 'vinculada', 'ausente', 'ncm', 'nbs', 'ncm', 'nbs'][i] })
      ]))))
    }
  }
  for (const cl of c.t.classificacoes.filter(c.doGeral).filter(x => !codigos.includes(x.codigo)).sort((a, b) => a.codigo < b.codigo ? -1 : 1)) {
    const data = cl.inicio
    if (!data || data < '2026-01-01' || c.porCodigo(cl.codigo, data) !== cl) continue
    casos.push(caso(`${cl.codigo} em ${data}`, ...sondar(8, i => c.operacao(r, data, [
      c.item(r, cl, data, { nomenclatura: ['vinculada', 'vinculada', 'vinculada', 'ausente', 'ncm', 'nbs', 'ncm', 'nbs'][i] })
    ]))))
  }
  const seletivas = [...new Set(c.classificacoesEm('2027-03-15', c.doSeletivo).map(x => x.codigo))].sort()
  const comum = c.porCodigo('000001', '2027-03-15')
  for (const codigo of seletivas) {
    const data = '2027-03-15'
    const cl = c.classificacoesEm(data, c.doSeletivo).find(x => x.codigo === codigo)
    casos.push(caso(`IS ${codigo} em ${data}`, ...sondar(8, () => {
      const prefixo = r.um(c.prefixosSeletivo(data))
      const ncm = r.um(c.ncmsEm(data).filter(x => x.codigo.startsWith(prefixo)).concat(c.ncmsEm(data).slice(0, 1))).codigo
      const item = c.item(r, comum, data, { nomenclatura: 'ausente' })
      item.ncm = ncm
      item.impostoSeletivo = c.seletivo(r, data, { classificacao: cl, base: item.baseCalculo ?? dinheiro(r) })
      item.baseCalculo = undefined
      item.aliquotasNominais.impostoSeletivo = { adValorem: aliquota(r, 40), adRem: aliquota(r, 5) }
      return c.operacao(r, data, [item])
    })))
  }
  return casos
}

function amostra(c, data) {
  return ['000001', '011001', '200003', '200028', '410001', '510001', '550001']
    .map(codigo => c.porCodigo(codigo, data)).filter(Boolean)
}

function porData(c) {
  const r = c.sorteio('datas')
  return [...new Set([...c.datas, '2027-02-28', '2027-03-01'])].flatMap(data => {
    const disponiveis = c.classificacoesEm(data)
    const escolhidas = ['000001', '200003', '510001', '620001'].map(k => c.porCodigo(k, data)).filter(Boolean)
    if (disponiveis.length) escolhidas.push(r.um(disponiveis), r.um(disponiveis))
    else escolhidas.push(...amostra(c, '2026-01-01').slice(0, 2))
    return escolhidas.map((cl, i) => caso(`data ${data} ${cl.codigo} ${i}`, c.operacao(r, data, [c.item(r, cl, data)], {
      hora: r.um(['T00:00:00-03:00', 'T23:59:59-03:00', 'T10:00:00Z', 'T23:30:00+05:00'])
    })))
  })
}

function porLocalidade(c) {
  const r = c.sorteio('localidades')
  const casos = []
  for (const uf of [...c.porUf.keys()].sort()) {
    for (let i = 0; i < 3; i++) {
      const data = i === 0 ? '2026-05-10' : c.anoQualquer(r)
      const cl = c.porCodigo('000001', data)
      casos.push(caso(`local ${uf} ${i}`, c.operacao(r, data, [c.item(r, cl, data)], { local: c.municipio(r, uf), semUf: i === 2 })))
    }
  }
  const data = '2027-02-02'
  const cl = c.porCodigo('000001', data)
  const item = () => [c.item(r, cl, data)]
  casos.push(
    caso('municipio de outra UF', c.operacao(r, data, item(), { local: { codigo: c.municipio(r, 'RS').codigo, uf: 'SP' } })),
    caso('municipio inexistente', c.operacao(r, data, item(), { local: { codigo: 1234567, uf: 'SP' } })),
    caso('municipio inexistente sem UF', c.operacao(r, data, item(), { local: { codigo: 1234567 } })),
    caso('UF inexistente', c.operacao(r, data, item(), { local: { codigo: c.municipio(r, 'RS').codigo, uf: 'ZZ' } })),
    caso('UF minuscula', c.operacao(r, data, item(), { local: { codigo: c.municipio(r, 'RS').codigo, uf: 'rs' } })),
    caso('municipio acima do limite', c.operacao(r, data, item(), { local: { codigo: 353950910, uf: 'SP' } })),
    caso('municipio negativo', c.operacao(r, data, item(), { local: { codigo: -1, uf: 'SP' } })),
    caso('UF com tres letras', c.operacao(r, data, item(), { local: { codigo: 4314902, uf: 'RSS' } }))
  )
  return casos
}

function compraGovernamental(c) {
  const r = c.sorteio('compra')
  const casos = []
  for (const data of ['2026-06-01', '2027-06-01', '2029-06-01', '2033-06-01']) {
    for (let ente = 1; ente <= 6; ente++) {
      const escolhidas = amostra(c, data).filter(x => ['000001', '200003', '200028', '510001'].includes(x.codigo))
      escolhidas.push(r.um(c.classificacoesEm(data)))
      escolhidas.forEach((cl, i) => casos.push(caso(`ente ${ente} ${cl.codigo} em ${data} ${i}`, c.operacao(r, data, [c.item(r, cl, data)], {
        compra: { tpEnteGov: ente, tpOperGov: r.talvez(0.6) ? r.inteiro(1, 5) : undefined }
      }))))
    }
  }
  const data = '2027-06-01'
  const cl = c.porCodigo('000001', data)
  for (const compra of [{ tpEnteGov: 0 }, { tpEnteGov: 7 }, { tpOperGov: 1 }, { tpEnteGov: 1, tpOperGov: 9 }, {}]) {
    casos.push(caso(`compra invalida ${JSON.stringify(compra)}`, c.operacao(r, data, [c.item(r, cl, data)], { compra })))
  }
  return casos
}

function tributacao(c) {
  const r = c.sorteio('tributacao')
  const casos = []
  const comum = data => c.porCodigo('000001', data)
  const com = (data, filtro) => c.classificacoesEm(data).filter(x => filtro(x, c.tratamentoDe(x, data)))

  for (const data of ['2026-04-01', '2027-04-01', '2030-04-01']) {
    for (const cl of com(data, (_, t) => t?.valorDiferimento)) {
      for (let i = 0; i < 6; i++) {
        casos.push(caso(`diferimento ${cl.codigo} em ${data} ${i}`, c.operacao(r, data, [c.item(r, cl, data)], {
          compra: i === 5 ? { tpEnteGov: r.inteiro(1, 4) } : undefined
        })))
      }
    }
    for (const cl of com(data, x => x.gMonoPadrao || x.gMonoReten || x.gMonoRet || x.gMonoDif)) {
      for (const [i, quantidade] of ['1', '7', '1000', '0.3333', '12345.6789'].entries()) {
        const item = c.item(r, cl, data, {})
        item.quantidade = n(quantidade)
        item.unidade = r.um(['LT', 'KG', 'UN'])
        casos.push(caso(`monofasia ${cl.codigo} em ${data} ${i}`, c.operacao(r, data, [item])))
      }
    }
  }

  for (const data of ['2027-04-01', '2029-04-01', '2033-04-01', '2026-04-01']) {
    const prefixos = [...new Set(c.prefixosSeletivo(data))].sort()
    for (let i = 0; i < (data === '2027-04-01' ? 60 : 12); i++) {
      const lista = prefixos.length ? prefixos : c.prefixosSeletivo('2027-04-01').sort()
      const prefixo = r.um(lista)
      const cabem = c.ncmsEm(data).filter(x => x.codigo.startsWith(prefixo))
      if (!cabem.length) continue
      const item = c.item(r, comum(data), data, { nomenclatura: 'ausente' })
      item.ncm = r.um(cabem).codigo
      item.impostoSeletivo = c.seletivo(r, data, { base: item.baseCalculo ?? dinheiro(r) })
      item.baseCalculo = r.talvez(0.2) ? dinheiro(r) : undefined
      const nominal = r.um([{ adValorem: aliquota(r, 40) }, { adRem: aliquota(r, 5) }, { adValorem: aliquota(r, 40), adRem: aliquota(r, 5) }, undefined])
      if (item.aliquotasNominais) item.aliquotasNominais.impostoSeletivo = nominal
      const variacao = i % 10
      if (variacao === 6) item.impostoSeletivo.quantidade = undefined
      if (variacao === 7) item.impostoSeletivo.unidade = undefined
      if (variacao === 8) item.impostoSeletivo = undefined
      if (variacao === 9) item.impostoSeletivo.quantidade = n(0)
      casos.push(caso(`seletivo ${item.ncm} em ${data} ${i}`, c.operacao(r, data, [item], { tpDoc: r.um([undefined, undefined, 55, 65, 57]) })))
    }
  }

  for (const data of ['2026-04-01', '2027-04-01']) {
    const suspensas = com(data, (_, t) => t?.exigeTributacaoRegular)
    const alvos = c.classificacoesEm(data)
    for (const cl of suspensas) {
      for (let i = 0; i < 2; i++) {
        casos.push(caso(`regular ${cl.codigo} em ${data} ${i}`, ...sondar(6, () => {
          const alvo = r.um(alvos)
          return c.operacao(r, data, [c.item(r, cl, data, {
            regular: { cst: c.situacoes.get(alvo.situacao).cst, cClassTrib: alvo.codigo }
          })])
        })))
      }
    }
    for (let i = 0; i < 20; i++) {
      const cl = r.um(suspensas)
      const alvo = r.um(alvos)
      const item = c.item(r, cl, data, {
        regular: r.um([
          { cst: c.situacoes.get(alvo.situacao).cst, cClassTrib: alvo.codigo },
          { cst: '000', cClassTrib: '999999' },
          { cst: '200', cClassTrib: '000001' }
        ])
      })
      if (i % 5 === 0) item.tributacaoRegular = undefined
      if (i % 5 === 1) item.cClassTrib = '000001'
      casos.push(caso(`regular variado ${data} ${i}`, c.operacao(r, data, [item], {
        compra: i % 4 === 3 ? { tpEnteGov: r.inteiro(1, 6) } : undefined
      })))
    }
  }

  const data = '2027-08-08'
  const variacoes = [
    ['zeradas', { cbs: n('0'), ibsEstadual: n('0.0'), ibsMunicipal: n('0.0000') }],
    ['cem', { cbs: n('100'), ibsEstadual: n('100.00'), ibsMunicipal: n('100.0000') }],
    ['acima de cem', { cbs: n('100.0001'), ibsEstadual: n('1'), ibsMunicipal: n('1') }],
    ['cinco casas', { cbs: n('8.80001'), ibsEstadual: n('1'), ibsMunicipal: n('1') }],
    ['negativa', { cbs: n('-1'), ibsEstadual: n('1'), ibsMunicipal: n('1') }],
    ['sem cbs', { ibsEstadual: n('1'), ibsMunicipal: n('1') }],
    ['sem ibs municipal', { cbs: n('8.8'), ibsEstadual: n('1') }],
    ['vazias', {}],
    ['como texto', { cbs: '8.80', ibsEstadual: '17.7', ibsMunicipal: '0' }]
  ]
  for (const [nome, valores] of variacoes) {
    casos.push(caso(`nominais ${nome}`, c.operacao(r, data, [c.item(r, comum(data), data, { aliquotas: valores })])))
  }
  for (let i = 0; i < 8; i++) {
    const antes = c.item(r, comum('2026-08-08'), '2026-08-08')
    antes.aliquotasNominais = i % 2 ? c.aliquotas(r) : { impostoSeletivo: { adValorem: aliquota(r) } }
    casos.push(caso(`nominais antes de 2027 ${i}`, c.operacao(r, '2026-08-08', [antes])))
  }

  for (const dia of ['2026-04-01', '2027-04-01']) {
    for (const cl of com(dia, x => x.gCredPresOper || x.gEstornoCred).filter((_, i) => i % 2 === 0)) {
      casos.push(caso(`credito presumido ou estorno ${cl.codigo} em ${dia}`, c.operacao(r, dia, [c.item(r, cl, dia)])))
    }
  }
  return casos
}

function nomenclatura(c) {
  const r = c.sorteio('nomenclatura')
  const casos = []
  for (const data of ['2026-09-09', '2027-09-09']) {
    const comVinculo = c.classificacoesEm(data).filter(x =>
      c.t.ncmAplicavel.some(v => v.classificacao === x.id) || c.t.nbsAplicavel.some(v => v.classificacao === x.id))
    for (let i = 0; i < 90; i++) {
      const cl = r.talvez(0.75) ? r.um(comVinculo) : c.porCodigo('000001', data)
      const item = c.item(r, cl, data)
      const tipo = i % 9
      if (tipo === 1) { item.ncm = r.um(c.ncmsEm(data)).codigo; item.nbs = undefined }
      if (tipo === 2) { item.nbs = r.um(c.nbssEm(data)).codigo; item.ncm = undefined }
      if (tipo === 3) { item.ncm = undefined; item.nbs = undefined }
      if (tipo === 4) { item.ncm = r.um(['99999999', 'abcdefgh']); item.nbs = undefined }
      if (tipo === 5) { item.nbs = '999999999'; item.ncm = undefined }
      if (tipo === 6) { item.ncm = r.um(c.ncmsEm(data)).codigo; item.nbs = r.um(c.nbssEm(data)).codigo }
      if (tipo === 7) { item.ncm = (item.ncm ?? r.um(c.ncmsEm(data)).codigo).slice(0, r.um([2, 4, 6])); item.nbs = undefined }
      if (tipo === 8) { item.ncm = r.um(['00000000', '00', '']); item.nbs = undefined }
      casos.push(caso(`nomenclatura ${cl.codigo} em ${data} ${i}`, c.operacao(r, data, [item], {
        tpDoc: i % 2 ? r.um([55, 65, 57, 62]) : undefined
      })))
    }
  }
  return casos
}

function documentos(c) {
  const r = c.sorteio('documentos')
  const casos = []
  const tipos = c.t.tiposDfe.map(x => x.tipo).sort((a, b) => a - b)
  for (const data of ['2026-07-07', '2027-07-07']) {
    for (const tipo of tipos) {
      const tipoId = c.t.tiposDfe.find(x => x.tipo === tipo).id
      const ligadas = new Set(c.t.tiposDfeClassificacoes.filter(x => x.tipoDfe === tipoId).map(x => x.classificacao))
      const cabem = c.classificacoesEm(data).filter(x => ligadas.has(x.id))
      for (let i = 0; i < 3; i++) {
        const fora = i === 2 || !cabem.length
        casos.push(caso(`tpDoc ${tipo} em ${data} ${i}`, ...sondar(fora ? 1 : 6, () => {
          const cl = r.um(fora ? c.classificacoesEm(data) : cabem)
          return c.operacao(r, data, [c.item(r, cl, data)], { tpDoc: tipo })
        })))
      }
    }
  }
  for (const tipo of [0, 1, 999, 1000, -1]) {
    const data = '2027-07-07'
    casos.push(caso(`tpDoc invalido ${tipo}`, c.operacao(r, data, [c.item(r, c.porCodigo('000001', data), data)], { tpDoc: tipo })))
  }
  return casos
}

function empate(r, pontos) {
  const mdc = (a, b) => b ? mdc(b, a % b) : a
  const divisor = mdc(pontos, 1000000)
  if (500000 % divisor) return null
  const modulo = 1000000 / divisor
  const a = pontos / divisor
  let [x0, x1, b, m] = [0, 1, a % modulo, modulo]
  while (b) {
    const q = Math.floor(m / b)
    ;[m, b] = [b, m - q * b]
    ;[x0, x1] = [x1, x0 - q * x1]
  }
  const inverso = ((x0 % modulo) + modulo) % modulo
  const raizBase = Number((BigInt(500000 / divisor) * BigInt(inverso)) % BigInt(modulo))
  return raizBase + modulo * r.inteiro(0, Math.min(200, Math.floor(5000000 / modulo)))
}

function arredondamento(c) {
  const r = c.sorteio('arredondamento')
  const casos = []
  for (let i = 0; i < 30; i++) {
    const data = '2026-10-10'
    const base = empate(r, r.um([9000, 1000]))
    casos.push(caso(`empate 2026 ${i}`, c.operacao(r, data, [c.item(r, c.porCodigo('000001', data), data, { base: n(decimal(base, 2)) })])))
  }
  for (let i = 0; i < 90; i++) {
    const data = `${r.inteiro(2027, 2033)}-10-10`
    let pontos, base
    do {
      pontos = r.um([r.inteiro(1, 300000), r.inteiro(1, 400) * 625, r.inteiro(1, 100) * 2500])
      base = empate(r, pontos)
    } while (!base)
    const texto = n(decimal(pontos, 4))
    casos.push(caso(`empate nominal ${i}`, c.operacao(r, data, [c.item(r, c.porCodigo('000001', data), data, {
      base: n(decimal(base, 2)), aliquotas: { cbs: texto, ibsEstadual: texto, ibsMunicipal: texto }
    })])))
  }
  const reduzidas = c.classificacoesEm('2027-10-10').filter(x => c.tratamentoDe(x, '2027-10-10')?.possuiPercentualReducao
    && c.t.percentuaisReducao.some(p => p.classificacao === x.id && ['30', '50', '70'].includes(String(Number(p.valor)))))
  for (let i = 0; i < 40 && reduzidas.length; i++) {
    const data = '2027-10-10'
    const cl = r.um(reduzidas)
    const meio = () => n(decimal(r.inteiro(0, 3000) * 10 + 5, 4))
    casos.push(caso(`empate na aliquota efetiva ${cl.codigo} ${i}`, c.operacao(r, data, [c.item(r, cl, data, {
      base: n(decimal(r.um([5, 15, 25, 50, 12345, 999999995]) * r.um([1, 10, 100]), 2)),
      aliquotas: { cbs: meio(), ibsEstadual: meio(), ibsMunicipal: meio() }
    })])))
  }
  return casos
}

function variosItens(c) {
  const r = c.sorteio('itens')
  return Array.from({ length: 60 }, (_, i) => {
    const data = c.anoQualquer(r)
    const lista = amostra(c, data)
    const quantos = r.inteiro(2, 5)
    const itens = Array.from({ length: quantos }, (_, k) => c.item(r, r.um(lista), data, { numero: quantos - k }))
    return caso(`varios itens ${i}`, c.operacao(r, data, itens, {
      compra: i % 6 === 5 ? { tpEnteGov: r.inteiro(1, 6) } : undefined
    }))
  })
}

function validacoes(c) {
  const r = c.sorteio('validacoes')
  const casos = []
  const data = '2027-03-03'
  const nova = () => c.operacao(r, data, [c.item(r, c.porCodigo('000001', data), data)])
  const naOperacao = [
    ['id', undefined], ['versao', undefined], ['municipio', undefined], ['itens', undefined], ['itens', []], ['dhFatoGerador', undefined],
    ['dhFatoGerador', '2027-03-03'], ['dhFatoGerador', '2027-13-03T10:00:00-03:00'], ['dhFatoGerador', '2027-02-30T10:00:00-03:00'],
    ['dhFatoGerador', '2027-03-03T10:00:00'], ['municipio', 'abc'], ['tpDoc', 'x']
  ]
  for (const [campo, valor] of naOperacao) {
    const operacao = nova()
    operacao[campo] = valor
    casos.push(caso(`operacao ${campo} ${valor === undefined ? 'ausente' : JSON.stringify(valor)}`, operacao))
  }
  const noItem = [
    ['numero', undefined], ['numero', 0], ['numero', 10000000], ['cst', undefined], ['cst', '00'], ['cst', '0000'], ['cst', 'ABC'], ['cst', '999'],
    ['cClassTrib', undefined], ['cClassTrib', '00001'], ['cClassTrib', 'ABCDEF'], ['cClassTrib', '999999'], ['cst', '200'],
    ['baseCalculo', undefined], ['baseCalculo', n('-0.01')], ['baseCalculo', n('1.001')], ['baseCalculo', n('99999999999999.00')],
    ['baseCalculo', n('9999999999999.99')], ['baseCalculo', n('0')], ['baseCalculo', '10.50'], ['baseCalculo', 'dez'], ['baseCalculo', n('1E+3')],
    ['quantidade', n('0')], ['quantidade', n('-1')], ['quantidade', n('1.00001')], ['quantidade', n('100000000000')],
    ['quantidade', undefined], ['unidade', undefined]
  ]
  for (const [campo, valor] of noItem) {
    const operacao = nova()
    operacao.itens[0][campo] = valor
    casos.push(caso(`item ${campo} ${valor === undefined ? 'ausente' : valor?.texto ?? JSON.stringify(valor)}`, operacao))
  }
  const textos = ['{}', '[]', '{"id":', '"texto"', 'null']
  textos.forEach((texto, i) => casos.push(caso(`corpo invalido ${i}`, texto)))
  const componentes = (dia, tpDoc, nomes, extra) => {
    const item = c.item(r, c.porCodigo('000001', dia), dia, { nomenclatura: r.um(['ausente', 'ncm', 'nbs']) })
    item.baseCalculo = extra
    item.gComponentesBC = Object.fromEntries(nomes.map(x => [x, n(decimal(r.inteiro(0, x === 'vProd' ? 500000 : 20000), 2))]))
    return c.operacao(r, dia, [item], { tpDoc })
  }
  const nomes = ['vProd', 'vFrete', 'vSeg', 'vOutro', 'vII', 'vIS', 'vDesc', 'vPIS', 'vCOFINS', 'vICMS', 'vICMSUFDest', 'vFCP', 'vFCPUFDest', 'vICMSMono', 'vISSQN']
  for (let i = 0; i < 40; i++) {
    const dia = r.um(['2026-03-03', '2027-03-03', '2033-03-03'])
    const escolhidos = ['vProd', ...nomes.slice(1).filter(() => r.talvez(0.3))]
    casos.push(caso(`componentes da base ${i}`, componentes(dia, r.um([55, 65, 55, 65, undefined, 57]), escolhidos, i % 7 === 6 ? dinheiro(r) : undefined)))
  }
  return casos
}

export function casosGerais(c) {
  return {
    cclasstrib: porClassificacao(c),
    datas: porData(c),
    localidades: porLocalidade(c),
    'compra-governamental': compraGovernamental(c),
    tributacao: tributacao(c),
    nomenclatura: nomenclatura(c),
    documentos: documentos(c),
    arredondamento: arredondamento(c),
    'varios-itens': variosItens(c),
    validacoes: validacoes(c)
  }
}

export function casosExtras(c, quantidade) {
  const r = c.sorteio('extras')
  return Array.from({ length: quantidade }, (_, i) => {
    const data = r.talvez(0.3) ? r.um(c.datas.filter(d => d >= '2026-01-01' && d <= '2033-12-31')) : c.anoQualquer(r)
    const lista = c.classificacoesEm(data)
    const itens = Array.from({ length: r.um([1, 1, 1, 2, 3]) }, (_, k) =>
      c.item(r, r.um(lista), data, { numero: k + 1, nomenclatura: r.um(['vinculada', 'vinculada', 'vinculada', 'ausente', 'ncm', 'nbs']) }))
    const dia = r.talvez(0.05) ? vizinho(data, r.um([-1, 1])) : data
    return caso(`sorteado ${i}`, c.operacao(r, dia, itens, {
      tpDoc: r.um([undefined, undefined, undefined, 55, 65, 57]),
      compra: r.talvez(0.15) ? { tpEnteGov: r.inteiro(1, 6) } : undefined,
      semUf: r.talvez(0.1)
    }))
  })
}
