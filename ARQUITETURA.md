# Arquitetura do Robotomia

## RoboPet — fase 1

- cada conta pode criar um pet com nome e elemento (fogo, gelo, elétrico, natureza);
- stats, XP, nível, habilidades, mochila e cooldowns ficam no Mongo (`RoboPet`);
- ações no servidor: alimentar, brincar, treinar, dormir e explorar;
- batalha contra NPC é resolvida por regras puras em `server/pets/rules.js`;
- tela `/pets` com canvas 2D, movimentação local e botões; link 🐾 no `/app` e na tela principal;
- **fase 2**: convite online por código/QR, batalha entre pets de contas diferentes
  resolvida no servidor e histórico das últimas lutas (`RoboChallenge`/`RoboBattle`);
- o usuário de teste do `/gate` (`adm123`) também cria pet e participa de convites
  sem conta, usando uma chave de dono própria;
- ainda sem Socket.IO: a luta é assíncrona por convite, o que funciona no Render free;
- o mapa é top-down estilo Zelda: câmera segue o pet, cidade com ruas, casas,
  fonte, NPCs e colisão; portais levam a Floresta, Lago, Arena e Laboratório;
- a posição é salva em `/api/pets/location` com debounce de 2,5 s para não
  sobrecarregar o Mongo free;
- no mobile o controle padrão é um analógico virtual; o jogador pode alternar
  para D-pad e a escolha fica salva no navegador;
- **fase 4**: clima dinâmico (limpo, chuva, tempestade, neblina e neve) e ciclo
  dia/noite com relógio no HUD; o clima muda sozinho a cada 30–60 s;
- **modo minimalista**: botão 🎨 esconde hero, habilidades/mochila e batalha
  online, deixando o mapa e as ações essenciais; a escolha fica no navegador;
- **interiores**: portas na Casa e na Loja abrem com E; os mapas internos têm
  paredes, móveis, NPC e saída que devolve o pet à vila;
- **outros jogadores**: presença efêmera em memória no servidor (TTL de 15 s,
  polling de 3 s), sem gravar no Mongo; pets de outras contas aparecem na mesma
  área com nome e elemento;
- **arena**: ao chegar perto do Mestre e apertar E, a batalha contra NPC começa
  pelo fluxo já existente, sem duplicar regras;
- o próximo passo é presença em tempo real com Socket.IO e salas por convite.

## 0. Estado atual da memória (plano gratuito)

Objetivo: caber no Mongo free (~512 MB) sem perder história.

Implementado:

- retenção por TTL no campo `expiresAt`: conversas cruas 30 dias, contextos 90 dias
  (`MEMORY_RETENTION_DAYS`, `MEMORY_CONTEXT_RETENTION_DAYS`);
- momentos importantes e resumos diários não expiram;
- worker de resumo diário catch-up e idempotente (`server/memory/dailySummary.js`),
  disparado no boot e por intervalo — funciona mesmo com o Render free hibernando;
- **memória geral com data + assuntos**: cada resumo diário guarda `topics[]` e uma
  frase natural (`summary`), e volta ao prompt por relevância ao assunto atual
  (e nos pedidos explícitos de memória), de forma orgânica;
- **busca fácil por assunto/data/texto**: `GET /api/memory/search` (interações,
  contextos, importantes e resumos) e filtros em `GET /api/daily-memories`;
- **gostos/desgostos com evidência e confiança**: uma emoção isolada não vira
  preferência; explícito pesa mais; contradição troca de lado; nada é descartado
  silenciosamente (`server/core/preferences.js`);
- contextos gravados em lote e sem duplicar o texto completo (só guardam
  `fullContext` quando são importantes);
- stopwords de português ampliadas na extração de assuntos;
- **front sincronizado**: exibe humor (números + rótulo em português) e assuntos;
  o `/chat` devolve `topics` e `knownTopics`, e o painel **substitui** os valores a
  cada resposta e ao carregar a página (assuntos conhecidos no boot);
- **olhos trocáveis no front**: botão 🎨 alterna entre clássico, anime, pixel, visor
  e sono; a escolha fica no `localStorage` e o estilo convive com a reação de humor
  (cor/escala vêm do humor, o formato vem do estilo);
