// 🐙 Cliente mínimo da API do GitHub para mergear Pull Requests.
const PR_URL_PATTERN = /^https?:\/\/github\.com\/([^/]+)\/([^/]+)\/pull\/(\d+)(?:[/?#].*)?$/i;

export function parsePullRequestUrl(value) {
  const match = String(value || "").trim().match(PR_URL_PATTERN);
  if (!match) return null;
  return {
    owner: match[1],
    repo: match[2].replace(/\.git$/i, ""),
    number: Number(match[3])
  };
}

export function createGitHubClient({
  token,
  fetchImpl = globalThis.fetch,
  apiBase = "https://api.github.com"
} = {}) {
  if (!token) {
    const error = new Error("GITHUB_TOKEN não configurado para merge.");
    error.status = 503;
    error.code = "github_not_configured";
    throw error;
  }
  if (typeof fetchImpl !== "function") {
    throw new Error("fetch indisponível para o cliente GitHub.");
  }

  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "Robotomia-Evolution"
  };

  async function request(path, { method = "GET", body } = {}) {
    const response = await fetchImpl(`${apiBase}${path}`, {
      method,
      headers: {
        ...headers,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok) {
      const message = payload?.message || `GitHub retornou HTTP ${response.status}.`;
      const error = new Error(`GitHub: ${message}`);
      error.code = "github_error";
      error.providerStatus = response.status;
      error.status = [405, 409, 422].includes(response.status)
        ? 409
        : response.status === 404 ? 404 : 502;
      throw error;
    }
    return payload;
  }

  async function getPullRequest({ owner, repo, number }) {
    return request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}`);
  }

  async function listPullRequestFiles({ owner, repo, number }) {
    const files = [];
    for (let page = 1; page <= 30; page += 1) {
      const batch = await request(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/files?per_page=100&page=${page}`
      );
      const list = Array.isArray(batch) ? batch : [];
      files.push(...list);
      if (list.length < 100) break;
    }
    return files;
  }

  async function mergePullRequest({
    owner, repo, number, sha, method = "squash", title = "", message = ""
  }) {
    return request(`/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/pulls/${number}/merge`, {
      method: "PUT",
      body: {
        sha,
        merge_method: method,
        commit_title: title || undefined,
        commit_message: message || undefined
      }
    });
  }

  return { getPullRequest, listPullRequestFiles, mergePullRequest };
}
