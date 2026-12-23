using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Saída do regime geral.</summary>
public sealed record Roc
{
    /// <summary>Dados da operação.</summary>
    [JsonPropertyName("oper")]
    public OperacaoDoRoc? Oper { get; init; }

    /// <summary>Itens calculados.</summary>
    [JsonPropertyName("objetos")]
    public IReadOnlyList<ObjetoDoRoc> Objetos { get; init; } = [];

    /// <summary>Totais.</summary>
    [JsonPropertyName("total")]
    public TotalDoRoc Total { get; init; } = new();
}

/// <summary>Dados da operação na saída.</summary>
public sealed record OperacaoDoRoc
{
    /// <summary>Compra governamental.</summary>
    [JsonPropertyName("gCompraGov")]
    public CompraGovernamentalDoRoc? GCompraGov { get; init; }
}

/// <summary>Compra governamental na saída.</summary>
public sealed record CompraGovernamentalDoRoc
{
    /// <summary>Tipo do ente comprador.</summary>
    [JsonPropertyName("tpEnteGov")]
    public long TpEnteGov { get; init; }

    /// <summary>Percentual do redutor.</summary>
    [JsonPropertyName("pRedutor")]
    public string PRedutor { get; init; } = "";

    /// <summary>Tipo da operação com o ente.</summary>
    [JsonPropertyName("tpOperGov")]
    public long? TpOperGov { get; init; }
}

/// <summary>Item calculado.</summary>
public sealed record ObjetoDoRoc
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("nObj")]
    public long NObj { get; init; }

    /// <summary>Tributos do item.</summary>
    [JsonPropertyName("tribCalc")]
    public TributosDoItem TribCalc { get; init; } = new();

    /// <summary>Se usou alíquotas informadas.</summary>
    [JsonPropertyName("calculoSimulado")]
    public bool CalculoSimulado { get; init; }
}

/// <summary>Tributos do item.</summary>
public sealed record TributosDoItem
{
    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("IS")]
    public SeletivoCalculado? IS { get; init; }

    /// <summary>IBS e CBS.</summary>
    [JsonPropertyName("IBSCBS")]
    public IbsCbs IBSCBS { get; init; } = new();
}

/// <summary>Imposto Seletivo do item.</summary>
public sealed record SeletivoCalculado
{
    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("CSTIS")]
    public string CSTIS { get; init; } = "";

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTribIS")]
    public string CClassTribIS { get; init; } = "";

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBCIS")]
    public string VBCIS { get; init; } = "";

    /// <summary>Alíquota ad valorem.</summary>
    [JsonPropertyName("pIS")]
    public string? PIS { get; init; }

    /// <summary>Alíquota específica.</summary>
    [JsonPropertyName("pISEspec")]
    public string? PISEspec { get; init; }

    /// <summary>Alíquota ad rem.</summary>
    [JsonPropertyName("adRemIS")]
    public string? AdRemIS { get; init; }

    /// <summary>Unidade tributável.</summary>
    [JsonPropertyName("uTrib")]
    public string? UTrib { get; init; }

    /// <summary>Quantidade tributável.</summary>
    [JsonPropertyName("qTrib")]
    public string? QTrib { get; init; }

    /// <summary>Valor do imposto.</summary>
    [JsonPropertyName("vIS")]
    public string VIS { get; init; } = "";

    /// <summary>Memória de cálculo.</summary>
    [JsonPropertyName("memoriaCalculo")]
    public string MemoriaCalculo { get; init; } = "";
}

/// <summary>IBS e CBS do item.</summary>
public sealed record IbsCbs
{
    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("CST")]
    public string CST { get; init; } = "";

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string CClassTrib { get; init; } = "";

    /// <summary>Grupo de IBS e CBS.</summary>
    [JsonPropertyName("gIBSCBS")]
    public GrupoIbsCbs? GIBSCBS { get; init; }

    /// <summary>Grupo da monofasia.</summary>
    [JsonPropertyName("gIBSCBSMono")]
    public GrupoMonofasia? GIBSCBSMono { get; init; }

    /// <summary>Memória de cálculo.</summary>
    [JsonPropertyName("memoriaCalculo")]
    public MemoriaDosTributos MemoriaCalculo { get; init; } = new();
}

/// <summary>Memória de cálculo por tributo.</summary>
public sealed record MemoriaDosTributos
{
    /// <summary>CBS.</summary>
    [JsonPropertyName("cbs")]
    public string Cbs { get; init; } = "";

    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("ibsUF")]
    public string IbsUF { get; init; } = "";

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("ibsMun")]
    public string IbsMun { get; init; } = "";
}

