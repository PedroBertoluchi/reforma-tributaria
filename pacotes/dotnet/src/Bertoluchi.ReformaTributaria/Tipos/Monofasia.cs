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
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTotIBSMonoItem { get; init; }

    /// <summary>Total de CBS do item.</summary>
    [JsonPropertyName("vTotCBSMonoItem")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VTotCBSMonoItem { get; init; }
}

/// <summary>Monofasia padrão.</summary>
public sealed record MonofasiaPadrao
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMono")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato QBCMono { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemIBS { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemCBS { get; init; }

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMono")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMono { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMono")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMono { get; init; }
}

/// <summary>Monofasia sujeita a retenção.</summary>
public sealed record MonofasiaComRetencao
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMonoReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato QBCMonoReten { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBSReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemIBSReten { get; init; }

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMonoReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMonoReten { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBSReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemCBSReten { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMonoReten")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMonoReten { get; init; }
}

/// <summary>Monofasia retida anteriormente.</summary>
public sealed record MonofasiaRetida
{
    /// <summary>Quantidade tributada.</summary>
    [JsonPropertyName("qBCMonoRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato QBCMonoRet { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("adRemIBSRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemIBSRet { get; init; }

    /// <summary>Valor do IBS.</summary>
    [JsonPropertyName("vIBSMonoRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMonoRet { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("adRemCBSRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato AdRemCBSRet { get; init; }

    /// <summary>Valor da CBS.</summary>
    [JsonPropertyName("vCBSMonoRet")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMonoRet { get; init; }
}

/// <summary>Diferimento na monofasia.</summary>
public sealed record DiferimentoDaMonofasia
{
    /// <summary>Percentual do IBS.</summary>
    [JsonPropertyName("pDifIBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PDifIBS { get; init; }

    /// <summary>Valor diferido do IBS.</summary>
    [JsonPropertyName("vIBSMonoDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VIBSMonoDif { get; init; }

    /// <summary>Percentual da CBS.</summary>
    [JsonPropertyName("pDifCBS")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato PDifCBS { get; init; }

    /// <summary>Valor diferido da CBS.</summary>
    [JsonPropertyName("vCBSMonoDif")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato VCBSMonoDif { get; init; }
}
