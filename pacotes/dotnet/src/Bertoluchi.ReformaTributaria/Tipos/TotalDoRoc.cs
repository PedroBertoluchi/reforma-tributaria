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
    public string VIS { get; init; } = "";
}

/// <summary>Total de IBS e CBS.</summary>
public sealed record TotalIbsCbs
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("vBCIBSCBS")]
    public string VBCIBSCBS { get; init; } = "";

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
    public string VIBS { get; init; } = "";

    /// <summary>Crédito presumido.</summary>
    [JsonPropertyName("vCredPres")]
    public string VCredPres { get; init; } = "";

    /// <summary>Crédito presumido com condição suspensiva.</summary>
    [JsonPropertyName("vCredPresCondSus")]
    public string VCredPresCondSus { get; init; } = "";
}

/// <summary>Total do IBS estadual.</summary>
public sealed record TotalIbsUf
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    public string VDif { get; init; } = "";

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    public string VDevTrib { get; init; } = "";

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSUF")]
    public string VIBSUF { get; init; } = "";
}

/// <summary>Total do IBS municipal.</summary>
public sealed record TotalIbsMun
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    public string VDif { get; init; } = "";

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    public string VDevTrib { get; init; } = "";

    /// <summary>Valor.</summary>
    [JsonPropertyName("vIBSMun")]
    public string VIBSMun { get; init; } = "";
}

/// <summary>Total da CBS.</summary>
public sealed record TotalCbs
{
    /// <summary>Diferido.</summary>
    [JsonPropertyName("vDif")]
    public string VDif { get; init; } = "";

    /// <summary>Devolvido.</summary>
    [JsonPropertyName("vDevTrib")]
    public string VDevTrib { get; init; } = "";

    /// <summary>Valor.</summary>
    [JsonPropertyName("vCBS")]
    public string VCBS { get; init; } = "";

    /// <summary>Crédito presumido.</summary>
    [JsonPropertyName("vCredPres")]
    public string VCredPres { get; init; } = "";

    /// <summary>Crédito presumido com condição suspensiva.</summary>
    [JsonPropertyName("vCredPresCondSus")]
    public string VCredPresCondSus { get; init; } = "";
}

/// <summary>Total da monofasia.</summary>
public sealed record TotalMonofasia
{
    /// <summary>IBS monofásico.</summary>
    [JsonPropertyName("vIBSMono")]
    public string VIBSMono { get; init; } = "";

    /// <summary>CBS monofásica.</summary>
    [JsonPropertyName("vCBSMono")]
    public string VCBSMono { get; init; } = "";

    /// <summary>IBS sujeito a retenção.</summary>
    [JsonPropertyName("vIBSMonoReten")]
    public string VIBSMonoReten { get; init; } = "";

    /// <summary>CBS sujeita a retenção.</summary>
    [JsonPropertyName("vCBSMonoReten")]
    public string VCBSMonoReten { get; init; } = "";

    /// <summary>IBS retido.</summary>
    [JsonPropertyName("vIBSMonoRet")]
    public string VIBSMonoRet { get; init; } = "";

    /// <summary>CBS retida.</summary>
    [JsonPropertyName("vCBSMonoRet")]
    public string VCBSMonoRet { get; init; } = "";
}
