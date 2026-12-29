import Link from "next/link";

export default function GroupList({ groups }: { groups: { _id: string; name: string }[] }) {
  return (
    <ul>
      {groups.map((group) => (
        <li key={group._id}>
          <Link href={`/groups/${group._id}`}>{group.name}</Link>
        </li>
      ))}
    </ul>
  );
}
