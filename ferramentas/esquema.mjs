const coluna = (tipo) => (nome) => ({ nome, tipo });

const inteiro = coluna("inteiro");
const texto = coluna("texto");
const decimal = coluna("decimal");
const booleano = coluna("booleano");
const data = coluna("data");

const vigencia = (prefixo) => ({ inicio: data(`${prefixo}_INICIO_VIGENCIA`), fim: data(`${prefixo}_FIM_VIGENCIA`) });

const tabela = (origem, colunas) => ({ origem, colunas });
const tabelaVigente = (origem, prefixo, colunas) => tabela(origem, { ...colunas, ...vigencia(prefixo) });

const fundamentacaoDaClassificacao = "FUNDAMENTACAO_CLASSIFICACAO JOIN FUNDAMENTACAO_LEGAL ON FDLG_ID = FDCL_FDLG_ID";

export const tabelasDoNucleo = {
  tributos: tabelaVigente("TRIBUTO", "TBTO", {
    id: inteiro("TBTO_ID"),
    sigla: texto("TBTO_SIGLA"),
    nome: texto("TBTO_NOME"),
    enteFederativo: texto("TBTO_ENTE_FEDERATIVO"),
  }),
  situacoesTributarias: tabelaVigente("SITUACAO_TRIBUTARIA", "SITR", {
    id: inteiro("SITR_ID"),
    cst: texto("SITR_CD"),
    gIBSCBS: booleano("SITR_IND_GIBSCBS"),
    gIBSCBSMono: booleano("SITR_IND_GIBSCBSMONO"),
    gRed: booleano("SITR_IND_GRED"),
    gDif: booleano("SITR_IND_GDIF"),
    gTransfCred: booleano("SITR_IND_GTRANSFCRED"),
    gCredPresIBSZFM: booleano("SITR_IND_GCREDPRESIBSZFM"),
    gAjusteCompet: booleano("SITR_IND_GAJUSTECOMPET"),
  }),
  tributosSituacoes: tabelaVigente("TRIBUTO_SITUACAO_TRIBUTARIA", "TRST", {
    id: inteiro("TRST_ID"),
    situacao: inteiro("TRST_SITR_ID"),
    tributo: inteiro("TRST_TBTO_ID"),
  }),
  classificacoes: tabelaVigente("CLASSIFICACAO_TRIBUTARIA", "CLTR", {
    id: inteiro("CLTR_ID"),
    codigo: texto("CLTR_CD"),
    situacao: inteiro("CLTR_SITR_ID"),
    tipoAliquota: texto("CLTR_TIPO_ALIQUOTA"),
    nomenclatura: texto("CLTR_NOMENCLATURA"),
    memoriaCalculo: texto("CLTR_MEMORIA_CALCULO"),
    gMonoPadrao: booleano("CLTR_IND_GMONOPADRAO"),
    gMonoReten: booleano("CLTR_IND_GMONORETEN"),
    gMonoRet: booleano("CLTR_IND_GMONORET"),
    gMonoDif: booleano("CLTR_IND_GMONODIF"),
    gCredPresOper: booleano("CLTR_IND_GCREDPRESOPER"),
    gEstornoCred: booleano("CLTR_IND_GESTORNOCRED"),
    apropriaCreditoCBS: booleano("CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS"),
    apropriaCreditoIBS: booleano("CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS"),
    creditoPresumidoFornecedor: booleano("CLTR_IN_CREDITO_PRESUMIDO_FORNECEDOR"),
    creditoPresumidoAdquirente: booleano("CLTR_IN_CREDITO_PRESUMIDO_ADQUIRENTE"),
    creditoOperacaoAntecedente: texto("CLTR_CREDITO_OPERACAO_ANTECEDENTE"),
    anexo: texto("CLTR_ANEXO"),
    tpRBSN: texto("CLTR_TPRBSN"),
  }),
  tratamentos: tabelaVigente("TRATAMENTO_TRIBUTARIO", "TRTR", {
    id: inteiro("TRTR_ID"),
    descricao: texto("TRTR_DESCRICAO"),
    aliquota: texto("TRTR_EXPRESSAO_ALIQUOTA"),
    aliquotaEfetiva: texto("TRTR_EXPRESSAO_ALIQUOTA_EFETIVA"),
    baseCalculo: texto("TRTR_EXPRESSAO_BASE_CALCULO"),
    tributoCalculado: texto("TRTR_EXPRESSAO_TRIBUTO_CALCULADO"),
    tributoDevido: texto("TRTR_EXPRESSAO_TRIBUTO_DEVIDO"),
    percentualDiferimento: texto("TRTR_EXPRESSAO_PERCENTUAL_DIFERIMENTO"),
    valorDiferimento: texto("TRTR_EXPRESSAO_VALOR_DIFERIMENTO"),
    incompativelComSuspensao: booleano("TRTR_IN_INCOMPATIVEL_COM_SUSPENSAO"),
    exigeTributacaoRegular: booleano("TRTR_IN_EXIGE_GRUPO_DESONERACAO"),
    possuiPercentualReducao: booleano("TRTR_IN_POSSUI_PERCENTUAL_REDUCAO"),
    possuiAjuste: booleano("TRTR_IN_POSSUI_AJUSTE"),
    possuiRedutor: booleano("TRTR_IN_POSSUI_REDUTOR"),
    possuiMonofasia: booleano("TRTR_IN_POSSUI_MONOFASIA"),
  }),
  tratamentosClassificacoes: tabelaVigente("TRATAMENTO_CLASSIFICACAO", "TRCL", {
    id: inteiro("TRCL_ID"),
    classificacao: inteiro("TRCL_CLTR_ID"),
    tratamento: inteiro("TRCL_TRTR_ID"),
  }),
  percentuaisReducao: tabelaVigente("PERCENTUAL_REDUCAO", "PERE", {
    id: inteiro("PERE_ID"),
    classificacao: inteiro("PERE_CLTR_ID"),
    tributo: inteiro("PERE_TBTO_ID"),
    valor: decimal("PERE_VALOR"),
  }),
  aliquotasReferencia: tabelaVigente("ALIQUOTA_REFERENCIA", "ALRE", {
    id: inteiro("ALRE_ID"),
    tributo: inteiro("ALRE_TBTO_ID"),
    valor: decimal("ALRE_VALOR"),
  }),
  aliquotasPadrao: tabelaVigente("ALIQUOTA_PADRAO", "ALPA", {
    id: inteiro("ALPA_ID"),
    referencia: inteiro("ALPA_ALRE_ID"),
    uf: inteiro("ALPA_UF_CD"),
    municipio: inteiro("ALPA_MUNI_CD"),
    valor: decimal("ALPA_VALOR"),
    formaAplicacao: texto("ALPA_FORMA_APLICACAO"),
  }),
  aliquotasAdValorem: tabelaVigente("ALIQUOTA_AD_VALOREM", "AADV", {
    id: inteiro("AADV_ID"),
    classificacao: inteiro("AADV_CLTR_ID"),
    tributo: inteiro("AADV_TBTO_ID"),
    valor: decimal("AADV_VALOR"),
  }),
  aliquotasAdValoremProduto: tabelaVigente("ALIQUOTA_AD_VALOREM_PRODUTO", "AAVP", {
    id: inteiro("AAVP_ID"),
    ncm: texto("AAVP_NCM_CD"),
    aliquota: inteiro("AAVP_AADV_ID"),
  }),
  excecoesAdValoremProduto: tabelaVigente("EXCECAO_AD_VALOREM_PRODUTO", "EAVP", {
    id: inteiro("EAVP_ID"),
    ncm: texto("EAVP_NCM_CD"),
    vinculo: inteiro("EAVP_AAVP_ID"),
  }),
  aliquotasAdValoremServico: tabelaVigente("ALIQUOTA_AD_VALOREM_SERVICO", "AAVS", {
    id: inteiro("AAVS_ID"),
    nbs: texto("AAVS_NBS_CD"),
    aliquota: inteiro("AAVS_AADV_ID"),
  }),
  excecoesAdValoremServico: tabelaVigente("EXCECAO_AD_VALOREM_SERVICO", "EAVS", {
    id: inteiro("EAVS_ID"),
    nbs: texto("EAVS_NBS_CD"),
    vinculo: inteiro("EAVS_AAVS_ID"),
  }),
  aliquotasAdRem: tabelaVigente("ALIQUOTA_AD_REM", "AARE", {
    id: inteiro("AARE_ID"),
    tributo: inteiro("AARE_TBTO_ID"),
    unidade: inteiro("AARE_UNMD_ID"),
    valor: decimal("AARE_VALOR"),
  }),
  aliquotasAdRemProduto: tabelaVigente("ALIQUOTA_AD_REM_PRODUTO", "AARP", {
    id: inteiro("AARP_ID"),
    ncm: texto("AARP_NCM_CD"),
    aliquota: inteiro("AARP_AARE_ID"),
  }),
  excecoesAdRemProduto: tabelaVigente("EXCECAO_AD_REM_PRODUTO", "EARP", {
    id: inteiro("EARP_ID"),
    ncm: texto("EARP_NCM_CD"),
    vinculo: inteiro("EARP_AARP_ID"),
  }),
  unidadesMedida: tabelaVigente("UNIDADE_MEDIDA", "UNMD", {
    id: inteiro("UNMD_ID"),
    sigla: texto("UNMD_SIGLA"),
  }),
  redutoresCompraGovernamental: tabelaVigente("REDUTOR_COMPRA_GOVERNAMENTAL", "RCGO", {
    id: inteiro("RCGO_ID"),
    valor: decimal("RCGO_VALOR"),
  }),
  transferenciasCbs: tabelaVigente("TRANSFERENCIA_CBS_ENTE_GOV", "TCEG", {
    id: inteiro("TCEG_ID"),
    valor: decimal("TCEG_VALOR"),
  }),
  ncm: tabelaVigente("NCM", "NCM", {
    codigo: texto("NCM_CD"),
  }),
  nbs: tabelaVigente("NBS", "NBS", {
    codigo: texto("NBS_CD"),
  }),
  ncmAplicavel: tabelaVigente("NCM_APLICAVEL", "NCMA", {
    id: inteiro("NCMA_ID"),
    classificacao: inteiro("NCMA_CLTR_ID"),
    ncm: texto("NCMA_NCM_CD"),
  }),
  excecoesNcmAplicavel: tabelaVigente("EXCECAO_NCM_APLICAVEL", "ENCM", {
    id: inteiro("ENCM_ID"),
    vinculo: inteiro("ENCM_NCMA_ID"),
    ncm: texto("ENCM_NCM_CD"),
  }),
  nbsAplicavel: tabelaVigente("NBS_APLICAVEL", "NBSA", {
    id: inteiro("NBSA_ID"),
    classificacao: inteiro("NBSA_CLTR_ID"),
    nbs: texto("NBSA_NBS_CD"),
  }),
  excecoesNbsAplicavel: tabelaVigente("EXCECAO_NBS_APLICAVEL", "ENBS", {
    id: inteiro("ENBS_ID"),
    vinculo: inteiro("ENBS_NBSA_ID"),
    nbs: texto("ENBS_NBS_CD"),
  }),
  tiposDfe: tabelaVigente("TIPO_DFE", "TPDF", {
    id: inteiro("TPDF_ID"),
    tipo: inteiro("TPDF_TIPO"),
    sigla: texto("TPDF_SIGLA"),
    permiteNcmZero: booleano("TPDF_B_PERMITE_NCM_ZERO"),
    possuiTratamento: booleano("TPDF_B_POSSUI_TRATAMENTO_CALCULADORA"),
  }),
  tiposDfeClassificacoes: tabelaVigente("TIPO_DFE_CLASSIFICACAO", "TDCL", {
    id: inteiro("TDCL_ID"),
    classificacao: inteiro("TDCL_CLTR_ID"),
    tipoDfe: inteiro("TDCL_TPDF_ID"),
  }),
  ufs: tabela("UF", {
    codigo: inteiro("UF_CD"),
    sigla: texto("UF_SIGLA"),
  }),
  municipios: tabela("MUNICIPIO", {
    codigo: inteiro("MUNI_CD"),
    uf: inteiro("MUNI_UF_CD"),
  }),
  fundamentacoes: tabelaVigente(fundamentacaoDaClassificacao, "FDCL", {
    id: inteiro("FDCL_ID"),
    classificacao: inteiro("FDCL_CLTR_ID"),
    fundamentacao: inteiro("FDCL_FDLG_ID"),
    textoCurto: texto("FDLG_TEXTO_CURTO"),
  }),
};

