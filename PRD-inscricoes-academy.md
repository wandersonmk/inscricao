# PRD — Matrículas e pré-matrículas da Agzap Academy

## Objetivo

A escola compartilha um de dois links conforme a intenção da pessoa. Quem ainda está escolhendo um curso registra seu interesse. Quem já escolheu uma turma solicita a matrícula e segue para o pagamento. A equipe acompanha os dois tipos de inscrição no mesmo painel.

## Dois links públicos

| | Pré-matrícula | Matrícula |
|---|---|---|
| Endereço sugerido | /pre-matricula | /matricula |
| Título da página | Qual curso você gostaria de fazer? | Faça sua matrícula |
| Orientação | Conte o que você quer aprender. Nossa equipe poderá falar com você pelo WhatsApp. | Escolha o curso, confira o valor e preencha seus dados. Na próxima etapa você poderá pagar via Pix ou cartão de crédito. |
| Escolha de curso | Cursos de interesse e a opção “Outro curso” | Apenas cursos com matrícula aberta, valor e link de pagamento configurados |
| Botão principal | Enviar pré-matrícula | Salvar matrícula e ir para pagamento |
| Após salvar | Mostrar “Pré-matrícula recebida!” e encerrar a etapa. | Mostrar “Dados recebidos. Falta o pagamento para confirmar sua matrícula”, o curso, o valor e o botão “Pagar via Pix ou cartão de crédito”. |

Os dois links abrem diretamente no formulário correspondente, sem exigir conta. Cada página informa o tipo de inscrição logo no título. Usar a identidade roxa da escola, formulário em uma coluna, campos com rótulos visíveis e botões fáceis de tocar no celular.

## O que a pessoa preenche

- **Nome completo e WhatsApp com DDD** — obrigatórios nos dois formulários.
- **CPF e endereço** — obrigatórios na matrícula. Na pré-matrícula, proposta inicial de deixá-los opcionais para facilitar o primeiro contato. Dividir o endereço em CEP, rua, número, complemento opcional, bairro, cidade e UF.
- **Curso** — obrigatório nos dois formulários. Na pré-matrícula, ao escolher “Outro curso”, abrir a pergunta “Qual curso você gostaria de fazer?” e exigir uma resposta. Na matrícula, quem não encontrar o curso desejado pode seguir um link para a pré-matrícula.

Validar os campos antes de salvar, inclusive os dígitos verificadores do CPF quando informado. Indicar o erro junto ao campo e preservar o que já foi digitado. Informar junto ao envio que a escola usará os dados para acompanhar a solicitação e entrar em contato.

## Pagamento

A escola define depois o serviço de pagamento. Para abrir matrículas de um curso, o administrador cadastra o nome, o valor e o link externo que oferece Pix e cartão de crédito. O aplicativo salva a inscrição **antes** de exibir o botão de pagamento. Assim, se a pessoa sair antes de pagar, a equipe ainda consegue localizá-la e reenviar o link pelo WhatsApp.

A matrícula começa como **Aguardando pagamento**. Acessar o link não altera esse status. Na primeira versão, a equipe confere o recebimento no serviço escolhido e marca **Pagamento confirmado** no painel. Se nenhum curso estiver aberto, a página de matrícula informa isso e oferece o link de pré-matrícula.

## Painel administrativo

O acesso exige login da equipe. A tela inicial reúne todas as inscrições, da mais recente para a mais antiga. Cada linha mostra data, nome, WhatsApp, tipo de inscrição, curso ou sugestão e status. A equipe pode buscar pelo nome ou WhatsApp e filtrar por tipo, curso ou status.

Ao abrir uma inscrição, a equipe vê a ficha com os dados enviados, inclusive CPF e endereço quando preenchidos, e um botão **Conversar no WhatsApp**. Na pré-matrícula, o status começa como **Novo interesse** e pode mudar para **Em contato**. Na matrícula, a equipe pode confirmar o pagamento. Uma pré-matrícula anterior continua no histórico mesmo que a pessoa depois use o link de matrícula.

## Como conferir a entrega

1. Enviar uma pré-matrícula com “Outro curso”. A sugestão aparece por inteiro no painel e a página pública termina com a confirmação, sem cobrança.
2. Enviar uma matrícula válida. A ficha aparece como “Aguardando pagamento” mesmo se a pessoa fechar a página antes de pagar. O botão abre o link do curso e o valor exibido corresponde ao cadastrado.
3. Conferir um recebimento e marcar o pagamento como confirmado. Ao reabrir o painel, o novo status permanece salvo.
4. Tentar enviar dados inválidos ou tocar duas vezes no botão. O primeiro caso orienta a correção. O segundo gera apenas uma inscrição para aquele envio. Se o salvamento falhar, a página permite tentar novamente antes de prosseguir ao pagamento.
5. Abrir os dois links pelo celular e concluir cada fluxo. Sem login administrativo, visitantes podem enviar seus dados, mas não consultar as fichas de outras pessoas.
