using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Operação do regime geral, como a entrada oficial.</summary>
public sealed record Operacao
{
    /// <summary>Identificador da operação.</summary>
    [JsonPropertyName("id")]
    public string? Id { get; init; }

    /// <summary>Versão do leiaute.</summary>
    [JsonPropertyName("versao")]
    public string? Versao { get; init; }

    /// <summary>Data e hora do fato gerador (ISO 8601 com fuso).</summary>
    [JsonPropertyName("dhFatoGerador")]
    public string? DhFatoGerador { get; init; }

    /// <summary>Data e hora de emissão (ISO 8601 com fuso).</summary>
    [JsonPropertyName("dataHoraEmissao")]
    public string? DataHoraEmissao { get; init; }

    /// <summary>Código IBGE do município.</summary>
    [JsonPropertyName("municipio")]
    public long? Municipio { get; init; }

    /// <summary>Sigla da UF.</summary>
    [JsonPropertyName("uf")]
    public string? Uf { get; init; }

    /// <summary>Tipo do documento fiscal.</summary>
    [JsonPropertyName("tpDoc")]
    public long? TpDoc { get; init; }

    /// <summary>Compra governamental.</summary>
    [JsonPropertyName("gCompraGov")]
    public CompraGovernamental? GCompraGov { get; init; }

    /// <summary>Itens da operação.</summary>
    [JsonPropertyName("itens")]
    public IReadOnlyList<ItemDaOperacao> Itens { get; init; } = [];
}

/// <summary>Compra governamental.</summary>
public sealed record CompraGovernamental
{
    /// <summary>Tipo do ente comprador.</summary>
    [JsonPropertyName("tpEnteGov")]
    public long? TpEnteGov { get; init; }

    /// <summary>Tipo da operação com o ente.</summary>
    [JsonPropertyName("tpOperGov")]
    public long? TpOperGov { get; init; }
}

/// <summary>Item da operação.</summary>
public sealed record ItemDaOperacao
{
    /// <summary>Número do item.</summary>
    [JsonPropertyName("numero")]
    public long? Numero { get; init; }

    /// <summary>Código NCM.</summary>
    [JsonPropertyName("ncm")]
    public string? Ncm { get; init; }

    /// <summary>Código NBS.</summary>
    [JsonPropertyName("nbs")]
    public string? Nbs { get; init; }

    /// <summary>Quantidade, com até 11 dígitos inteiros e 4 casas; sem ela, o cálculo usa 1.</summary>
    [JsonPropertyName("quantidade")]
    public DecimalExato? Quantidade { get; init; }

    /// <summary>Unidade de medida.</summary>
    [JsonPropertyName("unidade")]
    public string? Unidade { get; init; }

    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string? Cst { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string? CClassTrib { get; init; }

    /// <summary>
    /// Base de cálculo (baseCalculo) em reais, não negativa, com até 13 dígitos inteiros e 2 casas.
    /// </summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato? BaseCalculo { get; init; }

    /// <summary>Imposto Seletivo do item.</summary>
    [JsonPropertyName("impostoSeletivo")]
    public ImpostoSeletivoDoItem? ImpostoSeletivo { get; init; }

    /// <summary>Classificação da tributação regular.</summary>
    [JsonPropertyName("tributacaoRegular")]
    public TributacaoRegular? TributacaoRegular { get; init; }

    /// <summary>Alíquotas informadas para cálculo simulado.</summary>
    [JsonPropertyName("aliquotasNominais")]
    public AliquotasNominais? AliquotasNominais { get; init; }

    /// <summary>Componentes da base de cálculo.</summary>
    [JsonPropertyName("gComponentesBC")]
    public ComponentesDaBase? GComponentesBC { get; init; }
}

/// <summary>Imposto Seletivo informado no item.</summary>
public sealed record ImpostoSeletivoDoItem
{
    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string? Cst { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string? CClassTrib { get; init; }

    /// <summary>
    /// Base de cálculo do Imposto Seletivo em reais, com até 13 dígitos inteiros e 2 casas; obrigatória.
    /// </summary>
    [JsonPropertyName("baseCalculo")]
    public DecimalExato? BaseCalculo { get; init; }

    /// <summary>Quantidade na unidade informada, com até 11 dígitos inteiros e 4 casas.</summary>
    [JsonPropertyName("quantidade")]
    public DecimalExato? Quantidade { get; init; }

    /// <summary>Unidade de medida.</summary>
    [JsonPropertyName("unidade")]
    public string? Unidade { get; init; }

    /// <summary>Imposto já apurado.</summary>
    [JsonPropertyName("impostoInformado")]
    public DecimalExato? ImpostoInformado { get; init; }
}

/// <summary>Classificação da tributação regular.</summary>
public sealed record TributacaoRegular
{
    /// <summary>Situação tributária.</summary>
    [JsonPropertyName("cst")]
    public string? Cst { get; init; }

    /// <summary>Classificação tributária.</summary>
    [JsonPropertyName("cClassTrib")]
    public string? CClassTrib { get; init; }
}

/// <summary>Alíquotas informadas para cálculo simulado.</summary>
public sealed record AliquotasNominais
{
    /// <summary>Alíquota da CBS.</summary>
    [JsonPropertyName("cbs")]
    public DecimalExato? Cbs { get; init; }

    /// <summary>Alíquota do IBS estadual.</summary>
    [JsonPropertyName("ibsEstadual")]
    public DecimalExato? IbsEstadual { get; init; }

    /// <summary>Alíquota do IBS municipal.</summary>
    [JsonPropertyName("ibsMunicipal")]
    public DecimalExato? IbsMunicipal { get; init; }

    /// <summary>Alíquotas do Imposto Seletivo.</summary>
    [JsonPropertyName("impostoSeletivo")]
    public AliquotasDoSeletivo? ImpostoSeletivo { get; init; }
}

/// <summary>Alíquotas informadas do Imposto Seletivo.</summary>
public sealed record AliquotasDoSeletivo
{
    /// <summary>Alíquota ad valorem.</summary>
    [JsonPropertyName("adValorem")]
    public DecimalExato? AdValorem { get; init; }

    /// <summary>Alíquota ad rem.</summary>
    [JsonPropertyName("adRem")]
    public DecimalExato? AdRem { get; init; }
}

/// <summary>Componentes da base de cálculo.</summary>
public sealed record ComponentesDaBase
{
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
