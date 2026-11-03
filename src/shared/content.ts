import type { LoaderKind } from "./types";
export interface ContentFilter {
  projectType?: "mod" | "modpack";
  minecraft?: string;
  loader?: LoaderKind;
  offset?: number;
  limit?: number;
}
export interface SearchPage {
  hits: {
    project_id: string;
    title: string;
    description: string;
    icon_url?: string;
    downloads: number;
  }[];
  offset: number;
  limit: number;
  total_hits: number;
}
export interface ContentVersion {
  id: string;
  project_id: string;
  name: string;
  version_number: string;
  date_published: string;
  game_versions: string[];
  loaders: string[];
  files: {
    url: string;
    filename: string;
    primary: boolean;
    size: number;
    hashes: { sha1?: string; sha256?: string; sha512?: string };
  }[];
  dependencies: {
    version_id?: string | null;
    project_id?: string | null;
    dependency_type: "required" | "optional" | "incompatible" | "embedded";
  }[];
}
export interface LocalMod {
  fileName: string;
  enabled: boolean;
  projectId?: string;
  versionId?: string;
  sha1: string;
}
export interface ModUpdate {
  fileName: string;
  projectId: string;
  currentVersionId: string;
  version: ContentVersion;
}
