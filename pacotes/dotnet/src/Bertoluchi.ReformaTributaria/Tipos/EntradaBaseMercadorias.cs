using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Valores para a base de CBS e IBS sobre mercadorias.</summary>
public sealed record EntradaBaseCbsIbsMercadorias
{
    /// <summary>Ano do fato gerador.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Valor do bem.</summary>
    [JsonPropertyName("valorBem")]
    public DecimalExato? ValorBem { get; init; }

    /// <summary>Ajustes e acréscimos.</summary>
    [JsonPropertyName("ajusteAcrescimos")]
    public DecimalExato? AjusteAcrescimos { get; init; }

    /// <summary>Juros.</summary>
    [JsonPropertyName("juros")]
    public DecimalExato? Juros { get; init; }

    /// <summary>Multas.</summary>
    [JsonPropertyName("multas")]
    public DecimalExato? Multas { get; init; }

    /// <summary>Encargos.</summary>
    [JsonPropertyName("encargos")]
    public DecimalExato? Encargos { get; init; }

    /// <summary>Outros tributos.</summary>
    [JsonPropertyName("outrosTributos")]
    public DecimalExato? OutrosTributos { get; init; }

    /// <summary>Frete.</summary>
    [JsonPropertyName("frete")]
    public DecimalExato? Frete { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("impostoSeletivo")]
    public DecimalExato? ImpostoSeletivo { get; init; }

    /// <summary>Demais importâncias.</summary>
    [JsonPropertyName("demaisImportancias")]
    public DecimalExato? DemaisImportancias { get; init; }

    /// <summary>COSIP.</summary>
    [JsonPropertyName("cosip")]
    public DecimalExato? Cosip { get; init; }

    /// <summary>IPI.</summary>
    [JsonPropertyName("ipi")]
    public DecimalExato? Ipi { get; init; }

    /// <summary>Desconto incondicional.</summary>
    [JsonPropertyName("descontoIncondicional")]
    public DecimalExato? DescontoIncondicional { get; init; }

    /// <summary>PIS.</summary>
    [JsonPropertyName("pis")]
    public DecimalExato? Pis { get; init; }

    /// <summary>PIS de importação.</summary>
    [JsonPropertyName("pisImportacao")]
    public DecimalExato? PisImportacao { get; init; }

    /// <summary>COFINS.</summary>
    [JsonPropertyName("cofins")]
    public DecimalExato? Cofins { get; init; }

    /// <summary>COFINS de importação.</summary>
    [JsonPropertyName("cofinsImportacao")]
    public DecimalExato? CofinsImportacao { get; init; }

    /// <summary>ICMS.</summary>
    [JsonPropertyName("icms")]
    public DecimalExato? Icms { get; init; }

    /// <summary>ISS.</summary>
    [JsonPropertyName("iss")]
    public DecimalExato? Iss { get; init; }
}

/// <summary>Valores para a base do Imposto Seletivo sobre mercadorias.</summary>
public sealed record EntradaBaseSeletivoMercadorias
{
    /// <summary>Ano do fato gerador.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Valor do bem.</summary>
    [JsonPropertyName("valorBem")]
    public DecimalExato? ValorBem { get; init; }

    /// <summary>Ajustes e acréscimos.</summary>
    [JsonPropertyName("ajusteAcrescimos")]
    public DecimalExato? AjusteAcrescimos { get; init; }

    /// <summary>Juros.</summary>
    [JsonPropertyName("juros")]
    public DecimalExato? Juros { get; init; }

    /// <summary>Multas.</summary>
    [JsonPropertyName("multas")]
    public DecimalExato? Multas { get; init; }

    /// <summary>Encargos.</summary>
    [JsonPropertyName("encargos")]
    public DecimalExato? Encargos { get; init; }

    /// <summary>Outros tributos.</summary>
    [JsonPropertyName("outrosTributos")]
    public DecimalExato? OutrosTributos { get; init; }

    /// <summary>Frete cobrado.</summary>
    [JsonPropertyName("freteCobrado")]
    public DecimalExato? FreteCobrado { get; init; }

    /// <summary>Demais importâncias.</summary>
    [JsonPropertyName("demaisImportancias")]
    public DecimalExato? DemaisImportancias { get; init; }

    /// <summary>COSIP.</summary>
    [JsonPropertyName("cosip")]
    public DecimalExato? Cosip { get; init; }

    /// <summary>IPI.</summary>
    [JsonPropertyName("ipi")]
    public DecimalExato? Ipi { get; init; }

    /// <summary>Desconto incondicional.</summary>
    [JsonPropertyName("descontoIncondicional")]
    public DecimalExato? DescontoIncondicional { get; init; }

    /// <summary>Bonificação.</summary>
    [JsonPropertyName("bonificacao")]
    public DecimalExato? Bonificacao { get; init; }

    /// <summary>Devolução de vendas.</summary>
    [JsonPropertyName("devolucaoVendas")]
    public DecimalExato? DevolucaoVendas { get; init; }

    /// <summary>ICMS.</summary>
    [JsonPropertyName("icms")]
    public DecimalExato? Icms { get; init; }

    /// <summary>ISS.</summary>
    [JsonPropertyName("iss")]
    public DecimalExato? Iss { get; init; }
}
