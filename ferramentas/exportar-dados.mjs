import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { pathToFileURL } from 'node:url'
import { comparar, executar, gravar, gravarJson, ordenar, pastaFonte, pastaSaida, raiz, repositorios, sha256 } from './comum.mjs'
import { arquivos, constantes, enumeracao, excecao, literaisLancados, restricoes } from './java.mjs'

const geral = repositorios[0].nome
const simples = repositorios[1].nome

const vigencia = prefixo => ({ inicio: `d:${prefixo}_INICIO_VIGENCIA`, fim: `d:${prefixo}_FIM_VIGENCIA` })

const tabela = (nome, prefixo, colunas, comVigencia = true) => ({
  nome,
  colunas: { ...colunas, ...(comVigencia ? vigencia(prefixo) : {}) }
})

export const nucleo = {
  tributos: ['TRIBUTO', tabela('tributos', 'TBTO', { id: 'i:TBTO_ID', sigla: 't:TBTO_SIGLA', nome: 't:TBTO_NOME', enteFederativo: 't:TBTO_ENTE_FEDERATIVO' })],
  situacoesTributarias: ['SITUACAO_TRIBUTARIA', tabela('', 'SITR', {
    id: 'i:SITR_ID', cst: 't:SITR_CD', gIBSCBS: 'b:SITR_IND_GIBSCBS', gIBSCBSMono: 'b:SITR_IND_GIBSCBSMONO', gRed: 'b:SITR_IND_GRED',
    gDif: 'b:SITR_IND_GDIF', gTransfCred: 'b:SITR_IND_GTRANSFCRED', gCredPresIBSZFM: 'b:SITR_IND_GCREDPRESIBSZFM', gAjusteCompet: 'b:SITR_IND_GAJUSTECOMPET'
  })],
  tributosSituacoes: ['TRIBUTO_SITUACAO_TRIBUTARIA', tabela('', 'TRST', { id: 'i:TRST_ID', situacao: 'i:TRST_SITR_ID', tributo: 'i:TRST_TBTO_ID' })],
  classificacoes: ['CLASSIFICACAO_TRIBUTARIA', tabela('', 'CLTR', {
    id: 'i:CLTR_ID', codigo: 't:CLTR_CD', situacao: 'i:CLTR_SITR_ID', tipoAliquota: 't:CLTR_TIPO_ALIQUOTA', nomenclatura: 't:CLTR_NOMENCLATURA',
    memoriaCalculo: 't:CLTR_MEMORIA_CALCULO', gMonoPadrao: 'b:CLTR_IND_GMONOPADRAO', gMonoReten: 'b:CLTR_IND_GMONORETEN', gMonoRet: 'b:CLTR_IND_GMONORET',
    gMonoDif: 'b:CLTR_IND_GMONODIF', gCredPresOper: 'b:CLTR_IND_GCREDPRESOPER', gEstornoCred: 'b:CLTR_IND_GESTORNOCRED',
    apropriaCreditoCBS: 'b:CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS', apropriaCreditoIBS: 'b:CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS',
    creditoPresumidoFornecedor: 'b:CLTR_IN_CREDITO_PRESUMIDO_FORNECEDOR', creditoPresumidoAdquirente: 'b:CLTR_IN_CREDITO_PRESUMIDO_ADQUIRENTE',
    creditoOperacaoAntecedente: 't:CLTR_CREDITO_OPERACAO_ANTECEDENTE', anexo: 't:CLTR_ANEXO', tpRBSN: 't:CLTR_TPRBSN'
  })],
  tratamentos: ['TRATAMENTO_TRIBUTARIO', tabela('', 'TRTR', {
    id: 'i:TRTR_ID', descricao: 't:TRTR_DESCRICAO', aliquota: 't:TRTR_EXPRESSAO_ALIQUOTA', aliquotaEfetiva: 't:TRTR_EXPRESSAO_ALIQUOTA_EFETIVA',
    baseCalculo: 't:TRTR_EXPRESSAO_BASE_CALCULO', tributoCalculado: 't:TRTR_EXPRESSAO_TRIBUTO_CALCULADO', tributoDevido: 't:TRTR_EXPRESSAO_TRIBUTO_DEVIDO',
    percentualDiferimento: 't:TRTR_EXPRESSAO_PERCENTUAL_DIFERIMENTO', valorDiferimento: 't:TRTR_EXPRESSAO_VALOR_DIFERIMENTO',
    incompativelComSuspensao: 'b:TRTR_IN_INCOMPATIVEL_COM_SUSPENSAO', exigeTributacaoRegular: 'b:TRTR_IN_EXIGE_GRUPO_DESONERACAO',
    possuiPercentualReducao: 'b:TRTR_IN_POSSUI_PERCENTUAL_REDUCAO', possuiAjuste: 'b:TRTR_IN_POSSUI_AJUSTE', possuiRedutor: 'b:TRTR_IN_POSSUI_REDUTOR',
    possuiMonofasia: 'b:TRTR_IN_POSSUI_MONOFASIA'
  })],
  tratamentosClassificacoes: ['TRATAMENTO_CLASSIFICACAO', tabela('', 'TRCL', { id: 'i:TRCL_ID', classificacao: 'i:TRCL_CLTR_ID', tratamento: 'i:TRCL_TRTR_ID' })],
  percentuaisReducao: ['PERCENTUAL_REDUCAO', tabela('', 'PERE', { id: 'i:PERE_ID', classificacao: 'i:PERE_CLTR_ID', tributo: 'i:PERE_TBTO_ID', valor: 'n:PERE_VALOR' })],
  aliquotasReferencia: ['ALIQUOTA_REFERENCIA', tabela('', 'ALRE', { id: 'i:ALRE_ID', tributo: 'i:ALRE_TBTO_ID', valor: 'n:ALRE_VALOR' })],
  aliquotasPadrao: ['ALIQUOTA_PADRAO', tabela('', 'ALPA', {
    id: 'i:ALPA_ID', referencia: 'i:ALPA_ALRE_ID', uf: 'i:ALPA_UF_CD', municipio: 'i:ALPA_MUNI_CD', valor: 'n:ALPA_VALOR', formaAplicacao: 't:ALPA_FORMA_APLICACAO'
  })],
  aliquotasAdValorem: ['ALIQUOTA_AD_VALOREM', tabela('', 'AADV', { id: 'i:AADV_ID', classificacao: 'i:AADV_CLTR_ID', tributo: 'i:AADV_TBTO_ID', valor: 'n:AADV_VALOR' })],
  aliquotasAdValoremProduto: ['ALIQUOTA_AD_VALOREM_PRODUTO', tabela('', 'AAVP', { id: 'i:AAVP_ID', ncm: 't:AAVP_NCM_CD', aliquota: 'i:AAVP_AADV_ID' })],
  excecoesAdValoremProduto: ['EXCECAO_AD_VALOREM_PRODUTO', tabela('', 'EAVP', { id: 'i:EAVP_ID', ncm: 't:EAVP_NCM_CD', vinculo: 'i:EAVP_AAVP_ID' })],
  aliquotasAdValoremServico: ['ALIQUOTA_AD_VALOREM_SERVICO', tabela('', 'AAVS', { id: 'i:AAVS_ID', nbs: 't:AAVS_NBS_CD', aliquota: 'i:AAVS_AADV_ID' })],
  excecoesAdValoremServico: ['EXCECAO_AD_VALOREM_SERVICO', tabela('', 'EAVS', { id: 'i:EAVS_ID', nbs: 't:EAVS_NBS_CD', vinculo: 'i:EAVS_AAVS_ID' })],
  aliquotasAdRem: ['ALIQUOTA_AD_REM', tabela('', 'AARE', { id: 'i:AARE_ID', tributo: 'i:AARE_TBTO_ID', unidade: 'i:AARE_UNMD_ID', valor: 'n:AARE_VALOR' })],
  aliquotasAdRemProduto: ['ALIQUOTA_AD_REM_PRODUTO', tabela('', 'AARP', { id: 'i:AARP_ID', ncm: 't:AARP_NCM_CD', aliquota: 'i:AARP_AARE_ID' })],
  excecoesAdRemProduto: ['EXCECAO_AD_REM_PRODUTO', tabela('', 'EARP', { id: 'i:EARP_ID', ncm: 't:EARP_NCM_CD', vinculo: 'i:EARP_AARP_ID' })],
  unidadesMedida: ['UNIDADE_MEDIDA', tabela('', 'UNMD', { id: 'i:UNMD_ID', sigla: 't:UNMD_SIGLA' })],
  redutoresCompraGovernamental: ['REDUTOR_COMPRA_GOVERNAMENTAL', tabela('', 'RCGO', { id: 'i:RCGO_ID', valor: 'n:RCGO_VALOR' })],
  transferenciasCbs: ['TRANSFERENCIA_CBS_ENTE_GOV', tabela('', 'TCEG', { id: 'i:TCEG_ID', valor: 'n:TCEG_VALOR' })],
  ncm: ['NCM', tabela('', 'NCM', { codigo: 't:NCM_CD' })],
  nbs: ['NBS', tabela('', 'NBS', { codigo: 't:NBS_CD' })],
  ncmAplicavel: ['NCM_APLICAVEL', tabela('', 'NCMA', { id: 'i:NCMA_ID', classificacao: 'i:NCMA_CLTR_ID', ncm: 't:NCMA_NCM_CD' })],
  excecoesNcmAplicavel: ['EXCECAO_NCM_APLICAVEL', tabela('', 'ENCM', { id: 'i:ENCM_ID', vinculo: 'i:ENCM_NCMA_ID', ncm: 't:ENCM_NCM_CD' })],
  nbsAplicavel: ['NBS_APLICAVEL', tabela('', 'NBSA', { id: 'i:NBSA_ID', classificacao: 'i:NBSA_CLTR_ID', nbs: 't:NBSA_NBS_CD' })],
  excecoesNbsAplicavel: ['EXCECAO_NBS_APLICAVEL', tabela('', 'ENBS', { id: 'i:ENBS_ID', vinculo: 'i:ENBS_NBSA_ID', nbs: 't:ENBS_NBS_CD' })],
  tiposDfe: ['TIPO_DFE', tabela('', 'TPDF', {
    id: 'i:TPDF_ID', tipo: 'i:TPDF_TIPO', sigla: 't:TPDF_SIGLA', permiteNcmZero: 'b:TPDF_B_PERMITE_NCM_ZERO', possuiTratamento: 'b:TPDF_B_POSSUI_TRATAMENTO_CALCULADORA'
  })],
  tiposDfeClassificacoes: ['TIPO_DFE_CLASSIFICACAO', tabela('', 'TDCL', { id: 'i:TDCL_ID', classificacao: 'i:TDCL_CLTR_ID', tipoDfe: 'i:TDCL_TPDF_ID' })],
  ufs: ['UF', tabela('', 'UF', { codigo: 'i:UF_CD', sigla: 't:UF_SIGLA' }, false)],
  municipios: ['MUNICIPIO', tabela('', 'MUNI', { codigo: 'i:MUNI_CD', uf: 'i:MUNI_UF_CD' }, false)],
  fundamentacoes: ['FUNDAMENTACAO_CLASSIFICACAO JOIN FUNDAMENTACAO_LEGAL ON FDLG_ID = FDCL_FDLG_ID', tabela('', 'FDCL', {
    id: 'i:FDCL_ID', classificacao: 'i:FDCL_CLTR_ID', fundamentacao: 'i:FDCL_FDLG_ID', textoCurto: 't:FDLG_TEXTO_CURTO'
  })]
}

