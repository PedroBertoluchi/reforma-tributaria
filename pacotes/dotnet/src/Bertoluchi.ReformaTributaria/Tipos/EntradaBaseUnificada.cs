using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Componentes para a base unificada de NF-e e NFC-e.</summary>
public sealed record EntradaBaseUnificada
{
    /// <summary>Ano do fato gerador; obrigatório.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Modelo do documento fiscal: 55 (NF-e) ou 65 (NFC-e); obrigatório.</summary>
    [JsonPropertyName("tipoDocumento")]
    public long? TipoDocumento { get; init; }

    /// <summary>BEM ou SERVICO.</summary>
    [JsonPropertyName("natureza")]
    public string? Natureza { get; init; }

    /// <summary>Valor do produto.</summary>
    [JsonPropertyName("vProd")]
    public DecimalExato? VProd { get; init; }

    /// <summary>Frete.</summary>
    [JsonPropertyName("vFrete")]
    public DecimalExato? VFrete { get; init; }

    /// <summary>Seguro.</summary>
    [JsonPropertyName("vSeg")]
    public DecimalExato? VSeg { get; init; }

    /// <summary>Outras despesas.</summary>
    [JsonPropertyName("vOutro")]
    public DecimalExato? VOutro { get; init; }

    /// <summary>Imposto de Importação.</summary>
    [JsonPropertyName("vII")]
    public DecimalExato? VII { get; init; }

    /// <summary>Imposto Seletivo.</summary>
    [JsonPropertyName("vIS")]
    public DecimalExato? VIS { get; init; }

    /// <summary>Desconto.</summary>
    [JsonPropertyName("vDesc")]
    public DecimalExato? VDesc { get; init; }

    /// <summary>PIS.</summary>
    [JsonPropertyName("vPIS")]
    public DecimalExato? VPIS { get; init; }

    /// <summary>COFINS.</summary>
    [JsonPropertyName("vCOFINS")]
    public DecimalExato? VCOFINS { get; init; }

    /// <summary>ICMS.</summary>
    [JsonPropertyName("vICMS")]
    public DecimalExato? VICMS { get; init; }

    /// <summary>ICMS da UF de destino.</summary>
    [JsonPropertyName("vICMSUFDest")]
    public DecimalExato? VICMSUFDest { get; init; }

    /// <summary>Fundo de combate à pobreza.</summary>
    [JsonPropertyName("vFCP")]
    public DecimalExato? VFCP { get; init; }

    /// <summary>Fundo de combate à pobreza da UF de destino.</summary>
    [JsonPropertyName("vFCPUFDest")]
    public DecimalExato? VFCPUFDest { get; init; }

    /// <summary>ICMS monofásico.</summary>
    [JsonPropertyName("vICMSMono")]
    public DecimalExato? VICMSMono { get; init; }

    /// <summary>ISSQN.</summary>
    [JsonPropertyName("vISSQN")]
    public DecimalExato? VISSQN { get; init; }
}

/// <summary>Componentes para a base unificada de NFS-e.</summary>
public sealed record EntradaBaseNfse
{
    /// <summary>Ano do fato gerador; obrigatório.</summary>
    [JsonPropertyName("anoFatoGerador")]
    public long? AnoFatoGerador { get; init; }

    /// <summary>Campo tipoDocumento do leiaute; o cálculo da NFS-e não o lê.</summary>
    [JsonPropertyName("tipoDocumento")]
    public long? TipoDocumento { get; init; }

    /// <summary>Natureza da operação.</summary>
    [JsonPropertyName("natureza")]
    public string? Natureza { get; init; }

    /// <summary>Opção pelo Simples Nacional.</summary>
    [JsonPropertyName("opSimpNac")]
    public long? OpSimpNac { get; init; }

    /// <summary>Situação da operação: comum, salaoParceiro ou locacao9903; obrigatória.</summary>
    [JsonPropertyName("situacao")]
    public string? Situacao { get; init; }

    /// <summary>Regime de apuração de IBS e CBS no Simples.</summary>
    [JsonPropertyName("regApIBSCBSSN")]
    public long? RegApIBSCBSSN { get; init; }

    /// <summary>Documentos de ajuste.</summary>
    [JsonPropertyName("documentos")]
    public IReadOnlyList<DocumentoDeAjuste>? Documentos { get; init; }

    /// <summary>Valor do serviço.</summary>
    [JsonPropertyName("vServ")]
    public DecimalExato? VServ { get; init; }

    /// <summary>Desconto incondicional.</summary>
    [JsonPropertyName("vDescIncond")]
    public DecimalExato? VDescIncond { get; init; }

    /// <summary>ISSQN.</summary>
    [JsonPropertyName("vISSQN")]
    public DecimalExato? VISSQN { get; init; }

    /// <summary>Dados de locação de imóveis.</summary>
    [JsonPropertyName("locacao")]
    public Locacao? Locacao { get; init; }

    /// <summary>PIS.</summary>
    [JsonPropertyName("vPIS")]
    public DecimalExato? VPIS { get; init; }

    /// <summary>COFINS.</summary>
    [JsonPropertyName("vCOFINS")]
    public DecimalExato? VCOFINS { get; init; }
}

/// <summary>Documento de ajuste da base de cálculo.</summary>
public sealed record DocumentoDeAjuste
{
    /// <summary>Tipo do ajuste.</summary>
    [JsonPropertyName("tpAjusteBC")]
    public string? TpAjusteBC { get; init; }

    /// <summary>Valor aplicado.</summary>
    [JsonPropertyName("vAjusteAplic")]
    public DecimalExato? VAjusteAplic { get; init; }

    /// <summary>Descrição do tipo de ajuste.</summary>
    [JsonPropertyName("xTpAjusteBC")]
    public string? XTpAjusteBC { get; init; }
}

/// <summary>Dados de locação de imóveis.</summary>
public sealed record Locacao
{
    /// <summary>Soma dos ajustes.</summary>
    [JsonPropertyName("somaAjustesLocImoveis")]
    public DecimalExato? SomaAjustesLocImoveis { get; init; }

    /// <summary>Percentual de copropriedade.</summary>
    [JsonPropertyName("pCopropriedade")]
    public DecimalExato? PCopropriedade { get; init; }

    /// <summary>Valor total da operação.</summary>
    [JsonPropertyName("vTotOper")]
    public DecimalExato? VTotOper { get; init; }

    /// <summary>Desconto incondicional total.</summary>
    [JsonPropertyName("vDescIncondTot")]
    public DecimalExato? VDescIncondTot { get; init; }
}
