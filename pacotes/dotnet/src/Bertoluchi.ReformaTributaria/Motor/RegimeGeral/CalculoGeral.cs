using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal static class CalculoGeral
{
    public const string Rota = "/api/calculadora/regime-geral";

    public static Roc Calcular(Nucleo nucleo, ObjetoDeEntrada entrada)
    {
        var lida = LeituraDaOperacao.Ler(entrada);
        RecusarItensInvalidos(lida);
        var operacao = lida.Operacao;
        var contexto = ContextoDaOperacao.Abrir(nucleo, operacao);
        var calculo = new CalculoDoItem(contexto);
        var calculados = operacao.Itens.Select(item => CalcularObjeto(calculo, item)).ToList();
        return new Roc
        {
            Oper = contexto.MontarOperacao(operacao),
            Objetos = [.. calculados.Select(calculado => calculado.Saida).OrderBy(objeto => objeto.NObj)],
            Total = Totais.Somar(calculados.Select(calculado => calculado.Contribuicao)).Montar(),
        };
    }

    private static void RecusarItensInvalidos(EntradaLida lida)
    {
        foreach (var (indice, item) in lida.Itens.Index())
        {
            foreach (var (campo, mensagem) in item.Violacoes)
            {
                var caminho = string.Create(CultureInfo.InvariantCulture, $"{CamposDaEntrada.Itens}[{indice}].{campo}");
                lida.Validacao.Adicionar(caminho, mensagem);
            }
        }

        lida.Validacao.Concluir();
    }

    private static ComContribuicao<ObjetoDoRoc> CalcularObjeto(CalculoDoItem calculo, ItemCalculavel item)
    {
        if (item.Nulo)
        {
            throw ErroDeCalculo.Interno("");
        }

        var calculado = calculo.Calcular(item);
        var objeto = new ObjetoDoRoc
        {
            NObj = item.Numero,
            TribCalc = calculado.Saida,
            CalculoSimulado = item.Aliquotas is not null,
        };
        return new(objeto, calculado.Contribuicao);
    }
}
