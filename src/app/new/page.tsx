import { NewScreen } from "./NewScreen";

export default async function NewPage({
  searchParams,
}: {
  searchParams: Promise<{ mock?: string }>;
}) {
  const { mock } = await searchParams;
  return <NewScreen key={mock ?? "default"} scenario={mock} />;
}
