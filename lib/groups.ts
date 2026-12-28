import { Db, ObjectId } from "mongodb";

export type GroupDoc = {
  _id: ObjectId;
  name: string;
  ownerEmail: string;
  memberEmails: string[];
  createdAt: Date;
};

export class GroupNotFoundError extends Error {
  constructor(message = "Group not found") {
    super(message);
    this.name = "GroupNotFoundError";
  }
}

export function normalizeEmail(email: string): string {
  return email.toLowerCase();
}

function groups(db: Db) {
  return db.collection<GroupDoc>("groups");
}

export async function createGroup(
  db: Db,
  { name, ownerEmail }: { name: string; ownerEmail: string },
): Promise<GroupDoc> {
  const normalizedOwnerEmail = normalizeEmail(ownerEmail);
  const group: GroupDoc = {
    _id: new ObjectId(),
    name,
    ownerEmail: normalizedOwnerEmail,
    memberEmails: [normalizedOwnerEmail],
    createdAt: new Date(),
  };
  await groups(db).insertOne(group);
  return group;
}

export async function getGroupsForEmail(db: Db, email: string): Promise<GroupDoc[]> {
  return groups(db)
    .find({ memberEmails: normalizeEmail(email) })
    .toArray();
}

export async function getGroupById(db: Db, id: string | ObjectId): Promise<GroupDoc | null> {
  if (typeof id === "string" && !ObjectId.isValid(id)) {
    return null;
  }
  const objectId = typeof id === "string" ? new ObjectId(id) : id;
  return groups(db).findOne({ _id: objectId });
}

export async function addMemberByEmail(
  db: Db,
  groupId: string | ObjectId,
  email: string,
): Promise<GroupDoc> {
  if (typeof groupId === "string" && !ObjectId.isValid(groupId)) {
    throw new GroupNotFoundError();
  }
  const objectId = typeof groupId === "string" ? new ObjectId(groupId) : groupId;
  const result = await groups(db).findOneAndUpdate(
    { _id: objectId },
    { $addToSet: { memberEmails: normalizeEmail(email) } },
    { returnDocument: "after" },
  );
  if (!result) {
    throw new GroupNotFoundError();
  }
  return result;
}

export function isMember(group: GroupDoc, email: string): boolean {
  const normalizedEmail = normalizeEmail(email);
  return group.memberEmails.some((memberEmail) => normalizeEmail(memberEmail) === normalizedEmail);
}
