using System.Globalization;
using Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

namespace Bertoluchi.ReformaTributaria.Motor.Observabilidade;

internal sealed record RecusaDoItem(EstadoDoItem Estado, Violacao Violacao);

internal sealed record ItemObservado(ObjetoObservado Objeto, Totais? Contribuicao = null);

internal static class ObservacaoDoRegimeGeral
{
    public const string Rota = "/api/calculadora/observabilidade/regime-geral";

    private const string Servidor = "http://localhost";
    private const string ErrosDoCorpo = Servidor + "/calculadora/observabilidade/erros";
    private const string ErrosDoItem = Servidor + "/api/calculadora/observabilidade/erros";

    public static Observacao Calcular(Nucleo nucleo, ObjetoDeEntrada entrada)
    {
        var lida = LeituraDaOperacao.Ler(entrada);
        if (lida.Validacao.Violacoes.Count > 0)
        {
            throw Recusa(Violacoes.Montar(
                lida.Validacao.Violacoes,
                entrada.Elemento,
                ErrosDoCorpo,
                campo => "#/" + campo.Replace('[', '/').Replace("]", "", StringComparison.Ordinal).Replace('.', '/')));
        }

        ContextoDaOperacao contexto;
        try
        {
            contexto = ContextoDaOperacao.Abrir(nucleo, lida.Operacao);
        }
        catch (ErroDeCalculo erro) when (erro.Codigo.Length > 0)
        {
            throw Recusa([Detalhar(nucleo, erro, "-1").Violacao]);
        }

        return ObservarOperacao(contexto, lida);
    }

    private static Observacao ObservarOperacao(ContextoDaOperacao contexto, EntradaLida lida)
    {
        var calculo = new CalculoDoItem(contexto);
        var observados = lida.Itens
            .Select((lido, indice) => ObservarItem(contexto.Nucleo, calculo, lido, indice))
            .ToList();
        var contribuicoes = observados.Select(observado => observado.Contribuicao).OfType<Totais>().ToList();
        return new Observacao
        {
            Oper = contexto.MontarOperacao(lida.Operacao),
            Objetos = [.. observados.Select(observado => observado.Objeto).OrderBy(objeto => objeto.NObj)],
            Total = contribuicoes.Count > 0 ? Totais.Somar(contribuicoes).Montar() : null,
        };
    }

    private static ItemObservado ObservarItem(Nucleo nucleo, CalculoDoItem calculo, ItemLido lido, int indice)
    {
        var item = lido.Item;
        if (item.Nulo)
        {
            throw ErroDeCalculo.Interno(
                "java.lang.IllegalArgumentException: HV000116: The object to be validated must not be null.");
        }

        var posicao = indice.ToString(CultureInfo.InvariantCulture);
        var semValidacao = new ObjetoDeEntrada(lido.Elemento, "", new Validacao());
        var numero = semValidacao.Inteiro(CamposDaEntrada.Numero) ?? indice + 1;
        if (lido.Violacoes.Count > 0)
        {
            var erros = Violacoes.Montar(
                lido.Violacoes,
                lido.Elemento,
                ErrosDoItem,
                campo => $"#/{CamposDaEntrada.Itens}/{posicao}/{campo}");
            return new(new ObjetoObservado
            {
                NObj = numero,
                EstadoItem = EstadoDoItem.InconsistenciaDeEntrada,
                Erros = erros,
            });
        }

        try
        {
            var calculado = calculo.Calcular(item);
            var estado = item.Aliquotas is null ? EstadoDoItem.Calculado : EstadoDoItem.CalculoSimulado;
            var objeto = new ObjetoObservado { NObj = numero, EstadoItem = estado, TribCalc = calculado.Saida };
            return new(objeto, calculado.Contribuicao);
        }
        catch (Exception erro) when (erro is ErroDeCalculo or DivideByZeroException)
        {
            var recusa = Detalhar(nucleo, erro as ErroDeCalculo ?? ErroDeCalculo.Interno(erro.Message), posicao);
            var objeto = new ObjetoObservado { NObj = numero, EstadoItem = recusa.Estado, Erros = [recusa.Violacao] };
            return new(objeto);
        }
    }

    private static RecusaDoItem Detalhar(Nucleo nucleo, ErroDeCalculo erro, string indice)
    {
        var problema = nucleo.Base.Problema(erro.Codigo);
        var codigo = problema is null ? "CAL-999" : erro.Codigo;
        var violacao = new Violacao
        {
            Type = $"{ErrosDoItem}?codigo={codigo}",
            Title = erro.Titulo,
            Code = codigo,
            Pointer = problema?.Campo is { } campo
                ? $"#/{CamposDaEntrada.Itens}/{indice}/{campo}"
                : $"#/{CamposDaEntrada.Itens}/{indice}",
            Detail = erro.Message,
        };
        return new RecusaDoItem(problema?.Estado ?? EstadoDoItem.FalhaTecnica, violacao);
    }

    private static ErroDeCalculo Recusa(IReadOnlyList<Violacao> erros) =>
        ErroDeCalculo.ComViolacoes("Erros no processamento do cálculo", erros);
}
