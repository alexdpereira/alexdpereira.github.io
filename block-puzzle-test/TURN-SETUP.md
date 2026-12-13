# Configurar TURN para o multiplayer

O jogo estático no GitHub Pages não pode guardar com segurança a chave TURN. Use um Cloudflare Worker como emissor de credenciais temporárias.

## 1. Criar a chave TURN
1. Entre no painel da Cloudflare.
2. Abra **Realtime > TURN Server** e crie uma TURN key.
3. Guarde o **Key ID (uid)** e o **Secret**. Não coloque o Secret no GitHub nem no HTML.

## 2. Publicar o Worker
1. Abra **Workers & Pages** no painel Cloudflare e crie um Worker.
2. Copie todo o conteúdo de `turn-worker.js` para o editor do Worker e publique.
3. Em **Settings > Variables and Secrets**, crie estes dois *secrets*:
   - `TURN_KEY_ID`: o uid da TURN key.
   - `TURN_KEY_API_TOKEN`: o secret da TURN key.
4. Em **Settings > Domains & Routes**, confirme que o endereço `workers.dev` está ativo.
5. Configure uma regra de rate limiting para a rota `/turn-credentials` (por exemplo, limite inicial de 20 solicitações por minuto por IP). O endpoint emite credenciais temporárias e não deve ficar sem limite.

## 3. Ligar o Worker ao jogo
1. Copie a URL pública do Worker e acrescente `/turn-credentials`.
2. Abra o jogo de teste em cada celular.
3. Entre em **Multiplayer > Configurar conexão TURN**.
4. Cole a mesma URL nos dois aparelhos e toque em **Salvar**.
5. Crie uma sala nova no primeiro celular e entre com o código no segundo.

O Worker gera credenciais com validade de uma hora. A chave secreta fica no servidor; somente as credenciais temporárias chegam aos navegadores.

## 4. Verificar
Abrir a URL `/turn-credentials` diretamente na barra do navegador pode responder 403, porque o Worker espera uma chamada originada do site do jogo. O teste real deve ser feito pelo próprio jogo. Ao criar/entrar na sala, a interface deve indicar que obteve credenciais seguras.

Se houver falha, confira os secrets, a URL completa, o rate limit e o log do Worker. Nunca compartilhe o Secret da TURN key em mensagens ou no repositório.