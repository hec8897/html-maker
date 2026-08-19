import { ProjectRail } from "@/components/ProjectRail";
import { getProject, listMessages, listVersions } from "@/core/db";
import { type InitialProject, ProjectScreen } from "./ProjectScreen";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mock?: string }>;
}) {
  const [{ id }, { mock }] = await Promise.all([params, searchParams]);

  // 목 시나리오가 붙으면 DB를 보지 않는다 (디자인 확인용 경로)
  let initial: InitialProject | null = null;
  if (!mock) {
    const project = getProject(id);
    if (project) {
      initial = {
        project: { id: project.id, name: project.name, kind: project.kind },
        versions: listVersions(id).map(({ distDir: _d, attempts: _a, ...v }) => v),
        messages: listMessages(id),
      };
    }
  }

  return (
    <ProjectScreen
      key={mock ?? id}
      projectId={id}
      scenario={mock}
      initial={initial}
      rail={<ProjectRail activeId={id} />}
    />
  );
}
