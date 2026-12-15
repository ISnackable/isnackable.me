interface GiscusEnvironment {
  GISCUS_CATEGORY?: string;
  GISCUS_CATEGORY_ID?: string;
  GISCUS_REPO?: string;
  GISCUS_REPO_ID?: string;
}

const repositoryPattern = /^[\da-z-]+\/(?!\.{1,2}$)[\w.-]+$/i;
// GitHub issues both Base64 and URL-safe node IDs. Neither is a GitHub token.
const nodeIdPattern = /^(?!gh[pousr]_|github_pat_)[\w+/-]+={0,2}$/;
const categoryPattern = /^[^\p{Cc}]+$/u;

export interface GiscusConfig {
  category: string;
  categoryId: string;
  repo: `${string}/${string}`;
  repoId: string;
}

/** An optional integration: incomplete configuration never loads a third party. */
export function getGiscusConfig(env: GiscusEnvironment): GiscusConfig | null {
  const repo = env.GISCUS_REPO?.trim();
  const repoId = env.GISCUS_REPO_ID?.trim();
  const category = env.GISCUS_CATEGORY?.trim();
  const categoryId = env.GISCUS_CATEGORY_ID?.trim();
  if (
    !(
      repo &&
      repositoryPattern.test(repo) &&
      repoId &&
      nodeIdPattern.test(repoId) &&
      category &&
      categoryPattern.test(category) &&
      categoryId &&
      nodeIdPattern.test(categoryId)
    )
  ) {
    return null;
  }
  return { repo: repo as `${string}/${string}`, repoId, category, categoryId };
}

export function giscusLanguage(locale: string) {
  if (locale === "zh") {
    return "zh-CN";
  }
  return locale === "ja" ? "ja" : "en";
}
