namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed class ResolucaoDeAliquota(ContextoDaOperacao contexto, AliquotasPorNomenclatura porNomenclatura)
{
    private const string ClassificacaoDeAliquotaPadrao = "510001";
    private const string AdRemPrincipal = "0.7925";
    private const string AdRemSecundaria = "0.1922";

    private static readonly DecimalExato MisturaDeBiocombustivel = 30;
    private static readonly DecimalExato VariacaoEmPontos = 5;

    private static readonly ParametrosDaAliquota ParametrosDaMonofasia = new()
    {
        PorCem = false,
        Principal = DecimalExato.Ler(AdRemPrincipal),
        Secundaria = DecimalExato.Ler(AdRemSecundaria),
        Bio = MisturaDeBiocombustivel.Fracao(),
        Diferido = DecimalExato.Um,
        Variacao = VariacaoEmPontos,
    };

    private readonly BaseDeDados _tabelas = contexto.Tabelas;
    private readonly string _data = contexto.Data;

    public ParametrosDaAliquota Resolver(Tributo tributo, PedidoDeParcela pedido)
    {
        var classificacao = pedido.Classificacao;
        var tipo = classificacao.Codigo == ClassificacaoDeAliquotaPadrao
            ? TipoDeAliquota.Padrao
            : classificacao.TipoDeAliquota;
        var informada = AliquotaInformada(tributo, pedido.Item);
        var parametros = new ParametrosDaAliquota
        {
            Valor = informada?.Fracao(),
            NominalAplicada = informada is not null,
        };
        return tipo switch
        {
            TipoDeAliquota.Padrao => Completar(parametros, () => AliquotaPadrao(tributo)),
            TipoDeAliquota.UniformeNacional => Completar(parametros, () => AliquotaNacional(tributo)),
            TipoDeAliquota.UniformeSetorial when pedido.Tratamento.PossuiMonofasia => ParametrosDaMonofasia,
            TipoDeAliquota.UniformeSetorial =>
                Completar(parametros, () => AliquotaSetorial(tributo, pedido.Item, classificacao)),
            TipoDeAliquota.Fixa => Completar(parametros, () => AliquotaFixa(tributo, classificacao)),
            TipoDeAliquota.SemAliquota when informada is null =>
                parametros with { Valor = DecimalExato.Zero, PorCem = false },
            TipoDeAliquota.SemAliquota => parametros,
            TipoDeAliquota.Combinada => parametros with { PorCem = false, NominalAplicada = false },
            _ => throw _tabelas.Erro("TipoAliquotaDesconhecido", tipo, "null", "null"),
        };
    }

    private static DecimalExato? AliquotaInformada(Tributo tributo, ItemCalculavel item) => tributo switch
    {
        Tributo.Cbs => item.Aliquotas?.Cbs,
        Tributo.IbsUf => item.Aliquotas?.IbsEstadual,
        _ => item.Aliquotas?.IbsMunicipal,
    };

    private static ParametrosDaAliquota Completar(ParametrosDaAliquota parametros, Func<DecimalExato> daBase) =>
        parametros.NominalAplicada ? parametros : parametros with { Valor = daBase().Fracao() };

    private DecimalExato AliquotaPadrao(Tributo tributo)
    {
        var uf = tributo == Tributo.IbsUf ? contexto.CodigoDaUf : "";
        var municipio = tributo == Tributo.IbsMun ? contexto.Municipio : "";
        return contexto.Nucleo.AliquotaPadrao(tributo.Id(), uf, municipio, _data);
    }

    private DecimalExato AliquotaNacional(Tributo tributo) =>
        _tabelas.AliquotaDeReferencia(tributo.Id(), _data)
        ?? throw _tabelas.Erro("AliquotaReferenciaNaoEncontrada", tributo.Id(), _data);

    private DecimalExato AliquotaFixa(Tributo tributo, ClassificacaoTributaria classificacao) =>
        AliquotaDaClassificacao(tributo, classificacao)
        ?? throw _tabelas.ErroGenerico($"Alíquota fixa não encontrada em {_data}");

    private DecimalExato AliquotaSetorial(
        Tributo tributo, ItemCalculavel item, ClassificacaoTributaria classificacao)
    {
        var doServico = item.Nbs is { } nbs
            ? porNomenclatura.DoServico(nbs, tributo, classificacao.Id)?.Valor
            : null;
        return doServico
            ?? AliquotaDaClassificacao(tributo, classificacao)
            ?? throw _tabelas.ErroGenerico($"Alíquota uniforme setorial não encontrada em {_data}");
    }

    private DecimalExato? AliquotaDaClassificacao(Tributo tributo, ClassificacaoTributaria classificacao)
    {
        var numero = tributo.Id();
        var vinculadas = _tabelas.AliquotasAdValorem.Todas
            .Vigentes(_data)
            .Where(aliquota => aliquota.Tributo == numero && aliquota.Classificacao == classificacao.Id);
        return porNomenclatura.Unica(vinculadas)?.Valor;
    }
}
