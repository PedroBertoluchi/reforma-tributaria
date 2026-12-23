using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Operação de pedágio.</summary>
public sealed record OperacaoDePedagio
{
    /// <summary>Data e hora de emissão.</summary>
    [JsonPropertyName("dataHoraEmissao")]
    public string? DataHoraEmissao { get; init; }

    /// <summary>Município de origem.</summary>
    [JsonPropertyName("codigoMunicipioOrigem")]
    public long? CodigoMunicipioOrigem { get; init; }

    /// <summary>UF do município de origem.</summary>
    [JsonPropertyName("ufMunicipioOrigem")]
    public string? UfMunicipioOrigem { get; init; }

    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string? Cst { get; init; }

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato? BaseCalculo { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string? CClassTrib { get; init; }

    /// <summary>Trechos percorridos.</summary>
    [JsonPropertyName("trechos")]
    public IReadOnlyList<TrechoDePedagio> Trechos { get; init; } = [];
}

/// <summary>Trecho de rodovia em um município.</summary>
public sealed record TrechoDePedagio
{
    /// <summary>Número do trecho.</summary>
    [JsonPropertyName("numero")]
    public long? Numero { get; init; }

    /// <summary>Código IBGE do município.</summary>
    [JsonPropertyName("municipio")]
    public long? Municipio { get; init; }

    /// <summary>Sigla da UF.</summary>
    [JsonPropertyName("uf")]
    public string? Uf { get; init; }

    /// <summary>Extensão do trecho.</summary>
    [JsonPropertyName("extensao")]
    public DecimalExato? Extensao { get; init; }
}
