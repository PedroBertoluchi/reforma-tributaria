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
    /// <summary>Data.</summary>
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

    /// <summary>Regime de apuração.</summary>
    [JsonPropertyName("regimeApuracao")]
    public string? RegimeApuracao { get; init; }
}

/// <summary>Resolução das alíquotas no modo não assistido.</summary>
public sealed record ResolucaoDasAliquotas
{
    /// <summary>Fator R.</summary>
    [JsonPropertyName("fatorR")]
    public bool? FatorR { get; init; }

    /// <summary>Impedimento por sublimite.</summary>
    [JsonPropertyName("indSublimite")]
    public bool IndSublimite { get; init; }

    /// <summary>Itens.</summary>
    [JsonPropertyName("itens")]
    public IReadOnlyList<ResolucaoDoItem> Itens { get; init; } = [];

    /// <summary>Avisos.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];
}

/// <summary>Resolução das alíquotas de um item.</summary>
public sealed record ResolucaoDoItem
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("numero")]
    public long Numero { get; init; }

    /// <summary>Atividade.</summary>
    [JsonPropertyName("cAtivSN")]
    public string? CAtivSN { get; init; }

    /// <summary>Anexo aplicado.</summary>
    [JsonPropertyName("anexoAplicado")]
    public string? AnexoAplicado { get; init; }

    /// <summary>Tipo de alíquota.</summary>
    [JsonPropertyName("tipoAliquota")]
    public string? TipoAliquota { get; init; }

    /// <summary>Regra aplicada.</summary>
    [JsonPropertyName("regraAliquota")]
    public string? RegraAliquota { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    public string? PIBSSN { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    public string? PCBSSN { get; init; }

    /// <summary>Motivo.</summary>
    [JsonPropertyName("motivo")]
    public string Motivo { get; init; } = "";

    /// <summary>Avisos.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];
}

/// <summary>Item calculado do Simples Nacional.</summary>
public sealed record ObjetoDoSimples
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("nObj")]
    public long NObj { get; init; }

    /// <summary>Estado do item.</summary>
    [JsonPropertyName("estadoItem")]
    public string EstadoItem { get; init; } = "";

    /// <summary>Motivo do estado.</summary>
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
    /// <summary>Código.</summary>
    [JsonPropertyName("codigo")]
    public string Codigo { get; init; } = "";

    /// <summary>Descrição.</summary>
    [JsonPropertyName("descricao")]
    public string Descricao { get; init; } = "";
}

/// <summary>Tributos do item do Simples Nacional.</summary>
public sealed record TributosDoSimples
{
    /// <summary>Receita bruta do item.</summary>
    [JsonPropertyName("vRBSNitem")]
    public string VRBSNitem { get; init; } = "";

    /// <summary>Tipo de receita.</summary>
    [JsonPropertyName("tpRBSN")]
    public long TpRBSN { get; init; }

    /// <summary>Descrição do tipo de receita.</summary>
    [JsonPropertyName("tpRBSNDescricao")]
    public string TpRBSNDescricao { get; init; } = "";

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBC")]
    public string? VBC { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    public string? PIBSSN { get; init; }

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSSN")]
    public string? VIBSSN { get; init; }

    /// <summary>IBS pendente ou suspenso.</summary>
    [JsonPropertyName("vIBSPendSusp")]
    public string? VIBSPendSusp { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    public string? PCBSSN { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSSN")]
    public string? VCBSSN { get; init; }

    /// <summary>CBS pendente ou suspensa.</summary>
    [JsonPropertyName("vCBSPendSusp")]
    public string? VCBSPendSusp { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("IS")]
    public SeletivoDoSimples? IS { get; init; }

    /// <summary>Total do item.</summary>
    [JsonPropertyName("totalItem")]
    public string? TotalItem { get; init; }

    /// <summary>Memória de cálculo.</summary>
    [JsonPropertyName("memoriaCalculo")]
    public MemoriaDoSimples? MemoriaCalculo { get; init; }
}

/// <summary>Imposto Seletivo informado no item.</summary>
public sealed record SeletivoDoSimples
{
    /// <summary>Valor.</summary>
    [JsonPropertyName("valor")]
    public string Valor { get; init; } = "";
}

/// <summary>Memória de cálculo do Simples Nacional.</summary>
public sealed record MemoriaDoSimples
{
    /// <summary>CBS.</summary>
    [JsonPropertyName("cbs")]
    public string Cbs { get; init; } = "";

    /// <summary>IBS.</summary>
    [JsonPropertyName("ibs")]
    public string? Ibs { get; init; }
}

/// <summary>Totais do Simples Nacional.</summary>
public sealed record TotalDoSimples
{
    /// <summary>Receita bruta total.</summary>
    [JsonPropertyName("vRBSNtot")]
    public string VRBSNtot { get; init; } = "";

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBC")]
    public string? VBC { get; init; }

    /// <summary>IBS total.</summary>
    [JsonPropertyName("vIBSSNtot")]
    public string? VIBSSNtot { get; init; }

    /// <summary>IBS pendente ou suspenso.</summary>
    [JsonPropertyName("vIBSSNtotPendSusp")]
    public string? VIBSSNtotPendSusp { get; init; }

    /// <summary>CBS total.</summary>
    [JsonPropertyName("vCBSSNtot")]
    public string? VCBSSNtot { get; init; }

    /// <summary>CBS pendente ou suspensa.</summary>
    [JsonPropertyName("vCBSSNtotPendSusp")]
    public string? VCBSSNtotPendSusp { get; init; }

    /// <summary>Imposto Seletivo total.</summary>
    [JsonPropertyName("totalIs")]
    public string? TotalIs { get; init; }

    /// <summary>Total dos tributos.</summary>
    [JsonPropertyName("totalTributos")]
    public string? TotalTributos { get; init; }
}
