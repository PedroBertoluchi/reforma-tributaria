import { aliquota, decimal, dinheiro, n, vigente } from './apoio.mjs'
import { rota } from './base.mjs'

const api = '/api/calculadora'

const doAnoInicial = r => `2026-${String(r.inteiro(1, 12)).padStart(2, '0')}-${String(r.inteiro(1, 28)).padStart(2, '0')}`

export function casosObservabilidade(c, quantidade = 150) {
  const r = c.sorteio('observabilidade')
  const caso = (nome, entrada) => ({ pasta: 'observabilidade', nome, caminho: rota.observabilidade, entradas: [entrada] })
  const estragos = [
    item => { item.ncm = '99999999'; item.nbs = undefined },
    item => { item.cClassTrib = '999999' },
    item => { item.cst = '999' },
    item => { item.baseCalculo = undefined; item.impostoSeletivo = undefined },
    item => { item.cst = 'AB' },
    item => { item.numero = 0 },
    item => { item.baseCalculo = n('-5') },
    item => { item.ncm = '10063021'; item.nbs = '122011200' },
    item => { item.aliquotasNominais = undefined; item.baseCalculo = dinheiro(r) },
    item => { item.tributacaoRegular = { cst: '000', cClassTrib: '999999' } },
    item => { item.nbs = '999999999'; item.ncm = undefined }
  ]
  const casos = Array.from({ length: quantidade }, (_, i) => {
    const data = r.talvez(0.6) ? doAnoInicial(r) : c.anoQualquer(r)
    const lista = c.classificacoesEm(data)
    const total = r.inteiro(1, 4)
    const itens = Array.from({ length: total }, (_, k) => {
      const item = c.item(r, r.talvez(0.5) ? c.porCodigo('000001', data) : r.um(lista), data, { numero: k + 1 })
      if (r.talvez(0.35)) r.um(estragos)(item)
      return item
    })
    return caso(`itens ${i}`, c.operacao(r, data, itens, {
      compra: r.talvez(0.1) ? { tpEnteGov: r.inteiro(1, 6) } : undefined,
      tpDoc: r.um([undefined, undefined, undefined, 55, 65, 57, 62])
    }))
  })
  const data = '2027-03-03'
  const nova = () => c.operacao(r, data, [c.item(r, c.porCodigo('000001', data), data)])
  const globais = [
    ['id', undefined], ['versao', undefined], ['municipio', undefined], ['municipio', 10000000], ['municipio', 1234567], ['uf', 'ZZ'],
    ['uf', 'SPX'], ['itens', []], ['tpDoc', 0], ['tpDoc', 999], ['tpDoc', 56], ['dhFatoGerador', undefined]
  ]
  for (const [campo, valor] of globais) {
    const operacao = nova()
    operacao[campo] = valor
    casos.push(caso(`operacao ${campo} ${valor === undefined ? 'ausente' : JSON.stringify(valor)}`, operacao))
  }
  return casos
}