- **modo de conversa por assunto**: `server/core/persona.js` escolhe o tom pela
  categoria dominante (tecnologia, música, entretenimento, comida, emoções) e cai em
  "geral" quando não há sinal; entra no prompt como uma linha de tom, sem trocar a
  identidade;
- **engajamento por assunto**: cada tópico guarda `messages`, `lastSeen` e
  `estimatedMinutes`; só gaps de até 5 min contam como conversa contínua (gap longo
  não vira "horas"), e o prompt mostra `~Xmin` quando existe;
- **narrativa de si**: `server/core/narrative.js` monta um resumo curto e determinístico
  (nome, horas vividas, assuntos que voltam, gostos e últimos dias) para o prompt;
- **assuntos sem acento**: `detectTopicType` normaliza acentos, então "musica" e
  "música" caem na mesma categoria;
- **front de memória**: painel 🧠 com gostos/desgostos, memória geral (data + assuntos +
  frase) e busca agrupada em `/api/memory/search`; a boca também reage ao humor
  (feliz, estressada, cansada, neutra);
- **ronda proativa**: depois de 30–60s sem mensagem, a tela principal pede um
  pensamento curto a `POST /api/idle-thought`. Com humor bom, ela escolhe um
  assunto com `likeness >= 55` (ou um gosto) e relaciona com os assuntos recentes;
  com humor ruim, escolhe um desgosto que apareceu nas últimas conversas. Há
  limite de 3 tentativas sem resposta, pausa com aba oculta e toggle 💭 no front;
- **chaves de assunto**: `topicKeys`/`tagKey` guardam a versão sem acento e sem
  pontuação para busca por `$in` com índice, mantendo o texto original para exibir;
  documentos antigos podem ser preenchidos com `npm run backfill:topics`;
- **backfill de TTL**: `npm run backfill:retention` (ou `-- --dry-run`) preenche
  `expiresAt` em documentos antigos a partir do `createdAt`, sem tocar nos importantes;
- **corpo 3D configurável**: janela ⚙️ para enviar/substituir um modelo ativo
  (STL/GLB/GLTF até 6 MB), salvo no Mongo; visualizador Three.js com animações
  procedurais **normal, feliz, triste, andando e brincando**. GLB/GLTF com clipes toca
  o **clipe 0 por padrão** e a animação escolhida fica salva no modelo
  (`GET/POST/DELETE /api/body`, `GET /api/body/file`, `PUT /api/body/animation`);
- **importar do Sketchfab**: a janela ⚙️ aceita link ou UID; o backend usa
  `SKETCHFAB_API_TOKEN`, confirma `isDownloadable`, baixa **GLB** (ou GLTF) e salva
  como modelo ativo. Só funciona para modelos cujo autor liberou o download —
  respeite a licença/atribuição. O upload **do disco** continua disponível no mesmo
  formulário (`POST /api/body/sketchfab`);
- **animação dirigida pela IA**: o `/chat` pede um campo `animation` no JSON da IA
  (normal/feliz/triste/andando/brincando) e valida contra o catálogo; se vier inválido
  ou a IA estiver offline, `server/core/animationDirector.js` escolhe por intenção/
  emoção da pergunta + humor + resposta. O front toca sozinho quando
  **“Seguir a IA automaticamente”** está ligado; escolher manualmente desliga o modo;
- **alternância rosto 2D ↔ corpo 3D**: toggle 👁️ Rosto / 🧍 Corpo 3D persistido no
  `localStorage`; ao voltar para o 3D o viewer é redimensionado;
- **central de ajustes ⚙️**: a mesma janela reúne aparência (modo rosto/corpo e
  estilo dos olhos), gostos/desgostos, memórias recentes, corpo 3D e uma zona de
  dados com **apagar um dia** (`DELETE /api/memories/date/AAAA-MM-DD`) e **resetar
  tabelas** (`POST /api/memories/reset`). O reset limpa interações, contextos,
  importantes e resumos diários; com `includeState: true` também restaura humor,
  personalidade, gostos e nome. O corpo 3D e o catálogo de tipos não são apagados;