const tabelasSimples = {
  atividades: ['ATIVIDADE_SIMPLES_NACIONAL', 'ATSN'],
  enquadramentosRegime: ['ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL', 'ERSN'],
  regimesApuracao: ['REGIME_APURACAO_SIMPLES_NACIONAL', 'RASN'],
  situacoesIssParAliquota: ['SITUACAO_ISS_PAR_ALIQUOTA_SIMPLES_NACIONAL', 'SIPA'],
  tiposDfeAtividades: ['TIPO_DFE_ATIVIDADE_SIMPLES_NACIONAL', 'TDAS'],
  tiposDfeCalculo: ['TIPO_DFE_CALCULO_SIMPLES_NACIONAL', 'TDCS'],
  tiposReceitaBruta: ['TIPO_RECEITA_BRUTA_SIMPLES_NACIONAL', 'TRBS'],
  transicoesAliquotaCompraGov: ['TRANSICAO_ALIQUOTA_COMPRA_GOV_SIMPLES_NACIONAL', 'TACG']
}

function converter(tipo, v) {
  if (v === null || v === undefined) return null
  if (tipo === 'b') return v === 1 || v === 'S' || v === '1' || v === 'true'
  if (tipo === 'd') return String(v).slice(0, 10)
  if (tipo === 'i') return Number(v)
  return String(v)
}

