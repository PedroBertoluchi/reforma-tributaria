using System.Text.Json.Nodes;

namespace Bertoluchi.ReformaTributaria.Motor;

internal sealed record SimplesProcessado(long Numero, JsonObject Objeto, JsonObject? Resolucao, SimplesTributos? Tributos);

internal sealed partial class SimplesProcessamento(SimplesContexto contexto, SimplesItem item, int indice)
{
    private const string Cbs = "2";

    private readonly SimplesContexto _contexto = contexto;
    private readonly SimplesItem _item = item;
    private readonly int _indice = indice;

    public SimplesProcessado Processar()
    {
        long numero = _item.Numero ?? _indice + 1;
        if (_item.Numero is null)
        {
            Erro("VSN-010", "numero", "O número do item é obrigatório.");
        }

        var codigo = SimplesTexto.Informado(_item.Classificacao) is { } c ? SimplesTexto.Aparar(c) : null;
        if (codigo is not null && NaoImplementado(codigo))
        {
            return ItemNaoImplementado(numero, codigo);
        }

        var ncm = _contexto.NcmZero && _item.Ncm is "00" or "00000000" ? null : _item.Ncm;
        var nbs = _item.Nbs;
        var baseCalculo = Valor(_item.BaseCalculo, "baseCalculo", "VSN-001", "VSN-002");
        var estrutura = Nomenclatura(SimplesNomenclatura.Estrutura(_contexto.Nucleo, ncm, nbs, _contexto.Data));
        DecimalExato? seletivo = null;
        if (_contexto.AdmiteSeletivo)
        {
            seletivo = Valor(_item.Seletivo, "valorImpostoSeletivo", "VSN-003", "VSN-003");
        }
        else
        {
            SeletivoNaoAdmitido(_item.Seletivo);
        }

        var (classificacao, receita) = Classificar();
        if (classificacao is not null && estrutura && _erros.Count == 0)
        {
            Nomenclatura(SimplesNomenclatura.PorClassificacao(_contexto.Nucleo, _contexto.Sigla, classificacao, ncm, nbs, _contexto.Data));
        }

        var calcula = _contexto.Regime.B("inCalculaTributos");
        var ativa = new Atividade(null, null, false);
        DecimalExato? pIbs = null;
        DecimalExato? pCbs = null;
        JsonObject? resolucao = null;
        if (calcula)
        {
            ativa = AtividadeDoItem(receita);
            var cbs = ativa.Linha is not null && ativa.Admissivel && receita?.B("inExigeAliquota") == true;
            var ibs = cbs && _contexto.Regime.B("inGeraIbs");
            if (_contexto.Informadas)
            {
                pCbs = Aliquota(_item.PCbs, cbs, "pCBSSN", "VSN-004", "VSN-005");
                pIbs = Aliquota(_item.PIbs, ibs, "pIBSSN", "VSN-006", "VSN-007");
            }
            else if (_contexto.Linhas is { } linhas)
            {
                (pIbs, pCbs, resolucao) = DaLinha(ativa, cbs, ibs, linhas);
            }
        }

        if (_erros.Count > 0)
        {
            return ComErros(numero, resolucao);
        }

        if (receita is null || baseCalculo is not { } basica)
        {
            _estado = "FALHA_TECNICA";
            _erros.Add((JsonNode)_contexto.Catalogo.Erro("VSN-999", Ponteiro(null), "Falha no cálculo do item"));
            return ComErros(numero, resolucao);
        }

        var insumo = new SimplesInsumo(_contexto.Regime, receita, basica, seletivo, pIbs, pCbs, _contexto.Compra, _contexto.Casas);
        var razao = calcula ? Motivo(ativa) : _contexto.Catalogo.Motivo("REGIME_SOMENTE_RECEITA");
        var (tributosJson, tributos) = razao is null ? SimplesConta.Calcular(insumo) : SimplesConta.SemCalculo(insumo);
        var objeto = new JsonObject
        {
            ["nObj"] = numero,
            ["estadoItem"] = razao is null ? "CALCULADO" : "NAO_CALCULADO",
        };
        if (razao is not null)
        {
            objeto["motivoEstado"] = razao;
        }

        objeto["tribCalc"] = tributosJson;
        return new SimplesProcessado(numero, objeto, resolucao, tributos);
    }

    private SimplesProcessado ComErros(long numero, JsonObject? resolucao)
    {
        var objeto = new JsonObject { ["nObj"] = numero, ["estadoItem"] = _estado, ["erros"] = _erros };
        return new SimplesProcessado(numero, objeto, resolucao, null);
    }

