using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed record TaxaSeletivo(DecimalExato? AdValorem, DecimalExato? AdRem);

internal sealed record TratamentoDoSeletivo(
    ClassificacaoTributaria Classificacao, TratamentoTributario Tratamento, TaxaSeletivo Taxa);

internal sealed record ValorSeletivo(
    DecimalExato Base, DecimalExato Valor, DecimalExato? AdValorem, DecimalExato? AdRem);

internal sealed record SeletivoApurado(SeletivoCalculado Grupo, DecimalExato Valor);

internal sealed record NomenclaturaDoItem(string Nome, string Codigo);

internal sealed class CalculoDoImpostoSeletivo(
    ContextoDaOperacao contexto,
    Classificador classificador,
    AliquotasPorNomenclatura porNomenclatura,
    RedacaoDaMemoria memoria)
{
    private readonly BaseDeDados _tabelas = contexto.Tabelas;
    private readonly string _data = contexto.Data;

    public TratamentoDoSeletivo? LerTratamento(ItemCalculavel item)
    {
        var classificacao = Classificar(item);
        var taxa = LerTaxa(item);
        var nomenclatura = Nomenclatura(item);
        ConferirDocumento(taxa, nomenclatura);
        ErroDeCalculo NaoInformado() => _tabelas.Erro(
            "ImpostoSeletivoNaoInformado", nomenclatura.Nome, nomenclatura.Codigo, _data);
        var incide = Incide(item);
        if (taxa is null)
        {
            if (!Vigencia.AntesDasAliquotasNominais(_data) && incide)
            {
                throw item.Seletivo is null
                    ? NaoInformado()
                    : _tabelas.Erro(
                        "AliquotaImpostoSeletivoNaoInformada", nomenclatura.Nome, nomenclatura.Codigo, _data);
            }

            return null;
        }

        if (item.Seletivo is not { } seletivo || classificacao is not { Tributaria: var tributaria })
        {
            throw NaoInformado();
        }

        ConferirQuantidades(item, seletivo, taxa);
        return new TratamentoDoSeletivo(tributaria, classificador.Tratamento(tributaria), taxa);
    }

    public SeletivoApurado? Apurar(ItemCalculavel item, TratamentoDoSeletivo? doSeletivo)
    {
        if (doSeletivo is null || item.Seletivo is not { } seletivo)
        {
            return null;
        }

        var valor = CalcularValor(seletivo, doSeletivo);
        return new SeletivoApurado(Montar(seletivo, doSeletivo, valor), valor.Valor);
    }

    private static NomenclaturaDoItem Nomenclatura(ItemCalculavel item) => ConversaoDeValor.SemCodigo(item.Ncm)
        ? new(TipoDeNomenclatura.Nbs.Nome, item.Nbs ?? "null")
        : new(TipoDeNomenclatura.Ncm.Nome, item.Ncm);

    private ClassificacaoVigente? Classificar(ItemCalculavel item)
    {
        if (item.Seletivo is not { Codigos: var codigos })
        {
            return null;
        }

        if (classificador.SituacaoDoCst(codigos.Cst, Tributo.Seletivo) is null)
        {
            throw _tabelas.Erro("SituacaoTributariaNaoEncontrada", codigos.Cst, _data, NomeDoImposto.Seletivo);
        }

        var classificacao = classificador.Classificar(codigos.Classificacao, Tributo.Seletivo);
        classificador.ConferirCst(classificacao, codigos.Cst, NomeDoImposto.Seletivo);
        return classificacao;
    }

    private TaxaSeletivo? LerTaxa(ItemCalculavel item)
    {
        var informadas = item.Seletivo is null ? null : item.Aliquotas;
        var adValorem = informadas?.SeletivoAdValorem;
        var adRem = informadas?.SeletivoAdRem;
        if (adRem is not null && item.Seletivo is { } seletivo && ConversaoDeValor.SoEspacos(seletivo.Unidade))
        {
            throw _tabelas.ErroGenerico("A unidade de medida do Imposto Seletivo deve ser informada quando a "
                + "alíquota ad rem é informada pelo usuário");
        }

        if (item.Ncm is { Length: TipoDeNomenclatura.DigitosDoNcm } ncm)
        {
            adValorem ??= porNomenclatura.SeletivoAdValoremDoProduto(ncm)?.Valor;
            adRem ??= porNomenclatura.SeletivoAdRemDoProduto(ncm)?.Valor;
        }
        else if (item.Nbs is { Length: TipoDeNomenclatura.DigitosDaNbs } nbs)
        {
            adValorem ??= porNomenclatura.DoServico(nbs, Tributo.Seletivo, null)?.Valor;
        }

        return adValorem is null && adRem is null ? null : new TaxaSeletivo(adValorem, adRem);
    }

    private void ConferirDocumento(TaxaSeletivo? taxa, NomenclaturaDoItem nomenclatura)
    {
        if (taxa is not null
            && contexto.Documento is
                { Normalizada: not (SiglaDeDocumento.Nfe or SiglaDeDocumento.Nfce) } documento)
        {
            throw _tabelas.Erro(
                "ImpostoSeletivoNaoAdmitidoTipoDfe", documento.Tipo, nomenclatura.Nome, nomenclatura.Codigo);
        }
    }

    private bool Incide(ItemCalculavel item) =>
        item.Ncm is { Length: TipoDeNomenclatura.DigitosDoNcm } ncm
            ? porNomenclatura.SeletivoAdValoremDoProduto(ncm) is not null
                || porNomenclatura.SeletivoAdRemDoProduto(ncm) is not null
            : item.Nbs is { Length: TipoDeNomenclatura.DigitosDaNbs } nbs && porNomenclatura.ServicoTemSeletivo(nbs);

    private void ConferirQuantidades(ItemCalculavel item, SeletivoInformado seletivo, TaxaSeletivo taxa)
    {
        ErroDeCalculo Generico(string mensagem) => _tabelas.ErroGenerico(mensagem);
        if (taxa.AdRem is not null)
        {
            if (seletivo.Quantidade is not { } quantidade)
            {
                throw Generico("A quantidade do Imposto Seletivo deve ser informada para alíquota ad rem");
            }

            if (quantidade.Sinal <= 0)
            {
                throw Generico("A quantidade do Imposto Seletivo deve ser maior do que zero para alíquota ad rem");
            }

            if (seletivo.Unidade is null)
            {
                throw Generico("A unidade de medida do Imposto Seletivo deve ser informada para alíquota ad rem");
            }
        }

        if (item.Quantidade is { Sinal: <= 0 })
        {
            throw Generico("A quantidade do item deve ser maior do que zero");
        }
    }

    private static ValorSeletivo CalcularValor(SeletivoInformado seletivo, TratamentoDoSeletivo doSeletivo)
    {
        var tratamento = doSeletivo.Tratamento;
        var adValorem = doSeletivo.Taxa.AdValorem?.ComEscala(4).Fracao();
        var adRem = doSeletivo.Taxa.AdRem?.ComEscala(4);
        var variaveis = new Variaveis
        {
            [Variaveis.Quantidade] = seletivo.Quantidade ?? default,
            [Variaveis.BaseDeCalculoInformada] = seletivo.BaseCalculo ?? default,
            [Variaveis.ImpostoSeletivoInformado] = seletivo.ImpostoInformado ?? default,
            [Variaveis.ImpostoSeletivoCalculado] = default,
            [Variaveis.AliquotaAdValorem] = adValorem ?? default,
            [Variaveis.AliquotaAdRem] = adRem ?? default,
        };
        var baseDeCalculo = variaveis.Avaliar(tratamento.FormulaDaBase).Fiscal();
        variaveis[Variaveis.BaseDeCalculo] = baseDeCalculo;
        variaveis[Variaveis.TributoCalculado] = variaveis.Avaliar(tratamento.FormulaDoCalculado).Fiscal();
        var formulaDoDevido = tratamento.FormulaDoDevido;
        var valor = formulaDoDevido.Length == 0 ? default : variaveis.Avaliar(formulaDoDevido).Fiscal();
        return new ValorSeletivo(baseDeCalculo, valor, adValorem, adRem);
    }

    private SeletivoCalculado Montar(
        SeletivoInformado seletivo, TratamentoDoSeletivo doSeletivo, ValorSeletivo apurado)
    {
        var texto = memoria.DoSeletivo(seletivo, doSeletivo, apurado);
        return new SeletivoCalculado
        {
            CSTIS = seletivo.Codigos.Cst,
            CClassTribIS = seletivo.Codigos.Classificacao,
            VBCIS = apurado.Base.EmMoeda(),
            PIS = apurado.AdValorem?.Percentual().EmAliquota(),
            PISEspec = apurado.AdRem?.EmAliquota(),
            AdRemIS = apurado.AdRem?.EmAliquota(),
            UTrib = seletivo.Unidade,
            QTrib = seletivo.Quantidade?.EmQuantidade(),
            VIS = apurado.Valor.EmMoeda(),
            MemoriaCalculo = texto,
        };
    }
}
