import { AppShell } from "@/components/AppShell";
import { ProfileView } from "@/components/ProfileView";

export default async function UserProfilePage({
  params,
}: {
  params: Promise<{ handle: string }>;
}) {
  const { handle } = await params;
  return (
    <AppShell>
      <ProfileView handle={decodeURIComponent(handle)} />
    </AppShell>
  );
}
