using System.Globalization;

namespace Bertoluchi.ReformaTributaria.Motor;

internal readonly record struct Classificacao(Linha Linha, Linha Situacao);

internal readonly record struct Produto(string Tabela, string Aliquotas, string Excecoes, string Campo);

internal sealed partial class Calculo
{
    private const int Is = 1;
    private const int Cbs = 2;
    private const int IbsUf = 3;
    private const int IbsMun = 4;

    private static readonly Produto AdValorem = new("aliquotasAdValoremProduto", "aliquotasAdValorem", "excecoesAdValoremProduto", "ncm");
    private static readonly Produto AdRem = new("aliquotasAdRemProduto", "aliquotasAdRem", "excecoesAdRemProduto", "ncm");
    private static readonly Produto Servico = new("aliquotasAdValoremServico", "aliquotasAdValorem", "excecoesAdValoremServico", "nbs");

    private static string Numero(int n) => n.ToString(CultureInfo.InvariantCulture);

    private static bool Vazio(string? texto) => string.IsNullOrWhiteSpace(texto);

    private Linha? Situacao(string cst, int tributo)
    {
        foreach (var vinculo in _base.Por("tributosSituacoes", Numero(tributo)))
        {
            if (vinculo.Vigente(_data) && _base.Vigente("situacoesTributarias", vinculo.S("situacao"), _data) is { } s && s.S("cst") == cst)
            {
                return s;
            }
        }

        return null;
    }

    private Classificacao Classificar(string codigo, int tributo)
    {
        var numero = Numero(tributo);
        foreach (var c in _base.Por("classificacoes", codigo))
        {
            if (c.Vigente(_data)
                && _base.Vigente("situacoesTributarias", c.S("situacao"), _data) is { } s
                && _base.Por("tributosSituacoes", numero).Any(v => v.S("situacao") == c.S("situacao") && v.Vigente(_data))
                && _base.Vigente("tributos", numero, _data) is not null)
            {
                return new Classificacao(c, s);
            }
        }

        throw _base.Erro(
            "ClassificacaoTributariaNaoEncontrada", "MESSAGE1", codigo, _data, tributo == Is ? "Imposto Seletivo" : "CBS e IBS");
    }

    private Linha Tratamento(Linha classificacao)
    {
        var id = classificacao.S("id");
        var vinculo = _base.Vigente("tratamentosClassificacoes", id, _data)
            ?? throw _base.Erro("TratamentoClassificacaoNaoEncontrado", "MESSAGE", id, _data);
        return _base.Primeira("tratamentos", vinculo.S("tratamento"))
            ?? throw _base.Erro("TratamentoTributarioNaoEncontrado", "MESSAGE", vinculo.S("tratamento"));
    }

    private bool Excecao(string tabela, string campo, string vinculo, string codigo) =>
        _base.Todas(tabela).Any(e =>
            e.S("vinculo") == vinculo && codigo.StartsWith(e.S(campo), StringComparison.Ordinal) && e.Vigente(_data));

    private Linha? AliquotaProduto(Produto produto, string codigo, int tributo) =>
        Vinculadas(produto, codigo, tributo).FirstOrDefault();

    private Linha? DoServico(string nbs, int tributo, string? classificacao)
    {
        var achadas = Vinculadas(Servico, nbs, tributo)
            .Where(a => classificacao is null || a.S("classificacao") == classificacao)
            .Take(2)
            .ToList();
        return achadas.Count > 1 ? throw Multiplos() : achadas.FirstOrDefault();
    }

    private ErroDeCalculo Multiplos() =>
        _base.Erro("ErroGenericoValidacao", "Consulta retornou múltiplos valores quando apenas um era esperado.");

    private IEnumerable<Linha> Vinculadas(Produto produto, string codigo, int tributo)
    {
        if (_base.Primeira(produto.Campo, codigo) is null)
        {
            yield break;
        }

        var numero = Numero(tributo);
        for (var n = codigo.Length; n > 0; n--)
        {
            var prefixo = codigo[..n];
            foreach (var a in _base.Por(produto.Tabela, prefixo))
            {
                if (a.Vigente(_data)
                    && _base.Todas(produto.Aliquotas).FirstOrDefault(d => d.S("id") == a.S("aliquota")) is { } dados
                    && dados.S("tributo") == numero
                    && !Excecao(produto.Excecoes, produto.Campo, a.S("id"), codigo)
                    && !Excecao(produto.Excecoes, produto.Campo, a.S("id"), prefixo))
                {
                    yield return dados;
                }
            }
        }
    }

    private bool TemAnexo(string tabela, string id) => _base.Por(tabela, id).Any(a => a.Vigente(_data));
}