- **voz e atitude**: a personalidade tem um registro regional (`neutro`, `interior`,
  `periferia`, `alta-classe`, `litoral`) e uma atitude base de 0 (educada) a 3
  (explosiva). O humor atual sobe ou desaba a atitude efetiva: estresse alto/raiva
  ou felicidade baixa aumentam; felicidade alta com estresse baixo diminuem. O
  prompt recebe essa voz, então ela pode ser sarcástica, rude e xingar conforme o
  nível — sempre sem slurs, ódio, ameaça ou humilhação de características pessoais.
  A escolha fica em `personality.voice` no `RobotState` e pode ser testada sem
  salvar conversa pelo botão **Testar** (`POST /api/voice/preview`);
- **camada de presença**: o prompt ganhou regras anti-assistente (reagir antes de
  responder, 1–3 frases, opinião, continuidade, sem “Como posso ajudar?”), ritmo
  por humor/energia e um exemplo de tom por registro. Palavrões e apelidos são
  permitidos conforme a atitude; o limite é slurs, ódio, ameaça e humilhação de
  características protegidas. O chat agora usa bolhas com indicador de digitação,
  e o TTS ajusta `rate`/`pitch` pelo humor. O fallback offline não expõe mais erro
  técnico: responde curto e natural, mantendo o log no servidor;
- **acesso rápido da entrada**: `/` mostra a tela de acesso antes de abrir o
  chat. O login usa `APP_GATE_USER`/`APP_GATE_PASSWORD` (padrão local
  `adm123`/`adm123`), grava um cookie assinado `luna_gate` e libera o chat. Se a
  senha estiver errada, redireciona para `/login?gate=1` com aviso. A tela tem
  links para **Entrar com minha conta** (`/login`) e **Criar conta** (`/register`);
  o logout do acesso fica em `/gate/logout`. Em produção, troque o padrão e
  defina `APP_GATE_SECRET`;
- **contas e instâncias**: `/register`, `/login`, `/verify`, `/forgot-password`,
  `/reset-password` e `/app`. A senha usa **bcrypt**. A criação da conta envia um
  código de 6 dígitos por e-mail (Resend, SMTP ou outbox local em dev); o reset
  envia um link de 30 minutos e encerra as sessões antigas. A página `/app` mostra
  a instância do usuário com cérebro de IA, URI do Mongo e consentimentos. As
  credenciais são criptografadas com AES-256-GCM (`APP_ENCRYPTION_KEY`) e nunca
  voltam completas para o front. O chat isolado por conta está em `/app/chat`:
  cada conta tem um runtime próprio (`server/tenant/`) com estado, humor,
  personalidade, memória, conexão Mongo e cliente de IA separados. O chat em `/`
  continua single-tenant por compatibilidade; ele só deixa de ser o único cérebro.

Pendente (ordem sugerida):

1. **memória semântica**: embeddings para recall por paráfrase/sinônimo e
   reconciliação de memórias contraditórias (a busca atual é por assunto/data/texto);
2. **telemetria do corpo** em coleção `events` com TTL curto, Event Bus e registro de
   capacidades/permissões;
3. **rigging 3D real**: as animações atuais do STL são procedurais (corpo inteiro).
   Para andar/brincar com articulações, o caminho é GLB com esqueleto + clipes
   (morph targets/bones) e Three.js; STL teria que ser convertido e rigado antes.
   Também faltam sobrancelhas/rosto SVG e suporte a GLTF com arquivos externos
   (preferir GLB autocontido);
4. **upload autenticado e maior**: hoje o `/api/body` não tem auth e limita a 6 MB.
   Para modelos maiores, migrar o binário para GridFS;
5. **calibrar a direção de animação**: a IA já escolhe o campo e o classificador é
   fallback; ajustar vocabulário/limiares com o uso real (ironia, contexto e gírias);
6. **memória de longo prazo do tenant**: o runtime já guarda interações e notas
   marcantes no Mongo do usuário; falta resumo diário, recall por tag e consolidação
   de memórias contraditórias dentro de cada conta;
7. **endurecer a conta**: CSRF nas mutações, rate limit distribuído (Redis) e
   confirmação de e-mail obrigatória em produção.

Chat isolado da conta (cookie de sessão do `/login`):

```bash
curl -b cookies.txt -X POST http://localhost:3000/api/tenant/chat \
  -H "Content-Type: application/json" -d '{"message":"oi, Luna"}'
curl -b cookies.txt http://localhost:3000/api/tenant/state
```

