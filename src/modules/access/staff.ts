// Staff accounts and their role assignments. Every function takes the actor from the
// server's session and checks the permission itself.
import "server-only";
import { z } from "zod";
import { Prisma, type StaffStatus } from "@/generated/prisma/client";
import { getDb } from "@/lib/db";
import { canonicalEmail, isEmail } from "@/modules/auth/rules";
import { sendSetPasswordLink } from "@/modules/staff-auth/service";
import { assertPermission, audit } from "./guard";
import { DEFAULT_ROLES, ROLE_CODES } from "./permissions";

export const PAGE_SIZE = 6;
export const NO_ROLES = "none";

export type StaffRow = { id: string; name: string; email: string; status: StaffStatus; isAdministrator: boolean; roles: { id: string; code: string; name: string }[]; weaverId: string | null };

const rowSelect = {
  id: true,
  name: true,
  email: true,
  status: true,
  weaverId: true,
  roles: { select: { role: { select: { id: true, code: true, name: true } } }, orderBy: { assignedAt: "asc" } },
} satisfies Prisma.StaffUserSelect;

const toRow = (u: Prisma.StaffUserGetPayload<{ select: typeof rowSelect }>): StaffRow => ({
  id: u.id,
  name: u.name,
  email: u.email,
  status: u.status,
  isAdministrator: u.roles.some((r) => r.role.code === ROLE_CODES.accessAdmin),
  roles: u.roles.map((r) => r.role),
  weaverId: u.weaverId,
});

export const directorySchema = z.object({
  q: z.string().trim().max(100).catch(""),
  role: z.union([z.uuid(), z.literal(NO_ROLES), z.literal("")]).catch(""),
  status: z.enum(["", "ACTIVE", "DEACTIVATED"]).catch(""),
  sort: z.enum(["asc", "desc"]).catch("asc"),
  page: z.coerce.number().int().min(1).catch(1),
});
export type DirectoryQuery = z.infer<typeof directorySchema>;
export type Directory = { rows: StaffRow[]; total: number; page: number; pages: number; query: DirectoryQuery };

/** Human accounts only, searched by name, email or ID, six to a page. */
export async function listStaff(actorId: string, raw: unknown): Promise<Directory> {
  await assertPermission(actorId, "access.staff.manage");
  const query = directorySchema.parse(raw ?? {});
  const db = getDb();
  const where: Prisma.StaffUserWhereInput = { kind: "HUMAN" };
  if (query.status) where.status = query.status;
  if (query.role === NO_ROLES) where.roles = { none: {} };
  else if (query.role) where.roles = { some: { roleId: query.role } };
  if (query.q) {
    const contains = { contains: query.q, mode: "insensitive" } as const;
    const or: Prisma.StaffUserWhereInput[] = [{ name: contains }, { email: contains }];
    // An ID search matches the start of the UUID, which the database compares as text.
    if (/^[0-9a-f-]{4,36}$/i.test(query.q)) {
      const byId = await db.$queryRaw<{ id: string }[]>`SELECT id::text AS id FROM staff_user WHERE id::text LIKE ${`${query.q.toLowerCase()}%`} LIMIT 50`;
      or.push({ id: { in: byId.map((r) => r.id) } });
    }
    where.OR = or;
  }
  const total = await db.staffUser.count({ where });
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  // A page emptied by an edit shows the last one that has rows.
  const page = Math.min(query.page, pages);
  const rows = await db.staffUser.findMany({ where, select: rowSelect, orderBy: [{ name: query.sort }, { id: "asc" }], skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE });
  return { rows: rows.map(toRow), total, page, pages, query };
}

export async function getStaffRecord(actorId: string, staffId: string): Promise<StaffRow | null> {
  await assertPermission(actorId, "access.staff.manage");
  if (!z.uuid().safeParse(staffId).success) return null;
  const user = await getDb().staffUser.findFirst({ where: { id: staffId, kind: "HUMAN" }, select: rowSelect });
  return user ? toRow(user) : null;
}

const detailsSchema = z.object({ name: z.string().trim().min(1).max(64), email: z.string().max(254).transform(canonicalEmail).refine(isEmail) });

export type StaffProblem = "name" | "email" | "duplicate" | "protected" | "missing";
export type StaffResult = { ok: true; id: string; mail?: "sent" | "failed" } | { ok: false; problem: StaffProblem; existingId?: string };

type Details = z.infer<typeof detailsSchema>;
function parseDetails(raw: unknown): { data: Details; problem?: undefined } | { data?: undefined; problem: StaffProblem } {
  const parsed = detailsSchema.safeParse(raw);
  if (parsed.success) return { data: parsed.data };
  return { problem: parsed.error.issues[0]?.path[0] === "email" ? "email" : "name" };
}

const isDuplicate = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

