// server/evolution/index.js
// 🧱 Composition root da Oficina de Evolução. Liga configuração, repositórios,
// serviços, adaptadores e rotas sem que as camadas internas se conheçam.
import { loadEvolutionConfig, isEvolutionEnabled } from "./config.js";
import { EvolutionRun, EvolutionCheckin } from "./repositories/models.js";
import { createRunRepository } from "./repositories/runRepository.js";
import { createCheckinRepository } from "./repositories/checkinRepository.js";
import { createOpenHandsClient } from "./adapters/openhandsClient.js";
import { createAiProposalGenerator } from "./adapters/aiProposalGenerator.js";
import { askGroq } from "../ai/groq.js";
import { createRunService } from "./services/runService.js";
import { createCheckinService } from "./services/checkinService.js";
import { createMergeService } from "./services/mergeService.js";
import { createEvolutionApiRouter, createEvolutionPageRouter } from "./http/routes.js";

export function createEvolutionModule({ env = process.env } = {}) {
  const config = loadEvolutionConfig(env);
  const runRepository = createRunRepository(EvolutionRun);
  const checkinRepository = createCheckinRepository(EvolutionCheckin);

  const clientFactory = () => createOpenHandsClient({
    baseUrl: config.openhands.baseUrl,
    apiKey: config.openhands.apiKey
  });

  const runService = createRunService({ runRepository, clientFactory, config });
  const proposalGenerator = createAiProposalGenerator({
    ask: (prompt) => askGroq(prompt, {
      system: "Você é o engenheiro de evolução do RoboPet LunaTech. Responda apenas com JSON válido, sem markdown.",
      temperature: 0.4,
      maxTokens: 1600
    })
  });
  const checkinService = createCheckinService({
    checkinRepository,
    runService,
    proposalGenerator,
    config
  });
  const mergeService = createMergeService({ runRepository, config });

  return {
    config,
    apiRouter: createEvolutionApiRouter({ runService, checkinService, mergeService, config }),
    pageRouter: createEvolutionPageRouter({ checkinService, runService, config })
  };
}

export { isEvolutionEnabled, loadEvolutionConfig };
