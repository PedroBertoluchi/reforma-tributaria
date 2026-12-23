using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class RegimeGeral
{
    public const string Rota = "/api/calculadora/regime-geral";

    public static void Calcular(Nucleo nucleo, Objeto e, Utf8JsonWriter s)
    {
        var lida = Leitura.Ler(e);
        for (var i = 0; i < lida.Itens.Count; i++)
        {
            foreach (var (campo, mensagem) in lida.Itens[i].Violacoes)
            {
                lida.Validacao.Adicionar(string.Create(CultureInfo.InvariantCulture, $"itens[{i}].{campo}"), mensagem);
            }
        }

        lida.Validacao.Concluir();
        var operacao = lida.Operacao;
        var calculo = Calculo.Abrir(nucleo, operacao);
        var objetos = new List<(long Numero, JsonNode Objeto)>();
        foreach (var item in operacao.Itens)
        {
            if (item.Nulo)
            {
                throw ErroDeCalculo.NaoPrevisto("", 500);
            }

            var tributos = calculo.Processar(item);
            objetos.Add((item.Numero, Saida.Objeto(
                ("nObj", Saida.Numero(item.Numero)),
                ("tribCalc", tributos),
                ("calculoSimulado", JsonValue.Create(item.Aliquotas is not null)))));
        }

        Saida.Objeto(
            ("oper", calculo.Oper(operacao)),
            ("objetos", Saida.Lista(objetos.OrderBy(o => o.Numero).Select(o => o.Objeto))),
            ("total", Saida.Objeto(("tribCalc", calculo.Total())))).WriteTo(s);
    }
}
