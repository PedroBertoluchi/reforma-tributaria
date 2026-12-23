using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Operação do Simples Nacional.</summary>
[JsonNumberHandling(JsonNumberHandling.AllowReadingFromString)]
public sealed record OperacaoDoSimples
{
    /// <summary>Identificador.</summary>
    [JsonPropertyName("id")]
    public string? Id { get; init; }

    /// <summary>Versão do leiaute.</summary>
    [JsonPropertyName("versao")]
    public string? Versao { get; init; }

    /// <summary>Data do fato gerador (AAAA-MM-DD); obrigatória.</summary>
    [JsonPropertyName("data")]
    public string? Data { get; init; }

    /// <summary>Tipo do documento.</summary>
    [JsonPropertyName("tpDoc")]
    public long? TpDoc { get; init; }

    /// <summary>Código de regime tributário.</summary>
    [JsonPropertyName("CRT")]
    public long? CRT { get; init; }

    /// <summary>Regime de IBS e CBS.</summary>
    [JsonPropertyName("tpRegimeIBSCBS")]
    public long? TpRegimeIBSCBS { get; init; }

    /// <summary>Opção pelo Simples Nacional.</summary>
    [JsonPropertyName("opSimpNac")]
    public long? OpSimpNac { get; init; }

    /// <summary>Regime de apuração de IBS e CBS.</summary>
    [JsonPropertyName("regApIBSCBSSN")]
    public long? RegApIBSCBSSN { get; init; }

    /// <summary>Regime de apuração dos tributos.</summary>
    [JsonPropertyName("regApTribSN")]
    public long? RegApTribSN { get; init; }

    /// <summary>Tipo do ente comprador.</summary>
    [JsonPropertyName("tpEnteGov")]
    public long? TpEnteGov { get; init; }

    /// <summary>Alíquotas efetivas, no modo não assistido.</summary>
    [JsonPropertyName("aliquotasEfetivas")]
    public AliquotasEfetivas? AliquotasEfetivas { get; init; }

    /// <summary>Itens da operação: ao menos um e no máximo 2000, ou menos conforme o documento.</summary>
    [JsonPropertyName("itens")]
    public IReadOnlyList<ItemDoSimples>? Itens { get; init; }
}

/// <summary>Item do Simples Nacional.</summary>
[JsonConverter(typeof(ConversorDeItemDoSimples))]
public sealed record ItemDoSimples
{
    /// <summary>Número do item.</summary>
    public long? Numero { get; init; }

    /// <summary>Atividade.</summary>
    public string? CAtivSN { get; init; }

    /// <summary>Classificação tributária.</summary>
    public string? CClassTrib { get; init; }

    /// <summary>
    /// Base de cálculo (baseCalculo) em reais, com até 13 dígitos inteiros e 2 casas.
    /// </summary>
    public DecimalExato? BaseCalculo { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    public DecimalExato? ValorImpostoSeletivo { get; init; }

    /// <summary>Código NCM.</summary>
    public string? Ncm { get; init; }

    /// <summary>Código NBS.</summary>
    public string? Nbs { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    public DecimalExato? PIBSSN { get; init; }

    /// <summary>Alíquota da CBS.</summary>
    public DecimalExato? PCBSSN { get; init; }

    /// <summary>Tributação do ISSQN.</summary>
    public long? TribISSQN { get; init; }

    /// <summary>Retenção do ISSQN.</summary>
    public long? TpRetISSQN { get; init; }

    /// <summary>Benefício municipal.</summary>
    public long? TpBM { get; init; }
}

/// <summary>Alíquotas efetivas informadas no modo não assistido.</summary>
public sealed record AliquotasEfetivas
{
    /// <summary>Indicador do fator "r" (fatorR), exigido pelas atividades sujeitas a ele.</summary>
    [JsonPropertyName("fatorR")]
    public bool? FatorR { get; init; }

    /// <summary>Impedimento por sublimite.</summary>
    [JsonPropertyName("impedimentoSublimite")]
    public bool? ImpedimentoSublimite { get; init; }

    /// <summary>Alíquotas do Anexo I (anexoI).</summary>
    [JsonPropertyName("anexoI")]
    public AnexoEfetivo? AnexoI { get; init; }

    /// <summary>Alíquotas do Anexo II (anexoII).</summary>
    [JsonPropertyName("anexoII")]
    public AnexoEfetivo? AnexoII { get; init; }

    /// <summary>Alíquotas do Anexo III (anexoIII).</summary>
    [JsonPropertyName("anexoIII")]
    public AnexoEfetivo? AnexoIII { get; init; }

    /// <summary>Alíquotas do Anexo IV (anexoIV).</summary>
    [JsonPropertyName("anexoIV")]
    public AnexoEfetivo? AnexoIV { get; init; }

    /// <summary>Alíquotas do Anexo V (anexoV).</summary>
    [JsonPropertyName("anexoV")]
    public AnexoEfetivo? AnexoV { get; init; }
}

/// <summary>Alíquotas efetivas de um anexo.</summary>
public sealed record AnexoEfetivo
{
    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PCBSSN { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PIBSSN { get; init; }

    /// <summary>Alíquotas sem redistribuição do ISS.</summary>
    [JsonPropertyName("semRedistribuicaoISS")]
    public ParEfetivo? SemRedistribuicaoISS { get; init; }
}

/// <summary>Par de alíquotas sem redistribuição do ISS.</summary>
public sealed record ParEfetivo
{
    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("pCBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PCBSSN { get; init; }

    /// <summary>Alíquota do IBS.</summary>
    [JsonPropertyName("pIBSSN")]
    [JsonConverter(typeof(DecimalEmTexto))]
    public DecimalExato? PIBSSN { get; init; }
}