async function duplicateOf(email: string): Promise<StaffResult> {
  const existing = await getDb().staffUser.findUnique({ where: { email }, select: { id: true } });
  return { ok: false, problem: "duplicate", existingId: existing?.id };
}

/** Sending is separate from saving: a failed message never undoes the account and can be retried. */
async function trySendLink(staffId: string): Promise<"sent" | "failed"> {
  try {
    return (await sendSetPasswordLink(staffId)) ? "sent" : "failed";
  } catch (error) {
    console.error(`set-password message failed (${error instanceof Error ? error.name : "unknown"})`);
    return "failed";
  }
}

export async function createStaff(actorId: string, raw: unknown): Promise<StaffResult> {
  await assertPermission(actorId, "access.staff.manage");
  const { data, problem } = parseDetails(raw);
  if (!data) return { ok: false, problem };
  let id: string;
  try {
    id = await getDb().$transaction(async (tx) => {
      await assertPermission(actorId, "access.staff.manage", tx);
      const user = await tx.staffUser.create({ data: { name: data.name, email: data.email }, select: { id: true } });
      await audit(tx, actorId, { action: "staff.create", target: `staff:${user.id}`, after: { status: "ACTIVE", roles: [] } });
      return user.id;
    });
  } catch (error) {
    // The unique key on email decides, so two requests at once still make one account.
    if (isDuplicate(error)) return duplicateOf(data.email);
    throw error;
  }
  return { ok: true, id, mail: await trySendLink(id) };
}

type Locked = { id: string; email: string; status: StaffStatus; roles: { roleId: string; role: { name: string; code: string } }[] };

/** Locks one editable account for the rest of the transaction. Never the administrator or an AI identity. */
async function lockEditable(tx: Prisma.TransactionClient, staffId: string): Promise<Locked | "missing" | "protected"> {
  if (!z.uuid().safeParse(staffId).success) return "missing";
  await tx.$queryRaw`SELECT id FROM staff_user WHERE id = ${staffId}::uuid FOR UPDATE`;
  const user = await tx.staffUser.findFirst({
    where: { id: staffId, kind: "HUMAN" },
    select: { id: true, email: true, status: true, roles: { select: { roleId: true, role: { select: { code: true, name: true } } } } },
  });
  if (!user) return "missing";
  if (user.roles.some((r) => r.role.code === ROLE_CODES.accessAdmin)) return "protected";
  return user;
}

/** Name and email only. Roles stay; links sent to an old address stop working. */
export async function updateStaff(actorId: string, staffId: string, raw: unknown): Promise<StaffResult> {
  await assertPermission(actorId, "access.staff.manage");
  const { data, problem } = parseDetails(raw);
  if (!data) return { ok: false, problem };
  try {
    return await getDb().$transaction(async (tx): Promise<StaffResult> => {
      await assertPermission(actorId, "access.staff.manage", tx);
      const user = await lockEditable(tx, staffId);
      if (typeof user === "string") return { ok: false, problem: user };
      const emailChanged = user.email !== data.email;
      await tx.staffUser.update({ where: { id: staffId }, data: { name: data.name, email: data.email, ...(emailChanged ? { emailVerified: false } : {}) } });
      if (emailChanged) await tx.staffVerification.deleteMany({ where: { value: staffId } });
      // Which fields changed, not their values: the log keeps no unnecessary personal data.
      await audit(tx, actorId, { action: "staff.update", target: `staff:${staffId}`, after: { changed: emailChanged ? ["name", "email"] : ["name"] } });
      return { ok: true, id: staffId };
    });
  } catch (error) {
    if (isDuplicate(error)) return duplicateOf(data.email);
    throw error;
  }
}

/** Deactivating ends sessions and links at once. Roles and history are kept; nothing is deleted. */
export async function setStaffStatus(actorId: string, staffId: string, status: StaffStatus): Promise<StaffResult> {
  return getDb().$transaction(async (tx): Promise<StaffResult> => {
    await assertPermission(actorId, "access.staff.manage", tx);
    const user = await lockEditable(tx, staffId);
    if (typeof user === "string") return { ok: false, problem: user };
    if (user.status === status) return { ok: true, id: staffId };
    await tx.staffUser.update({ where: { id: staffId }, data: { status, failedSignInCount: 0, lockedUntil: null } });
    if (status === "DEACTIVATED") {
      await tx.staffSession.deleteMany({ where: { userId: staffId } });
      await tx.staffVerification.deleteMany({ where: { value: staffId } });
    }
    await audit(tx, actorId, { action: "staff.status", target: `staff:${staffId}`, before: { status: user.status }, after: { status } });
    return { ok: true, id: staffId };
  });
}