export function casosPedagio(c, quantidade = 120) {
  const r = c.sorteio('pedagio')
  const caso = (nome, entrada) => ({ pasta: 'pedagio', nome, caminho: rota.pedagio, entradas: [entrada] })
  const nova = i => {
    const data = i % 8 === 0 ? c.anoQualquer(r) : doAnoInicial(r)
    const origem = c.municipio(r)
    const trechos = Array.from({ length: r.inteiro(1, i % 10 === 0 ? 12 : 5) }, (_, k) => {
      const local = c.municipio(r)
      const extensao = r.um([n(1), n(decimal(r.inteiro(1, 50000), 2)), n(decimal(r.inteiro(1, 900), 3)), n(3)])
      return { numero: k + 1, municipio: local.codigo, uf: local.uf, extensao: i % 3 === 0 ? n('1') : extensao }
    })
    if (i % 5 === 0) trechos.reverse()
    return {
      dataHoraEmissao: `${data}T12:00:00-03:00`,
      codigoMunicipioOrigem: origem.codigo,
      ufMunicipioOrigem: origem.uf,
      cst: '000',
      cClassTrib: '000001',
      baseCalculo: i % 3 === 0 ? n(decimal(r.inteiro(1, 5000), 2)) : dinheiro(r),
      trechos
    }
  }
  const casos = Array.from({ length: quantidade }, (_, i) => caso(`rateio ${i}`, nova(i)))
  const estragos = [
    ['trecho duplicado', e => { e.trechos.push({ ...e.trechos[0] }) }],
    ['numero zero', e => { e.trechos[0].numero = 0 }],
    ['sem trechos', e => { e.trechos = [] }],
    ['sem base', e => { e.baseCalculo = undefined }],
    ['base negativa', e => { e.baseCalculo = n('-1.00') }],
    ['base com tres casas', e => { e.baseCalculo = n('1.001') }],
    ['origem de outra UF', e => { e.ufMunicipioOrigem = e.ufMunicipioOrigem === 'SP' ? 'RS' : 'SP' }],
    ['trecho com municipio inexistente', e => { e.trechos[0].municipio = 1234567 }],
    ['extensao zero', e => { for (const t of e.trechos) t.extensao = n('0') }],
    ['extensao negativa', e => { e.trechos[0].extensao = n('-10') }],
    ['sem extensao', e => { e.trechos[0].extensao = undefined }],
    ['cst curto', e => { e.cst = '00' }],
    ['cClassTrib qualquer', e => { e.cst = '999'; e.cClassTrib = '999999' }],
    ['sem data', e => { e.dataHoraEmissao = undefined }],
    ['ano fora da tabela', e => { e.dataHoraEmissao = '2025-05-05T12:00:00-03:00' }]
  ]
  for (const [nome, estragar] of estragos) {
    const entrada = nova(1)
    estragar(entrada)
    casos.push(caso(nome, entrada))
  }
  return casos
}

export function casosBase(c, quantidade = 60) {
  const r = c.sorteio('base-calculo')
  const casos = []
  const caso = (nome, caminho, entrada) => casos.push({ pasta: 'base-calculo', nome, caminho: `${api}/base-calculo/${caminho}`, entradas: [entrada] })
  const valores = (nomes, chance, maximo = 100000) => Object.fromEntries(nomes.filter(() => r.talvez(chance))
    .map(x => [x, n(decimal(r.inteiro(0, maximo), r.um([2, 2, 2, 3])))]))
  const componentes = ['vFrete', 'vSeg', 'vOutro', 'vII', 'vIS', 'vDesc', 'vPIS', 'vCOFINS', 'vICMS', 'vICMSUFDest', 'vFCP', 'vFCPUFDest', 'vICMSMono', 'vISSQN']
  for (let i = 0; i < quantidade * 2; i++) {
    caso(`unificada ${i}`, 'base-calculo-unificada', {
      anoFatoGerador: r.um([2025, 2026, 2027, 2029, 2032, 2033, 2034]),
      tipoDocumento: r.um([55, 65, 55, 65, 55, 57]),
      natureza: r.um(['bem', 'servico', 'BEM', 'serviço', 'outra', undefined]),
      vProd: n(decimal(r.inteiro(0, 1000000), 2)),
      ...valores(componentes, 0.4)
    })
  }
  const comuns = ['ajusteAcrescimos', 'juros', 'multas', 'encargos', 'outrosTributos', 'demaisImportancias', 'cosip', 'ipi', 'descontoIncondicional']
  for (let i = 0; i < quantidade; i++) {
    const ano = r.um([2025, 2026, 2027, 2032, 2033])
    const extintos = ano >= 2027 && r.talvez(0.7)
    caso(`cbs ibs ${i}`, 'cbs-ibs-mercadorias', {
      anoFatoGerador: ano,
      valorBem: n(decimal(r.inteiro(100000, 1000000), r.um([2, 4, 8]))),
      ...valores([...comuns, 'frete', 'impostoSeletivo'], 0.3, 10000),
      ...valores(extintos ? [] : ['icms', 'iss', 'pis', 'pisImportacao', 'cofins', 'cofinsImportacao'], 0.4, 10000)
    })
    caso(`imposto seletivo ${i}`, 'is-mercadorias', {
      anoFatoGerador: r.um([2026, 2027, 2030, 2033]),
      valorBem: n(decimal(r.inteiro(0, 1000000), 2)),
      ...valores([...comuns, 'freteCobrado', 'bonificacao', 'devolucaoVendas'], 0.25, 20000),
      ...valores(['icms', 'iss'], 0.15, 10000)
    })
  }
  for (let i = 0; i < quantidade * 3; i++) {
    const situacao = r.um(['comum', 'comum', 'salaoParceiro', 'locacao9903'])
    const locacao = (situacao === 'locacao9903') !== r.talvez(0.05)
    caso(`nfse ${i}`, 'base-calculo-unificada-nfse', {
      anoFatoGerador: r.um([2026, 2027, 2032, 2033]),
      opSimpNac: r.um([1, 1, 2, 3, 3, 4, 4, 5]),
      situacao,
      vServ: n(decimal(r.inteiro(0, 1000000), 2)),
      ...valores(['vDescIncond', 'vISSQN', 'vPIS', 'vCOFINS'], 0.5, 30000),
      regApIBSCBSSN: r.um([undefined, undefined, 1, 2, 3]),
      documentos: r.talvez(0.4) ? Array.from({ length: r.inteiro(1, 3) }, () => ({
        tpAjusteBC: r.um(['101', '102', '103', '104', '105', '199', '9', '777']),
        vAjusteAplic: n(decimal(r.inteiro(0, 200000), 2)),
        xTpAjusteBC: r.talvez(0.5) ? 'ajuste' : undefined
      })) : undefined,
      locacao: locacao ? {
        pCopropriedade: n(r.um(['100', '50', '33.33', '12.5', '0'])),
        vTotOper: n(decimal(r.inteiro(0, 1000000), 2)),
        vDescIncondTot: n(decimal(r.inteiro(0, 20000), 2)),
        somaAjustesLocImoveis: n(decimal(r.inteiro(0, 20000), 2))
      } : undefined
    })
  }
  for (const caminho of ['base-calculo-unificada', 'base-calculo-unificada-nfse', 'cbs-ibs-mercadorias', 'is-mercadorias']) {
    caso(`vazio ${caminho}`, caminho, {})
    caso(`negativo ${caminho}`, caminho, { anoFatoGerador: 2026, tipoDocumento: 55, natureza: 'bem', opSimpNac: 1, situacao: 'comum', vProd: n(-1), valorBem: n(-1), vServ: n(-1) })
  }
  return casos
}

