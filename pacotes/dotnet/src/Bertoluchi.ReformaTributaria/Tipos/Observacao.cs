using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Saída da observabilidade do regime geral.</summary>
public sealed record Observacao
{
    /// <summary>Dados da operação.</summary>
    [JsonPropertyName("oper")]
    public OperacaoDoRoc? Oper { get; init; }

    /// <summary>Itens observados.</summary>
    [JsonPropertyName("objetos")]
    public IReadOnlyList<ObjetoObservado> Objetos { get; init; } = [];

    /// <summary>Totais.</summary>
    [JsonPropertyName("total")]
    public TotalDoRoc? Total { get; init; }
}

/// <summary>Item observado, com estado e erros.</summary>
public sealed record ObjetoObservado
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("nObj")]
    public long NObj { get; init; }

    /// <summary>Se o item foi calculado, simulado ou recusado, e por que tipo de problema.</summary>
    [JsonPropertyName("estadoItem")]
    public EstadoDoItem EstadoItem { get; init; }

    /// <summary>Tributos calculados.</summary>
    [JsonPropertyName("tribCalc")]
    public TributosDoItem? TribCalc { get; init; }

    /// <summary>Erros do item.</summary>
    [JsonPropertyName("erros")]
    public IReadOnlyList<Violacao>? Erros { get; init; }
}

/// <summary>Violação apontada pelo motor.</summary>
public sealed record Violacao
{
    /// <summary>Endereço que descreve o problema.</summary>
    [JsonPropertyName("type")]
    public string Type { get; init; } = "";

    /// <summary>Título.</summary>
    [JsonPropertyName("title")]
    public string Title { get; init; } = "";

    /// <summary>Código.</summary>
    [JsonPropertyName("code")]
    public string Code { get; init; } = "";

    /// <summary>Caminho do campo.</summary>
    [JsonPropertyName("pointer")]
    public string Pointer { get; init; } = "";

    /// <summary>Detalhe.</summary>
    [JsonPropertyName("detail")]
    public string Detail { get; init; } = "";
}