export async function resendSetPasswordLink(actorId: string, staffId: string): Promise<StaffResult> {
  await assertPermission(actorId, "access.staff.manage");
  if (!z.uuid().safeParse(staffId).success) return { ok: false, problem: "missing" };
  const mail = await trySendLink(staffId);
  if (mail === "sent") await getDb().$transaction((tx) => audit(tx, actorId, { action: "staff.password_link", target: `staff:${staffId}` }));
  return { ok: true, id: staffId, mail };
}

const assignableCodes = DEFAULT_ROLES.filter((r) => r.assignable).map((r) => r.code);

export type AssignResult = { ok: true } | { ok: false; problem: "missing" | "protected" | "role" };

/** Replace a staff member's roles. Only human business roles and custom roles that are not retired. */
export async function setStaffRoles(actorId: string, staffId: string, roleIds: unknown): Promise<AssignResult> {
  const parsed = z.array(z.uuid()).max(100).safeParse(roleIds);
  if (!parsed.success) return { ok: false, problem: "role" };
  const wanted = [...new Set(parsed.data)];
  return getDb().$transaction(async (tx): Promise<AssignResult> => {
    await assertPermission(actorId, "access.assignment.manage", tx);
    const user = await lockEditable(tx, staffId);
    if (typeof user === "string") return { ok: false, problem: user };
    // Hold the roles still, so none can be retired while this assignment is being saved.
    if (wanted.length) await tx.$queryRaw`SELECT id FROM role WHERE id::text IN (${Prisma.join(wanted)}) FOR SHARE`;
    const allowed = await tx.role.findMany({
      where: { id: { in: wanted }, retiredAt: null, OR: [{ isSystem: false }, { code: { in: assignableCodes } }] },
      select: { id: true, name: true },
    });
    if (allowed.length !== wanted.length) return { ok: false, problem: "role" };
    const before = user.roles.map((r) => r.roleId);
    await tx.staffRole.deleteMany({ where: { staffUserId: staffId, roleId: { notIn: wanted } } });
    await tx.staffRole.createMany({ data: wanted.filter((id) => !before.includes(id)).map((roleId) => ({ staffUserId: staffId, roleId })) });
    await audit(tx, actorId, {
      action: "staff.roles",
      target: `staff:${staffId}`,
      before: { roles: user.roles.map((r) => r.role.name) },
      after: { roles: allowed.map((r) => r.name) },
    });
    return { ok: true };
  });
}

export type MakerOption = { id: string; code: string; name: string; linkedTo: string | null };

/** Maker profiles a login can be linked to. Only the code and name of each. */
export async function listMakerOptions(actorId: string): Promise<MakerOption[]> {
  await assertPermission(actorId, "access.assignment.manage");
  const rows = await getDb().weaver.findMany({ select: { id: true, code: true, name: true, login: { select: { id: true } } }, orderBy: [{ name: "asc" }, { code: "asc" }] });
  return rows.map(({ login, ...maker }) => ({ ...maker, linkedTo: login?.id ?? null }));
}

export type LinkResult = { ok: true } | { ok: false; problem: "missing" | "protected" | "ineligible" | "maker" | "taken" };

/**
 * Link an Artisan / Weaver login to one existing maker profile, or remove the link (null).
 * The profile, its products, jobs and earnings are not touched.
 */
export async function setStaffWeaver(actorId: string, staffId: string, weaverId: unknown): Promise<LinkResult> {
  const parsed = z.uuid().nullable().safeParse(weaverId);
  if (!parsed.success) return { ok: false, problem: "maker" };
  const wanted = parsed.data;
  try {
    return await getDb().$transaction(async (tx): Promise<LinkResult> => {
      await assertPermission(actorId, "access.assignment.manage", tx);
      const user = await lockEditable(tx, staffId);
      if (typeof user === "string") return { ok: false, problem: user };
      if (wanted) {
        if (!user.roles.some((r) => r.role.code === ROLE_CODES.artisan)) return { ok: false, problem: "ineligible" };
        const maker = await tx.weaver.findUnique({ where: { id: wanted }, select: { login: { select: { id: true } } } });
        if (!maker) return { ok: false, problem: "maker" };
        if (maker.login && maker.login.id !== staffId) return { ok: false, problem: "taken" };
      }
      const { weaverId: before } = await tx.staffUser.findUniqueOrThrow({ where: { id: staffId }, select: { weaverId: true } });
      if (before === wanted) return { ok: true };
      await tx.staffUser.update({ where: { id: staffId }, data: { weaverId: wanted } });
      await audit(tx, actorId, { action: "staff.weaver_link", target: `staff:${staffId}`, before: { weaverId: before }, after: { weaverId: wanted } });
      return { ok: true };
    });
  } catch (error) {
    // The unique key decides when two logins claim one maker at once.
    if (isDuplicate(error)) return { ok: false, problem: "taken" };
    throw error;
  }
}
