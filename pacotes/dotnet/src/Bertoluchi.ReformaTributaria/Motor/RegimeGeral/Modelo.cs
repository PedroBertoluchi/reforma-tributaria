using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record Selecao(string Cst, string Classificacao);

internal sealed record Seletivo(
    Selecao Selecao,
    DecimalExato? BaseCalculo,
    DecimalExato? Quantidade,
    string? Unidade,
    DecimalExato? ImpostoInformado);

internal sealed record Aliquotas(
    DecimalExato? Cbs,
    DecimalExato? IbsEstadual,
    DecimalExato? IbsMunicipal,
    DecimalExato? SeletivoAdValorem,
    DecimalExato? SeletivoAdRem);

internal sealed record Item
{
    public bool Nulo { get; init; }

    public long Numero { get; init; }

    public string? Ncm { get; init; }

    public string? Nbs { get; init; }

    public required Selecao Selecao { get; init; }

    public DecimalExato? BaseCalculo { get; init; }

    public DecimalExato? Quantidade { get; init; }

    public string? Unidade { get; init; }

    public Seletivo? Seletivo { get; init; }

    public Selecao? Regular { get; init; }

    public IReadOnlyList<(string Nome, DecimalExato Valor)>? Componentes { get; init; }

    public Aliquotas? Aliquotas { get; init; }
}

internal sealed record Operacao(
    string? Data,
    long Municipio,
    string? Uf,
    long? TipoDocumento,
    byte? Ente,
    byte? TipoOperacao,
    bool CompraGovernamental,
    IReadOnlyList<Item> Itens);

internal sealed record ItemLido(JsonElement Bruto, IReadOnlyList<(string Campo, string Mensagem)> Violacoes);

internal sealed record Lida(Operacao Operacao, Validacao Validacao, IReadOnlyList<ItemLido> Itens);