export function extrair(banco, origem, colunas) {
  const nomes = Object.keys(colunas)
  const selecao = nomes.map((n, i) => {
    const [tipo, coluna] = colunas[n].split(':')
    return `${tipo === 'n' ? `CAST(${coluna} AS TEXT)` : coluna} AS c${i}`
  })
  const linhas = banco.prepare(`SELECT ${selecao.join(', ')} FROM ${origem}`).all()
    .map(l => nomes.map((n, i) => converter(colunas[n].split(':')[0], l[`c${i}`])))
  linhas.sort((a, b) => {
    for (let i = 0; i < a.length; i++) {
      const r = typeof a[i] === 'number' && typeof b[i] === 'number' ? a[i] - b[i] : comparar(String(a[i]), String(b[i]))
      if (r) return r
    }
    return 0
  })
  return { colunas: nomes, linhas }
}

function colunasDe(banco, origem, prefixo) {
  return Object.fromEntries(banco.prepare(`PRAGMA table_info("${origem}")`).all().map(c => {
    const nome = c.name.replace(`${prefixo}_`, '').toLowerCase().replace(/_(.)/g, (_, l) => l.toUpperCase())
    const tipo = /_VIGENCIA$/.test(c.name) ? 'd' : /_(IN|B)_/.test(c.name) ? 'b'
      : /_(VALOR|FATOR|FATOR_RECEITA)$/.test(c.name) ? 'n' : /INT/i.test(c.type) ? 'i' : 't'
    return [nome.replace(/^(inicio|fim)Vigencia$/, '$1'), `${tipo}:${c.name}`]
  }))
}

