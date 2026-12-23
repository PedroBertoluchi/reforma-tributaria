namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record PedidoDeMonofasia(
    ClassificacaoTributaria Classificacao,
    DecimalExato Quantidade,
    DecimalExato Variacao,
    DecimalExato Nominal,
    DecimalExato Efetiva,
    ValorApurado Apurado);

internal static class CalculoDaMonofasia
{
    private static readonly DecimalExato ProporcaoRetida = (DecimalExato)30 / 70;

    public static ParcelaMonofasica Calcular(PedidoDeMonofasia pedido)
    {
        var classificacao = pedido.Classificacao;
        var apurado = pedido.Apurado;
        return new ParcelaMonofasica(
            classificacao.MonofasiaPadrao ? BasePadrao(pedido) : null,
            classificacao.MonofasiaComRetencao
                ? new BaseMonofasica(
                    pedido.Quantidade * ProporcaoRetida, pedido.Efetiva.ComEscala(4), apurado.Devido)
                : null,
            classificacao.MonofasiaRetida
                ? new BaseMonofasica(pedido.Quantidade, pedido.Nominal.ComEscala(4), apurado.Devido)
                : null,
            classificacao.DiferimentoMonofasico ? DiferimentoDaEtapa(apurado) : null);
    }

    private static BaseMonofasica BasePadrao(PedidoDeMonofasia pedido)
    {
        var retida = pedido.Classificacao.MonofasiaRetida;
        var quantidade = retida ? (pedido.Quantidade * pedido.Variacao).Fracao() : pedido.Quantidade;
        var taxa = retida ? pedido.Efetiva : pedido.Nominal;
        return new BaseMonofasica(quantidade, taxa.ComEscala(4), pedido.Apurado.Calculado);
    }

    private static DiferimentoAplicado DiferimentoDaEtapa(ValorApurado apurado)
    {
        var diferido = apurado.Calculado - apurado.Devido;
        var percentual = diferido / apurado.Calculado;
        return new DiferimentoAplicado(percentual.Percentual().ComEscala(4), diferido);
    }
}
