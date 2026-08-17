import { ProjectScreen } from "./ProjectScreen";

export default async function ProjectPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ mock?: string }>;
}) {
  const [{ id }, { mock }] = await Promise.all([params, searchParams]);
  return <ProjectScreen key={mock ?? "live"} projectId={id} scenario={mock} />;
}
