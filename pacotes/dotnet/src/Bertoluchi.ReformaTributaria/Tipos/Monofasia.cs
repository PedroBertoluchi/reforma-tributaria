using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Grupo gIBSCBSMono.</summary>
public sealed record GrupoMonofasia
{
    /// <summary>Monofasia padrão.</summary>
    [JsonPropertyName("gMonoPadrao")]
    public MonofasiaPadrao? GMonoPadrao { get; init; }

    /// <summary>Monofasia sujeita a retenção.</summary>
    [JsonPropertyName("gMonoReten")]
    public MonofasiaComRetencao? GMonoReten { get; init; }

    /// <summary>Monofasia retida anteriormente.</summary>
    [JsonPropertyName("gMonoRet")]
    public MonofasiaRetida? GMonoRet { get; init; }

    /// <summary>Diferimento.</summary>
    [JsonPropertyName("gMonoDif")]
    public DiferimentoDaMonofasia? GMonoDif { get; init; }

    /// <summary>Total de IBS do item.</summary>
    [JsonPropertyName("vTotIBSMonoItem")]
    public string VTotIBSMonoItem { get; init; } = "";

    /// <summary>Total de CBS do item.</summary>
    [JsonPropertyName("vTotCBSMonoItem")]
    public string VTotCBSMonoItem { get; init; } = "";
}

/// <summary>Monofasia padrão.</summary>
public sealed record MonofasiaPadrao
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMono")]
    public string QBCMono { get; init; } = "";

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBS")]
    public string AdRemIBS { get; init; } = "";

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBS")]
    public string AdRemCBS { get; init; } = "";

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMono")]
    public string VIBSMono { get; init; } = "";

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMono")]
    public string VCBSMono { get; init; } = "";
}

/// <summary>Monofasia sujeita a retenção.</summary>
public sealed record MonofasiaComRetencao
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMonoReten")]
    public string QBCMonoReten { get; init; } = "";

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBSReten")]
    [JsonConverter(typeof(TextoOuNumero))]
    public string AdRemIBSReten { get; init; } = "";

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMonoReten")]
    public string VIBSMonoReten { get; init; } = "";

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBSReten")]
    [JsonConverter(typeof(TextoOuNumero))]
    public string AdRemCBSReten { get; init; } = "";

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMonoReten")]
    public string VCBSMonoReten { get; init; } = "";
}

/// <summary>Monofasia retida anteriormente.</summary>
public sealed record MonofasiaRetida
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMonoRet")]
    public string QBCMonoRet { get; init; } = "";

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBSRet")]
    [JsonConverter(typeof(TextoOuNumero))]
    public string AdRemIBSRet { get; init; } = "";

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMonoRet")]
    public string VIBSMonoRet { get; init; } = "";

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBSRet")]
    [JsonConverter(typeof(TextoOuNumero))]
    public string AdRemCBSRet { get; init; } = "";

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMonoRet")]
    public string VCBSMonoRet { get; init; } = "";
}

/// <summary>Diferimento na monofasia.</summary>
public sealed record DiferimentoDaMonofasia
{
    /// <summary>Percentual do IBS.</summary>
    [JsonPropertyName("pDifIBS")]
    public string PDifIBS { get; init; } = "";

    /// <summary>Valor diferido do IBS.</summary>
    [JsonPropertyName("vIBSMonoDif")]
    public string VIBSMonoDif { get; init; } = "";

    /// <summary>Percentual da CBS.</summary>
    [JsonPropertyName("pDifCBS")]
    public string PDifCBS { get; init; } = "";

    /// <summary>Valor diferido da CBS.</summary>
    [JsonPropertyName("vCBSMonoDif")]
    public string VCBSMonoDif { get; init; } = "";
}
