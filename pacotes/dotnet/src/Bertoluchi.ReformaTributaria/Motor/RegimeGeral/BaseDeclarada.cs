using System.Globalization;
using System.Numerics;
using System.Text.Json;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed partial class Calculo
{
    private static readonly string[] SoDeNaturezaDefinida = ["vII", "vICMS", "vICMSUFDest", "vFCP", "vFCPUFDest", "vICMSMono", "vISSQN"];

    private Item BaseLegada(Item item)
    {
        if (item.Seletivo is not { } s)
        {
            return item.BaseCalculo is null ? throw _base.Erro("BaseCalculoNaoInformada", "MESSAGE") : item;
        }

        var doSeletivo = s.BaseCalculo ?? throw _base.Erro(
            "ErroGenericoValidacao",
            "A base de cálculo do Imposto Seletivo deve ser informada quando o grupo de Imposto Seletivo é informado");
        if (item.BaseCalculo is not { } b)
        {
            return item with { BaseCalculo = doSeletivo + (s.ImpostoInformado ?? default) };
        }

        if (s.ImpostoInformado is { } i)
        {
            return b.Igual(doSeletivo + i)
                ? item
                : throw _base.Erro(
                    "BaseCalculoInconsistente", "MESSAGE", b.TextoSimples(), doSeletivo.TextoSimples(), i.TextoSimples());
        }

        return b < doSeletivo
            ? throw _base.Erro(
                "BaseCalculoMenorBaseCalculoImpostoSeletivo", "MESSAGE", b.TextoSimples(), doSeletivo.TextoSimples())
            : item;
    }

    private Item AplicarComponentes(IReadOnlyList<(string Nome, DecimalExato Valor)> componentes, Item item)
    {
        var (rg, seletivo) = SomarComponentes(componentes, item);
        var (calculada, declarada, nome) = item.Seletivo is { } s
            ? (seletivo, s.BaseCalculo, "do Imposto Seletivo calculada")
            : (rg, item.BaseCalculo, "calculada");
        if (calculada.Sinal < 0)
        {
            throw _base.Erro("ErroGenericoValidacao", $"A base de cálculo {nome} a partir dos componentes é negativa");
        }

        if (declarada is { } d)
        {
            return d.Igual(calculada)
                ? item
                : throw _base.Erro("BaseCalculoComponentesInconsistente", "MESSAGE", TextoDaBase(d), TextoDaBase(calculada));
        }

        return item.Seletivo is { } alvo
            ? item with { Seletivo = alvo with { BaseCalculo = calculada } }
            : item with { BaseCalculo = calculada };
    }

    private static string TextoDaBase(DecimalExato v) => (v.Enxuto().Escala <= 2 ? v.ComEscala(2) : v).TextoSimples();

    private (DecimalExato Rg, DecimalExato Is) SomarComponentes(
        IReadOnlyList<(string Nome, DecimalExato Valor)> componentes, Item item)
    {
        var natureza = (Vazio(item.Ncm), Vazio(item.Nbs)) switch
        {
            (false, true) => "BEM",
            (true, false) => "SERVICO",
            _ => null,
        };
        var casas = Math.Max(0, componentes.Max(c => c.Valor.Escala));
        var corpo = Json.Escrever(s =>
        {
            s.WriteStartObject();
            s.WriteString("anoFatoGerador", _data.AsSpan(0, 4));
            s.WriteString("tipoDocumento", (_tipoDocumento ?? 0).ToString(CultureInfo.InvariantCulture));
            s.WriteString("natureza", natureza ?? "BEM");
            foreach (var (nome, valor) in componentes)
            {
                if (natureza is not null || !SoDeNaturezaDefinida.Contains(nome))
                {
                    s.WriteString(nome, valor.MoverPontoDireita(casas).TextoSimples());
                }
            }

            s.WriteEndObject();
        });
        using var entrada = JsonDocument.Parse(corpo);
        var resultado = Json.Escrever(s =>
            BaseCalculoUnificada.Calcular(_nucleo, new Objeto(entrada.RootElement, "", new Validacao()), s));
        using var saida = JsonDocument.Parse(resultado);
        DecimalExato Ler(string nome)
        {
            var digitos = saida.RootElement.GetProperty(nome).GetRawText().Replace(".", "", StringComparison.Ordinal);
            return new DecimalExato(BigInteger.Parse(digitos, NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture), casas + 2)
                .ComEscala(casas);
        }
        return (Ler("baseRG"), Ler("baseIS"));
    }
}
