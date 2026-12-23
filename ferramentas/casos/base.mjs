import { aliquota, decimal, dinheiro, n, sorteio, vigente, vizinho } from './apoio.mjs'

export const rota = {
  geral: '/api/calculadora/regime-geral',
  observabilidade: '/api/calculadora/observabilidade/regime-geral',
  pedagio: '/api/calculadora/pedagio'
}

export function contexto({ t }, semente) {
  const situacoes = new Map(t.situacoesTributarias.map(x => [x.id, x]))
  const classificacoes = new Map(t.classificacoes.map(x => [x.id, x]))
  const tratamentos = new Map(t.tratamentos.map(x => [x.id, x]))
  const ufs = new Map(t.ufs.map(x => [x.codigo, x.sigla]))
  const tributosDe = new Map()
  for (const x of t.tributosSituacoes) {
    if (!tributosDe.has(x.situacao)) tributosDe.set(x.situacao, new Set())
    tributosDe.get(x.situacao).add(x.tributo)
  }
  const doSeletivo = c => tributosDe.get(c.situacao)?.has(1) === true
  const doGeral = c => tributosDe.get(c.situacao)?.has(2) === true

  const municipios = t.municipios.filter(m => m.codigo <= 9999999).map(m => ({ codigo: m.codigo, uf: ufs.get(m.uf) }))
  const porUf = new Map()
  for (const m of municipios) {
    if (!porUf.has(m.uf)) porUf.set(m.uf, [])
    porUf.get(m.uf).push(m)
  }

  const folhas = (lista, tamanho) => lista.filter(x => x.codigo.length === tamanho)
  const ncms = folhas(t.ncm, 8)
  const nbss = folhas(t.nbs, 9)
  const memoria = new Map()
  const lembrar = (chave, criar) => memoria.get(chave) ?? memoria.set(chave, criar()).get(chave)
  const ncmsEm = data => lembrar(`ncm${data}`, () => ncms.filter(vigente(data)))
  const nbssEm = data => lembrar(`nbs${data}`, () => nbss.filter(vigente(data)))

  const prefixosSeletivo = data => [...t.aliquotasAdValoremProduto, ...t.aliquotasAdRemProduto].filter(vigente(data)).map(x => x.ncm)
  const temSeletivo = (ncm, data) => ncm && prefixosSeletivo(data).some(p => ncm.startsWith(p))

  function vinculados(r, c, data, tipo) {
    const [lista, excecoes, folhasEm] = tipo === 'ncm'
      ? [t.ncmAplicavel, t.excecoesNcmAplicavel, ncmsEm]
      : [t.nbsAplicavel, t.excecoesNbsAplicavel, nbssEm]
    const vinculos = lembrar(`${tipo}|${c.id}|${data}`, () => lista.filter(x => x.classificacao === c.id).filter(vigente(data)))
    if (!vinculos.length) return null
    for (let i = 0; i < 8; i++) {
      const v = r.um(vinculos)
      const fora = excecoes.filter(e => e.vinculo === v.id).filter(vigente(data))
      const cabem = folhasEm(data).filter(x => x.codigo.startsWith(v[tipo]) && !fora.some(e => x.codigo.startsWith(e[tipo])))
      if (cabem.length) return r.um(cabem).codigo
    }
    return null
  }

  const classificacoesEm = (data, filtro = doGeral) => lembrar(`cl${filtro.name}${data}`, () =>
    t.classificacoes.filter(filtro).filter(vigente(data)).sort((a, b) => a.codigo < b.codigo ? -1 : 1))

  const porCodigo = (codigo, data) => classificacoesEm(data).find(c => c.codigo === codigo)

  function tratamentoDe(c, data) {
    const v = t.tratamentosClassificacoes.filter(x => x.classificacao === c.id).find(vigente(data))
    return v ? tratamentos.get(v.tratamento) : null
  }

  const nominais = data => data >= '2027-01-01'

  function aliquotas(r) {
    return { cbs: aliquota(r, 15), ibsEstadual: aliquota(r, 20), ibsMunicipal: aliquota(r, 10) }
  }

  function seletivo(r, data, opcoes = {}) {
    const vigentes = classificacoesEm(data, doSeletivo)
    const c = opcoes.classificacao ?? r.um(vigentes.length ? vigentes : classificacoesEm('2027-03-15', doSeletivo))
    const base = opcoes.base ?? dinheiro(r)
    return {
      cst: situacoes.get(c.situacao).cst,
      cClassTrib: c.codigo,
      baseCalculo: base,
      quantidade: n(r.um([1, 2, 12, 100, '1.5000', '0.3333', '1250.0001'])),
      unidade: r.um(['UN', 'LT', 'KG']),
      impostoInformado: r.talvez(0.3) ? dinheiro(r) : undefined
    }
  }

  function item(r, c, data, opcoes = {}) {
    const tratamento = tratamentoDe(c, data)
    const nomenclatura = opcoes.nomenclatura ?? 'vinculada'
    let ncm, nbs
    if (nomenclatura === 'vinculada') {
      ncm = vinculados(r, c, data, 'ncm') ?? undefined
      nbs = ncm ? undefined : vinculados(r, c, data, 'nbs') ?? undefined
    } else if (nomenclatura === 'ncm') ncm = r.um(ncmsEm(data)).codigo
    else if (nomenclatura === 'nbs') nbs = r.um(nbssEm(data)).codigo
    const saida = {
      numero: opcoes.numero ?? 1,
      ncm,
      nbs,
      cst: situacoes.get(c.situacao).cst,
      cClassTrib: c.codigo,
      baseCalculo: opcoes.base ?? dinheiro(r),
      quantidade: n(r.um([1, 3, 10, 1000, '2.5000', '0.0001', '123456.7891'])),
      unidade: r.um(['UN', 'LT', 'KG', 'TON'])
    }
    if (tratamento?.exigeTributacaoRegular) {
      saida.tributacaoRegular = opcoes.regular ?? { cst: '000', cClassTrib: '000001' }
    }
    if (nominais(data)) saida.aliquotasNominais = opcoes.aliquotas ?? aliquotas(r)
    if (opcoes.seletivo || (nominais(data) && temSeletivo(ncm, data))) {
      saida.impostoSeletivo = seletivo(r, data, { base: saida.baseCalculo })
      saida.baseCalculo = undefined
      if (nominais(data)) {
        saida.aliquotasNominais.impostoSeletivo = { adValorem: aliquota(r, 40), adRem: r.talvez(0.4) ? aliquota(r, 5) : undefined }
      }
    }
    return saida
  }

  function municipio(r, uf) {
    const sigla = uf ?? r.um([...porUf.keys()].sort())
    return r.um(porUf.get(sigla))
  }

  function operacao(r, data, itens, opcoes = {}) {
    const local = opcoes.local ?? municipio(r)
    return {
      id: 'caso',
      versao: '1.0.0',
      dhFatoGerador: `${data}${opcoes.hora ?? 'T10:00:00-03:00'}`,
      municipio: local.codigo,
      uf: opcoes.semUf ? undefined : local.uf,
      tpDoc: opcoes.tpDoc,
      gCompraGov: opcoes.compra,
      itens
    }
  }

  const marcos = new Set()
  for (const nome of ['aliquotasReferencia', 'aliquotasPadrao', 'aliquotasAdValorem', 'aliquotasAdValoremProduto', 'aliquotasAdRem',
    'percentuaisReducao', 'redutoresCompraGovernamental', 'transferenciasCbs', 'classificacoes', 'tratamentos', 'tratamentosClassificacoes']) {
    for (const x of t[nome]) {
      if (x.inicio) marcos.add(x.inicio).add(vizinho(x.inicio, -1))
      if (x.fim && x.fim < '2034') marcos.add(x.fim).add(vizinho(x.fim, 1))
    }
  }
  for (let ano = 2026; ano <= 2033; ano++) marcos.add(`${ano}-01-01`).add(`${ano}-12-31`)
  const datas = [...marcos].filter(d => d >= '2025-12-31' && d <= '2034-01-01').sort()

  const anoQualquer = r => `${r.inteiro(2026, 2033)}-${String(r.inteiro(1, 12)).padStart(2, '0')}-${String(r.inteiro(1, 28)).padStart(2, '0')}`

  return {
    t, sorteio: bloco => sorteio(semente, bloco), situacoes, classificacoes, classificacoesEm, porCodigo, tratamentoDe,
    doGeral, doSeletivo, item, seletivo, operacao, municipio, porUf, ncmsEm, nbssEm, prefixosSeletivo, datas, anoQualquer, aliquotas, nominais,
    decimal, vinculados
  }
}