/// <summary>Grupo gIBSCBS.</summary>
public sealed record GrupoIbsCbs
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBC")]
    public string VBC { get; init; } = "";

    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("gIBSUF")]
    public GrupoIbsUf GIBSUF { get; init; } = new();

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("gIBSMun")]
    public GrupoIbsMun GIBSMun { get; init; } = new();

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBS")]
    public string VIBS { get; init; } = "";

    /// <summary>CBS.</summary>
    [JsonPropertyName("gCBS")]
    public GrupoCbs GCBS { get; init; } = new();

    /// <summary>Tributação regular.</summary>
    [JsonPropertyName("gTribRegular")]
    public TributacaoRegularCalculada? GTribRegular { get; init; }

    /// <summary>Valores sem o redutor de compra governamental.</summary>
    [JsonPropertyName("gTribCompraGov")]
    public TributacaoCompraGov? GTribCompraGov { get; init; }
}

/// <summary>IBS estadual.</summary>
public sealed record GrupoIbsUf
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("pIBSUF")]
    public string PIBSUF { get; init; } = "";

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSUF")]
    public string VIBSUF { get; init; } = "";
}

/// <summary>IBS municipal.</summary>
public sealed record GrupoIbsMun
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("pIBSMun")]
    public string PIBSMun { get; init; } = "";

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSMun")]
    public string VIBSMun { get; init; } = "";
}

/// <summary>CBS.</summary>
public sealed record GrupoCbs
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("pCBS")]
    public string PCBS { get; init; } = "";

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vCBS")]
    public string VCBS { get; init; } = "";
}

/// <summary>Diferimento.</summary>
public sealed record Diferimento
{
    /// <summary>Percentual.</summary>
    [JsonPropertyName("pDif")]
    public string PDif { get; init; } = "";

    /// <summary>Valor.</summary>
    [JsonPropertyName("vDif")]
    public string VDif { get; init; } = "";
}

/// <summary>Redução de alíquota.</summary>
public sealed record Reducao
{
    /// <summary>Percentual de redução.</summary>
    [JsonPropertyName("pRedAliq")]
    public string PRedAliq { get; init; } = "";

    /// <summary>Alíquota efetiva.</summary>
    [JsonPropertyName("pAliqEfet")]
    public string PAliqEfet { get; init; } = "";
}

/// <summary>Tributação regular calculada.</summary>
public sealed record TributacaoRegularCalculada
{
    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("CSTReg")]
    public string CSTReg { get; init; } = "";

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTribReg")]
    public string CClassTribReg { get; init; } = "";

    /// <summary>Alíquota do IBS estadual.</summary>
    [JsonPropertyName("pAliqEfetRegIBSUF")]
    public string PAliqEfetRegIBSUF { get; init; } = "";

    /// <summary>Valor do IBS estadual.</summary>
    [JsonPropertyName("vTribRegIBSUF")]
    public string VTribRegIBSUF { get; init; } = "";

    /// <summary>Alíquota do IBS municipal.</summary>
    [JsonPropertyName("pAliqEfetRegIBSMun")]
    public string PAliqEfetRegIBSMun { get; init; } = "";

    /// <summary>Valor do IBS municipal.</summary>
    [JsonPropertyName("vTribRegIBSMun")]
    public string VTribRegIBSMun { get; init; } = "";

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pAliqEfetRegCBS")]
    public string PAliqEfetRegCBS { get; init; } = "";

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vTribRegCBS")]
    public string VTribRegCBS { get; init; } = "";
}

/// <summary>Valores sem o redutor de compra governamental.</summary>
public sealed record TributacaoCompraGov
{
    /// <summary>Alíquota do IBS estadual.</summary>
    [JsonPropertyName("pAliqIBSUF")]
    public string PAliqIBSUF { get; init; } = "";

    /// <summary>Valor do IBS estadual.</summary>
    [JsonPropertyName("vTribIBSUF")]
    public string VTribIBSUF { get; init; } = "";

    /// <summary>Alíquota do IBS municipal.</summary>
    [JsonPropertyName("pAliqIBSMun")]
    public string PAliqIBSMun { get; init; } = "";

    /// <summary>Valor do IBS municipal.</summary>
    [JsonPropertyName("vTribIBSMun")]
    public string VTribIBSMun { get; init; } = "";

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pAliqCBS")]
    public string PAliqCBS { get; init; } = "";

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vTribCBS")]
    public string VTribCBS { get; init; } = "";
}
