using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Saída do cálculo de pedágio.</summary>
public sealed record PedagioCalculado
{
    /// <summary>Valor do pedágio sobre o qual incidem CBS e IBS.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string CClassTrib { get; init; } = "";

    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string Cst { get; init; } = "";

    /// <summary>Momento da emissão, que define as alíquotas vigentes.</summary>
    [JsonPropertyName("dataHoraEmissao")]
    public string DataHoraEmissao { get; init; } = "";

    /// <summary>Soma das extensões, na unidade usada nos trechos.</summary>
    [JsonPropertyName("extensaoTotal")]
    public DecimalExato ExtensaoTotal { get; init; }

    /// <summary>Código IBGE do município onde o percurso começa.</summary>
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
    /// <summary>Valor do pedágio sobre o qual o tributo incide.</summary>
    [JsonPropertyName("baseCalculo")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato BaseCalculo { get; init; }

    /// <summary>Soma das parcelas rateadas entre os trechos.</summary>
    [JsonPropertyName("valorApurado")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato ValorApurado { get; init; }

    /// <summary>Montante a recolher, igual ao apurado.</summary>
    [JsonPropertyName("valorDevido")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato ValorDevido { get; init; }

    /// <summary>Montante a destacar no documento, igual ao apurado.</summary>
    [JsonPropertyName("valorTributo")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato ValorTributo { get; init; }
}

/// <summary>Trecho calculado.</summary>
public sealed record TrechoCalculado
{
    /// <summary>Valor total do pedágio, repetido em todos os trechos; o rateio aparece em cada tributo.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }

    /// <summary>Contribuição federal que cabe ao trecho.</summary>
    [JsonPropertyName("cbs")]
    public TributoDoTrecho Cbs { get; init; } = new();

    /// <summary>Extensão.</summary>
    [JsonPropertyName("extensaoTrecho")]
    public DecimalExato ExtensaoTrecho { get; init; }

    /// <summary>Parcela estadual do IBS que cabe ao trecho.</summary>
    [JsonPropertyName("ibsEstadual")]
    public TributoDoTrecho IbsEstadual { get; init; } = new();

    /// <summary>Parcela municipal do IBS que cabe ao trecho.</summary>
    [JsonPropertyName("ibsMunicipal")]
    public TributoDoTrecho IbsMunicipal { get; init; } = new();

    /// <summary>Código IBGE do município atravessado.</summary>
    [JsonPropertyName("municipio")]
    public long Municipio { get; init; }

    /// <summary>Número do trecho.</summary>
    [JsonPropertyName("numero")]
    public long Numero { get; init; }

    /// <summary>Sigla da UF do município atravessado.</summary>
    [JsonPropertyName("uf")]
    public string? Uf { get; init; }
}

/// <summary>Tributo de um trecho.</summary>
public sealed record TributoDoTrecho
{
    /// <summary>Percentual vigente no local.</summary>
    [JsonPropertyName("aliquota")]
    public DecimalExato Aliquota { get; init; }

    /// <summary>Percentual proporcional à fração do percurso que o trecho representa.</summary>
    [JsonPropertyName("aliquotaEfetiva")]
    public DecimalExato AliquotaEfetiva { get; init; }

    /// <summary>Valor calculado.</summary>
    [JsonPropertyName("tributoCalculado")]
    public DecimalExato TributoCalculado { get; init; }
}
