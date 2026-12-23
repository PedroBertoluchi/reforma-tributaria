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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PRedutor { get; init; }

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

    /// <summary>Apuração do IBS e da CBS.</summary>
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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VBCIS { get; init; }

    /// <summary>Alíquota ad valorem.</summary>
    [JsonPropertyName("pIS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PIS { get; init; }

    /// <summary>Alíquota específica.</summary>
    [JsonPropertyName("pISEspec")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PISEspec { get; init; }

    /// <summary>Alíquota ad rem.</summary>
    [JsonPropertyName("adRemIS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? AdRemIS { get; init; }

    /// <summary>Unidade tributável.</summary>
    [JsonPropertyName("uTrib")]
    public string? UTrib { get; init; }

    /// <summary>Quantidade tributável.</summary>
    [JsonPropertyName("qTrib")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? QTrib { get; init; }

    /// <summary>Valor do imposto.</summary>
    [JsonPropertyName("vIS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIS { get; init; }

    /// <summary>Demonstração, por extenso, de como o imposto foi apurado.</summary>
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

    /// <summary>Demonstração, por extenso, do cálculo de cada tributo.</summary>
    [JsonPropertyName("memoriaCalculo")]
    public MemoriaDosTributos MemoriaCalculo { get; init; } = new();
}

/// <summary>Memória de cálculo por tributo.</summary>
public sealed record MemoriaDosTributos
{
    /// <summary>Texto da contribuição federal.</summary>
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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VBC { get; init; }

    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("gIBSUF")]
    public GrupoIbsUf GIBSUF { get; init; } = new();

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("gIBSMun")]
    public GrupoIbsMun GIBSMun { get; init; } = new();

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBS { get; init; }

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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PIBSUF { get; init; }

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSUF")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSUF { get; init; }
}

/// <summary>IBS municipal.</summary>
public sealed record GrupoIbsMun
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("pIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PIBSMun { get; init; }

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMun { get; init; }
}

/// <summary>CBS.</summary>
public sealed record GrupoCbs
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("pCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PCBS { get; init; }

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gDif")]
    public Diferimento? GDif { get; init; }

    /// <summary>Redução de alíquota.</summary>
    [JsonPropertyName("gRed")]
    public Reducao? GRed { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBS { get; init; }
}

/// <summary>Diferimento.</summary>
public sealed record Diferimento
{
    /// <summary>Percentual.</summary>
    [JsonPropertyName("pDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PDif { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDif { get; init; }
}

/// <summary>Redução de alíquota.</summary>
public sealed record Reducao
{
    /// <summary>Percentual de redução.</summary>
    [JsonPropertyName("pRedAliq")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PRedAliq { get; init; }

    /// <summary>Alíquota efetiva.</summary>
    [JsonPropertyName("pAliqEfet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqEfet { get; init; }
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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqEfetRegIBSUF { get; init; }

    /// <summary>Valor do IBS estadual.</summary>
    [JsonPropertyName("vTribRegIBSUF")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribRegIBSUF { get; init; }

    /// <summary>Alíquota do IBS municipal.</summary>
    [JsonPropertyName("pAliqEfetRegIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqEfetRegIBSMun { get; init; }

    /// <summary>Valor do IBS municipal.</summary>
    [JsonPropertyName("vTribRegIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribRegIBSMun { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pAliqEfetRegCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqEfetRegCBS { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vTribRegCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribRegCBS { get; init; }
}

/// <summary>Valores sem o redutor de compra governamental.</summary>
public sealed record TributacaoCompraGov
{
    /// <summary>Alíquota do IBS estadual.</summary>
    [JsonPropertyName("pAliqIBSUF")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqIBSUF { get; init; }

    /// <summary>Valor do IBS estadual.</summary>
    [JsonPropertyName("vTribIBSUF")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribIBSUF { get; init; }

    /// <summary>Alíquota do IBS municipal.</summary>
    [JsonPropertyName("pAliqIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqIBSMun { get; init; }

    /// <summary>Valor do IBS municipal.</summary>
    [JsonPropertyName("vTribIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribIBSMun { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pAliqCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PAliqCBS { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vTribCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTribCBS { get; init; }
}
