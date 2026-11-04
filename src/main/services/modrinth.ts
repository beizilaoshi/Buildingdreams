import type {
  ContentFilter,
  ContentProject,
  ContentVersion,
  SearchPage,
} from "../../shared/content";
import {
  validateProject,
  validateAuthors,
  validateSearch,
  validateVersion,
  id,
} from "./content-validation";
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
    if (
      filter.loader &&
      (!filter.projectType || ["mod", "modpack"].includes(filter.projectType))
    )
      facets.push([`categories:${filter.loader}`]);
    const params = new URLSearchParams({
      query,
      facets: JSON.stringify(facets),
      offset: String(filter.offset ?? 0),
      limit: String(filter.limit ?? 20),
    });
    return validateSearch(
      await this.network.json(`${this.base}/search?${params}`, signal),
    );
  }
  async versions(
    projectId: string,
    filter: ContentFilter = {},
    signal?: AbortSignal,
  ): Promise<ContentVersion[]> {
    id(projectId);
    const params = new URLSearchParams();
    if (filter.minecraft)
      params.set("game_versions", JSON.stringify([filter.minecraft]));
    if (filter.projectType === "datapack")
      params.set("loaders", JSON.stringify(["datapack"]));
    else if (
      filter.loader &&
      (!filter.projectType || ["mod", "modpack"].includes(filter.projectType))
    )
      params.set("loaders", JSON.stringify([filter.loader]));
    const versions = await this.network.json<ContentVersion[]>(
      `${this.base}/project/${encodeURIComponent(projectId)}/version?${params}`,
      signal,
    );
    if (
      !Array.isArray(versions) ||
      versions.length > 20000 ||
      versions.some((v) => v?.project_id !== projectId)
    )
      throw new Error("Modrinth 版本响应无效");
    return versions
      .map(validateVersion)
      .filter((v) => compatible(v, filter))
      .sort((a, b) => b.date_published.localeCompare(a.date_published));
  }
  async version(
    versionId: string,
    signal?: AbortSignal,
  ): Promise<ContentVersion> {
    id(versionId);
    const version = validateVersion(
      await this.network.json(
        `${this.base}/version/${encodeURIComponent(versionId)}`,
        signal,
      ),
    );
    if (version.id !== versionId) throw new Error("Modrinth 版本标识不匹配");
    return version;
  }
  async project(
    projectId: string,
    signal?: AbortSignal,
  ): Promise<ContentProject> {
    id(projectId);
    const { team, ...project } = validateProject(
      await this.network.json(
        `${this.base}/project/${encodeURIComponent(projectId)}`,
        signal,
      ),
      projectId,
    );
    try {
      return {
        ...project,
        authors: validateAuthors(
          await this.network.json(
            `${this.base}/team/${encodeURIComponent(team)}/members`,
            signal,
          ),
        ),
      };
    } catch {
      return { ...project, authors: [], authorError: "作者信息暂时不可用" };
    }
  }
}
export function compatible(
  version: ContentVersion,
  filter: ContentFilter,
): boolean {
  return (
    (!filter.minecraft || version.game_versions.includes(filter.minecraft)) &&
    (filter.projectType !== "datapack" ||
      version.loaders.includes("datapack")) &&
    (!filter.loader ||
      (!!filter.projectType &&
        !["mod", "modpack"].includes(filter.projectType)) ||
      version.loaders.includes(filter.loader))
  );
}
