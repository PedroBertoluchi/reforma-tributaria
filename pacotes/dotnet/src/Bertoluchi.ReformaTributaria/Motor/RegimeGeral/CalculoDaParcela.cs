namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record PedidoDeParcela(
    ItemCalculavel Item,
    ClassificacaoTributaria Classificacao,
    TratamentoTributario Tratamento,
    DecimalExato Seletivo,
    bool Desonerado);

internal readonly record struct ValorApurado(
    DecimalExato Calculado, DecimalExato Devido, DiferimentoAplicado? Diferimento);

internal readonly record struct ResultadoDasFormulas(
    DecimalExato Nominal, DecimalExato? Efetiva, DecimalExato Base, ValorApurado Apurado);

internal sealed class CalculoDaParcela(
    ContextoDaOperacao contexto, Classificador classificador, ResolucaoDeAliquota resolucao)
{
    private readonly BaseDeDados _tabelas = contexto.Tabelas;

    public PorTributo<Parcela> CalcularPorTributo(PedidoDeParcela pedido) => new(
        Calcular(Tributo.Cbs, pedido),
        Calcular(Tributo.IbsUf, pedido),
        Calcular(Tributo.IbsMun, pedido));

    private Parcela Calcular(Tributo tributo, PedidoDeParcela pedido)
    {
        var classificacao = pedido.Classificacao;
        var tratamento = pedido.Tratamento;
        if (tratamento.PossuiAjuste)
        {
            throw _tabelas.Erro("ErroFaltaImplementacao", classificacao.Codigo);
        }

        DecimalExato? reducao = tratamento.PossuiPercentualReducao
            ? PercentualDeReducao(classificacao, tributo)
            : null;
        var parametros = resolucao.Resolver(tributo, pedido);
        var variaveis = MontarVariaveis(pedido, parametros, reducao ?? default);
        var (nominal, efetiva, baseDeCalculo, apurado) = AplicarFormulas(tratamento, parametros, variaveis);
        var efetivaAplicada = efetiva ?? default;
        return new Parcela
        {
            Base = baseDeCalculo,
            Aliquota = pedido.Desonerado ? default : parametros.EmPercentual(nominal),
            Devido = pedido.Desonerado ? default : apurado.Devido,
            Reducao = ReducaoDoGrupo(pedido, parametros, reducao, efetiva),
            Diferimento = apurado.Diferimento,
            Regular = pedido.Desonerado
                ? TributacaoRegular(tratamento, parametros, nominal, reducao ?? default, baseDeCalculo)
                : null,
            Compra = contexto.Ente is null ? null : new AliquotaEValor(efetivaAplicada.Percentual(), apurado.Devido),
            Monofasica = CalculoDaMonofasia.Calcular(new PedidoDeMonofasia(
                classificacao,
                pedido.Item.Quantidade ?? DecimalExato.Um,
                parametros.Variacao,
                nominal,
                efetivaAplicada,
                apurado)),
        };
    }

    private static ResultadoDasFormulas AplicarFormulas(
        TratamentoTributario tratamento, ParametrosDaAliquota parametros, Variaveis variaveis)
    {
        var nominal = AliquotaNominal(tratamento, parametros, variaveis) ?? default;
        variaveis[Variaveis.Aliquota] = nominal;
        var efetiva = AliquotaEfetiva(tratamento, parametros, variaveis);
        variaveis[Variaveis.AliquotaEfetiva] = efetiva ?? default;
        var baseDeCalculo = BaseDaParcela(tratamento, variaveis);
        variaveis[Variaveis.BaseDeCalculo] = baseDeCalculo;
        return new ResultadoDasFormulas(nominal, efetiva, baseDeCalculo, Apurar(tratamento, variaveis));
    }

    private Variaveis MontarVariaveis(
        PedidoDeParcela pedido, ParametrosDaAliquota parametros, DecimalExato reducao) => new()
    {
        [Variaveis.Quantidade] = pedido.Item.Quantidade ?? DecimalExato.Um,
        [Variaveis.Aliquota] = parametros.Valor ?? default,
        [Variaveis.PercentualDeReducao] = reducao,
        [Variaveis.RedutorDeCompraGovernamental] = contexto.ExigirRedutor(),
        [Variaveis.AliquotaAdRemPrincipal] = parametros.Principal,
        [Variaveis.AliquotaAdRemSecundaria] = parametros.Secundaria,
        [Variaveis.Biocombustivel] = parametros.Bio,
        [Variaveis.PercentualDeDiferimento] = parametros.Diferido,
        [Variaveis.BaseDeCalculoInformada] = pedido.Item.BaseCalculo ?? default,
        [Variaveis.ImpostoSeletivoInformado] = pedido.Item.Seletivo?.ImpostoInformado ?? default,
        [Variaveis.ImpostoSeletivoCalculado] = pedido.Seletivo,
        [Variaveis.VariacaoEmPontos] = parametros.Variacao,
    };

    private static DecimalExato? AliquotaNominal(
        TratamentoTributario tratamento, ParametrosDaAliquota parametros, Variaveis variaveis)
    {
        var formula = tratamento.FormulaDaAliquota;
        DecimalExato? nominal = null;
        if (parametros.NominalAplicada && (formula is null || !Expressao.Usa(formula, Variaveis.Aliquota)))
        {
            nominal = parametros.Valor;
        }
        else if (!string.IsNullOrWhiteSpace(formula))
        {
            nominal = variaveis.Avaliar(formula);
        }

        return nominal is { } aliquota ? parametros.Arredondar(aliquota) : null;
    }

    private static DecimalExato? AliquotaEfetiva(
        TratamentoTributario tratamento, ParametrosDaAliquota parametros, Variaveis variaveis)
    {
        var formula = tratamento.FormulaDaAliquotaEfetiva;
        return string.IsNullOrWhiteSpace(formula) ? null : parametros.Arredondar(variaveis.Avaliar(formula));
    }

    private static DecimalExato BaseDaParcela(TratamentoTributario tratamento, Variaveis variaveis)
    {
        var baseDeCalculo = variaveis.Avaliar(tratamento.FormulaDaBase);
        if (!tratamento.PossuiMonofasia)
        {
            baseDeCalculo = baseDeCalculo.Fiscal();
        }

        return baseDeCalculo.Sinal < 0 ? default : baseDeCalculo;
    }

    private static ValorApurado Apurar(TratamentoTributario tratamento, Variaveis variaveis)
    {
        var exato = variaveis.Avaliar(tratamento.FormulaDoCalculado);
        var calculado = exato.Fiscal();
        variaveis[Variaveis.TributoCalculado] = calculado;
        var formulaDoDevido = tratamento.FormulaDoDevido;
        var devido = string.IsNullOrWhiteSpace(formulaDoDevido)
            ? default
            : variaveis.Avaliar(formulaDoDevido).Fiscal();
        var formulaDoPercentual = tratamento.FormulaDoPercentualDeDiferimento;
        var formulaDoValorDiferido = tratamento.FormulaDoValorDiferido;
        if (string.IsNullOrWhiteSpace(formulaDoPercentual) || string.IsNullOrWhiteSpace(formulaDoValorDiferido))
        {
            return new ValorApurado(calculado, devido, null);
        }

        var percentual = variaveis.Avaliar(formulaDoPercentual).Publicar();
        variaveis[Variaveis.PercentualDeDiferimento] = percentual;
        variaveis[Variaveis.TributoCalculado] = exato;
        var diferido = variaveis.Avaliar(formulaDoValorDiferido).Fiscal();
        var restante = calculado - diferido;
        return new ValorApurado(
            calculado,
            restante.Sinal < 0 ? default : restante,
            new DiferimentoAplicado(percentual.Percentual(), diferido));
    }

    private ReducaoAplicada? ReducaoDoGrupo(
        PedidoDeParcela pedido, ParametrosDaAliquota parametros, DecimalExato? reducao, DecimalExato? efetiva) =>
        TemReducao(pedido.Classificacao)
        && !(pedido.Desonerado && contexto.Ente is null)
        && reducao is { } percentual
        && efetiva is { } aliquota
            ? new ReducaoAplicada(percentual.Percentual(), parametros.EmPercentual(aliquota))
            : null;

    private static AliquotaEValor TributacaoRegular(
        TratamentoTributario tratamento,
        ParametrosDaAliquota parametros,
        DecimalExato nominal,
        DecimalExato reducao,
        DecimalExato baseDeCalculo)
    {
        var reduzida = tratamento.PossuiPercentualReducao ? nominal * (DecimalExato.Um - reducao) : nominal;
        var aliquota = parametros.Arredondar(reduzida);
        return new AliquotaEValor(parametros.EmPercentual(aliquota), (baseDeCalculo * aliquota).Fiscal());
    }

    private bool TemReducao(ClassificacaoTributaria classificacao) =>
        classificador.SituacaoVigente(classificacao.Situacao) is { TemReducao: true };

    private DecimalExato PercentualDeReducao(ClassificacaoTributaria classificacao, Tributo tributo)
    {
        var id = classificacao.Id;
        var numero = tributo.Id();
        var reducao = _tabelas.PercentuaisReducao.Por(id)
            .Vigentes(contexto.Data)
            .FirstOrDefault(candidata => candidata.Tributo == numero);
        return reducao?.Valor.Fracao() ?? throw _tabelas.Erro("PercentualReducaoNaoEncontrado", id, contexto.Data);
    }
}
