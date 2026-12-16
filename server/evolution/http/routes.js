// server/evolution/http/routes.js
// 🌐 Camada HTTP fina: autenticação, validação de transporte e resposta.
import express from "express";
import { isGateOpen } from "../../gate.js";
import { publicCheckin, publicConfig, publicRun } from "./presenters.js";

function actorFor(req) {
  if (req.account?.user?._id) return `user:${req.account.user._id}`;
  if (isGateOpen(req)) return "gate";
  return "";
}

function isAdmin(req) {
  return isGateOpen(req);
}

function requireApiAccess(req, res, next) {
  if (isAdmin(req)) return next();
  return res.status(403).json({ success: false, error: "Acesso restrito ao administrador." });
}

function requirePageAccess(req, res, next) {
  if (isAdmin(req)) return next();
  if (req.account && !req.account.user.emailVerified) {
    return res.redirect(`/verify?email=${encodeURIComponent(req.account.user.email)}`);
  }
  if (!actorFor(req)) {
    return res.redirect(`/gate?next=${encodeURIComponent(req.originalUrl)}`);
  }
  return res.status(403).render("evolution-forbidden", {
    account: pageAccount(req)
  });
}

function apiHandler(fn) {
  return async (req, res) => {
    try {
      await fn(req, res);
    } catch (error) {
      const status = error.status || 400;
      return res.status(status).json({
        success: false,
        error: error.message || "Erro inesperado.",
        code: error.code || "evolution_error"
      });
    }
  };
}

function pageAccount(req) {
  return req.account?.user || { name: "Acesso de teste", email: "gate" };
}

export function createEvolutionApiRouter({ runService, checkinService, mergeService, config }) {
  const router = express.Router();
  router.use(requireApiAccess);

  router.get("/context", apiHandler(async (req, res) => {
    const activeRepository = await runService.activeRepository();
    return res.json({
      success: true,
      config: publicConfig(config),
      activeRepository,
      activeBranch: config.defaultBranch
    });
  }));

  router.post("/proposals/generate", apiHandler(async (req, res) => {
    const body = req.body || {};
    const result = await checkinService.generateProposals({
      repository: body.repository,
      branch: body.branch,
      signals: body.signals,
      questions: body.questions,
      maxProposals: body.maxProposals
    });
    return res.json({ success: true, ...result });
  }));

  router.get("/checkins", apiHandler(async (req, res) => {
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const checkins = await checkinService.list({
      actor: actorFor(req),
      admin: isAdmin(req),
      limit
    });
    return res.json({
      success: true,
      checkins: checkins.map((checkin) => publicCheckin(checkin, { includeMarkdown: false }))
    });
  }));

  router.post("/checkins", apiHandler(async (req, res) => {
    const body = req.body || {};
    const checkin = await checkinService.create({
      repository: body.repository,
      branch: body.branch,
      signals: body.signals,
      questions: body.questions,
      proposals: body.proposals
    }, { actor: actorFor(req) });
    return res.status(201).json({ success: true, checkin: publicCheckin(checkin) });
  }));

  router.get("/checkins/:id", apiHandler(async (req, res) => {
    const checkin = await checkinService.get(req.params.id, {
      actor: actorFor(req),
      admin: isAdmin(req)
    });
    return res.json({ success: true, checkin: publicCheckin(checkin) });
  }));

  router.post("/checkins/:id/proposals/:proposalId/decision", apiHandler(async (req, res) => {
    const body = req.body || {};
    const checkin = await checkinService.decide(
      req.params.id,
      req.params.proposalId,
      {
        decision: body.decision,
        comment: body.comment,
        actor: actorFor(req),
        admin: isAdmin(req)
      }
    );
    return res.json({ success: true, checkin: publicCheckin(checkin) });
  }));

  router.post("/checkins/:id/proposals/:proposalId/run", apiHandler(async (req, res) => {
    const body = req.body || {};
    const result = await checkinService.runProposal(
      req.params.id,
      req.params.proposalId,
      {
        actor: actorFor(req),
        admin: isAdmin(req),
        allowSwitch: body.switchRepository === true
      }
    );
    return res.status(201).json({
      success: true,
      checkin: publicCheckin(result.checkin),
      run: publicRun(result.run)
    });
  }));

  router.post("/checkins/:id/refresh", apiHandler(async (req, res) => {
    const checkin = await checkinService.refresh(req.params.id, {
      actor: actorFor(req),
      admin: isAdmin(req)
    });
    return res.json({ success: true, checkin: publicCheckin(checkin) });
  }));

  router.get("/runs", apiHandler(async (req, res) => {
    const limit = Math.max(1, Math.min(50, Number(req.query.limit) || 20));
    const runs = await runService.listRuns({
      actor: actorFor(req),
      admin: isAdmin(req),
      limit
    });
    return res.json({ success: true, runs: runs.map(publicRun) });
  }));

  router.get("/runs/:id", apiHandler(async (req, res) => {
    const run = await runService.getRun(req.params.id, {
      actor: actorFor(req),
      admin: isAdmin(req)
    });
    return res.json({ success: true, run: publicRun(run) });
  }));

  router.post("/runs/:id/refresh", apiHandler(async (req, res) => {
    const run = await runService.refreshRun(req.params.id, {
      actor: actorFor(req),
      admin: isAdmin(req)
    });
    return res.json({ success: true, run: publicRun(run) });
  }));

  router.post("/runs/:id/merge", apiHandler(async (req, res) => {
    const body = req.body || {};
    const run = await mergeService.mergeRun(req.params.id, {
      actor: actorFor(req),
      admin: isAdmin(req),
      method: body.method || "squash",
      confirm: body.confirm === true
    });
    return res.json({ success: true, run: publicRun(run) });
  }));

  router.post("/rollback", apiHandler(async (req, res) => {
    const body = req.body || {};
    const run = await runService.startRollback({
      repository: body.repository,
      branch: body.branch,
      commit: body.commit,
      confirm: body.confirm === true,
      requestedBy: actorFor(req),
      allowSwitch: body.switchRepository === true
    });
    return res.status(201).json({ success: true, run: publicRun(run) });
  }));

  return router;
}

export function createEvolutionPageRouter({ checkinService, runService, config }) {
  const router = express.Router();
  router.use(requirePageAccess);

  router.get("/", async (req, res) => {
    try {
      const checkins = await checkinService.list({
        actor: actorFor(req),
        admin: isAdmin(req),
        limit: 50
      });
      const activeRepository = await runService.activeRepository();
      const runs = await runService.listRuns({
        actor: actorFor(req),
        admin: isAdmin(req),
        limit: 10
      });
      return res.render("evolution", {
        account: pageAccount(req),
        checkins: checkins.map((checkin) => publicCheckin(checkin, { includeMarkdown: false })),
        runs: runs.map(publicRun),
        config: publicConfig(config),
        activeRepository,
        error: String(req.query.error || "")
      });
    } catch (error) {
      return res.status(500).render("evolution", {
        account: pageAccount(req),
        checkins: [],
        runs: [],
        config: publicConfig(config),
        activeRepository: "",
        error: error.message
      });
    }
  });

  router.get("/:id", async (req, res) => {
    try {
      const checkin = await checkinService.get(req.params.id, {
        actor: actorFor(req),
        admin: isAdmin(req)
      });
      return res.render("evolution-checkin", {
        account: pageAccount(req),
        checkin: publicCheckin(checkin),
        config: publicConfig(config)
      });
    } catch (error) {
      return res.redirect(`/app/evolution?error=${encodeURIComponent(error.message)}`);
    }
  });

  return router;
}
