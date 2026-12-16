// 🧱 Composition root do Dev Chat.
import { loadDevChatConfig, isDevChatEnabled } from "./config.js";
import { DevChatConversation } from "./models.js";
import { createConversationRepository } from "./repository.js";
import { createDevChatService } from "./service.js";
import { createOpenHandsClient } from "../evolution/adapters/openhandsClient.js";
import { createDevChatApiRouter, createDevChatPageRouter } from "./routes.js";

export function createDevChatModule({ env = process.env } = {}) {
  const config = loadDevChatConfig(env);
  const conversationRepository = createConversationRepository(DevChatConversation);
  const service = createDevChatService({
    conversationRepository,
    clientFactory: () => createOpenHandsClient({
      baseUrl: config.openhands.baseUrl,
      apiKey: config.openhands.apiKey
    }),
    config
  });

  return {
    config,
    apiRouter: createDevChatApiRouter({ service, config }),
    pageRouter: createDevChatPageRouter({ service, config })
  };
}

export { isDevChatEnabled, loadDevChatConfig };
