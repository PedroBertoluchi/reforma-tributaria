import { n } from './apoio.mjs'
import { rota } from './base.mjs'

export const primeiroId = 900001

const CBS = 2
const IBS_UF = 3
const IBS_MUN = 4
const SELETIVO = 1

const assistido = '/api/calculadora/observabilidade/simples-nacional'

const linha = (id, campos, inicio, fim = null) => ({ id: primeiroId + id, ...campos, inicio, fim })

export function linhasAlteradas({ t }) {
  const um = (tabela, filtro) => {
    const achada = t[tabela].find(filtro)
    if (!achada) throw new Error(`linha de partida não encontrada em ${tabela}`)
    return achada.id
  }
  const referencia = (id, tributo, valor, inicio, fim) => linha(id, { tributo, valor }, inicio, fim)
  const propria = (id, ref, uf, municipio, formaAplicacao, valor, inicio = '2026-01-01', fim = null) =>
    linha(id, { referencia: ref < 100 ? ref : primeiroId + ref - 100, uf, municipio, valor, formaAplicacao }, inicio, fim)
  const adValorem = (id, valor, inicio, fim = null, tributo = SELETIVO, classificacao = null) =>
    linha(id, { classificacao, tributo, valor }, inicio, fim)
  const servico = (id, nbs, aliquota, inicio = '2027-01-01', fim = null) => linha(id, { nbs, aliquota: primeiroId + aliquota }, inicio, fim)
  const produto = (id, ncm, aliquota, inicio = '2027-01-01', fim = null) => linha(id, { ncm, aliquota: primeiroId + aliquota }, inicio, fim)
  const produtoExistente = ncm => um('aliquotasAdValoremProduto', x => x.ncm === ncm && x.inicio <= '2027-01-01')
  const adRemExistente = ncm => um('aliquotasAdRemProduto', x => x.ncm === ncm)

  return {
    unidadesMedida: [linha(0, { sigla: 'GL', UNMD_NOME: 'Galão', UNMD_DESCRICAO: 'Galão' }, '2027-01-01')],
    aliquotasReferencia: [
      referencia(0, CBS, 8.8, '2027-01-01', '2027-06-30'),
      referencia(1, CBS, 8.5, '2027-07-01', '2028-12-31'),
      referencia(2, CBS, 8.7, '2029-01-01', '2032-12-31'),
      referencia(3, CBS, 8.9, '2033-01-01', '2033-12-31'),
      referencia(10, IBS_UF, 0.05, '2027-01-01', '2028-12-31'),
      referencia(11, IBS_UF, 1.77, '2029-01-01', '2029-12-31'),
      referencia(12, IBS_UF, 3.54, '2030-01-01', '2030-12-31'),
      referencia(13, IBS_UF, 5.31, '2031-01-01', '2032-12-31'),
      referencia(14, IBS_UF, 17.7, '2033-01-01', '2033-12-31'),
      referencia(20, IBS_MUN, 0.05, '2027-01-01', '2028-12-31'),
      referencia(21, IBS_MUN, 0.3333, '2029-01-01', '2030-12-31'),
      referencia(22, IBS_MUN, 0.6, '2032-01-01', '2032-12-31'),
      referencia(23, IBS_MUN, 2.9876, '2033-01-01', '2033-12-31')
    ],
    aliquotasPadrao: [
      propria(0, 1, null, null, 'SUBSTITUICAO', 1.2, '2026-07-01', '2026-12-31'),
      propria(1, 2, 43, null, 'ACRESCIMO', 1.5),
      propria(2, 3, null, 4314902, 'ACRESCIMO', 0.5),
      propria(3, 2, 35, null, 'SUBSTITUICAO', 9.75, '2026-04-15', '2026-12-31'),
      propria(4, 3, null, 3550308, 'SUBSTITUICAO', 2.25, '2026-01-01', '2026-12-31'),
      propria(5, 2, 31, null, 'DECRESCIMO', 0.04, '2026-03-01', '2026-09-30'),
      propria(6, 2, 33, null, 'DECRESCIMO', 5),
      propria(7, 3, null, 2927408, 'DECRESCIMO', 0.01),
      propria(8, 2, 41, 4106902, 'SUBSTITUICAO', 50),
      propria(9, 2, 23, null, 'ACRESCIMO', 1),
      propria(10, 2, 23, null, 'ACRESCIMO', 2, '2026-06-01'),
      propria(11, 2, 53, null, 'SUBSTITUICAO', 0.1234),
      propria(12, 3, null, 5300108, 'ACRESCIMO', 0.0567),
      propria(13, 2, 13, null, 'SUBSTITUICAO', 0),
      propria(14, 1, 41, null, 'SUBSTITUICAO', 33),
      propria(20, 101, null, null, 'ACRESCIMO', 0.25, '2027-09-01', '2028-12-31'),
      propria(21, 102, null, null, 'SUBSTITUICAO', 9.1, '2029-01-01', '2029-12-31'),
      propria(22, 110, 43, null, 'SUBSTITUICAO', 0.07, '2027-01-01', '2027-12-31'),
      propria(23, 111, 43, null, 'ACRESCIMO', 0.2, '2029-01-01', '2029-12-31'),
      propria(24, 114, 43, null, 'DECRESCIMO', 0.7, '2033-01-01'),
      propria(25, 120, null, 4314902, 'ACRESCIMO', 0.02, '2028-01-01', '2028-12-31'),
      propria(26, 121, null, 4314902, 'SUBSTITUICAO', 0.6543, '2029-01-01', '2030-12-31'),
      propria(27, 123, null, 4314902, 'ACRESCIMO', 1.1111, '2033-01-01'),
      propria(28, 121, null, 3550308, 'DECRESCIMO', 0.1, '2029-07-01', '2030-12-31'),
      propria(29, 112, 31, null, 'SUBSTITUICAO', 4.5, '2030-01-01', '2030-12-31'),
      propria(30, 113, 31, null, 'ACRESCIMO', 0.5, '2031-07-01', '2032-12-31'),
      propria(31, 120, null, 4106902, 'SUBSTITUICAO', 0.9, '2027-01-01', '2033-12-31')
    ],
    aliquotasAdValorem: [
      adValorem(0, 3.5, '2027-01-01', '2033-12-31'),
      adValorem(1, 12.25, '2027-07-01'),
      adValorem(2, null, '2027-01-01'),
      adValorem(3, 0, '2027-01-01'),
      adValorem(4, 7.5, '2027-01-01', '2028-12-31'),
      adValorem(5, 22.12345, '2027-07-01'),
      adValorem(10, 7.25, '2026-07-01', '2026-12-31', CBS, 6),
      adValorem(11, 0.35, '2026-07-01', '2026-12-31', IBS_UF, 6),
      adValorem(12, 0.05, '2026-07-01', '2026-12-31', IBS_MUN, 6)
    ],
    aliquotasAdValoremServico: [
      servico(0, '101011100', 0),
      servico(1, '10102', 1, '2027-07-01'),
      servico(2, '101031000', 2),
      servico(3, '101040000', 3),
      servico(4, '10105', 0),
      servico(5, '101051100', 1),
      servico(6, '10106', 0, '2029-01-01', '2029-12-31'),
      servico(7, '114011100', 1),
      servico(8, '11806', 0),
      servico(20, '126011000', 10, '2026-07-01', '2026-12-31'),
      servico(21, '126011000', 11, '2026-07-01', '2026-12-31'),
      servico(22, '126011000', 12, '2026-07-01', '2026-12-31')
    ],
    excecoesAdValoremServico: [
      linha(0, { nbs: '101021100', vinculo: primeiroId + 1 }, '2027-01-01'),
      linha(1, { nbs: '118', vinculo: primeiroId + 8 }, '2028-01-01', '2028-12-31')
    ],
    aliquotasAdValoremProduto: [
      produto(0, '88026000', 4),
      produto(1, '88021100', 5, '2027-07-01'),
      produto(2, '89031100', 4),
      produto(3, '33030010', 1, '2027-07-01'),
      produto(4, '87032100', 4, '2028-01-01'),
      produto(5, '22030000', 4),
      produto(6, '2201', 0, '2029-01-01', '2029-12-31')
    ],
    excecoesAdValoremProduto: [
      linha(0, { ncm: '89032100', vinculo: produtoExistente('89032100') }, '2028-01-01'),
      linha(1, { ncm: '87032100', vinculo: produtoExistente('87032100') }, '2028-01-01'),
      ...t.aliquotasAdValoremProduto.filter(x => x.ncm === '22030000')
        .map((x, i) => linha(2 + i, { ncm: '22030000', vinculo: x.id }, '2027-01-01')),
      linha(10, { ncm: '88026000', vinculo: produtoExistente('88026000') }, '2027-01-01'),
      linha(11, { ncm: '88021100', vinculo: produtoExistente('88021100') }, '2027-07-01'),
      linha(12, { ncm: '89031100', vinculo: produtoExistente('89031100') }, '2027-01-01'),
      linha(13, { ncm: '89032100', vinculo: um('aliquotasAdValoremProduto', x => x.ncm === '8903') }, '2029-01-01'),
      linha(20, { ncm: '22011000', vinculo: primeiroId + 6 }, '2029-01-01')
    ],
    aliquotasAdRem: [
      linha(0, { tributo: SELETIVO, unidade: 2, valor: 1.5 }, '2027-01-01', '2033-12-31'),
      linha(1, { tributo: SELETIVO, unidade: 5, valor: 0.45678 }, '2027-01-01'),
      linha(2, { tributo: SELETIVO, unidade: primeiroId, valor: 2.75 }, '2027-01-01'),
      linha(3, { tributo: SELETIVO, unidade: 4, valor: null }, '2027-01-01')
    ],
    aliquotasAdRemProduto: [
      produto(0, '24021000', 0, '2027-07-01'),
      produto(1, '24022000', 1, '2028-01-01'),
      produto(2, '22030000', 1),
      produto(3, '22019000', 2),
      produto(4, '33030010', 3, '2029-01-01')
    ],
    excecoesAdRemProduto: [
      linha(0, { ncm: '24021000', vinculo: adRemExistente('24021000') }, '2027-07-01'),
      linha(1, { ncm: '24022000', vinculo: adRemExistente('24022000') }, '2028-01-01'),
      linha(2, { ncm: '22019000', vinculo: primeiroId + 3 }, '2030-01-01', '2030-12-31')
    ],
    excecoesNbsAplicavel: [
      linha(0, { nbs: '115012000', vinculo: 102 }, '2027-07-01'),
      linha(1, { nbs: '123011100', vinculo: 9 }, '2026-07-01', '2026-12-31'),
      linha(2, { nbs: '122011100', vinculo: 1 }, '2026-01-01'),
      linha(3, { nbs: '111032100', vinculo: 55 }, '2028-01-01')
    ]
  }
}