    private SimplesProcessado ItemNaoImplementado(long numero, string codigo)
    {
        _estado = "NAO_IMPLEMENTADO";
        _erros.Add((JsonNode)_contexto.Catalogo.Erro("VSN-027", Ponteiro("cClassTrib"),
            $"A classificação tributária '{codigo}' ainda não possui tratamento implementado no cálculo do Simples Nacional na data '{_contexto.Data}'. Essa funcionalidade está prevista no roadmap e será disponibilizada em versão futura."));
        var resolucao = _contexto.Linhas is null
            ? null
            : Resolucao(CodigoDaAtividade(), null, null, null, null, null, "ITEM_NAO_IMPLEMENTADO", []);
        return ComErros(numero, resolucao);
    }

    private bool TributaCbs(Linha classificacao) =>
        _contexto.Nucleo.Por("tributosSituacoes", Cbs).Any(v => v.S("situacao") == classificacao.S("situacao"));

    private bool NaoImplementado(string codigo)
    {
        var (tabelas, data) = (_contexto.Nucleo, _contexto.Data);
        return tabelas.Por("classificacoes", codigo)
            .Where(c => c.Vigente(data) && TributaCbs(c))
            .Any(c => tabelas.Por("tratamentosClassificacoes", c.S("id"))
                .Where(v => v.Vigente(data))
                .Any(v => tabelas.Por("tratamentos", v.S("tratamento")).Any(t => t.B("possuiAjuste") && t.Vigente(data))));
    }

    private Linha? TipoDeReceita(string codigo)
    {
        var vocabulario = _contexto.Vocabulario;
        Linha? escolhida = null;
        foreach (var t in _contexto.Catalogo.Dados.Todas("tiposReceitaBruta"))
        {
            var proprio = t.S("vocabularioRegime");
            if (t.S("cd") != codigo || !t.Vigente(_contexto.Data) || (proprio.Length > 0 && proprio != vocabulario))
            {
                continue;
            }

            if (escolhida is null || MaisEspecifica(t, escolhida))
            {
                escolhida = t;
            }
        }

        return escolhida;

        static bool MaisEspecifica(Linha nova, Linha atual)
        {
            var comparacao = (nova.S("vocabularioRegime").Length > 0).CompareTo(atual.S("vocabularioRegime").Length > 0);
            return comparacao > 0 || (comparacao == 0 && string.CompareOrdinal(nova.S("inicio"), atual.S("inicio")) > 0);
        }
    }

    private (Linha? Classificacao, Linha? Receita) Classificar()
    {
        const string Campo = "cClassTrib";
        if (SimplesTexto.Informado(_item.Classificacao) is not { } texto)
        {
            Erro("VSN-020", Campo, "O código de classificação tributária (cClassTrib) é obrigatório e não foi informado.");
            return (null, null);
        }

        var codigo = SimplesTexto.Aparar(texto);
        var (tabelas, data, tpDoc) = (_contexto.Nucleo, _contexto.Data, SimplesTexto.Texto(_contexto.TpDoc));
        var comCbs = tabelas.Por("classificacoes", codigo).Where(TributaCbs).ToList();
        if (SimplesCatalogo.Recente(comCbs.Where(c => c.Vigente(data))) is not { } classificacao)
        {
            Erro("VSN-021", Campo, $"O cClassTrib '{codigo}' não existe ou não está vigente na data '{data}': o tpRBSN não pôde ser determinado.");
            return (null, null);
        }

        var vinculado = comCbs.Any(c => tabelas.Por("tiposDfeClassificacoes", c.S("id"))
            .Any(v => v.Vigente(data) && tabelas.Por("tiposDfe", tpDoc).Any(t => t.S("id") == v.S("tipoDfe") && t.Vigente(data))));
        if (!vinculado)
        {
            Erro("VSN-022", Campo, $"O cClassTrib '{codigo}' não é admissível para o tipo de documento fiscal {tpDoc}.");
            return (null, null);
        }

        var tpRbsn = classificacao.S("tpRBSN");
        var receita = TipoDeReceita(tpRbsn);
        if (receita is null)
        {
            Erro("VSN-026", Campo, $"Não há parametrização de efeito vigente para o tipo de receita bruta tpRBSN={tpRbsn} na data '{data}'.");
        }

        return (classificacao, receita);
    }
}
