(() => {
  const API = "/api/evolution";

  async function postJson(path, body = {}) {
    const response = await fetch(`${API}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) {
      throw new Error(data.error || `Falha na requisição (HTTP ${response.status}).`);
    }
    return data;
  }

  function splitList(value) {
    return String(value || "")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }

  function showError(element, error) {
    if (!element) return;
    element.hidden = false;
    element.textContent = error?.message || String(error);
  }

  function hideError(element) {
    if (!element) return;
    element.hidden = true;
    element.textContent = "";
  }

  const form = document.getElementById("checkinForm");
  const proposalList = document.getElementById("proposalList");
  const proposalTemplate = document.getElementById("proposalTemplate");

  if (form && proposalList && proposalTemplate) {
    const errorBox = document.getElementById("checkinError");

    function renumber() {
      [...proposalList.querySelectorAll(".proposalEditor")].forEach((card, index) => {
        const label = card.querySelector(".proposalEditorIndex");
        if (label) label.textContent = `Proposta ${index + 1}`;
      });
    }

    function addProposal() {
      const node = proposalTemplate.content.firstElementChild.cloneNode(true);
      node.querySelector(".removeProposal")?.addEventListener("click", () => {
        node.remove();
        renumber();
      });
      proposalList.appendChild(node);
      renumber();
    }

    function fillProposal(card, proposal) {
      const set = (field, value) => {
        const input = card.querySelector(`[data-field="${field}"]`);
        if (input) input.value = value || "";
      };
      set("title", proposal.title);
      set("summary", proposal.summary);
      set("files", (proposal.files || []).join(", "));
      set("tests", (proposal.tests || []).join(", "));
      set("acceptance", proposal.acceptance);
      set("rollback", proposal.rollback);
      const risk = card.querySelector('[data-field="risk"]');
      if (risk) risk.value = proposal.risk || "medium";
      const manual = card.querySelector('[data-field="manualReview"]');
      if (manual) manual.checked = proposal.manualReview === true;
    }

    document.getElementById("addProposalBtn")?.addEventListener("click", addProposal);
    addProposal();

    const generateButton = document.getElementById("generateProposalsBtn");
    const generationNote = document.getElementById("generationNote");
    generateButton?.addEventListener("click", async () => {
      hideError(errorBox);
      if (generationNote) {
        generationNote.hidden = true;
        generationNote.textContent = "";
      }
      const data = new FormData(form);
      const signals = String(data.get("signals") || "").trim();
      if (!signals) {
        showError(errorBox, new Error("Descreva pelo menos um sinal observado antes de gerar propostas."));
        return;
      }

      generateButton.disabled = true;
      generateButton.textContent = "Gerando...";
      try {
        const result = await postJson("/proposals/generate", {
          repository: data.get("repository"),
          branch: data.get("branch"),
          signals,
          questions: data.get("questions"),
          maxProposals: 5
        });
        proposalList.innerHTML = "";
        result.proposals.forEach((proposal) => {
          addProposal();
          fillProposal(proposalList.lastElementChild, proposal);
        });
        if (generationNote) {
          const rejected = result.rejected || [];
          generationNote.hidden = false;
          generationNote.textContent = rejected.length
            ? `${result.proposals.length} proposta(s) gerada(s). Ignoradas: ${rejected.map((item) => `${item.title} (${item.error})`).join("; ")}`
            : `${result.proposals.length} proposta(s) gerada(s). Revise e ajuste antes de criar o check-in.`;
        }
      } catch (error) {
        showError(errorBox, error);
      } finally {
        generateButton.disabled = false;
        generateButton.textContent = "✨ Gerar com IA";
      }
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideError(errorBox);

      const data = new FormData(form);
      const proposals = [...proposalList.querySelectorAll(".proposalEditor")]
        .map((card) => {
          const value = (field) => card.querySelector(`[data-field="${field}"]`)?.value?.trim() || "";
          return {
            title: value("title"),
            summary: value("summary"),
            files: splitList(value("files")),
            tests: splitList(value("tests")),
            acceptance: value("acceptance"),
            rollback: value("rollback"),
            risk: value("risk"),
            manualReview: card.querySelector('[data-field="manualReview"]')?.checked === true
          };
        })
        .filter((proposal) => proposal.title);

      if (!proposals.length) {
        showError(errorBox, new Error("Adicione pelo menos uma proposta com título."));
        return;
      }

      const button = form.querySelector('button[type="submit"]');
      if (button) {
        button.disabled = true;
        button.textContent = "Criando...";
      }

      try {
        const result = await postJson("/checkins", {
          repository: data.get("repository"),
          branch: data.get("branch"),
          signals: data.get("signals"),
          questions: data.get("questions"),
          proposals
        });
        window.location.href = `/app/evolution/${encodeURIComponent(result.checkin.id)}`;
      } catch (error) {
        showError(errorBox, error);
        if (button) {
          button.disabled = false;
          button.textContent = "Criar check-in para aprovação";
        }
      }
    });
  }

  const detail = document.querySelector("[data-checkin-id]");
  if (detail) {
    const checkinId = detail.dataset.checkinId;
    const errorBox = document.getElementById("checkinActionError");

    function setBusy(button, busy, label = "Processando...") {
      if (!button) return;
      if (busy) {
        if (!button.dataset.original) button.dataset.original = button.textContent;
        button.disabled = true;
        button.textContent = label;
      } else {
        button.disabled = false;
        if (button.dataset.original) button.textContent = button.dataset.original;
      }
    }

    detail.addEventListener("click", async (event) => {
      const decisionButton = event.target.closest("button[data-decision]");
      const actionButton = event.target.closest("button[data-action]");
      if (!decisionButton && !actionButton) return;

      hideError(errorBox);
      const card = (decisionButton || actionButton).closest("[data-proposal-id]");
      if (!card) return;

      try {
        if (decisionButton) {
          setBusy(decisionButton, true);
          const comment = card.querySelector(".decisionComment")?.value || "";
          await postJson(
            `/checkins/${encodeURIComponent(checkinId)}/proposals/${encodeURIComponent(card.dataset.proposalId)}/decision`,
            { decision: decisionButton.dataset.decision, comment }
          );
          window.location.reload();
          return;
        }

        if (actionButton.dataset.action === "merge") {
          if (!window.confirm("Aprovar e mergear este Pull Request? O código será mergeado na branch base.")) return;
          setBusy(actionButton, true, "Mergeando...");
          await postJson(`/runs/${encodeURIComponent(actionButton.dataset.runId)}/merge`, {
            confirm: true,
            method: "squash"
          });
          try {
            await postJson(`/checkins/${encodeURIComponent(checkinId)}/refresh`, {});
          } catch {
            // O merge já foi concluído; a próxima atualização sincroniza o check-in.
          }
          window.location.reload();
          return;
        }

        setBusy(actionButton, true);
        if (actionButton.dataset.action === "run") {
          const allowSwitch = card.querySelector(".switchRepository")?.checked === true;
          await postJson(
            `/checkins/${encodeURIComponent(checkinId)}/proposals/${encodeURIComponent(card.dataset.proposalId)}/run`,
            { switchRepository: allowSwitch }
          );
        } else if (actionButton.dataset.action === "refresh") {
          await postJson(`/checkins/${encodeURIComponent(checkinId)}/refresh`, {});
        }
        window.location.reload();
      } catch (error) {
        showError(errorBox, error);
        document.querySelectorAll("button[disabled]").forEach((button) => {
          button.disabled = false;
          if (button.dataset.original) button.textContent = button.dataset.original;
        });
      }
    });

    document.getElementById("refreshAllBtn")?.addEventListener("click", async (event) => {
      hideError(errorBox);
      setBusy(event.currentTarget, true, "Atualizando...");
      try {
        await postJson(`/checkins/${encodeURIComponent(checkinId)}/refresh`, {});
        window.location.reload();
      } catch (error) {
        showError(errorBox, error);
        setBusy(event.currentTarget, false);
      }
    });

    if (detail.dataset.autoRefresh === "true") {
      const tick = async () => {
        try {
          const result = await postJson(`/checkins/${encodeURIComponent(checkinId)}/refresh`, {});
          const proposals = result.checkin?.proposals || [];
          const stillRunning = proposals.some((proposal) =>
            proposal.status === "running" || ["starting", "running"].includes(String(proposal.runStatus || ""))
          );
          if (!stillRunning) {
            window.location.reload();
            return;
          }
        } catch (error) {
          showError(errorBox, error);
        }
        setTimeout(tick, 10000);
      };
      setTimeout(tick, 6000);
    }
  }

  const rollbackForm = document.getElementById("rollbackForm");
  if (rollbackForm) {
    const errorBox = document.getElementById("rollbackError");
    rollbackForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      hideError(errorBox);
      const data = new FormData(rollbackForm);
      if (data.get("confirm") !== "on") {
        showError(errorBox, new Error("Confirme o rollback antes de continuar."));
        return;
      }
      const button = rollbackForm.querySelector('button[type="submit"]');
      if (button) {
        button.disabled = true;
        button.textContent = "Solicitando...";
      }
      try {
        await postJson("/rollback", {
          repository: data.get("repository"),
          branch: data.get("branch"),
          commit: data.get("commit"),
          confirm: true,
          switchRepository: data.get("switchRepository") === "on"
        });
        window.location.reload();
      } catch (error) {
        showError(errorBox, error);
        if (button) {
          button.disabled = false;
          button.textContent = "Solicitar rollback via OpenHands";
        }
      }
    });
  }

  const autoRefreshRunList = document.querySelector('.runList[data-auto-refresh="true"]');
  if (autoRefreshRunList) {
    setTimeout(() => window.location.reload(), 10000);
  }

  document.addEventListener("click", async (event) => {
    const mergeButton = event.target.closest("[data-run-merge]");
    if (mergeButton) {
      if (!window.confirm("Aprovar e mergear este Pull Request? O código será mergeado na branch base.")) return;
      const errorBox = document.getElementById("runError");
      hideError(errorBox);
      mergeButton.disabled = true;
      const original = mergeButton.textContent;
      mergeButton.textContent = "Mergeando...";
      try {
        await postJson(`/runs/${encodeURIComponent(mergeButton.dataset.runMerge)}/merge`, {
          confirm: true,
          method: "squash"
        });
        window.location.reload();
      } catch (error) {
        showError(errorBox, error);
        mergeButton.disabled = false;
        mergeButton.textContent = original;
      }
      return;
    }

    const button = event.target.closest("[data-run-refresh]");
    if (!button) return;
    const errorBox = document.getElementById("runError");
    hideError(errorBox);
    button.disabled = true;
    const original = button.textContent;
    button.textContent = "Atualizando...";
    try {
      await postJson(`/runs/${encodeURIComponent(button.dataset.runRefresh)}/refresh`, {});
      window.location.reload();
    } catch (error) {
      showError(errorBox, error);
      button.disabled = false;
      button.textContent = original;
    }
  });
})();
