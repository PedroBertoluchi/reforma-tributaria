using System.Globalization;
using System.Text.Json;
using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal static class Observabilidade
{
    public const string Rota = "/api/calculadora/observabilidade/regime-geral";

    private const string Servidor = "http://localhost";

    public static RespostaDeServico Executar(Nucleo nucleo, Objeto e)
    {
        var lida = Leitura.Ler(e);
        if (lida.Validacao.Violacoes.Count > 0)
        {
            return Recusada(Violacoes.Montar(
                lida.Validacao.Violacoes,
                e.Elemento,
                Servidor + "/calculadora/observabilidade/erros",
                c => "#/" + c.Replace('[', '/').Replace("]", "", StringComparison.Ordinal).Replace('.', '/')));
        }

        var operacao = lida.Operacao;
        Calculo calculo;
        try
        {
            calculo = Calculo.Abrir(nucleo, operacao);
        }
        catch (ErroDeCalculo erro) when (erro.Codigo.Length > 0)
        {
            return Recusada([Excecao(nucleo, erro, "-1").Detalhe]);
        }

        var objetos = new List<(long Numero, JsonNode Objeto)>();
        var calculados = false;
        for (var i = 0; i < operacao.Itens.Count; i++)
        {
            var (numero, objeto, calculado) = ProcessarItem(nucleo, calculo, operacao.Itens[i], lida.Itens[i], i);
            calculados |= calculado;
            objetos.Add((numero, objeto));
        }

        var corpo = Saida.Objeto(
            ("oper", calculo.Oper(operacao)),
            ("objetos", Saida.Lista(objetos.OrderBy(o => o.Numero).Select(o => o.Objeto))),
            ("total", calculados ? Saida.Objeto(("tribCalc", calculo.Total())) : null));
        return new RespostaDeServico(200, Json.Escrever(s => corpo.WriteTo(s)));
    }

    private static (long Numero, JsonObject Objeto, bool Calculado) ProcessarItem(
        Nucleo nucleo, Calculo calculo, Item item, ItemLido lido, int indice)
    {
        if (item.Nulo)
        {
            throw ErroDeCalculo.NaoPrevisto("java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.", 500);
        }

        var posicao = indice.ToString(CultureInfo.InvariantCulture);
        var numero = new Objeto(lido.Bruto, "", new Validacao()).Inteiro("numero") ?? indice + 1;
        string estado;
        JsonNode? tributos = null;
        JsonArray? erros = null;
        if (lido.Violacoes.Count > 0)
        {
            estado = "INCONSISTENCIA_ENTRADA";
            erros = Saida.Lista(Violacoes.Montar(
                lido.Violacoes, lido.Bruto, Servidor + Rota.Replace("/regime-geral", "/erros", StringComparison.Ordinal), c => $"#/itens/{posicao}/{c}"));
        }
        else
        {
            try
            {
                tributos = calculo.Processar(item);
                estado = item.Aliquotas is null ? "CALCULADO" : "CALCULO_SIMULADO";
            }
            catch (ErroDeCalculo erro)
            {
                (estado, var detalhe) = Excecao(nucleo, erro, posicao);
                erros = Saida.Lista([detalhe]);
            }
            catch (DivideByZeroException erro)
            {
                (estado, var detalhe) = Excecao(nucleo, ErroDeCalculo.NaoPrevisto(erro.Message, 500), posicao);
                erros = Saida.Lista([detalhe]);
            }
        }

        var objeto = Saida.Objeto(
            ("nObj", Saida.Numero(numero)),
            ("estadoItem", Saida.Texto(estado)),
            ("tribCalc", tributos),
            ("erros", erros));
        return (numero, objeto, tributos is not null);
    }

    private static (string Estado, JsonObject Detalhe) Excecao(Nucleo nucleo, ErroDeCalculo erro, string indice)
    {
        var problema = nucleo.Base.Problema(erro.Codigo);
        var codigo = problema is null ? "CAL-999" : erro.Codigo;
        var ponteiro = problema?.Campo is { } campo ? $"#/itens/{indice}/{campo}" : $"#/itens/{indice}";
        var detalhe = new Detalhe(
            $"{Servidor}/api/calculadora/observabilidade/erros?codigo={codigo}", erro.Titulo, codigo, ponteiro, erro.Mensagem);
        return (problema?.Estado ?? "FALHA_TECNICA", detalhe.Json());
    }

    private static RespostaDeServico Recusada(IReadOnlyList<JsonObject> erros)
    {
        var corpo = Saida.Objeto(
            ("detail", Saida.Texto(string.Create(CultureInfo.InvariantCulture, $"O cálculo contém {erros.Count} erro(s)."))),
            ("instance", Saida.Texto(Rota)),
            ("status", Saida.Numero(422)),
            ("title", Saida.Texto("Erros no processamento do cálculo")),
            ("type", Saida.Texto("about:blank")),
            ("errors", Saida.Lista(erros)));
        return new RespostaDeServico(422, Json.Escrever(s => corpo.WriteTo(s)));
    }
}
