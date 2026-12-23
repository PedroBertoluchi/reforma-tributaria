using Bertoluchi.ReformaTributaria.Motor.Nomenclatura;

namespace Bertoluchi.ReformaTributaria.Motor.SimplesNacional;

internal sealed record ItemCalculado(ObjetoDoSimples Objeto, ResolucaoDoItem? Resolucao, TributosApurados? Tributos);

internal sealed class CalculoDoItem
{
    private readonly Contexto _contexto;
    private readonly ItemInformado _item;
    private readonly int _indice;
    private readonly RecusasDoItem _recusas;
    private readonly LeituraDoItem _leitura;
    private readonly ClassificacaoDoItem _classificacao;
    private readonly AtividadeDoItem _atividade;
    private readonly AliquotasDoItem _aliquotas;

    private sealed record ValoresDoItem(TipoDeReceita? Receita, DecimalExato? BaseCalculo, DecimalExato? Seletivo);

    public CalculoDoItem(Contexto contexto, ItemInformado item, int indice)
    {
        _contexto = contexto;
        _item = item;
        _indice = indice;
        _recusas = new RecusasDoItem(contexto.Catalogo, indice);
        _leitura = new LeituraDoItem(contexto, item, _recusas);
        _classificacao = new ClassificacaoDoItem(contexto, item, _recusas);
        _atividade = new AtividadeDoItem(contexto, item, _recusas);
        _aliquotas = new AliquotasDoItem(contexto, item, _leitura, _recusas);
    }

    public ItemCalculado Calcular()
    {
        long numero = _item.Numero ?? _indice + 1;
        if (_item.Numero is null)
        {
            _recusas.Recusar(
                FalhasDoSimples.NumeroDoItemAusente, CamposDoSimples.Numero, "O número do item é obrigatório.");
        }

        if (Texto.Aparado(_item.Classificacao) is { } codigo && _classificacao.ExigeAjuste(codigo))
        {
            return RecusarNaoImplementado(numero, codigo);
        }

        var valores = LerValores();
        var atividade = _contexto.Regime.CalculaTributos
            ? _atividade.Declarar(valores.Receita)
            : AtividadeDeclarada.Nenhuma;
        var resolvidas = _aliquotas.Resolver(atividade, valores.Receita);
        if (_recusas.Erros.Count > 0)
        {
            return ComErros(numero, resolvidas.Resolucao);
        }

        if (valores is not { Receita: { } receita, BaseCalculo: { } baseCalculo })
        {
            return RecusarFalhaTecnica(numero, resolvidas.Resolucao);
        }

        var insumo = new InsumoDaConta
        {
            Regime = _contexto.Regime,
            Receita = receita,
            BaseCalculo = baseCalculo,
            Seletivo = valores.Seletivo,
            Aliquotas = resolvidas.Aliquotas,
            Compra = _contexto.Compra,
            Casas = _contexto.Casas,
        };
        return Fechar(numero, insumo, atividade, resolvidas.Resolucao);
    }

    private ValoresDoItem LerValores()
    {
        var ncm = _contexto.NcmZero && RegraDeNomenclatura.NcmZerado(_item.Ncm) ? null : _item.Ncm;
        var codigos = CodigosDoItem.Ler(ncm, _item.Nbs);
        var baseCalculo = _leitura.LerBaseDeCalculo();
        var estruturaAceita = _recusas.Aceitar(codigos.CriticarEstrutura(_contexto.Tabelas, _contexto.Data));
        var seletivo = _leitura.LerSeletivo();
        var (classificacao, receita) = _classificacao.Classificar();
        if (classificacao is { } classificada && estruturaAceita && _recusas.Erros.Count == 0)
        {
            var nomenclatura = new NomenclaturaPorClassificacao(
                _contexto.Tabelas, classificada, _contexto.Sigla, _contexto.Data);
            _recusas.Aceitar(nomenclatura.Criticar(codigos));
        }

        return new ValoresDoItem(receita, baseCalculo, seletivo);
    }

    private ItemCalculado Fechar(
        long numero, InsumoDaConta insumo, AtividadeDeclarada atividade, ResolucaoDoItem? resolucao)
    {
        var motivo = _contexto.Regime.CalculaTributos
            ? _atividade.MotivoDeNaoCalcular(atividade)
            : _contexto.Catalogo.Motivo("REGIME_SOMENTE_RECEITA");
        var apuracao = motivo is null ? Conta.Calcular(insumo) : Conta.SemCalculo(insumo);
        var objeto = new ObjetoDoSimples
        {
            NObj = numero,
            EstadoItem = motivo is null ? EstadoDoItem.Calculado : EstadoDoItem.NaoCalculado,
            MotivoEstado = motivo,
            TribCalc = apuracao.TribCalc,
        };
        return new ItemCalculado(objeto, resolucao, apuracao.Tributos);
    }

    private ItemCalculado ComErros(long numero, ResolucaoDoItem? resolucao) => new(
        new ObjetoDoSimples { NObj = numero, EstadoItem = _recusas.Estado, Erros = _recusas.Erros }, resolucao, null);

    private ItemCalculado RecusarFalhaTecnica(long numero, ResolucaoDoItem? resolucao)
    {
        _recusas.Interromper(
            EstadoDoItem.FalhaTecnica, FalhasDoSimples.FalhaTecnica, null, "Falha no cálculo do item");
        return ComErros(numero, resolucao);
    }

    private ItemCalculado RecusarNaoImplementado(long numero, string codigo)
    {
        _recusas.Interromper(
            EstadoDoItem.NaoImplementado,
            FalhasDoSimples.TratamentoNaoImplementado,
            CamposDoSimples.Classificacao,
            $"A classificação tributária '{codigo}' ainda não possui tratamento implementado no cálculo do "
                + $"Simples Nacional na data '{_contexto.Data}'. Essa funcionalidade está prevista no roadmap e será "
                + "disponibilizada em versão futura.");
        var resolucao = _contexto.Linha is null
            ? null
            : _aliquotas.SemAliquota(_atividade.LerCodigo(), "ITEM_NAO_IMPLEMENTADO");
        return ComErros(numero, resolucao);
    }
}