export function casosAlterados() {
  const casos = []
  const caso = (nome, caminho, entrada) => casos.push({ nome, rota: caminho, entradas: [entrada] })

  const lugar = {
    poa: [4314902, 'RS'], caxias: [4305108, 'RS'], sp: [3550308, 'SP'], campinas: [3509502, 'SP'], bh: [3106200, 'MG'],
    rio: [3304557, 'RJ'], salvador: [2927408, 'BA'], curitiba: [4106902, 'PR'], fortaleza: [2304400, 'CE'],
    brasilia: [5300108, 'DF'], manaus: [1302603, 'AM'], recife: [2611606, 'PE']
  }
  const nominais = { cbs: n('8.5'), ibsEstadual: n('0.05'), ibsMunicipal: n('0.05') }
  const item = (data, campos = {}) => ({
    numero: 1,
    cst: '000',
    cClassTrib: '000001',
    baseCalculo: n('1000.00'),
    quantidade: n(1),
    unidade: 'UN',
    ...(data >= '2027-01-01' ? { aliquotasNominais: { ...nominais } } : {}),
    ...campos
  })
  const operacao = (data, local, itens, extra = {}) => ({
    id: 'caso', versao: '1.0.0', dhFatoGerador: `${data}T10:00:00-03:00`, municipio: lugar[local][0], uf: lugar[local][1], ...extra, itens
  })
  const geral = (nome, data, local, campos, extra) => caso(nome, rota.geral, operacao(data, local, [item(data, campos)], extra))
  const observar = (nome, data, local, itens, extra) =>
    caso(nome, rota.observabilidade, operacao(data, local, itens.map((x, i) => item(data, { numero: i + 1, ...x })), extra))

  for (const [local, data] of [
    ['poa', '2026-03-01'], ['poa', '2026-07-01'], ['caxias', '2026-02-10'], ['sp', '2026-04-14'], ['sp', '2026-04-15'], ['campinas', '2026-08-20'],
    ['bh', '2026-02-28'], ['bh', '2026-03-01'], ['bh', '2026-09-30'], ['bh', '2026-10-01'], ['rio', '2026-05-05'], ['salvador', '2026-05-05'],
    ['curitiba', '2026-05-05'], ['fortaleza', '2026-05-31'], ['fortaleza', '2026-06-01'], ['brasilia', '2026-06-30'], ['manaus', '2026-06-30'],
    ['recife', '2026-06-30'], ['recife', '2026-07-01'], ['recife', '2026-12-31']
  ]) {
    geral(`padrão ${local} ${data}`, data, local, { baseCalculo: n('123456.78') })
  }
  geral('padrão 2026 com redução percentual', '2026-08-03', 'poa', { cst: '200', cClassTrib: '200043', nbs: '115012000', baseCalculo: n('9876.54') })
  geral('padrão 2026 com diferimento', '2026-08-03', 'sp', { cst: '515', cClassTrib: '515001', nbs: '114109000', baseCalculo: n('5000.01') })
  geral('padrão 2026 com suspensão e tributação regular', '2026-08-03', 'poa',
    { cst: '550', cClassTrib: '550001', tributacaoRegular: { cst: '000', cClassTrib: '000001' } })
  geral('padrão 2026 isento não consulta', '2026-08-03', 'rio', { cst: '410', cClassTrib: '410001' })
  geral('uniforme nacional 2026 ignora alíquota própria', '2026-08-03', 'poa', { cst: '011', cClassTrib: '011001' })
  for (const ente of [1, 2, 3, 4]) {
    geral(`compra governamental ${ente} com padrão próprio 2026`, '2026-08-03', 'poa', {}, { gCompraGov: { tpEnteGov: ente } })
  }
  for (const data of ['2027-03-03', '2029-03-03', '2033-03-03']) {
    geral(`nominais prevalecem sobre alíquota própria ${data}`, data, 'poa', {})
  }
  geral('compra governamental 2029 com referência preenchida', '2029-03-03', 'poa', {}, { gCompraGov: { tpEnteGov: 4 } })

  for (const data of ['2026-03-01', '2026-06-30', '2026-07-01']) {
    geral(`uniforme setorial por NBS ${data}`, data, 'recife', { cst: '010', cClassTrib: '010002', nbs: '126011000' })
    geral(`uniforme setorial sem vínculo NBS ${data}`, data, 'recife', { cst: '010', cClassTrib: '010002', nbs: '126012000' })
  }
  geral('uniforme setorial de outra classificação continua igual', '2026-08-03', 'recife', { cst: '010', cClassTrib: '010001', nbs: '126012000' })

  const is = (campos = {}) => ({ cst: '000', cClassTrib: '000001', baseCalculo: n('1000.00'), quantidade: n(10), unidade: 'UN', ...campos })
  const comSeletivo = (codigo, grupo = {}) => ({ ...codigo, baseCalculo: undefined, impostoSeletivo: is(grupo) })
  const seletivo = (nome, data, codigo, grupo, campos = {}) =>
    geral(`seletivo ${nome} ${data}`, data, 'poa', { ...comSeletivo(codigo, grupo), ...campos })

  for (const [nbs, datas] of [
    ['101011100', ['2027-01-01', '2033-12-31', '2034-01-01']], ['101021200', ['2027-06-30', '2027-07-01', '2030-05-05']],
    ['101021100', ['2027-08-01']], ['101031000', ['2027-01-01']], ['101040000', ['2027-01-01']], ['101051200', ['2027-02-02']],
    ['101051100', ['2027-02-02']], ['101061100', ['2028-12-31', '2029-01-01', '2029-12-31', '2030-01-01']],
    ['114011100', ['2027-03-03', '2027-09-09']], ['118061000', ['2027-12-31', '2028-06-06', '2029-01-01']]
  ]) {
    for (const data of datas) seletivo(`NBS ${nbs}`, data, { nbs })
  }
  geral('seletivo NBS sem o grupo 2027-03-03', '2027-03-03', 'poa', { nbs: '101011100' })
  seletivo('NBS com ad valorem informado', '2027-03-03', { nbs: '101011100' }, {},
    { aliquotasNominais: { ...nominais, impostoSeletivo: { adValorem: n('1.2345') } } })
  seletivo('NBS com base quebrada', '2027-09-09', { nbs: '101021200' }, { baseCalculo: n('9999999.99') })

  for (const [ncm, datas, unidade] of [
    ['88026000', ['2027-03-03', '2029-03-03'], 'UN'], ['88021100', ['2027-06-30', '2027-07-01'], 'UN'],
    ['89031100', ['2027-03-03'], 'UN'], ['89032100', ['2027-12-31', '2028-01-01', '2029-01-01'], 'UN'],
    ['33030010', ['2027-06-30', '2027-07-01', '2029-01-01'], 'UN'], ['87032100', ['2027-12-31', '2028-01-01'], 'UN'],
    ['22030000', ['2027-03-03'], 'LT'], ['22019000', ['2027-03-03', '2029-03-03', '2030-03-03'], 'GL'],
    ['22011000', ['2028-12-31', '2029-03-03'], 'LT'], ['24021000', ['2027-06-30', '2027-07-01', '2033-12-31'], 'VN'],
    ['24022000', ['2027-12-31', '2028-01-01'], 'VN']
  ]) {
    for (const data of datas) seletivo(`NCM ${ncm}`, data, { ncm }, { unidade })
  }
  seletivo('ad rem com quantidade fracionada', '2027-07-01', { ncm: '24021000' }, { unidade: 'VN', quantidade: n('1250.0001') })
  seletivo('ad rem com unidade diferente da tabela', '2027-03-03', { ncm: '22019000' }, { unidade: 'UN', quantidade: n('0.3333') })
  seletivo('ad rem informado sobre o da tabela', '2027-03-03', { ncm: '22030000' }, { unidade: 'LT' },
    { aliquotasNominais: { ...nominais, impostoSeletivo: { adRem: n('0.9999') } } })
  seletivo('ad valorem informado mantém o ad rem da tabela', '2027-03-03', { ncm: '22030000' }, { unidade: 'LT' },
    { aliquotasNominais: { ...nominais, impostoSeletivo: { adValorem: n('4') } } })
  seletivo('com imposto informado', '2027-07-01', { ncm: '33030010' }, { impostoInformado: n('12.34') })
  geral('seletivo NCM sem o grupo 2027-07-01', '2027-07-01', 'poa', { ncm: '33030010' })
  geral('seletivo NCM sem o grupo antes da vigência', '2027-06-30', 'poa', { ncm: '33030010' })
  geral('seletivo NCM antes de 2027', '2026-12-31', 'poa', { ncm: '22019000' })

  for (const [nbs, cClassTrib, datas] of [
    ['115012000', '200043', ['2027-06-30', '2027-07-01']], ['123011100', '200029', ['2026-06-30', '2026-07-01']],
    ['122011100', '200028', ['2026-03-03']], ['122011200', '200028', ['2026-03-03']],
    ['111032100', '200039', ['2027-12-31', '2028-01-01']], ['111032200', '200039', ['2028-01-01']]
  ]) {
    for (const data of datas) geral(`exceção de NBS aplicável ${nbs} ${data}`, data, 'campinas', { cst: '200', cClassTrib, nbs })
  }

  observar('observar padrão próprio', '2026-08-03', 'poa', [{}, { cst: '200', cClassTrib: '200043', nbs: '115012000' }])
  observar('observar padrão negativo', '2026-08-03', 'rio', [{}, { cst: '410', cClassTrib: '410001' }])
  observar('observar padrão municipal negativo', '2026-08-03', 'salvador', [{}])
  observar('observar padrão em duplicidade', '2026-08-03', 'fortaleza', [{}])
  observar('observar setorial por NBS', '2026-08-03', 'sp',
    [{ cst: '010', cClassTrib: '010002', nbs: '126011000' }, { cst: '010', cClassTrib: '010002', nbs: '126012000' }])
  observar('observar exceção de NBS', '2027-08-03', 'sp', [{ cst: '200', cClassTrib: '200043', nbs: '115012000' }, {}])
  observar('observar seletivo ad valorem e ad rem', '2028-02-02', 'poa', [
    comSeletivo({ nbs: '101011100' }), comSeletivo({ ncm: '24022000' }, { unidade: 'VN' }), comSeletivo({ ncm: '22019000' }, { unidade: 'GL' }),
    comSeletivo({ ncm: '87032100' }), {}
  ])
  observar('observar seletivo com erros', '2028-02-02', 'poa', [
    comSeletivo({ nbs: '101031000' }), comSeletivo({ nbs: '101051100' }), { nbs: '101021200' }, comSeletivo({ ncm: '89032100' }),
    comSeletivo({ nbs: '101021100' })
  ])

  const pedagio = (nome, dataHora, origem, trechos, baseCalculo = '1000.00') => caso(`pedágio ${nome}`, rota.pedagio, {
    dataHoraEmissao: dataHora.includes('T') ? dataHora : `${dataHora}T12:00:00-03:00`,
    codigoMunicipioOrigem: lugar[origem][0],
    ufMunicipioOrigem: lugar[origem][1],
    cst: '000',
    cClassTrib: '000001',
    baseCalculo: n(baseCalculo),
    trechos: trechos.map(([local, extensao], i) => ({ numero: i + 1, municipio: lugar[local][0], uf: lugar[local][1], extensao: n(extensao) }))
  })
  const rodovia = [['poa', '10.5'], ['sp', '20'], ['bh', '7.25'], ['curitiba', '3.333']]
  for (const data of [
    '2026-03-01', '2026-04-15', '2026-07-01', '2027-01-01', '2027-06-30', '2027-07-01', '2027-09-01', '2028-06-06', '2029-01-01', '2029-07-01',
    '2030-03-03', '2032-03-03', '2033-12-31'
  ]) {
    pedagio(`rodovia ${data}`, data, 'poa', rodovia, '98765.43')
  }
  pedagio('rodovia na virada de semestre com fuso', '2027-06-30T23:59:59-03:00', 'poa', rodovia)
  pedagio('sem referência municipal em 2031', '2031-03-03', 'poa', rodovia)
  pedagio('sem referência em 2034', '2034-01-01', 'poa', rodovia)
  for (const [local, data] of [
    ['rio', '2026-05-05'], ['salvador', '2026-05-05'], ['fortaleza', '2026-05-05'], ['fortaleza', '2026-06-05'], ['brasilia', '2026-05-05'],
    ['manaus', '2026-05-05'], ['curitiba', '2028-05-05'], ['curitiba', '2029-05-05'], ['poa', '2028-05-05'], ['poa', '2029-05-05'],
    ['poa', '2033-05-05'], ['sp', '2029-06-30'], ['sp', '2029-07-01'], ['bh', '2030-05-05'], ['recife', '2030-05-05'], ['recife', '2032-05-05']
  ]) {
    pedagio(`${local} ${data}`, data, local, [[local, '1']])
  }
  pedagio('rateio entre entes próprios e de referência', '2026-08-08', 'recife',
    [['poa', '1'], ['caxias', '1'], ['sp', '1'], ['campinas', '1'], ['brasilia', '1'], ['manaus', '1'], ['recife', '1']], '0.07')

  const simples = (nome, data, itens, tpDoc = '62') => caso(`simples ${nome}`, assistido, {
    id: 'caso',
    versao: '2.0.0',
    data,
    tpDoc,
    CRT: '1',
    itens: itens.map((x, i) => ({
      numero: i + 1, cAtivSN: '06', baseCalculo: '1000.00', valorImpostoSeletivo: '0.00', pCBSSN: '7.6251', pIBSSN: '2.75', ...x
    }))
  })
  const naoAssistido = (nome, data, itens) => caso(`simples não assistido ${nome}`, `${assistido}/nao-assistido`, {
    id: 'caso',
    versao: '3.0.0',
    data,
    tpDoc: '91',
    opSimpNac: '3',
    regApIBSCBSSN: '1',
    regApTribSN: '1',
    aliquotasEfetivas: {
      fatorR: false,
      impedimentoSublimite: false,
      anexoIII: { pCBSSN: '7.6251', pIBSSN: '2.75', semRedistribuicaoISS: { pCBSSN: '7.6251', pIBSSN: '2.75' } },
      anexoV: { pCBSSN: '7.6251', pIBSSN: '2.75', semRedistribuicaoISS: { pCBSSN: '7.6251', pIBSSN: '2.75' } }
    },
    itens: itens.map((x, i) => ({ numero: i + 1, cAtivSN: '09', baseCalculo: '1000.00', tribISSQN: '1', tpRetISSQN: '1', ...x }))
  })
  for (const data of ['2027-06-30', '2027-07-01']) {
    simples(`exceção de NBS ${data}`, data, [{ cClassTrib: '200043', nbs: '115012000' }, { cClassTrib: '000001', nbs: '115012000' }])
  }
  for (const [data, cClassTrib, nbs] of [
    ['2027-06-30', '200043', '115012000'], ['2027-07-01', '200043', '115012000'], ['2027-07-01', '000001', '115012000'],
    ['2027-12-31', '200039', '111032100'], ['2028-01-01', '200039', '111032100'], ['2028-01-01', '200039', '111032200'],
    ['2027-03-03', '200028', '122011100'], ['2027-03-03', '200028', '122011200']
  ]) {
    naoAssistido(`exceção de NBS ${nbs} ${cClassTrib} ${data}`, data, [{ cClassTrib, nbs }])
  }
  return casos
}
