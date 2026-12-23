using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Operação do Simples Nacional.</summary>
public sealed record OperacaoDoSimples
{
    /// <summary>Identificador.</summary>
    [JsonPropertyName("id")]
    public string? Id { get; init; }

    /// <summary>Versão do leiaute.</summary>
    [JsonPropertyName("versao")]
    public string? Versao { get; init; }

    /// <summary>Data.</summary>
    [JsonPropertyName("data")]
    public string? Data { get; init; }

    /// <summary>Tipo do documento.</summary>
    [JsonPropertyName("tpDoc")]
    public string? TpDoc { get; init; }

    /// <summary>Código de regime tributário.</summary>
    [JsonPropertyName("CRT")]
    public string? CRT { get; init; }

    /// <summary>Regime de IBS e CBS.</summary>
    [JsonPropertyName("tpRegimeIBSCBS")]
    public string? TpRegimeIBSCBS { get; init; }

    /// <summary>Opção pelo Simples Nacional.</summary>
    [JsonPropertyName("opSimpNac")]
    public string? OpSimpNac { get; init; }

    /// <summary>Regime de apuração de IBS e CBS.</summary>
    [JsonPropertyName("regApIBSCBSSN")]
    public string? RegApIBSCBSSN { get; init; }

    /// <summary>Regime de apuração dos tributos.</summary>
    [JsonPropertyName("regApTribSN")]
    public string? RegApTribSN { get; init; }

    /// <summary>Tipo do ente comprador.</summary>
    [JsonPropertyName("tpEnteGov")]
    public string? TpEnteGov { get; init; }

    /// <summary>Alíquotas efetivas, no modo não assistido.</summary>
    [JsonPropertyName("aliquotasEfetivas")]
    public AliquotasEfetivas? AliquotasEfetivas { get; init; }

    /// <summary>Itens.</summary>
    [JsonPropertyName("itens")]
    public IReadOnlyList<ItemDoSimples>? Itens { get; init; }
}

/// <summary>Item do Simples Nacional.</summary>
public sealed record ItemDoSimples
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("numero")]
    public long? Numero { get; init; }

    /// <summary>Atividade.</summary>
    [JsonPropertyName("cAtivSN")]
    public string? CAtivSN { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string? CClassTrib { get; init; }

    /// <summary>Base de cálculo.</summary>
    [JsonPropertyName("baseCalculo")]
    public string? BaseCalculo { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("valorImpostoSeletivo")]
    public string? ValorImpostoSeletivo { get; init; }

    /// <summary>Código NCM.</summary>
    [JsonPropertyName("ncm")]
    public string? Ncm { get; init; }

    /// <summary>Código NBS.</summary>
    [JsonPropertyName("nbs")]
    public string? Nbs { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    public string? PIBSSN { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    public string? PCBSSN { get; init; }

    /// <summary>Tributação do ISSQN.</summary>
    [JsonPropertyName("tribISSQN")]
    public string? TribISSQN { get; init; }

    /// <summary>Retenção do ISSQN.</summary>
    [JsonPropertyName("tpRetISSQN")]
    public string? TpRetISSQN { get; init; }

    /// <summary>Benefício municipal.</summary>
    [JsonPropertyName("tpBM")]
    public string? TpBM { get; init; }
}

/// <summary>Alíquotas efetivas informadas no modo não assistido.</summary>
public sealed record AliquotasEfetivas
{
    /// <summary>Fator R.</summary>
    [JsonPropertyName("fatorR")]
    public bool? FatorR { get; init; }

    /// <summary>Impedimento por sublimite.</summary>
    [JsonPropertyName("impedimentoSublimite")]
    public bool? ImpedimentoSublimite { get; init; }

    /// <summary>Anexo I.</summary>
    [JsonPropertyName("anexoI")]
    public AnexoEfetivo? AnexoI { get; init; }

    /// <summary>Anexo II.</summary>
    [JsonPropertyName("anexoII")]
    public AnexoEfetivo? AnexoII { get; init; }

    /// <summary>Anexo III.</summary>
    [JsonPropertyName("anexoIII")]
    public AnexoEfetivo? AnexoIII { get; init; }

    /// <summary>Anexo IV.</summary>
    [JsonPropertyName("anexoIV")]
    public AnexoEfetivo? AnexoIV { get; init; }

    /// <summary>Anexo V.</summary>
    [JsonPropertyName("anexoV")]
    public AnexoEfetivo? AnexoV { get; init; }
}

/// <summary>Alíquotas efetivas de um anexo.</summary>
public sealed record AnexoEfetivo
{
    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    public string? PCBSSN { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    public string? PIBSSN { get; init; }

    /// <summary>Alíquotas sem redistribuição do ISS.</summary>
    [JsonPropertyName("semRedistribuicaoISS")]
    public ParEfetivo? SemRedistribuicaoISS { get; init; }
}

/// <summary>Par de alíquotas sem redistribuição do ISS.</summary>
public sealed record ParEfetivo
{
    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    public string? PCBSSN { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    public string? PIBSSN { get; init; }
}
