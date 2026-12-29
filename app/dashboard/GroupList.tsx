import Link from "next/link";

export default function GroupList({
  groups,
}: {
  groups: { _id: string; name: string; memberCount: number }[];
}) {
  if (groups.length === 0) {
    return (
      <p className="border-t border-rule py-6 text-ink-soft">
        You’re not in any groups yet. Create one for a trip, a flat or a night out, then add people by
        email.
      </p>
    );
  }
  return (
    <ul className="border-t border-rule">
      {groups.map((group) => (
        <li
          key={group._id}
          className="relative flex items-baseline justify-between gap-6 border-b border-rule py-5 transition-colors hover:border-ink hover:text-carbon"
        >
          <Link
            href={`/groups/${group._id}`}
            className="min-w-0 text-xl font-semibold wrap-anywhere after:absolute after:inset-0"
          >
            {group.name}
          </Link>
          <span className="shrink-0 text-sm text-ink-soft">
            {group.memberCount === 1 ? "1 member" : `${group.memberCount} members`}
          </span>
        </li>
      ))}
    </ul>
  );
}
