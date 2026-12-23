using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Bases unificadas de NF-e e NFC-e.</summary>
public sealed record BaseUnificadaCalculada
{
    /// <summary>Componentes informados que ficaram fora das bases, e por quê.</summary>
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
    /// <summary>Ressalvas que não impedem o cálculo.</summary>
    [JsonPropertyName("avisos")]
    public IReadOnlyList<string> Avisos { get; init; } = [];

    /// <summary>Base do regime geral.</summary>
    [JsonPropertyName("baseRG")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public DecimalExato? BaseRG { get; init; }

    /// <summary>Base do Simples Nacional.</summary>
    [JsonPropertyName("baseSN")]
    [JsonIgnore(Condition = JsonIgnoreCondition.Never)]
    public DecimalExato? BaseSN { get; init; }

    /// <summary>Erros de regra.</summary>
    [JsonPropertyName("erros")]
    public IReadOnlyList<ErroDaBase> Erros { get; init; } = [];
}

/// <summary>Erro de regra da base de NFS-e.</summary>
public sealed record ErroDaBase
{
    /// <summary>Identificador da regra da NFS-e violada, como E0436.</summary>
    [JsonPropertyName("codigo")]
    public string Codigo { get; init; } = "";

    /// <summary>Explicação da violação da regra da NFS-e.</summary>
    [JsonPropertyName("mensagem")]
    public string Mensagem { get; init; } = "";
}

/// <summary>Base de cálculo sobre mercadorias.</summary>
public sealed record BaseMercadoriaCalculada
{
    /// <summary>Valor tributável da operação, em reais.</summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato BaseCalculo { get; init; }
}
