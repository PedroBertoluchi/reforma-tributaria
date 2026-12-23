using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Saída do cálculo de pedágio.</summary>
public sealed record PedagioCalculado
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string CClassTrib { get; init; } = "";

    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string Cst { get; init; } = "";

    /// <summary>Data e hora de emissão.</summary>
    [JsonPropertyName("dataHoraEmissao")]
    public string DataHoraEmissao { get; init; } = "";

    /// <summary>Extensão total.</summary>
    [JsonPropertyName("extensaoTotal")]
    public DecimalExato ExtensaoTotal { get; init; }

    /// <summary>Município de origem.</summary>
    [JsonPropertyName("municipioOrigem")]
    public long MunicipioOrigem { get; init; }

    /// <summary>Totais.</summary>
    [JsonPropertyName("total")]
    public TotaisDoPedagio Total { get; init; } = new();

    /// <summary>Trechos calculados.</summary>
    [JsonPropertyName("trechos")]
    public IReadOnlyList<TrechoCalculado> Trechos { get; init; } = [];

    /// <summary>UF de origem.</summary>
    [JsonPropertyName("ufMunicipioOrigem")]
    public string UfMunicipioOrigem { get; init; } = "";
}

/// <summary>Totais do pedágio.</summary>
public sealed record TotaisDoPedagio
{
    /// <summary>CBS.</summary>
    [JsonPropertyName("cbsTotal")]
    public ValoresDoPedagio CbsTotal { get; init; } = new();

    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("ibsEstadualTotal")]
    public ValoresDoPedagio IbsEstadualTotal { get; init; } = new();

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("ibsMunicipalTotal")]
    public ValoresDoPedagio IbsMunicipalTotal { get; init; } = new();
}

/// <summary>Valores totais de um tributo no pedágio.</summary>
public sealed record ValoresDoPedagio
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public string BaseCalculo { get; init; } = "";

    /// <summary>Valor apurado.</summary>
    [JsonPropertyName("valorApurado")]
    public string ValorApurado { get; init; } = "";

    /// <summary>Valor devido.</summary>
    [JsonPropertyName("valorDevido")]
    public string ValorDevido { get; init; } = "";

    /// <summary>Valor do tributo.</summary>
    [JsonPropertyName("valorTributo")]
    public string ValorTributo { get; init; } = "";
}

/// <summary>Trecho calculado.</summary>
public sealed record TrechoCalculado
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }

    /// <summary>CBS.</summary>
    [JsonPropertyName("cbs")]
    public TributoDoTrecho Cbs { get; init; } = new();

    /// <summary>Extensão.</summary>
    [JsonPropertyName("extensaoTrecho")]
    public DecimalExato ExtensaoTrecho { get; init; }

    /// <summary>IBS estadual.</summary>
    [JsonPropertyName("ibsEstadual")]
    public TributoDoTrecho IbsEstadual { get; init; } = new();

    /// <summary>IBS municipal.</summary>
    [JsonPropertyName("ibsMunicipal")]
    public TributoDoTrecho IbsMunicipal { get; init; } = new();

    /// <summary>Município.</summary>
    [JsonPropertyName("municipio")]
    public long Municipio { get; init; }

    /// <summary>Número do trecho.</summary>
    [JsonPropertyName("numero")]
    public long Numero { get; init; }

    /// <summary>UF.</summary>
    [JsonPropertyName("uf")]
    public string? Uf { get; init; }
}

/// <summary>Tributo de um trecho.</summary>
public sealed record TributoDoTrecho
{
    /// <summary>Alíquota.</summary>
    [JsonPropertyName("aliquota")]
    public DecimalExato Aliquota { get; init; }

    /// <summary>Alíquota efetiva.</summary>
    [JsonPropertyName("aliquotaEfetiva")]
    public DecimalExato AliquotaEfetiva { get; init; }

    /// <summary>Valor calculado.</summary>
    [JsonPropertyName("tributoCalculado")]
    public DecimalExato TributoCalculado { get; init; }
}
