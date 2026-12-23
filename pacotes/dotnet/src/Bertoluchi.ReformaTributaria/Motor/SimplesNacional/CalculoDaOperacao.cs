namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal static class CalculoDaOperacao
{
    public const string Assistido = "/api/calculadora/observabilidade/simples-nacional";
    public const string NaoAssistido = Assistido + "/nao-assistido";

    public static IReadOnlyList<string> Rotas { get; } = [Assistido, NaoAssistido];

    public static bool Atende(string rota) => rota is Assistido or NaoAssistido;

    public static SimplesCalculado Calcular(Nucleo nucleo, string rota, string corpo)
    {
        var assistido = rota == Assistido;
        var operacao = LeitorDaOperacao.Ler(corpo, assistido);
        var preparacao = new Preparacao(nucleo.Base, Catalogo.Embutido, operacao);
        var contexto = (assistido ? preparacao.Assistida() : preparacao.NaoAssistida())
            ?? throw ErroDeCalculo.ComViolacoes(
                "Erros no processamento do cálculo do Simples Nacional", preparacao.Erros);
        if (operacao.Itens?.Any(item => item.Nulo) == true)
        {
            throw ErroDeCalculo.Interno(
                "Cannot invoke \"br.gov.serpro.rtc.api.simplesnacional.model.input.ItemSimplesInput.numero()\" "
                    + "because \"item\" is null");
        }

        return Montar(operacao, contexto);
    }

    private static SimplesCalculado Montar(OperacaoInformada operacao, Contexto contexto)
    {
        var calculados = (operacao.Itens ?? [])
            .Select((item, indice) => new CalculoDoItem(contexto, item, indice).Calcular())
            .ToList();
        var ordenados = calculados.OrderBy(calculado => calculado.Objeto.NObj).ToList();
        return new SimplesCalculado
        {
            Oper = DescreverOperacao(operacao, contexto),
            ResolucaoAliquotas = ResumirResolucao(contexto, calculados),
            Objetos = [.. ordenados.Select(calculado => calculado.Objeto)],
            Total = Totalizacao.Totalizar(
                [.. ordenados.Select(calculado => calculado.Tributos).OfType<TributosApurados>()]),
        };
    }

    private static ResolucaoDasAliquotas? ResumirResolucao(Contexto contexto, List<ItemCalculado> calculados) =>
        contexto.Linha is { } linha
            ? new ResolucaoDasAliquotas
            {
                FatorR = linha.FatorR,
                IndSublimite = linha.Impedimento,
                Itens = [.. calculados.Select(calculado => calculado.Resolucao).OfType<ResolucaoDoItem>()],
                Avisos = contexto.Avisos,
            }
            : null;

    private static OperacaoDoSimplesCalculada DescreverOperacao(OperacaoInformada operacao, Contexto contexto)
    {
        var comVocabulario = contexto.Vocabulario is not null;
        return new OperacaoDoSimplesCalculada
        {
            Data = operacao.Data,
            TpDoc = operacao.TpDoc,
            CRT = operacao.Crt,
            TpRegimeIBSCBS = operacao.TpRegime,
            OpSimpNac = comVocabulario ? operacao.OpSimpNac : null,
            RegApIBSCBSSN = comVocabulario ? operacao.RegApIbsCbs : null,
            RegApTribSN = comVocabulario ? operacao.RegApTrib : null,
            TpEnteGov = operacao.TpEnteGov,
            RegimeApuracao = comVocabulario ? contexto.Regime.Codigo : null,
        };
    }
}
