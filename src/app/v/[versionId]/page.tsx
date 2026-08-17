import { ViewScreen } from "./ViewScreen";

export default async function VersionViewPage({
  searchParams,
}: {
  params: Promise<{ versionId: string }>;
  searchParams: Promise<{ mock?: string }>;
}) {
  const { mock } = await searchParams;
  return <ViewScreen key={mock ?? "ready"} scenario={mock} />;
}