function regrasGerais(enumeracoes) {
  const base = 'api/model/input'
  const entradas = [
    'OperacaoInput', 'ItemOperacaoInput', 'ImpostoSeletivoInput', 'TributacaoRegularInput', 'CompraGovernamentalInput',
    'AliquotasNominaisInput', 'AliquotasNominaisImpostoSeletivo', 'pedagio/PedagioInput', 'pedagio/TrechoPedagioInput',
    'basecalculo/BaseCalculoUnificadaInput', 'basecalculo/ComponentesBaseCalculoInput', 'basecalculo/BaseCalculoUnificadaNfseInput',
    'basecalculo/DocumentoAjusteNfseInput', 'basecalculo/LocacaoNfseInput', 'basecalculo/BaseCalculoCibsInput', 'basecalculo/BaseCalculoISMercadoriasInput'
  ]
  const comConstantes = [
    'shared/util/ArredondamentoUtils.java',
    'domain/service/calculotributo/CalculoCbsIbsService.java',
    'domain/service/ProcessamentoItemService.java',
    'domain/service/NomenclaturaService.java',
    'domain/service/basecalculo/BaseCalculoService.java',
    'domain/service/basecalculo/BaseCalculoUnificadaNfseService.java',
    'domain/model/enumeration/SiglasDFeEnum.java'
  ]
  const nome = c => c.split('/').at(-1).replace('.java', '')
  return {
    enumeracoes,
    constantes: Object.fromEntries(comConstantes.map(c => [nome(c), constantes(geral, c)])),
    entradas: Object.fromEntries(entradas.map(e => [nome(e), restricoes(geral, `${base}/${e}.java`)]))
  }
}

