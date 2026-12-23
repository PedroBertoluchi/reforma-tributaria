using System.Text.Json.Serialization;

namespace Bertoluchi.ReformaTributaria;

/// <summary>Município.</summary>
/// <param name="Codigo">Código IBGE.</param>
/// <param name="Nome">Nome.</param>
public sealed record Municipio(int Codigo, string Nome);

/// <summary>Classificação tributária vigente.</summary>
/// <param name="Codigo">cClassTrib.</param>
/// <param name="Cst">Situação tributária.</param>
/// <param name="Descricao">Texto do item no catálogo.</param>
/// <param name="TipoAliquota">Tipo de alíquota.</param>
/// <param name="Nomenclatura">NCM, NBS ou nulo.</param>
/// <param name="Inicio">Início da vigência.</param>
/// <param name="Fim">Fim da vigência.</param>
public sealed record Classificacao(
    string Codigo,
    string Cst,
    string Descricao,
    string TipoAliquota,
    string? Nomenclatura,
    DateOnly Inicio,
    DateOnly? Fim);

/// <summary>Situação tributária vigente.</summary>
/// <param name="Cst">Código.</param>
/// <param name="Descricao">Texto do item no catálogo.</param>
/// <param name="ExigeGrupoIbsCbs">Exige o grupo gIBSCBS.</param>
/// <param name="ExigeMonofasia">Exige o grupo de monofasia.</param>
/// <param name="TemReducao">Tem redução.</param>
/// <param name="TemDiferimento">Tem diferimento.</param>
/// <param name="TemTransferenciaDeCredito">Transfere crédito.</param>
/// <param name="TemCreditoPresumidoZfm">Crédito presumido da ZFM.</param>
/// <param name="TemAjusteDeCompetencia">Ajuste de competência.</param>
/// <param name="Inicio">Início da vigência.</param>
/// <param name="Fim">Fim da vigência.</param>
public sealed record Situacao(
    string Cst,
    string Descricao,
    bool ExigeGrupoIbsCbs,
    bool ExigeMonofasia,
    bool TemReducao,
    bool TemDiferimento,
    bool TemTransferenciaDeCredito,
    bool TemCreditoPresumidoZfm,
    bool TemAjusteDeCompetencia,
    DateOnly Inicio,
    DateOnly? Fim);

/// <summary>Tributo da reforma.</summary>
[JsonConverter(typeof(JsonStringEnumConverter<Tributo>))]
public enum Tributo
{
    /// <summary>Imposto Seletivo.</summary>
    [JsonStringEnumMemberName("IS")]
    Seletivo = 1,

    /// <summary>Contribuição sobre Bens e Serviços.</summary>
    [JsonStringEnumMemberName("CBS")]
    Cbs = 2,

    /// <summary>Parcela estadual do IBS.</summary>
    [JsonStringEnumMemberName("IBSUF")]
    IbsUf = 3,

    /// <summary>Parcela municipal do IBS.</summary>
    [JsonStringEnumMemberName("IBSMun")]
    IbsMun = 4,
}

/// <summary>De onde veio a alíquota.</summary>
public enum OrigemDaAliquota
{
    /// <summary>Base oficial, incluída a alíquota própria do ente.</summary>
    Oficial,
    /// <summary>Fonte complementar citada.</summary>
    Complemento,
    /// <summary>Sem alíquota definida.</summary>
    Indefinida,
}

/// <summary>Fonte de uma alíquota complementar.</summary>
/// <param name="Titulo">Nome do documento.</param>
/// <param name="Data">Quando foi publicado.</param>
/// <param name="Url">Onde lê-lo.</param>
public sealed record FonteDaAliquota(string Titulo, string Data, string Url);

/// <summary>Alíquota de um tributo na data.</summary>
/// <param name="Tributo">CBS, IBS estadual ou IBS municipal.</param>
/// <param name="Origem">De onde veio o percentual.</param>
/// <param name="Valor">Percentual; nulo quando a alíquota não está definida.</param>
/// <param name="Fonte">Documento, quando vem de complemento.</param>
public sealed record AliquotaVigente(
    Tributo Tributo, OrigemDaAliquota Origem, DecimalExato? Valor, FonteDaAliquota? Fonte);

/// <summary>Classificação aplicável a um NCM ou NBS.</summary>
/// <param name="CClassTrib">cClassTrib.</param>
/// <param name="Cst">Situação tributária.</param>
/// <param name="Nomenclatura">ncm ou nbs.</param>
/// <param name="Prefixo">Prefixo do vínculo.</param>
public sealed record TratamentoDoItem(string CClassTrib, string Cst, string Nomenclatura, string Prefixo);

/// <summary>Versão dos motores oficiais e da base.</summary>
/// <param name="Motor">Motor do regime geral.</param>
/// <param name="MotorSimples">Motor do Simples Nacional.</param>
/// <param name="Base">Versão da base.</param>
/// <param name="DataBase">Data da base.</param>
public sealed record VersaoDosDados(string Motor, string MotorSimples, string Base, string DataBase);

/// <summary>Item de NCM ou NBS.</summary>
/// <param name="Codigo">NCM ou NBS.</param>
/// <param name="Descricao">Texto do item no catálogo.</param>
/// <param name="Caminho">Descrições dos níveis acima.</param>
public sealed record ItemDeCatalogo(string Codigo, string Descricao, IReadOnlyList<string> Caminho);
