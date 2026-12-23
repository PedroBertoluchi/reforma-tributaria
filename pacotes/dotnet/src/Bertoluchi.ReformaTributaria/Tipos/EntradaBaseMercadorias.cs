using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Valores para a base de CBS e IBS sobre mercadorias.</summary>
public sealed record EntradaBaseCbsIbsMercadorias
{
    /// <summary>Ano do fato gerador, de 2026 em diante; obrigatório.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Valor do bem (valorBem), em reais.</summary>
    [JsonPropertyName("valorBem")]
    public DecimalExato? ValorBem { get; init; }

    /// <summary>Ajustes e acréscimos.</summary>
    [JsonPropertyName("ajusteAcrescimos")]
    public DecimalExato? AjusteAcrescimos { get; init; }

    /// <summary>Juros, em reais, componente da base de CBS e IBS.</summary>
    [JsonPropertyName("juros")]
    public DecimalExato? Juros { get; init; }

    /// <summary>Multas, em reais, componente da base de CBS e IBS.</summary>
    [JsonPropertyName("multas")]
    public DecimalExato? Multas { get; init; }

    /// <summary>Encargos, em reais, componente da base de CBS e IBS.</summary>
    [JsonPropertyName("encargos")]
    public DecimalExato? Encargos { get; init; }

    /// <summary>Outros tributos (outrosTributos), em reais.</summary>
    [JsonPropertyName("outrosTributos")]
    public DecimalExato? OutrosTributos { get; init; }

    /// <summary>Frete, em reais, componente da base de CBS e IBS.</summary>
    [JsonPropertyName("frete")]
    public DecimalExato? Frete { get; init; }

    /// <summary>Imposto Seletivo (impostoSeletivo), em reais.</summary>
    [JsonPropertyName("impostoSeletivo")]
    public DecimalExato? ImpostoSeletivo { get; init; }

    /// <summary>Demais importâncias (demaisImportancias), em reais.</summary>
    [JsonPropertyName("demaisImportancias")]
    public DecimalExato? DemaisImportancias { get; init; }

    /// <summary>COSIP, em reais.</summary>
    [JsonPropertyName("cosip")]
    public DecimalExato? Cosip { get; init; }

    /// <summary>IPI, em reais.</summary>
    [JsonPropertyName("ipi")]
    public DecimalExato? Ipi { get; init; }

    /// <summary>Desconto incondicional (descontoIncondicional), em reais.</summary>
    [JsonPropertyName("descontoIncondicional")]
    public DecimalExato? DescontoIncondicional { get; init; }

    /// <summary>PIS, em reais; de 2027 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("pis")]
    public DecimalExato? Pis { get; init; }

    /// <summary>PIS Importação (pisImportacao), em reais; de 2027 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("pisImportacao")]
    public DecimalExato? PisImportacao { get; init; }

    /// <summary>COFINS, em reais; de 2027 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("cofins")]
    public DecimalExato? Cofins { get; init; }

    /// <summary>COFINS Importação (cofinsImportacao), em reais; de 2027 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("cofinsImportacao")]
    public DecimalExato? CofinsImportacao { get; init; }

    /// <summary>ICMS, em reais; de 2033 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("icms")]
    public DecimalExato? Icms { get; init; }

    /// <summary>ISS, em reais; de 2033 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("iss")]
    public DecimalExato? Iss { get; init; }
}

/// <summary>Valores para a base do Imposto Seletivo sobre mercadorias.</summary>
public sealed record EntradaBaseSeletivoMercadorias
{
    /// <summary>Ano do fato gerador, de 2027 em diante; obrigatório.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Valor do bem (valorBem), em reais.</summary>
    [JsonPropertyName("valorBem")]
    public DecimalExato? ValorBem { get; init; }

    /// <summary>Ajustes e acréscimos.</summary>
    [JsonPropertyName("ajusteAcrescimos")]
    public DecimalExato? AjusteAcrescimos { get; init; }

    /// <summary>Juros, em reais, componente da base do Imposto Seletivo.</summary>
    [JsonPropertyName("juros")]
    public DecimalExato? Juros { get; init; }

    /// <summary>Multas, em reais, componente da base do Imposto Seletivo.</summary>
    [JsonPropertyName("multas")]
    public DecimalExato? Multas { get; init; }

    /// <summary>Encargos, em reais, componente da base do Imposto Seletivo.</summary>
    [JsonPropertyName("encargos")]
    public DecimalExato? Encargos { get; init; }

    /// <summary>Outros tributos (outrosTributos), em reais.</summary>
    [JsonPropertyName("outrosTributos")]
    public DecimalExato? OutrosTributos { get; init; }

    /// <summary>Frete cobrado (freteCobrado), em reais.</summary>
    [JsonPropertyName("freteCobrado")]
    public DecimalExato? FreteCobrado { get; init; }

    /// <summary>Demais importâncias (demaisImportancias), em reais.</summary>
    [JsonPropertyName("demaisImportancias")]
    public DecimalExato? DemaisImportancias { get; init; }

    /// <summary>COSIP, em reais.</summary>
    [JsonPropertyName("cosip")]
    public DecimalExato? Cosip { get; init; }

    /// <summary>IPI, em reais.</summary>
    [JsonPropertyName("ipi")]
    public DecimalExato? Ipi { get; init; }

    /// <summary>Desconto incondicional (descontoIncondicional), em reais.</summary>
    [JsonPropertyName("descontoIncondicional")]
    public DecimalExato? DescontoIncondicional { get; init; }

    /// <summary>Bonificação, em reais.</summary>
    [JsonPropertyName("bonificacao")]
    public DecimalExato? Bonificacao { get; init; }

    /// <summary>Devolução de vendas (devolucaoVendas), em reais.</summary>
    [JsonPropertyName("devolucaoVendas")]
    public DecimalExato? DevolucaoVendas { get; init; }

    /// <summary>ICMS, em reais; de 2033 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("icms")]
    public DecimalExato? Icms { get; init; }

    /// <summary>ISS, em reais; de 2033 em diante, só zero ou ausente.</summary>
    [JsonPropertyName("iss")]
    public DecimalExato? Iss { get; init; }
}