export function casosSimples(c, { s, t }, quantidade = 200) {
  const r = c.sorteio('simples')
  const casos = []
  const assistido = `${api}/observabilidade/simples-nacional`
  const caso = (nome, caminho, entrada) => casos.push({ pasta: 'simples-nacional', nome, caminho, entradas: [entrada] })
  const atividades = s.atividades.map(a => a.cativsn)
  const admitidas = idDfe => s.tiposDfeAtividades.filter(x => x.tpdfId === idDfe).map(x => s.atividades.find(a => a.id === x.atsnId).cativsn)
  const itensDe = dfe => Math.min(r.um([1, 1, 2, 3]), dfe.maximoItens ?? 3) + (r.talvez(0.03) ? 1 : 0)
  const crtCoerente = () => {
    const CRT = r.um(['1', '1', '1', '2', '3', '3', '1', '2', '4'])
    const usual = CRT === '3' ? '2' : undefined
    return { CRT, tpRegimeIBSCBS: r.talvez(0.06) ? r.um(['1', '2', undefined]) : usual }
  }
  const nfseCoerente = () => {
    const opSimpNac = r.um(['3', '3', '3', '3', '4', '4', '2', '1'])
    const optante = opSimpNac === '3' || opSimpNac === '4'
    const informa = optante !== r.talvez(0.04)
    return {
      opSimpNac,
      regApIBSCBSSN: informa ? r.um(['1', '1', '2', '3']) : undefined,
      regApTribSN: informa ? r.um(['1', '2', '3']) : undefined
    }
  }
  const tipos = new Map(t.tiposDfe.map(x => [x.id, x.tipo]))
  const percentual = () => r.um([aliquota(r, 8).texto, aliquota(r, 1).texto, '0', decimal(r.inteiro(1, 999999999), 8), '1.25', '2.75'])
  const valor = () => decimal(r.inteiro(0, r.um([1000, 100000, 100000000])), 2)

  function classificacao(data, idDfe) {
    const ligadas = new Set(t.tiposDfeClassificacoes.filter(x => x.tipoDfe === idDfe).filter(vigente(data)).map(x => x.classificacao))
    const lista = c.classificacoesEm(data).filter(x => ligadas.has(x.id))
    if (r.talvez(0.6)) return '000001'
    return r.um([...lista.map(x => x.codigo), ...lista.map(x => x.codigo), '410999', '999999'])
  }

  function item(data, idDfe, k, base) {
    const nomenclatura = r.um([undefined, undefined, 'ncm', 'nbs'])
    return {
      numero: k + 1,
      cAtivSN: r.talvez(0.9) && admitidas(idDfe).length ? r.um(admitidas(idDfe)) : r.um([...atividades, '77']),
      cClassTrib: classificacao(data, idDfe),
      baseCalculo: r.talvez(0.05) ? r.um(['-1.00', '1.001', 'abc', '']) : valor(),
      ncm: nomenclatura === 'ncm' ? r.um(c.ncmsEm(data)).codigo : undefined,
      nbs: nomenclatura === 'nbs' ? r.um(c.nbssEm(data)).codigo : undefined,
      ...base
    }
  }

  for (let i = 0; i < quantidade; i++) {
    const data = c.anoQualquer(r).replace('2026', '2027')
    const dfe = r.um(s.tiposDfeCalculo.filter(x => x.vocabularioRegime === 'CRT'))
    caso(`assistido ${i}`, assistido, {
      id: 'caso',
      versao: '2.0.0',
      data: r.talvez(0.04) ? '2026-12-31' : data,
      tpDoc: r.talvez(0.04) ? r.um(['99', '57', undefined]) : String(tipos.get(dfe.tpdfId)),
      ...crtCoerente(),
      tpEnteGov: r.talvez(0.15) ? r.um(['1', '2', '3', '4', '9']) : undefined,
      itens: Array.from({ length: itensDe(dfe) }, (_, k) => item(data, dfe.tpdfId, k, {
        valorImpostoSeletivo: r.talvez(0.97) ? r.um(['0.00', '0.00', '0.00', valor()]) : undefined,
        pCBSSN: r.talvez(0.97) ? percentual() : undefined,
        pIBSSN: r.talvez(0.97) ? percentual() : undefined
      }))
    })
  }

  const par = () => ({ pCBSSN: percentual(), pIBSSN: percentual() })
  for (let i = 0; i < quantidade; i++) {
    const data = c.anoQualquer(r).replace('2026', '2027')
    const dfe = r.um([...s.tiposDfeCalculo, ...s.tiposDfeCalculo.filter(x => x.vocabularioRegime === 'NFSE').flatMap(x => Array(6).fill(x))])
    const nfse = dfe.vocabularioRegime === 'NFSE'
    const itens = Array.from({ length: itensDe(dfe) }, (_, k) => item(data, dfe.tpdfId, k, nfse ? {
      tribISSQN: r.um(['1', '1', '2', '3', '4', undefined]),
      tpRetISSQN: r.um(['1', '1', '2', '3', undefined]),
      tpBM: r.um([undefined, undefined, undefined, '1', '2', '3'])
    } : { valorImpostoSeletivo: r.talvez(0.97) ? r.um(['0.00', '0.00', valor()]) : undefined }))
    caso(`nao assistido ${i}`, `${assistido}/nao-assistido`, {
      id: 'caso',
      versao: '3.0.0',
      data,
      tpDoc: String(tipos.get(dfe.tpdfId)),
      ...(nfse ? nfseCoerente() : crtCoerente()),
      tpEnteGov: r.talvez(0.12) ? r.um(['1', '2', '3', '4']) : undefined,
      aliquotasEfetivas: r.talvez(0.93) ? {
        fatorR: r.um([true, false, undefined]),
        impedimentoSublimite: r.um([false, false, true]),
        anexoI: par(),
        anexoII: par(),
        anexoIII: { ...par(), semRedistribuicaoISS: r.talvez(0.8) ? par() : undefined },
        anexoIV: { ...par(), semRedistribuicaoISS: r.talvez(0.8) ? par() : undefined },
        anexoV: r.talvez(0.9) ? par() : undefined
      } : undefined,
      itens
    })
  }
  return casos
}
