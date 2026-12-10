(() => {
  const config = JSON.parse(document.getElementById("imagesConfig")?.textContent || "{}");
  const form = document.getElementById("imageForm");
  const prompt = document.getElementById("imagePrompt");
  const steps = document.getElementById("imageSteps");
  const button = document.getElementById("imageGenerateBtn");
  const status = document.getElementById("imageStatus");
  const errorBox = document.getElementById("imageError");
  const empty = document.getElementById("imageEmpty");
  const result = document.getElementById("imageResult");
  const image = document.getElementById("generatedImage");
  const meta = document.getElementById("imageMeta");
  const download = document.getElementById("downloadImage");

  document.querySelectorAll(".preset").forEach((preset) => {
    preset.addEventListener("click", () => {
      prompt.value = preset.dataset.prompt || "";
      prompt.focus();
    });
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!config.configured) {
      showError("Configure CLOUDFLARE_ACCOUNT_ID e CLOUDFLARE_API_TOKEN no ambiente.");
      return;
    }

    const text = prompt.value.trim();
    if (!text) {
      showError("Descreva a imagem que você quer gerar.");
      return;
    }

    setLoading(true);
    hideError();
    status.textContent = "Gerando imagem... isso pode levar alguns segundos.";

    try {
      const response = await fetch("/api/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: text, steps: Number(steps.value) })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Falha ao gerar imagem.");
      }

      const item = payload.image;
      image.src = `${item.url}?v=${encodeURIComponent(item.id)}`;
      image.alt = item.prompt;
      download.href = item.url;
      download.download = `robotomia-${item.id}.jpg`;
      meta.textContent = `${item.model} · ${item.steps} passos · ${new Date(item.createdAt).toLocaleString("pt-BR")}`;
      empty.hidden = true;
      result.hidden = false;
      status.textContent = `Imagem gerada. Disponível por ${config.tempMaxAgeMinutes} minutos.`;
    } catch (error) {
      showError(error.message || "Falha ao gerar imagem.");
      status.textContent = "";
    } finally {
      setLoading(false);
    }
  });

  function setLoading(value) {
    button.disabled = value || !config.configured;
    button.textContent = value ? "Gerando..." : "🎨 Gerar imagem";
  }

  function showError(message) {
    errorBox.textContent = message;
    errorBox.hidden = false;
  }

  function hideError() {
    errorBox.hidden = true;
    errorBox.textContent = "";
  }
})();
