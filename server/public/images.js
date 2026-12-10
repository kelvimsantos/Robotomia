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
  const deleteCurrent = document.getElementById("deleteCurrentBtn");
  const gallery = document.getElementById("imageGallery");
  const galleryEmpty = document.getElementById("galleryEmpty");
  const galleryStatus = document.getElementById("galleryStatus");
  const refreshGallery = document.getElementById("refreshGalleryBtn");
  const viewer = document.getElementById("imageViewer");
  const viewerImage = document.getElementById("viewerImage");
  const viewerPrompt = document.getElementById("viewerPrompt");
  const viewerDownload = document.getElementById("viewerDownload");
  const viewerDelete = document.getElementById("viewerDeleteBtn");
  const closeViewerBtn = document.getElementById("closeViewerBtn");

  let currentImageId = null;
  let viewerImageId = null;
  let imagesById = new Map();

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
      currentImageId = item.id;
      showResult(item);
      status.textContent = `Imagem gerada. Disponível por ${config.tempMaxAgeMinutes} minutos.`;
      await loadGallery();
    } catch (error) {
      showError(error.message || "Falha ao gerar imagem.");
      status.textContent = "";
    } finally {
      setLoading(false);
    }
  });

  refreshGallery.addEventListener("click", () => loadGallery(true));
  deleteCurrent.addEventListener("click", () => {
    if (currentImageId) deleteImage(currentImageId);
  });
  closeViewerBtn.addEventListener("click", closeViewer);
  viewerDelete.addEventListener("click", () => {
    if (viewerImageId) deleteImage(viewerImageId);
  });
  viewer.addEventListener("click", (event) => {
    if (event.target === viewer) closeViewer();
  });
  viewer.addEventListener("close", () => {
    viewerImageId = null;
  });

  loadGallery();

  function showResult(item) {
    image.src = `${item.url}?v=${encodeURIComponent(item.id)}`;
    image.alt = item.prompt;
    download.href = item.url;
    download.download = `robotomia-${item.id}.jpg`;
    meta.textContent = `${item.model} · ${item.steps} passos · ${formatDate(item.createdAt)}`;
    empty.hidden = true;
    result.hidden = false;
  }

  async function loadGallery(showStatus = false) {
    if (showStatus) galleryStatus.textContent = "Atualizando galeria...";
    try {
      const response = await fetch("/api/images");
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Falha ao carregar a galeria.");
      }
      const images = Array.isArray(payload.images) ? payload.images : [];
      imagesById = new Map(images.map((item) => [item.id, item]));
      renderGallery(images);
      if (showStatus) {
        galleryStatus.textContent = `${images.length} imagem(ns) salva(s).`;
      }
    } catch (error) {
      galleryStatus.textContent = error.message || "Falha ao carregar a galeria.";
    }
  }

  function renderGallery(images) {
    gallery.replaceChildren();
    galleryEmpty.hidden = images.length > 0;
    for (const item of images) {
      gallery.appendChild(createCard(item));
    }
  }

  function createCard(item) {
    const card = document.createElement("article");
    card.className = "imageCard";
    card.dataset.id = item.id;

    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.className = "imageThumb";
    thumb.title = "Ver imagem";
    thumb.addEventListener("click", () => openViewer(item.id));

    const img = document.createElement("img");
    img.src = `${item.url}?v=${encodeURIComponent(item.id)}`;
    img.alt = item.prompt || "Imagem gerada";
    img.loading = "lazy";
    thumb.appendChild(img);

    const body = document.createElement("div");
    body.className = "imageCardBody";

    const promptText = document.createElement("p");
    promptText.className = "imagePrompt";
    promptText.textContent = item.prompt || "(sem prompt)";

    const date = document.createElement("span");
    date.className = "imageDate";
    date.textContent = formatDate(item.createdAt);

    const actions = document.createElement("div");
    actions.className = "imageCardActions";

    const view = document.createElement("button");
    view.type = "button";
    view.className = "button ghost";
    view.textContent = "Ver";
    view.addEventListener("click", () => openViewer(item.id));

    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button danger";
    remove.textContent = "Excluir";
    remove.addEventListener("click", () => deleteImage(item.id));

    actions.append(view, remove);
    body.append(promptText, date, actions);
    card.append(thumb, body);
    return card;
  }

  function openViewer(id) {
    const item = imagesById.get(id);
    if (!item) return;
    viewerImageId = id;
    viewerImage.src = `${item.url}?v=${encodeURIComponent(item.id)}`;
    viewerImage.alt = item.prompt || "Imagem gerada";
    viewerPrompt.textContent = item.prompt || "";
    viewerDownload.href = item.url;
    viewerDownload.download = `robotomia-${item.id}.jpg`;
    if (typeof viewer.showModal === "function" && !viewer.open) {
      viewer.showModal();
    } else {
      viewer.setAttribute("open", "");
    }
  }

  function closeViewer() {
    viewerImageId = null;
    if (typeof viewer.close === "function" && viewer.open) {
      viewer.close();
    } else {
      viewer.removeAttribute("open");
    }
  }

  async function deleteImage(id) {
    if (!window.confirm("Excluir esta imagem? O arquivo será apagado.")) return;
    try {
      const response = await fetch(`/api/images/${encodeURIComponent(id)}`, { method: "DELETE" });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.success) {
        throw new Error(payload.error || "Falha ao excluir a imagem.");
      }
      if (viewerImageId === id) closeViewer();
      if (currentImageId === id) {
        currentImageId = null;
        result.hidden = true;
        empty.hidden = false;
      }
      galleryStatus.textContent = "Imagem excluída.";
      await loadGallery();
    } catch (error) {
      galleryStatus.textContent = error.message || "Falha ao excluir a imagem.";
    }
  }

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

  function formatDate(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("pt-BR");
  }
})();
