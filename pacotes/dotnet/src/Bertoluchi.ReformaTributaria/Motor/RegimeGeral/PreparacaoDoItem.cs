using System.Globalization;
using Bertoluchi.ReformaTributaria.Motor.BaseDeCalculo;
using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed class PreparacaoDoItem(ContextoDaOperacao contexto)
{
    private readonly BaseDeDados _tabelas = contexto.Tabelas;

    public ItemCalculavel Preparar(ItemCalculavel informado)
    {
        var item = contexto.Documento is { NcmZero: true } && RegraDeNomenclatura.NcmZerado(informado.Ncm)
            ? informado with { Ncm = null }
            : informado;
        item = item.Componentes is { } componentes
            ? AplicarComponentes(componentes, item)
            : ConferirBaseInformada(item);
        ConferirCodigos(item);
        return item;
    }

    private void ConferirCodigos(ItemCalculavel item)
    {
        if (!ConversaoDeValor.SemCodigo(item.Ncm) && !ConversaoDeValor.SemCodigo(item.Nbs))
        {
            throw _tabelas.Erro("NcmNbsSimultaneas");
        }

        if (!ConversaoDeValor.SemCodigo(item.Ncm) && _tabelas.Ncm.Vigente(item.Ncm, contexto.Data) is null)
        {
            throw _tabelas.Erro("NcmNaoEncontrada", item.Ncm, contexto.Data);
        }

        if (!ConversaoDeValor.SemCodigo(item.Nbs) && _tabelas.Nbs.Vigente(item.Nbs, contexto.Data) is null)
        {
            throw _tabelas.Erro("NbsNaoEncontrada", item.Nbs, contexto.Data);
        }
    }

    private ItemCalculavel ConferirBaseInformada(ItemCalculavel item)
    {
        if (item.Seletivo is not { } seletivo)
        {
            return item.BaseCalculo is null ? throw _tabelas.Erro("BaseCalculoNaoInformada") : item;
        }

        var doSeletivo = seletivo.BaseCalculo ?? throw _tabelas.ErroGenerico(
            "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo "
            + "é informado");
        if (item.BaseCalculo is not { } informada)
        {
            return item with { BaseCalculo = doSeletivo + (seletivo.ImpostoInformado ?? default) };
        }

        if (seletivo.ImpostoInformado is { } imposto)
        {
            return informada.Igual(doSeletivo + imposto)
                ? item
                : throw _tabelas.Erro(
                    "BaseCalculoInconsistente",
                    informada.TextoSimples(),
                    doSeletivo.TextoSimples(),
                    imposto.TextoSimples());
        }

        return informada < doSeletivo
            ? throw _tabelas.Erro(
                "BaseCalculoMenorBaseCalculoImpostoSeletivo",
                informada.TextoSimples(),
                doSeletivo.TextoSimples())
            : item;
    }

    private ItemCalculavel AplicarComponentes(IReadOnlyList<Componente> componentes, ItemCalculavel item)
    {
        var casas = Math.Max(0, componentes.Max(componente => componente.Valor.Escala));
        var bases = SomarComponentes(componentes, item, casas);
        var (soma, declarada, nome) = item.Seletivo is { } seletivo
            ? (bases.Seletivo, seletivo.BaseCalculo, "do Imposto Seletivo calculada")
            : (bases.Rg, item.BaseCalculo, "calculada");
        var calculada = soma.ComEscala(casas);
        if (calculada.Sinal < 0)
        {
            throw _tabelas.ErroGenerico($"A base de cálculo {nome} a partir dos componentes é negativa");
        }

        if (declarada is { } informada)
        {
            return informada.Igual(calculada)
                ? item
                : throw _tabelas.Erro(
                    "BaseCalculoComponentesInconsistente", TextoDaBase(informada), TextoDaBase(calculada));
        }

        return item.Seletivo is { } alvo
            ? item with { Seletivo = alvo with { BaseCalculo = calculada } }
            : item with { BaseCalculo = calculada };
    }

    private static string TextoDaBase(DecimalExato valor) =>
        (valor.Enxuto().Escala <= 2 ? valor.ComEscala(2) : valor).TextoSimples();

    private BasesUnificadas SomarComponentes(
        IReadOnlyList<Componente> componentes, ItemCalculavel item, int casas)
    {
        var natureza = (ConversaoDeValor.SemCodigo(item.Ncm), ConversaoDeValor.SemCodigo(item.Nbs)) switch
        {
            (false, true) => BaseUnificada.Bem,
            (true, false) => BaseUnificada.Servico,
            _ => null,
        };
        var considerados = componentes
            .Where(componente => natureza is not null || !BaseUnificada.ExigeNatureza(componente.Nome));
        foreach (var componente in considerados)
        {
            ExigirNumeroLegivel(componente.Valor.MoverPontoDireita(casas));
        }

        var porCampo = componentes.ToDictionary(
            componente => componente.Nome, componente => componente.Valor, StringComparer.Ordinal);
        var valores = BaseUnificada.Campos
            .Select(campo => porCampo.TryGetValue(campo, out var valor) ? valor : (DecimalExato?)null)
            .ToArray();
        var ano = long.Parse(contexto.Data.AsSpan(0, 4), CultureInfo.InvariantCulture);
        return BaseUnificada.Somar(contexto.Nucleo, ano, contexto.TipoDeDocumento, natureza, valores);
    }

    private static void ExigirNumeroLegivel(DecimalExato valor)
    {
        var texto = valor.TextoSimples();
        if (!DecimalExato.TentarLer(texto, out _))
        {
            throw ConversaoDeValor.NumeroInvalido(texto);
        }
    }
}