export const tabelasDoCatalogo = {
  ncm: tabela("NCM", {
    codigo: texto("NCM_CD"),
    inicio: data("NCM_INICIO_VIGENCIA"),
    descricao: texto("NCM_DESCRICAO"),
  }),
  nbs: tabela("NBS", {
    codigo: texto("NBS_CD"),
    inicio: data("NBS_INICIO_VIGENCIA"),
    descricao: texto("NBS_DESCRICAO"),
  }),
  municipios: tabela("MUNICIPIO", {
    codigo: inteiro("MUNI_CD"),
    nome: texto("MUNI_NOME"),
  }),
  ufs: tabela("UF", {
    codigo: inteiro("UF_CD"),
    nome: texto("UF_NOME"),
  }),
  situacoesTributarias: tabela("SITUACAO_TRIBUTARIA", {
    id: inteiro("SITR_ID"),
    descricao: texto("SITR_DESCRICAO"),
  }),
  classificacoes: tabela("CLASSIFICACAO_TRIBUTARIA", {
    id: inteiro("CLTR_ID"),
    descricao: texto("CLTR_DESCRICAO"),
  }),
  tiposDfe: tabela("TIPO_DFE", {
    id: inteiro("TPDF_ID"),
    descricao: texto("TPDF_DESCRICAO"),
  }),
  fundamentacaoLegal: tabela("FUNDAMENTACAO_LEGAL", {
    id: inteiro("FDLG_ID"),
    texto: texto("FDLG_TEXTO"),
    referencia: texto("FDLG_REFERENCIA_NORMATIVA"),
  }),
};

export const tabelasDoSimples = {
  atividades: { origem: "ATIVIDADE_SIMPLES_NACIONAL", prefixo: "ATSN" },
  enquadramentosRegime: { origem: "ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL", prefixo: "ERSN" },
  regimesApuracao: { origem: "REGIME_APURACAO_SIMPLES_NACIONAL", prefixo: "RASN" },
  situacoesIssParAliquota: { origem: "SITUACAO_ISS_PAR_ALIQUOTA_SIMPLES_NACIONAL", prefixo: "SIPA" },
  tiposDfeAtividades: { origem: "TIPO_DFE_ATIVIDADE_SIMPLES_NACIONAL", prefixo: "TDAS" },
  tiposDfeCalculo: { origem: "TIPO_DFE_CALCULO_SIMPLES_NACIONAL", prefixo: "TDCS" },
  tiposReceitaBruta: { origem: "TIPO_RECEITA_BRUTA_SIMPLES_NACIONAL", prefixo: "TRBS" },
  transicoesAliquotaCompraGov: { origem: "TRANSICAO_ALIQUOTA_COMPRA_GOV_SIMPLES_NACIONAL", prefixo: "TACG" },
};
