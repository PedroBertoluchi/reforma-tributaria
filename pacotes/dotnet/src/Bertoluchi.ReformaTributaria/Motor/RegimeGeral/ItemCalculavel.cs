using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record CodigoTributario(string Cst, string Classificacao);

internal sealed record SeletivoInformado(
    CodigoTributario Codigos,
    DecimalExato? BaseCalculo,
    DecimalExato? Quantidade,
    string? Unidade,
    DecimalExato? ImpostoInformado);

internal sealed record AliquotasDeSimulacao(
    DecimalExato? Cbs,
    DecimalExato? IbsEstadual,
    DecimalExato? IbsMunicipal,
    DecimalExato? SeletivoAdValorem,
    DecimalExato? SeletivoAdRem)
{
    public bool AlgumaDoGrupoInformada => Cbs is not null || IbsEstadual is not null || IbsMunicipal is not null;

    public bool AlgumaDoSeletivoInformada => SeletivoAdValorem is not null || SeletivoAdRem is not null;
}

internal readonly record struct Componente(string Nome, DecimalExato Valor);

internal sealed record ItemCalculavel
{
    public bool Nulo { get; init; }

    public long Numero { get; init; }

    public string? Ncm { get; init; }

    public string? Nbs { get; init; }

    public required CodigoTributario Codigos { get; init; }

    public DecimalExato? BaseCalculo { get; init; }

    public DecimalExato? Quantidade { get; init; }

    public string? Unidade { get; init; }

    public SeletivoInformado? Seletivo { get; init; }

    public CodigoTributario? Regular { get; init; }

    public IReadOnlyList<Componente>? Componentes { get; init; }

    public AliquotasDeSimulacao? Aliquotas { get; init; }
}

internal sealed record CompraInformada(byte? Ente, byte? TipoOperacao);

internal sealed record OperacaoLida
{
    public required string? Data { get; init; }

    public required long Municipio { get; init; }

    public required string? Uf { get; init; }

    public required long? TipoDocumento { get; init; }

    public required CompraInformada? Compra { get; init; }

    public required IReadOnlyList<ItemCalculavel> Itens { get; init; }
}

internal sealed record ItemLido(
    ItemCalculavel Item, JsonElement Elemento, IReadOnlyList<ViolacaoDeCampo> Violacoes);

internal sealed record EntradaLida(OperacaoLida Operacao, Validacao Validacao, IReadOnlyList<ItemLido> Itens);
