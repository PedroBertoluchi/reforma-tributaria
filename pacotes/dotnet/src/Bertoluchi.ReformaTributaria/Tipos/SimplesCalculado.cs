using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Saída do Simples Nacional.</summary>
public sealed record SimplesCalculado
{
    /// <summary>Dados da operação.</summary>
    [JsonPropertyName("oper")]
    public OperacaoDoSimplesCalculada Oper { get; init; } = new();

    /// <summary>Como as alíquotas foram resolvidas.</summary>
    [JsonPropertyName("resolucaoAliquotas")]
    public ResolucaoDasAliquotas? ResolucaoAliquotas { get; init; }

    /// <summary>Itens calculados.</summary>
    [JsonPropertyName("objetos")]
    public IReadOnlyList<ObjetoDoSimples> Objetos { get; init; } = [];

    /// <summary>Totais.</summary>
    [JsonPropertyName("total")]
    public TotalDoSimples? Total { get; init; }
}

/// <summary>Dados da operação do Simples Nacional.</summary>
public sealed record OperacaoDoSimplesCalculada
{
    /// <summary>Data do fato gerador usada na apuração.</summary>
    [JsonPropertyName("data")]
    public string? Data { get; init; }

    /// <summary>Tipo do documento.</summary>
    [JsonPropertyName("tpDoc")]
    public string? TpDoc { get; init; }

    /// <summary>Código de regime tributário.</summary>
    [JsonPropertyName("CRT")]
    public string? CRT { get; init; }

    /// <summary>Regime de IBS e CBS.</summary>
    [JsonPropertyName("tpRegimeIBSCBS")]
    public string? TpRegimeIBSCBS { get; init; }

    /// <summary>Opção pelo Simples Nacional.</summary>
    [JsonPropertyName("opSimpNac")]
    public string? OpSimpNac { get; init; }

    /// <summary>Regime de apuração de IBS e CBS.</summary>
    [JsonPropertyName("regApIBSCBSSN")]
    public string? RegApIBSCBSSN { get; init; }

    /// <summary>Regime de apuração dos tributos.</summary>
    [JsonPropertyName("regApTribSN")]
    public string? RegApTribSN { get; init; }

    /// <summary>Tipo do ente comprador.</summary>
    [JsonPropertyName("tpEnteGov")]
    public string? TpEnteGov { get; init; }

    /// <summary>Código do regime de apuração em que o contribuinte foi enquadrado; só na NFS-e.</summary>
    [JsonPropertyName("regimeApuracao")]
    public string? RegimeApuracao { get; init; }
}

/// <summary>Resolução das alíquotas no modo não assistido.</summary>
public sealed record ResolucaoDasAliquotas
{
    /// <summary>Fator "r" usado para escolher entre o Anexo III e o V.</summary>
    [JsonPropertyName("fatorR")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public bool? FatorR { get; init; }

    /// <summary>Impedimento por sublimite.</summary>
    [JsonPropertyName("indSublimite")]
    public bool IndSublimite { get; init; }

    /// <summary>Resultado de cada item.</summary>
    [JsonPropertyName("itens")]
    public IReadOnlyList<ResolucaoDoItem> Itens { get; init; } = [];

    /// <summary>Divergências entre o regime informado e a linha de alíquotas, que não impedem o cálculo.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];
}

/// <summary>Resolução das alíquotas de um item.</summary>
public sealed record ResolucaoDoItem
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("numero")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public long? Numero { get; init; }