A página é `GET /app/chat`. Sem IA configurada ela responde em modo offline; sem
Mongo configurado a memória fica em RAM e a tela avisa. O limite padrão é 30
mensagens por 5 minutos por conta (`TENANT_CHAT_MAX_PER_WINDOW`).

### Personalidade editável

A tela principal do robô (`/`) e a tela `/app` têm a seção **🎭 Personalidade**.
Nela dá para adicionar gostos, desgostos e traços (curiosa, amigável,
brincalhona, teimosa, calma, sarcástica) com intensidade de 0 a 100%. Os campos
de gosto/desgosto aceitam vários itens separados por vírgula e somam à lista
existente, sem duplicar. Na tela principal, os campos ficam dentro de
**🧠 Memória e preferências**; no `/app`, no card **🎭 Personalidade**. A
alteração vale para a próxima conversa. A API é:

```bash
curl -b cookies.txt -X PUT http://localhost:3000/api/tenant/personality \
  -H "Content-Type: application/json" \
  -d '{"likes":["jazz","cinema","chuva"],"dislikes":["mentira","barulho"],"traits":{"curious":0.9}}'
```

Para remover: `{"removeLikes":["jazz"]}` ou `{"removeTraits":["curious"]}`.

### Render free tier (512 MB)

Medição local com o servidor já iniciado: **~101 MB RSS** e **~26 MB de heap**.
Cada runtime de conta ativo ficou em torno de **1,2 MB** adicional. Com 10 contas
ativas o RSS foi para **~94 MB** no processo de teste isolado (sem o servidor
completo); a estimativa conservadora para o processo web é:

```text
RSS ≈ 110 MB + (contas ativas × 1,5 MB)
```

Recomendação para o plano gratuito do Render:

```env
NODE_OPTIONS=--max-old-space-size=384
TENANT_RUNTIME_MAX=20
TENANT_RUNTIME_TTL_MINUTES=15
TENANT_AI_TIMEOUT_MS=15000
TENANT_CHAT_MAX_PER_WINDOW=20
```

- mantenha o Mongo no Atlas gratuito, fora do Render;
- `TENANT_RUNTIME_MAX=20` deixa o processo abaixo de ~150 MB e evita OOM;
- `TENANT_RUNTIME_TTL_MINUTES=15` fecha conexões ociosas mais cedo;
- retenção de 30/90 dias limita o crescimento do banco;
- `GET /health` agora retorna `memory.rssMb`, `memory.heapUsedMb` e
  `tenantRuntimes.active`, então dá para acompanhar o consumo real no Render.

Como consultar a memória:

```bash
curl "http://localhost:3000/api/daily-memories?topic=musica"
curl "http://localhost:3000/api/daily-memories?from=2026-01-01&to=2026-01-31"
curl "http://localhost:3000/api/memory/search?topic=projetos&date=2026-01-02"
curl "http://localhost:3000/api/memory/search?q=aniversario"
```

Manutenção de retenção (documentos antigos sem `expiresAt`):

```bash
npm run backfill:retention -- --dry-run   # só conta
npm run backfill:retention                # aplica o TTL
```

Corpo 3D (modelo ativo e animação):

```bash
curl "http://localhost:3000/api/body"                 # metadados + animações
curl "http://localhost:3000/api/body/file"            # binário STL/GLB
curl -X PUT "http://localhost:3000/api/body/animation" \
  -H "Content-Type: application/json" -d '{"animation":"andando"}'
curl -X DELETE "http://localhost:3000/api/body"
```

O upload do disco é feito pela janela ⚙️ do front (JSON com base64, limite 6 MB).

Apagar memórias de um dia / resetar tabelas (reset exige `confirm: "RESETAR"`):

```bash
curl -X DELETE "http://localhost:3000/api/memories/date/2026-11-30"
curl -X POST "http://localhost:3000/api/memories/reset" \
  -H "Content-Type: application/json" \
  -d '{"confirm":"RESETAR","includeState":true}'
```

Voz e atitude (a atitude base é 0–3; o humor modula na hora):

```bash
curl -X PUT "http://localhost:3000/api/profile/voice" \
  -H "Content-Type: application/json" \
  -d '{"style":"interior","attitude":2}'

curl -X POST "http://localhost:3000/api/voice/preview" \
  -H "Content-Type: application/json" \
  -d '{"style":"litoral","attitude":2,"message":"Oi, tudo bem?"}'
```

