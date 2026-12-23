# Diferenças conhecidas em relação ao motor oficial

| Onde | Motor oficial | Aqui | Motivo |
|---|---|---|---|
| Erro "Campos inválidos." com mais de um campo | lista os campos na ordem de um conjunto Java, sem ordem garantida | lista em ordem alfabética do caminho do campo | mesma entrada precisa dar sempre a mesma saída |
| Operação com vários itens em que mais de um tem erro | processa os itens em paralelo e acusa um deles ao acaso: o mesmo pedido pode ter respostas diferentes | acusa sempre o primeiro item com erro, na ordem enviada | mesma entrada precisa dar sempre a mesma saída |
| JSON que o serviço não consegue ler (status 400) | devolve o texto da biblioteca Java de leitura (Jackson) | mesmo status, com texto que pode ser diferente | o texto descreve classes internas do Java |
| Alguns erros internos (status 500) | o detalhe traz o nome do método Java que falhou e, depois de muitas repetições, a máquina Java deixa de enviar o detalhe | mesmo status, sem o detalhe | o próprio oficial não devolve sempre o mesmo texto |
| Número gigante (como 1e999999999) em campo desconhecido | ignora o campo e calcula | o pacote TypeScript recusa com 400 | limite de segurança |
| Campo desconhecido com muitos níveis, um dentro do outro | aceitou 70 níveis no teste | recusa com 400 acima de 64 níveis (TypeScript e Rust) ou 32 (.NET) | limite de segurança |
| Nome de campo com 60000 letras | recusa com 400 | aceita e ignora o campo | o limite de nome é da biblioteca Java |
| Corpo muito grande | aceitou 600 mil letras no teste | recusa com 400 acima de 4 MiB em UTF-8, nas três linguagens | limite nosso |
| Listas muito longas (itens, inclusive no Simples Nacional, documentos de ajuste e trechos de pedágio) | não medido | recusa com 400 acima de 2.000, contando a soma das chaves repetidas, nas três linguagens | limite nosso |

A conferência automática compara os campos dessa mensagem sem considerar a ordem. Todo o resto é comparado por igualdade.

## Conferência grande de 23/12/2026

Foram 53956 casos, respondidos pelo motor oficial (base V0074) e pelas versões TypeScript, Rust e .NET. As três versões daqui responderam igual entre si em todos. Em 51088 as três ficaram iguais ao oficial. Nos outros 2868 o status foi o mesmo e só o texto do detalhe mudou em pelo menos uma versão. Em 1608 dos casos contados como iguais, a resposta daqui é uma das que o oficial pode dar quando há vários itens com erro.
