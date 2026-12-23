namespace Bertoluchi.ReformaTributaria;

/// <summary>Município.</summary>
/// <param name="Codigo">Código IBGE.</param>
/// <param name="Nome">Nome.</param>
public sealed record Municipio(int Codigo, string Nome);

/// <summary>Classificação tributária vigente.</summary>
/// <param name="Codigo">cClassTrib.</param>
/// <param name="Cst">Situação tributária.</param>
/// <param name="Descricao">Descrição.</param>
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
/// <param name="Descricao">Descrição.</param>
/// <param name="GIBSCBS">Exige o grupo gIBSCBS.</param>
/// <param name="GIBSCBSMono">Exige o grupo de monofasia.</param>
/// <param name="GRed">Tem redução.</param>
/// <param name="GDif">Tem diferimento.</param>
/// <param name="GTransfCred">Transfere crédito.</param>
/// <param name="GCredPresIBSZFM">Crédito presumido da ZFM.</param>
/// <param name="GAjusteCompet">Ajuste de competência.</param>
/// <param name="Inicio">Início da vigência.</param>
/// <param name="Fim">Fim da vigência.</param>
public sealed record Situacao(
    string Cst,
    string Descricao,
    bool GIBSCBS,
    bool GIBSCBSMono,
    bool GRed,
    bool GDif,
    bool GTransfCred,
    bool GCredPresIBSZFM,
    bool GAjusteCompet,
    DateOnly Inicio,
    DateOnly? Fim);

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
/// <param name="Titulo">Título.</param>
/// <param name="Data">Data.</param>
/// <param name="Url">Endereço.</param>
public sealed record FonteDaAliquota(string Titulo, string Data, string Url);

/// <summary>Alíquota de um tributo na data.</summary>
/// <param name="Tributo">CBS, IBSUF ou IBSMun.</param>
/// <param name="Origem">Origem.</param>
/// <param name="Valor">Percentual em texto.</param>
/// <param name="Fonte">Fonte, se complementar.</param>
public sealed record AliquotaVigente(string Tributo, OrigemDaAliquota Origem, string? Valor, FonteDaAliquota? Fonte);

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
/// <param name="Codigo">Código.</param>
/// <param name="Descricao">Descrição.</param>
/// <param name="Caminho">Descrições dos níveis acima.</param>
public sealed record ItemDeCatalogo(string Codigo, string Descricao, IReadOnlyList<string> Caminho);
