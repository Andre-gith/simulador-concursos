# Planos e período gratuito

Novas contas recebem três dias de acesso desde o cadastro. Ao fim do período, a API impede iniciar novos simulados até uma assinatura ficar autorizada. O usuário pode abrir `/assinatura` durante ou depois do período de teste.

O fluxo inicial usa Mercado Pago: o servidor cria uma assinatura recorrente, o cliente conclui a autorização no checkout do provedor e o webhook assinado atualiza o estado local. O servidor consulta a assinatura na API do provedor antes de conceder acesso. Configure as notificações para `POST /api/billing/webhook` e cadastre o tópico de assinatura (`subscription_preapproval`).

Variáveis obrigatórias em produção:

- `MERCADOPAGO_ACCESS_TOKEN` e `MERCADOPAGO_WEBHOOK_SECRET`;
- `BILLING_MONTHLY_PRICE_CENTS` e `BILLING_ANNUAL_PRICE_CENTS` (centavos de BRL);
- `AUTH_URL` ou `NEXT_PUBLIC_APP_URL` para URLs de retorno;
- `RESEND_API_KEY` e `EMAIL_FROM` para recuperar senhas.

Sugestão inicial configurada no Blueprint: mensal por R$ 29,90 ou anual por R$ 239,00. São valores iniciais editáveis, não preços validados comercialmente. O plano anual representa desconto aproximado de 33% frente a doze cobranças mensais.

Durante o período gratuito não é exigido cadastrar pagamento. Ao terminar os três dias, é preciso completar o checkout e aguardar a confirmação assinada do Mercado Pago. Não concedemos acesso por parâmetros de retorno do navegador.