function enumeracoesDe(projeto, pastas) {
  return Object.fromEntries(pastas.flatMap(p => p.endsWith('.java') ? [p] : arquivos(projeto, p))
    .map(c => [c.split('/').at(-1).replace('.java', ''), enumeracao(projeto, c)]))
}

function statusDe(classe, classes) {
  for (let c = classe; c; c = classes[c]?.pai) {
    if (c === 'ValidacaoException') return 422
    if (c === 'CampoInvalidoException' || c === 'EstruturaInconsistenteException') return 400
    if (c === 'EntidadeNaoEncontradaException' || c === 'PlataformaDownloadNaoEncontradaException') return 404
  }
  return 500
}

function errosGerais() {
  const classes = Object.fromEntries(arquivos(geral, 'domain/service/exception').map(c => {
    const e = excecao(geral, c)
    return [e.classe, { pai: e.pai, mensagens: e.mensagens }]
  }))
  for (const [classe, dados] of Object.entries(classes)) dados.status = statusDe(classe, classes)
  const problemas = enumeracao(geral, 'api/exceptionhandler/enumeration/ProblemType.java').map(p => {
    const [codigo, campo, estado] = p.codigoErro ?? p.argumentos?.[3] ?? []
    return {
      excecao: (p.classeErro ?? p.argumentos[0]).replace('.class', ''),
      titulo: p.titulo ?? p.argumentos[1],
      caminho: p.path ?? p.argumentos[2],
      codigo: codigo ?? null,
      campo: campo ?? null,
      estado: estado?.split('.').at(-1) ?? null,
      descricao: p.descricao ?? null
    }
  })
  const lancadas = arquivos(geral, 'domain').concat(arquivos(geral, 'api/model'), arquivos(geral, 'config/serializer'))
    .flatMap(c => literaisLancados(geral, c).map(l => ({ origem: c.split('/').at(-1).replace('.java', ''), ...l })))
  return { excecoes: classes, problemas, mensagensDeRegra: lancadas }
}

function exportarNucleo(banco) {
  const enumeracoes = enumeracoesDe(geral, [
    'api/model/input/basecalculo/enumeration', 'api/model/input/calculadora/enumeration', 'domain/model/enumeration',
    'api/exceptionhandler/enumeration/CodigoValidacao.java'
  ])
  const tabelas = Object.fromEntries(Object.entries(nucleo).map(([chave, [origem, t]]) => [chave, extrair(banco, origem, t.colunas)]))
  return { tabelas, regras: regrasGerais(enumeracoes), erros: errosGerais() }
}

function exportarSimples(banco) {
  const base = 'api/simplesnacional'
  const tabelas = Object.fromEntries(Object.entries(tabelasSimples)
    .map(([chave, [origem, prefixo]]) => [chave, extrair(banco, origem, colunasDe(banco, origem, prefixo))]))
  const comConstantes = arquivos(simples, `${base}/service`).concat(arquivos(simples, 'api/atividadesimples/service'))
  const lancadas = arquivos(simples, base).concat(arquivos(simples, 'api/atividadesimples'))
    .flatMap(c => literaisLancados(simples, c).map(l => ({ origem: c.split('/').at(-1).replace('.java', ''), ...l })))
  return {
    tabelas,
    regras: {
      enumeracoes: enumeracoesDe(simples, [`${base}/enumeration`, `${base}/exceptionhandler/enumeration`, 'api/atividadesimples/dto/ModoFatorR.java']),
      constantes: Object.fromEntries(comConstantes.map(c => [c.split('/').at(-1).replace('.java', ''), constantes(simples, c)])
        .filter(([, v]) => Object.keys(v).length))
    },
    erros: { mensagensDeRegra: lancadas }
  }
}

