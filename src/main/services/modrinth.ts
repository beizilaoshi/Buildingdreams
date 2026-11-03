import type {
  ContentFilter,
  ContentVersion,
  SearchPage,
} from "../../shared/content";
import { NetworkService } from "./network";
export class ModrinthService {
  constructor(
    private network: NetworkService,
    private base = "https://api.modrinth.com/v2",
  ) {}
  async search(
    query: string,
    filter: ContentFilter = {},
    signal?: AbortSignal,
  ): Promise<SearchPage> {
    const facets = [[`project_type:${filter.projectType ?? "mod"}`]];
    if (filter.minecraft) facets.push([`versions:${filter.minecraft}`]);
    if (filter.loader) facets.push([`categories:${filter.loader}`]);
    const params = new URLSearchParams({
      query,
      facets: JSON.stringify(facets),
      offset: String(filter.offset ?? 0),
      limit: String(filter.limit ?? 20),
    });
    const page = await this.network.json<SearchPage>(
      `${this.base}/search?${params}`,
      signal,
    );
    if (!Array.isArray(page.hits) || !Number.isInteger(page.total_hits))
      throw new Error("Modrinth 搜索响应无效");
    return page;
  }
  async versions(
    projectId: string,
    filter: ContentFilter = {},
    signal?: AbortSignal,
  ): Promise<ContentVersion[]> {
    const params = new URLSearchParams();
    if (filter.minecraft)
      params.set("game_versions", JSON.stringify([filter.minecraft]));
    if (filter.loader) params.set("loaders", JSON.stringify([filter.loader]));
    const versions = await this.network.json<ContentVersion[]>(
      `${this.base}/project/${encodeURIComponent(projectId)}/version?${params}`,
      signal,
    );
    if (!Array.isArray(versions)) throw new Error("Modrinth 版本响应无效");
    return versions
      .map(validateVersion)
      .filter((v) => compatible(v, filter))
      .sort((a, b) => b.date_published.localeCompare(a.date_published));
  }
  async version(id: string, signal?: AbortSignal): Promise<ContentVersion> {
    return validateVersion(
      await this.network.json(
        `${this.base}/version/${encodeURIComponent(id)}`,
        signal,
      ),
    );
  }
}
export function compatible(
  version: ContentVersion,
  filter: ContentFilter,
): boolean {
  return (
    (!filter.minecraft || version.game_versions.includes(filter.minecraft)) &&
    (!filter.loader || version.loaders.includes(filter.loader))
  );
}
function validateVersion(value: unknown): ContentVersion {
  const v = value as ContentVersion;
  if (
    !v ||
    typeof v.id !== "string" ||
    typeof v.project_id !== "string" ||
    typeof v.date_published !== "string" ||
    !Array.isArray(v.game_versions) ||
    !Array.isArray(v.loaders) ||
    !Array.isArray(v.files) ||
    !Array.isArray(v.dependencies)
  )
    throw new Error("Modrinth 版本响应无效");
  return v;
}
