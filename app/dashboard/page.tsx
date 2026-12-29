import { auth } from "@/lib/auth";
import { requireSessionEmail } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupsForEmail } from "@/lib/groups";
import CreateGroupForm from "@/app/dashboard/CreateGroupForm";
import GroupList from "@/app/dashboard/GroupList";

export default async function DashboardPage() {
  const session = await auth();
  const email = requireSessionEmail(session);

  const db = await getDb();
  const groups = await getGroupsForEmail(db, email);

  async function handleCreated() {
    "use server";
  }

  return (
    <div>
      <CreateGroupForm onCreated={handleCreated} />
      <GroupList groups={groups.map((group) => ({ _id: group._id.toString(), name: group.name }))} />
    </div>
  );
}
