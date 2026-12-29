import { auth } from "@/lib/auth";
import { requireSessionEmail } from "@/lib/auth-helpers";
import { getDb } from "@/lib/mongodb";
import { getGroupsForEmail } from "@/lib/groups";
import AppShell from "@/app/AppShell";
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
    <AppShell email={email}>
      <div className="grid items-start gap-12 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <section>
          <h1 className="mb-6 text-3xl sm:text-4xl">Your groups</h1>
          <GroupList
            groups={groups.map((group) => ({
              _id: group._id.toString(),
              name: group.name,
              memberCount: group.memberEmails.length,
            }))}
          />
        </section>
        <section className="rounded-lg bg-sheet p-5 sm:p-6">
          <h2 className="mb-4 text-xl">New group</h2>
          <CreateGroupForm onCreated={handleCreated} />
        </section>
      </div>
    </AppShell>
  );
}
