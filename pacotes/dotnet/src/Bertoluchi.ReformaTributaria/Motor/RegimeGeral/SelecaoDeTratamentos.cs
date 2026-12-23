namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal readonly record struct ClassificacaoComTratamento(
    ClassificacaoTributaria Classificacao, TratamentoTributario Tratamento);

internal sealed record Tratamentos(
    ClassificacaoTributaria Classificacao,
    TratamentoTributario Tratamento,
    ClassificacaoComTratamento? Desoneracao,
    TratamentoDoSeletivo? Seletivo);

internal sealed class SelecaoDeTratamentos(
    ContextoDaOperacao contexto,
    Classificador classificador,
    ConferenciaDeNomenclatura nomenclatura,
    CalculoDoImpostoSeletivo seletivo)
{
    public Tratamentos Selecionar(ItemCalculavel item)
    {
        var tabelas = contexto.Tabelas;
        var classificacao = ClassificarCbsIbs(item.Codigos, item);
        var tratamento = classificador.Tratamento(classificacao.Tributaria);
        ClassificacaoComTratamento? desoneracao = null;
        if (tratamento.ExigeTributacaoRegular)
        {
            var regular = item.Regular ?? throw tabelas.Erro(
                "TributacaoRegularNaoInformada", item.Codigos.Classificacao, item.Codigos.Cst);
            desoneracao = new ClassificacaoComTratamento(classificacao.Tributaria, tratamento);
            classificacao = ClassificarCbsIbs(regular, item);
            tratamento = classificador.Tratamento(classificacao.Tributaria);
            if (tratamento.IncompativelComSuspensao)
            {
                throw tabelas.Erro("IncompatibilidadeSuspensao", regular.Classificacao, regular.Cst);
            }
        }
        else if (item.Regular is { } regular && contexto.Documento is not null)
        {
            var informada = classificador.Classificar(regular.Classificacao, Tributo.Cbs);
            nomenclatura.ExigirVinculoComDocumento(informada.Tributaria);
        }

        nomenclatura.Conferir(item, classificacao.Tributaria);
        var doSeletivo = seletivo.LerTratamento(item);
        return new Tratamentos(classificacao.Tributaria, tratamento, desoneracao, doSeletivo);
    }

    private ClassificacaoVigente ClassificarCbsIbs(CodigoTributario codigos, ItemCalculavel item)
    {
        var classificacao = classificador.Classificar(codigos.Classificacao, Tributo.Cbs);
        classificador.ConferirCst(classificacao, codigos.Cst, item, NomeDoImposto.CbsIbs);
        nomenclatura.ExigirVinculoComDocumento(classificacao.Tributaria);
        return classificacao;
    }
}
