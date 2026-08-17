export type Kind = "landing" | "email";

export type Status = "generating" | "building" | "uploading" | "ready" | "failed";

export type Project = {
  id: string;
  name: string;
  kind: Kind;
  presetId: string | null;
};

export type Version = {
  id: string;
  projectId: string;
  n: number;
  status: Status;
  storagePrefix: string | null;
  summary: string | null;
  errorLog: string | null;
  createdAt: string;
};

export type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  versionId: string | null;
};

export type Preset = { id: string; name: string };

export type FileEntry = { path: string; content: string };
