using System.Collections.Frozen;

namespace Bertoluchi.ReformaTributaria.Motor.RegimeGeral;

internal sealed class Variaveis
{
    public const string Quantidade = "quantidade";
    public const string BaseDeCalculo = "baseCalculo";
    public const string Aliquota = "aliquota";
    public const string AliquotaEfetiva = "aliquotaEfetiva";
    public const string BaseDeCalculoInformada = "baseCalculoInformada";
    public const string ImpostoSeletivoInformado = "impostoSeletivoInformado";
    public const string ImpostoSeletivoCalculado = "impostoSeletivoCalculado";
    public const string PercentualDeReducao = "percentualReducao";
    public const string RedutorDeCompraGovernamental = "pRedutorCompraGov";
    public const string AliquotaPadraoOuReferencia = "aliquotaPadraoOuReferencia";
    public const string AliquotaDeReferencia = "aliquotaReferencia";
    public const string AliquotaAdValorem = "aliquotaAdValorem";
    public const string AliquotaAdRem = "aliquotaAdRem";
    public const string Ajuste = "ajuste";
    public const string Redutor = "redutor";
    public const string AliquotaAdRemPrincipal = "aliquotaAdRemPrincipal";
    public const string AliquotaAdRemSecundaria = "aliquotaAdRemSecundaria";
    public const string VariacaoEmPontos = "variacaoPontoPercentual";
    public const string Biocombustivel = "pBio";
    public const string PercentualDeDiferimento = "percentualDiferimento";
    public const string TributoCalculado = "tributoCalculado";

    private static readonly FrozenSet<string> Conhecidas = FrozenSet.ToFrozenSet(
        [
            Quantidade, BaseDeCalculo, Aliquota,
            AliquotaEfetiva, BaseDeCalculoInformada, ImpostoSeletivoInformado,
            ImpostoSeletivoCalculado, PercentualDeReducao, RedutorDeCompraGovernamental,
            AliquotaPadraoOuReferencia, AliquotaDeReferencia, AliquotaAdValorem,
            AliquotaAdRem, Ajuste, Redutor,
            AliquotaAdRemPrincipal, AliquotaAdRemSecundaria, VariacaoEmPontos,
            Biocombustivel, PercentualDeDiferimento, TributoCalculado,
        ],
        StringComparer.Ordinal);

    private readonly Dictionary<string, DecimalExato> _valores = new(StringComparer.Ordinal);

    public DecimalExato this[string nome]
    {
        set => _valores[nome] = value;
    }

    public DecimalExato Avaliar(string expressao) =>
        Expressao.Avaliar(expressao, Buscar) ?? throw ErroDeCalculo.Interno("Erro ao avaliar expressão");

    private DecimalExato? Buscar(string nome)
    {
        if (_valores.TryGetValue(nome, out var valor))
        {
            return valor;
        }

        return Conhecidas.Contains(nome) ? DecimalExato.Zero : null;
    }
}
