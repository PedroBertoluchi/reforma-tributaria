using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Totais da operação.</summary>
public sealed record TotalDoRoc
{
    /// <summary>Totais por tributo.</summary>
    [JsonPropertyName("tribCalc")]
    public TotaisDosTributos TribCalc { get; init; } = new();
}

/// <summary>Totais por tributo.</summary>
public sealed record TotaisDosTributos
{
    /// <summary>Total do Imposto Seletivo.</summary>
    [JsonPropertyName("ISTot")]
    public TotalSeletivo? ISTot { get; init; }

    /// <summary>Total de IBS e CBS.</summary>
    [JsonPropertyName("IBSCBSTot")]
    public TotalIbsCbs IBSCBSTot { get; init; } = new();
}

/// <summary>Total do Imposto Seletivo.</summary>
public sealed record TotalSeletivo
{
    /// <summary>Valor.</summary>
    [JsonPropertyName("vIS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIS { get; init; }
}

/// <summary>Total de IBS e CBS.</summary>
public sealed record TotalIbsCbs
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBCIBSCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VBCIBSCBS { get; init; }

    /// <summary>Total do IBS.</summary>
    [JsonPropertyName("gIBS")]
    public TotalIbs GIBS { get; init; } = new();

    /// <summary>Total da CBS.</summary>
    [JsonPropertyName("gCBS")]
    public TotalCbs GCBS { get; init; } = new();

    /// <summary>Total da monofasia.</summary>
    [JsonPropertyName("gMono")]
    public TotalMonofasia GMono { get; init; } = new();
}

/// <summary>Total do IBS.</summary>
public sealed record TotalIbs
{
    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("gIBSUF")]
    public TotalIbsUf GIBSUF { get; init; } = new();

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("gIBSMun")]
    public TotalIbsMun GIBSMun { get; init; } = new();

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBS { get; init; }

    /// <summary>Crédito presumido.</summary>
    [JsonPropertyName("vCredPres")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCredPres { get; init; }

    /// <summary>Crédito presumido com condição suspensiva.</summary>
    [JsonPropertyName("vCredPresCondSus")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCredPresCondSus { get; init; }
}

/// <summary>Total do IBS estadual.</summary>
public sealed record TotalIbsUf
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDif { get; init; }

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDevTrib { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSUF")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSUF { get; init; }
}

/// <summary>Total do IBS municipal.</summary>
public sealed record TotalIbsMun
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDif { get; init; }

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDevTrib { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSMun")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMun { get; init; }
}

/// <summary>Total da CBS.</summary>
public sealed record TotalCbs
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDif { get; init; }

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VDevTrib { get; init; }

    /// <summary>Valor.</summary>
    [JsonPropertyName("vCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBS { get; init; }

    /// <summary>Crédito presumido.</summary>
    [JsonPropertyName("vCredPres")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCredPres { get; init; }

    /// <summary>Crédito presumido com condição suspensiva.</summary>
    [JsonPropertyName("vCredPresCondSus")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCredPresCondSus { get; init; }
}

/// <summary>Total da monofasia.</summary>
public sealed record TotalMonofasia
{
    /// <summary>IBS monofásico.</summary>
    [JsonPropertyName("vIBSMono")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMono { get; init; }

    /// <summary>CBS monofásica.</summary>
    [JsonPropertyName("vCBSMono")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMono { get; init; }

    /// <summary>IBS sujeito a retenção.</summary>
    [JsonPropertyName("vIBSMonoReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMonoReten { get; init; }

    /// <summary>CBS sujeita a retenção.</summary>
    [JsonPropertyName("vCBSMonoReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMonoReten { get; init; }

    /// <summary>IBS retido.</summary>
    [JsonPropertyName("vIBSMonoRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMonoRet { get; init; }

    /// <summary>CBS retida.</summary>
    [JsonPropertyName("vCBSMonoRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMonoRet { get; init; }
}