    /// <summary>Atividade.</summary>
    [JsonPropertyName("cAtivSN")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public string? CAtivSN { get; init; }

    /// <summary>Anexo do Simples Nacional de onde saiu a alíquota do item.</summary>
    [JsonPropertyName("anexoAplicado")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public string? AnexoAplicado { get; init; }

    /// <summary>Como a alíquota foi escolhida em relação à redistribuição do ISS.</summary>
    [JsonPropertyName("tipoAliquota")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public string? TipoAliquota { get; init; }

    /// <summary>Regra aplicada.</summary>
    [JsonPropertyName("regraAliquota")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public string? RegraAliquota { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PIBSSN { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PCBSSN { get; init; }

    /// <summary>Por que a alíquota do item foi ou não resolvida.</summary>
    [JsonPropertyName("motivo")]
    public string Motivo { get; init; } = "";

    /// <summary>Ressalvas do item que não impedem o cálculo.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];
}

/// <summary>Item calculado do Simples Nacional.</summary>
public sealed record ObjetoDoSimples
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("nObj")]
    public long NObj { get; init; }

    /// <summary>Indica se o item foi calculado ou por que não foi.</summary>
    [JsonPropertyName("estadoItem")]
    public EstadoDoItem EstadoItem { get; init; }

    /// <summary>Motivo de o item não ter sido calculado.</summary>
    [JsonPropertyName("motivoEstado")]
    public MotivoDoEstado? MotivoEstado { get; init; }

    /// <summary>Tributos calculados.</summary>
    [JsonPropertyName("tribCalc")]
    public TributosDoSimples? TribCalc { get; init; }

    /// <summary>Erros do item.</summary>
    [JsonPropertyName("erros")]
    public IReadOnlyList<Violacao>? Erros { get; init; }
}

/// <summary>Motivo do estado do item.</summary>
public sealed record MotivoDoEstado
{
    /// <summary>Código do motivo, como CATIVSN_AUSENTE.</summary>
    [JsonPropertyName("codigo")]
    public string Codigo { get; init; } = "";

    /// <summary>Explicação do motivo, por extenso.</summary>
    [JsonPropertyName("descricao")]
    public string Descricao { get; init; } = "";
}

/// <summary>Tributos do item do Simples Nacional.</summary>
public sealed record TributosDoSimples
{
    /// <summary>Receita bruta do item.</summary>
    [JsonPropertyName("vRBSNitem")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VRBSNitem { get; init; }

    /// <summary>Tipo de receita.</summary>
    [JsonPropertyName("tpRBSN")]
    public long TpRBSN { get; init; }

    /// <summary>Descrição do tipo de receita.</summary>
    [JsonPropertyName("tpRBSNDescricao")]
    public string TpRBSNDescricao { get; init; } = "";

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBC")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VBC { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PIBSSN { get; init; }

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VIBSSN { get; init; }

    /// <summary>IBS pendente ou suspenso.</summary>
    [JsonPropertyName("vIBSPendSusp")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VIBSPendSusp { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PCBSSN { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VCBSSN { get; init; }

    /// <summary>CBS pendente ou suspensa.</summary>
    [JsonPropertyName("vCBSPendSusp")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VCBSPendSusp { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("IS")]
    public SeletivoDoSimples? IS { get; init; }

    /// <summary>Soma dos tributos do item.</summary>
    [JsonPropertyName("totalItem")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? TotalItem { get; init; }

    /// <summary>Demonstração, por extenso, de como os tributos do item foram apurados.</summary>
    [JsonPropertyName("memoriaCalculo")]
    public MemoriaDoSimples? MemoriaCalculo { get; init; }
}

/// <summary>Imposto Seletivo informado no item.</summary>
public sealed record SeletivoDoSimples
{
    /// <summary>Valor devido do tributo no item.</summary>
    [JsonPropertyName("valor")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato Valor { get; init; }
}

/// <summary>Memória de cálculo do Simples Nacional.</summary>
public sealed record MemoriaDoSimples
{
    /// <summary>Apuração da CBS.</summary>
    [JsonPropertyName("cbs")]
    public string Cbs { get; init; } = "";

    /// <summary>Apuração do IBS.</summary>
    [JsonPropertyName("ibs")]
    public string? Ibs { get; init; }
}

/// <summary>Totais do Simples Nacional.</summary>
public sealed record TotalDoSimples
{
    /// <summary>Receita bruta total.</summary>
    [JsonPropertyName("vRBSNtot")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VRBSNtot { get; init; }

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBC")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VBC { get; init; }

    /// <summary>IBS total.</summary>
    [JsonPropertyName("vIBSSNtot")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VIBSSNtot { get; init; }

    /// <summary>IBS pendente ou suspenso.</summary>
    [JsonPropertyName("vIBSSNtotPendSusp")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VIBSSNtotPendSusp { get; init; }

    /// <summary>CBS total.</summary>
    [JsonPropertyName("vCBSSNtot")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VCBSSNtot { get; init; }

    /// <summary>CBS pendente ou suspensa.</summary>
    [JsonPropertyName("vCBSSNtotPendSusp")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? VCBSSNtotPendSusp { get; init; }

    /// <summary>Imposto Seletivo total.</summary>
    [JsonPropertyName("totalIs")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? TotalIs { get; init; }

    /// <summary>Soma dos tributos de todos os itens.</summary>
    [JsonPropertyName("totalTributos")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? TotalTributos { get; init; }
}
