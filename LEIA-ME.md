# ENIGMAS — Como configurar o pagamento (Mercado Pago)

## Passo 1 — Criar o arquivo .env

Na pasta do projeto já existe o arquivo `.env`. Abra-o no Bloco de Notas e preencha:

```env
MP_ACCESS_TOKEN=APP_USR-...cole aqui...
PUBLIC_URL=https://seudominio.com
```

## Passo 2 — Onde conseguir o token

1. Acesse https://www.mercadopago.com.br/developers/panel/app
2. Faça login com a conta que vai **receber** o dinheiro
3. Em **Credenciais de produção** (ou "Suas credenciais"), copie o **Access Token**
   - Começa com `APP_USR-` (produção) ou `TEST-` (testes)
4. Cole no `.env` substituindo `COLE_SEU_TOKEN_AQUI`

### Para testar sem cobrar dinheiro de verdade

No painel do desenvolvedor, use as **credenciais de teste** e as
**contas de teste** (comprador/vendedor de teste) que o Mercado Pago fornece.

## Passo 3 — Rodar o site

```bash
node server.js
```

Ou simplesmente dê dois cliques em `INICIAR-SITE.bat` (se existir).

O site fica em http://localhost:8000

## Passo 4 — Publicar na internet (produção)

Para o pagamento funcionar de verdade para outras pessoas:

1. Hospede os arquivos num servidor com Node.js (Render, Railway, VPS, etc.)
2. No `.env` do servidor, coloque:
   - `MP_ACCESS_TOKEN` = token de **produção**
   - `PUBLIC_URL` = URL pública do site, **com HTTPS** (ex: `https://enigmas.com.br`)
3. Configure o webhook no painel do MP apontando para:
   `https://seudominio.com/api/webhook`

## Estrutura do projeto

```
site enigmas/
├── index.html      → página do site
├── app.js          → lógica do site (casos, anexos, PDF, pagamento)
├── server.js       → servidor + integração Mercado Pago
├── .env            → SUAS CREDENCIAIS (não compartilhar!)
├── .env.example    → modelo de configuração
├── assets/         → CSS e imagens dos sigilos
│   ├── style.css
│   ├── sigilo-1.jpg
│   ├── sigilo-2.jpg
│   └── sigilo-3.png
├── INICIAR-SITE.bat → atalho para rodar no Windows
└── README.md       → este arquivo
```

## Fluxo do pagamento

1. Usuário vê um caso pago → clica em "Desbloquear"
2. É levado ao Checkout do Mercado Pago (cartão, Pix ou boleto)
3. Pagou → volta ao site e o caso é desbloqueado automaticamente
4. O dinheiro cai direto na sua conta do Mercado Pago