function exportarCatalogo(banco) {
  const ler = (origem, colunas) => extrair(banco, origem, colunas)
  return {
    ncm: ler('NCM', { codigo: 't:NCM_CD', inicio: 'd:NCM_INICIO_VIGENCIA', descricao: 't:NCM_DESCRICAO' }),
    nbs: ler('NBS', { codigo: 't:NBS_CD', inicio: 'd:NBS_INICIO_VIGENCIA', descricao: 't:NBS_DESCRICAO' }),
    municipios: ler('MUNICIPIO', { codigo: 'i:MUNI_CD', nome: 't:MUNI_NOME' }),
    ufs: ler('UF', { codigo: 'i:UF_CD', nome: 't:UF_NOME' }),
    situacoesTributarias: ler('SITUACAO_TRIBUTARIA', { id: 'i:SITR_ID', descricao: 't:SITR_DESCRICAO' }),
    classificacoes: ler('CLASSIFICACAO_TRIBUTARIA', { id: 'i:CLTR_ID', descricao: 't:CLTR_DESCRICAO' }),
    tiposDfe: ler('TIPO_DFE', { id: 'i:TPDF_ID', descricao: 't:TPDF_DESCRICAO' }),
    fundamentacaoLegal: ler('FUNDAMENTACAO_LEGAL', { id: 'i:FDLG_ID', texto: 't:FDLG_TEXTO', referencia: 't:FDLG_REFERENCIA_NORMATIVA' })
  }
}

export function gravarVersao() {
  const banco = new DatabaseSync(join(pastaSaida, 'calculadora-pro.db'), { readOnly: true })
  const base = banco.prepare('SELECT VRBD_VERSAO_BASE_DADO v, VRBD_DATA d FROM VERSAO_BASE_DADO ORDER BY VRBD_ID DESC LIMIT 1').get()
  banco.close()
  const versaoDoPom = nome => readFileSync(join(pastaFonte, nome, 'pom.xml'), 'utf8')
    .replace(/<parent>[\s\S]*?<\/parent>/, '').match(/<version>([^<]+)<\/version>/)[1]
  const listados = ['catalogo', 'nucleo', 'simples'].map(nome => `dados/${nome}.json`)
  gravar(join(raiz, 'dados/versao.json'), JSON.stringify(ordenar({
    motor: versaoDoPom(geral),
    motorSimples: versaoDoPom(simples),
    base: base.v,
    dataBase: String(base.d).slice(0, 10),
    repositorios: repositorios.map(r => {
      const [commit, data] = executar('git', ['-C', join(pastaFonte, r.nome), 'log', '-1', '--format=%H %cs']).split(' ')
      return { nome: r.nome, url: r.url, commit, data }
    }),
    arquivos: Object.fromEntries(listados.map(f => [f, sha256(join(raiz, f))]))
  }), null, 2) + '\n')
}

export function exportarDados() {
  const banco = new DatabaseSync(join(pastaSaida, 'calculadora-pro.db'), { readOnly: true })
  gravarJson(join(raiz, 'dados/nucleo.json'), exportarNucleo(banco))
  gravarJson(join(raiz, 'dados/catalogo.json'), exportarCatalogo(banco))
  gravarJson(join(raiz, 'dados/simples.json'), exportarSimples(banco))
  banco.close()
  gravarVersao()
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) exportarDados()
