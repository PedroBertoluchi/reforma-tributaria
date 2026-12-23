using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Bases unificadas de NF-e e NFC-e.</summary>
public sealed record BaseUnificadaCalculada
{
    /// <summary>Avisos.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];

    /// <summary>Base do Imposto Seletivo.</summary>
    [JsonPropertyName("baseIS")]
    public DecimalExato BaseIS { get; init; }

    /// <summary>Base do regime geral.</summary>
    [JsonPropertyName("baseRG")]
    public DecimalExato BaseRG { get; init; }

    /// <summary>Base do Simples Nacional.</summary>
    [JsonPropertyName("baseSN")]
    public DecimalExato BaseSN { get; init; }
}

/// <summary>Bases unificadas de NFS-e.</summary>
public sealed record BaseNfseCalculada
{
    /// <summary>Avisos.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];

    /// <summary>Base do regime geral.</summary>
    [JsonPropertyName("baseRG")]
    public DecimalExato? BaseRG { get; init; }

    /// <summary>Base do Simples Nacional.</summary>
    [JsonPropertyName("baseSN")]
    public DecimalExato? BaseSN { get; init; }

    /// <summary>Erros de regra.</summary>
    [JsonPropertyName("erros")]
    public IReadOnlyList<ErroDaBase> Erros { get; init; } = [];
}

/// <summary>Erro de regra da base de NFS-e.</summary>
public sealed record ErroDaBase
{
    /// <summary>Código.</summary>
    [JsonPropertyName("codigo")]
    public string Codigo { get; init; } = "";

    /// <summary>Mensagem.</summary>
    [JsonPropertyName("mensagem")]
    public string Mensagem { get; init; } = "";
}

/// <summary>Base de cálculo sobre mercadorias.</summary>
public sealed record BaseMercadoriaCalculada
{
    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }
}