Importar do Sketchfab (precisa de `SKETCHFAB_API_TOKEN` no `.env`):

```bash
curl -X POST "http://localhost:3000/api/body/sketchfab" \
  -H "Content-Type: application/json" \
  -d '{"url":"https://sketchfab.com/3d-models/...","animation":"normal"}'
```

## 1. Objetivo

Robotomia é uma plataforma para criar uma presença digital chamada LunaTech: um agente com memória persistente, estado interno, personalidade em evolução e capacidade de receber novas interfaces sem depender de um robô físico.

A regra central é:

> O cérebro do robô deve existir independentemente do corpo físico.

Interfaces como web, Alexa, Telegram, YouTube ou voz podem ser adicionadas ou removidas sem substituir o núcleo de conversação.

## 2. Produto esperado

LunaTech deve ser mais do que um chatbot. Ela deve:

- compreender mensagens por meio do Brain;
- manter contexto recente e memória histórica;
- distinguir memória temporária de memória permanente;
- possuir estado emocional computacional;
- desenvolver gostos, desgostos e aspirações;
- recordar momentos relevantes com data e contexto;
- agir por canais diferentes usando o mesmo cérebro;
- ganhar novas capacidades por módulos opcionais;
- nunca permitir que ferramentas externas controlem diretamente mecanismos críticos.

O projeto usa emoções como estado computacional, não afirma consciência humana.

## 3. Arquitetura atual

```text
Interface
  Web / Alexa / canais futuros
        |
        v
Express API
  /chat
  /api/alexa
  /api/memories
  /api/profile
        |
        v
Brain
  chatController + talkToLuna
        |
        +--> Estado emocional
        +--> Personalidade
        +--> Memória de trabalho
        +--> Memória persistente
        +--> Recuperação por data, tags e importância
        +--> Provedor de IA
        |
        v
MongoDB ou modo offline
```

O fluxo principal de uma conversa é:

```text
entrada do usuário
  -> impacto local no estado emocional
  -> carga do contexto recente
  -> recuperação explícita ou espontânea
  -> construção do prompt
  -> resposta da IA
  -> calibração do estado
  -> atualização da personalidade
  -> persistência da interação
  -> resposta à interface
```

## 4. Estrutura do repositório

```text
client/views/       Interface EJS
server/ai/          Provedores e construção de prompts
server/controllers/ Casos de uso do chat
server/core/        Estado, emoção, personalidade e comportamento
server/memory/      Memória curta, persistência e modelos MongoDB
server/modules/     Integrações opcionais, como Alexa
server/routes/      Transporte HTTP dos módulos
server/public/      Front-end web
server/config/      Configuração dos módulos
```

Implementação principal:

- `server/index.js`: inicialização do servidor e exposição das APIs.
- `server/controllers/chatController.js`: pipeline do Brain.
- `server/core/emotion.js`: estado emocional atual.
- `server/core/personality.js`: gostos, desgostos e comportamento aprendido.
- `server/core/robotState.js`: identidade, aspirações e experiência.
- `server/memory/unifiedMemory.js`: memória de trabalho.
- `server/memory/persistence.js`: persistência MongoDB e recuperação.
- `server/modules/alexa/`: integração opcional com Alexa.

## 5. Brain

O Brain deve ser o único ponto de decisão para conversas e ferramentas.

Responsabilidades:

- interpretar entrada do usuário;
- consultar contexto e memória;
- combinar estado, personalidade e experiência;
- decidir se uma ferramenta pode ser utilizada;
- produzir uma resposta natural;
- atualizar estado e aprendizagem;
- persistir momentos relevantes;
- receber eventos externos;
- funcionar sem hardware físico.

Uma interface não pode alterar diretamente a memória ou o estado interno. Ela deve chamar o Brain e receber uma resposta padronizada.

## 6. Memória

A memória possui quatro tipos:

### Memória de trabalho

Contém as últimas interações disponíveis em RAM. É usada para continuidade imediata e não deve depender do banco.

### Memória episódica

Cada interação persistida representa um momento com:

- usuário;
- resposta;
- emoção;
- estado do humor;
- tópicos;
- importância;
- data.

### Memória importante

Momento marcado manualmente ou automaticamente por forte relevância emocional, importância declarada ou ocorrência significativa.

