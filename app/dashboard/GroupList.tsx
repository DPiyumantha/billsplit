import Link from "next/link";

export default function GroupList({ groups }: { groups: { _id: string; name: string }[] }) {
  return (
    <ul className="space-y-1">
      {groups.map((group) => (
        <li key={group._id}>
          <Link href={`/groups/${group._id}`} className="text-blue-600 hover:underline">
            {group.name}
          </Link>
        </li>
      ))}
    </ul>
  );
}
