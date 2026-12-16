# Robotomia
um Robo que evolui , contendo status memoria ,vontades aspirações e desenvolve ao longo do tempo com as memorias...

## Documentação

- [Arquitetura e visão do projeto](ARQUITETURA.md)
- [Checklist de implementação da Fase 1](IMPLEMENTACAO_FASE1.md)
- [Especificação geral e roadmap](ideia.md)
- [Plano atual do robô](PLAN_ROBOTOMIA.md)
- [Integração Alexa](ALEXA_SKILL.md)

## Dev Chat com OpenHands

Acesse `/app/dev-chat` como administrador do gate.

Fluxo:

1. Descreva a mudança no campo de mensagem.
2. O OpenHands cria uma branch de trabalho, analisa o projeto, implementa e roda os testes.
3. Nesta fase ele **não faz commit, push ou Pull Request**.
4. Quando terminar, revise a resposta e clique em **Sim, commitar e enviar**.
5. O OpenHands faz commit, push da branch de trabalho e abre um Pull Request para a branch base.
6. Revise o PR no GitHub e faça o merge.

Configuração mínima:

```env
# Opcional: se não definir, o Dev Chat ativa quando a chave OpenHands existir.
DEV_CHAT_ENABLED=true
DEV_CHAT_REPOSITORIES=kelvimsantos/Robotomia
DEV_CHAT_ACTIVE_REPOSITORY=kelvimsantos/Robotomia
DEV_CHAT_DEFAULT_BRANCH=master
OPENHANDS_CLOUD_API_KEY=...
```

O Dev Chat reutiliza a `OPENHANDS_CLOUD_API_KEY` já usada pela Oficina de Evolução.