### Memória de contexto

Resumo associado a uma tag e à data em que o contexto foi criado. É usado para recordação espontânea sem carregar todas as conversas no prompt.

A recuperação deve respeitar limites e prioridades. O projeto não deve enviar todo o histórico à IA em cada mensagem.

## 7. Estado interno

O estado interno é separado em:

- **Memória:** fatos e acontecimentos;
- **Personalidade:** tendência estável de resposta;
- **Estado:** condição atual;
- **Comportamento:** decisão produzida pelo contexto.

Campos atuais:

- felicidade;
- estresse;
- energia;
- emoção dominante;
- identidade;
- traços;
- gostos;
- desgostos;
- tópicos conhecidos;
- aspirações;
- experiência.

### Decisão arquitetural

O estado atual deve possuir uma implementação única de leitura e atualização.

Os módulos antigos que mantêm estado paralelo, como `robotMind.js`, não devem ser considerados autoritativos até serem migrados ou removidos. O controller ativo deve depender de uma única fonte para estado emocional e personalidade.

## 8. Personalidade e evolução

A personalidade pode evoluir de forma limitada:

- tópicos fortes tornam-se gostos ou desgostos;
- interações relevantes produzem memória;
- aspirações podem surgir por afinidade recorrente;
- estado atual pode afetar o tom da resposta;
- experiência aumenta com atividade.

O sistema deve evitar mudanças abruptas e aleatórias. Toda evolução precisa:

- ter entrada observável;
- manter limites;
- ser explicável;
- ser persistida;
- poder ser revertida ou corrigida.

## 9. Provedor de IA

Groq é o provedor atual, mas o Brain não deve depender diretamente da implementação do provedor.

Uma interface futura pode substituir ou combinar provedores sem alterar o pipeline principal.

Requisitos:

- falha do provedor deve gerar resposta segura;
- respostas precisam ser validadas antes de alterar estado;
- JSON inválido deve usar fallback controlado;
- secrets nunca ficam no código;
- o modelo não recebe dados brutos desnecessários;
- memória sensível deve respeitar o mínimo necessário.

## 10. Módulos opcionais

Todos os módulos devem declarar estado e capacidades:

```text
DISABLED
AVAILABLE
STARTING
READY
ERROR
UNAVAILABLE
```

Exemplos futuros:

- body;
- vision;
- navigation;
- voice;
- YouTube;
- Alexa;
- publisher;
- developer agent;
- chat externo.

Se um módulo estiver desativado, ele não pode quebrar o servidor nem o Brain.

Antes de usar uma capacidade:

```text
capabilityAvailable("navigation.goTo")
```

Caso a capacidade não exista:

```text
MODULE_NOT_AVAILABLE
```

## 11. Contrato de ferramentas

Cada ferramenta deve possuir:

- nome estável;
- descrição;
- parâmetros validados;
- permissões próprias;
- estado disponível ou não disponível;
- timeout;
- logs;
- política de erro;
- autorização do usuário quando necessário.

Exemplos:

- `memory.read`;
- `memory.write`;
- `robot.move`;
- `robot.camera`;
- `youtube.read_chat`;
- `blog.publish`;
- `developer.write_code`;
- `developer.deploy`.

Nenhum modelo deve chamar diretamente hardware ou publicar conteúdo externo sem uma camada intermediária de validação e permissão.

## 12. Event Bus

Módulos desacoplados devem comunicar mudanças por eventos.

Exemplos:

- `speech.detected`;
- `location.updated`;
- `obstacle.detected`;
- `battery.low`;
- `user.arrived`;
- `memory.created`;
- `alexa.intent.received`;
- `youtube.message.received`;
- `developer.task.created`.

Eventos não devem conter objetos ou permissões ocultas. Cada consumidor decide como reagir.

## 13. Corpo físico

O corpo futuro deve executar comandos seguros recebidos de uma camada local.

Estrutura planejada:

```text
Servidor / Brain
      |
      v
Controle local
  Raspberry Pi / computador embarcado
      |
      v
Microcontrolador
  ESP32 / Arduino
      |
      v
Motores, sensores e bateria
```

O servidor não controla motores críticos diretamente.

Regras obrigatórias:

- parada de emergência local;
- watchdog;
- limites de velocidade;
- validação de comandos;
- sensores locais funcionando sem internet;
- telemetria limitada ao necessário;
- IA não podendo desativar segurança.

## 14. Segurança

Segredos:

- usar variáveis de ambiente;
- não enviar secrets ao repositório;
- manter `.env.example` documentado;
- remover `.env` do histórico caso tenha sido enviado;
- rotacionar qualquer chave exposta.

APIs:

- validar entrada;
- aplicar limites por rota;
- autenticar operações sensíveis;
- registrar erros sem expor secrets;
- usar HTTPS em produção;
- validar assinaturas de integrações externas como Alexa.

Rotação e implantação:

- build reproduzível;
- testes antes do merge;
- deploy somente após revisão;
- logs da versão implantada;
- possibilidade de rollback.

## 15. Deploy

O projeto pode ser executado localmente com:

```bash
npm install
npm run dev
```

Variáveis mínimas:

```text
GROQ_API_KEY
MONGO_URI
```

MongoDB é opcional para desenvolvimento, mas necessário para persistência entre reinícios.

O servidor deve:

- escutar em `0.0.0.0` em produção;
- responder em `/health`;
- iniciar em modo degradado quando o MongoDB estiver indisponível;
- não expor secrets no Blueprint ou no código.

## 16. Fases de desenvolvimento

### Fase 1 — Brain + Memory

Estado atual: em desenvolvimento.

Entregas:

- conversa estável;
- memória persistente;
- estado restaurado;
- personalidade persistida;
- recordação por data e tags;
- API documentada;
- testes automatizados;
- estado interno unificado;
- resumo diário;
- reflexão periódica;
- módulos configuráveis;
- logs estruturados.

### Fase 2 — interfaces externas

- Alexa segura;
- chat externo;
- YouTube com moderação;
- rede social própria com aprovação;
- aplicativo/dashboard;
- sincronização.

### Fase 3 — corpo

- bateria;
- motores;
- encoders;
- sensores;
- Raspberry Pi;
- ESP32/Arduino;
- parada de emergência;
- controle local.

### Fase 4 — percepção e navegação

- câmera;
- LiDAR ou ToF;
- IMU;
- odometria;
- mapa;
- localização;
- obstáculos;
- A*;
- múltiplos ambientes;
- múltiplos andares;

### Fase 5 — voz

- Speech-to-Text;
- Text-to-Speech;
- processamento local;
- eventos de voz;
- fallback sem internet.

### Fase 6 — ferramentas externas

- publisher;
- aprovação humana;
- logs de publicação;
- integrações com conteúdo externo.

### Fase 7 — developer agent

Somente após a plataforma principal estar estável:

- ambiente isolado;
- tarefas;
- branches;
- testes;
- build;
- revisão;
- pull request;
- deploy manual inicialmente;
- rollback.

## 17. Plano próximo

A próxima entrega deve completar a Fase 1 antes de adicionar novas modalidades.

### Prioridade alta

1. criar uma única implementação do estado interno;
2. remover ou migrar `robotMind.js`;
3. padronizar o contrato das APIs;
4. adicionar testes de conversação e persistência;
5. ativar reflexão e resumo diário;
6. melhorar relevância automática das memórias;
7. adicionar autenticação quando necessário;
8. estruturar logs;
9. corrigir o histórico de arquivos e secrets;
10. documentar a API.

### Critérios de pronto

A Fase 1 será considerada estável quando:

- uma conversa reinicia sem perder identidade;
- o estado emocional é restaurado corretamente;
- memória recente volta após reinício;
- o sistema continua respondendo sem Mongo;
- momentos importantes são recuperados por data e contexto;
- um canal externo usa o mesmo Brain;
- um módulo desativado não quebra o servidor;
- o provedor de IA tem fallback;
- o estado não é alterado por JSON inválido;
- existem testes para fluxo principal;
- secrets não aparecem no repositório.

## 18. Princípios permanentes

- crescer por etapas pequenas;
- preservar o Brain independente do corpo;
- manter módulos opcionais;
- separar memória, estado e personalidade;
- validar todas as ferramentas;
- aplicar permissões por capacidade;
- manter parada segura em hardware local;
- aprovar ações físicas e públicas;
- registrar alterações relevantes;
- permitir rollback;
- não criar todas as fases simultaneamente;
- documentar decisões junto ao código;
