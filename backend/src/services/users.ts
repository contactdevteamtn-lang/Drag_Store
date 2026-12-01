import { MongoServerError } from "mongodb";
import { logActivity, nextId, toUser, tx, type DB, type Tx, type UserDoc } from "../db/database.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { hashSecret } from "../lib/password.ts";
import type { Role, SessionUser, User } from "../lib/types.ts";

export interface UserInput {
  username: string;
  displayName: string;
  role: Role;
  secret?: string | undefined; // password (admin) or 4-digit PIN (seller); optional on update
  hue: number;
  active: boolean;
}

export const PIN_RE = /^\d{4}$/;
export const ADMIN_PASSWORD_MIN = 8;

export function validateSecret(role: Role, secret: string) {
  if (role === "seller" && !PIN_RE.test(secret)) throw badRequest("INVALID_PIN", "Le code PIN doit contenir 4 chiffres");
  if (role === "admin" && secret.length < ADMIN_PASSWORD_MIN) throw badRequest("WEAK_PASSWORD", `Mot de passe : ${ADMIN_PASSWORD_MIN} caractères minimum`);
}

const isDuplicate = (e: unknown) => e instanceof MongoServerError && e.code === 11000;

export async function listUsers(db: DB): Promise<User[]> {
  return (await db.users.find().sort({ role: 1, displayName: 1 }).toArray()).map(toUser);
}

/** Public login-screen profiles: only what is needed to pick an account. */
export async function listProfiles(db: DB): Promise<Pick<User, "id" | "displayName" | "role" | "hue">[]> {
  const docs = await db.users
    .find({ active: true }, { projection: { displayName: 1, role: 1, hue: 1 } })
    .sort({ role: 1, displayName: 1 })
    .toArray();
  return docs.map((d) => ({ id: d._id, displayName: d.displayName, role: d.role, hue: d.hue }));
}

type UserAuth = User & { secretHash: string };
const toAuth = (d: UserDoc | null): UserAuth | undefined => (d ? { ...toUser(d), secretHash: d.secretHash } : undefined);

export async function getUserAuth(db: DB, id: number, t: Tx = {}): Promise<UserAuth | undefined> {
  return toAuth(await db.users.findOne({ _id: id }, t));
}

export async function getUserAuthByUsername(db: DB, username: string): Promise<UserAuth | undefined> {
  return toAuth(await db.users.findOne({ username }));
}

async function activeAdminCount(db: DB, excludeId: number, t: Tx): Promise<number> {
  return db.users.countDocuments({ role: "admin", active: true, _id: { $ne: excludeId } }, t);
}

export async function createUser(db: DB, data: UserInput, actor: SessionUser): Promise<User> {
  if (!data.secret) throw badRequest("SECRET_REQUIRED", "Code PIN ou mot de passe requis");
  validateSecret(data.role, data.secret);
  const secretHash = await hashSecret(data.secret);
  try {
    return await tx(db, async (t) => {
      if (await db.users.findOne({ username: data.username }, t)) throw conflict("DUPLICATE_USERNAME", "Identifiant déjà utilisé");
      const doc: UserDoc = {
        _id: await nextId(db, "users", t),
        username: data.username,
        displayName: data.displayName,
        role: data.role,
        secretHash,
        hue: data.hue,
        active: data.active,
        createdAt: Date.now(),
      };
      await db.users.insertOne(doc, t);
      await logActivity(db, actor.displayName, "Utilisateur créé", data.displayName, Date.now(), t);
      return toUser(doc);
    });
  } catch (e) {
    if (isDuplicate(e)) throw conflict("DUPLICATE_USERNAME", "Identifiant déjà utilisé");
    throw e;
  }
}

/**
 * Returns whether the user's credentials or privileges changed, in which case the caller
 * revokes that user's other sessions.
 */
export async function updateUser(db: DB, id: number, data: UserInput, actor: SessionUser): Promise<{ user: User; revokeSessions: boolean }> {
  const before = await getUserAuth(db, id);
  if (!before) throw notFound("Utilisateur introuvable");
  if (data.secret) validateSecret(data.role, data.secret);
  else if (data.role !== before.role) throw badRequest("SECRET_REQUIRED", "Changer de rôle exige un nouveau code PIN / mot de passe");
  if (id === actor.id && (data.role !== "admin" || !data.active)) throw badRequest("CANNOT_DEMOTE_SELF", "Vous ne pouvez pas retirer vos propres droits");
  const secretHash = data.secret ? await hashSecret(data.secret) : before.secretHash;

  try {
    return await tx(db, async (t) => {
      const clash = await db.users.findOne({ username: data.username }, t);
      if (clash && clash._id !== id) throw conflict("DUPLICATE_USERNAME", "Identifiant déjà utilisé");
      if (before.role === "admin" && (data.role !== "admin" || !data.active) && (await activeAdminCount(db, id, t)) === 0) {
        throw conflict("LAST_ADMIN", "Il doit rester au moins un administrateur actif");
      }
      const updated = await db.users.findOneAndUpdate(
        { _id: id },
        { $set: { username: data.username, displayName: data.displayName, role: data.role, secretHash, hue: data.hue, active: data.active } },
        { returnDocument: "after", ...t },
      );
      if (!updated) throw notFound("Utilisateur introuvable");
      await logActivity(db, actor.displayName, "Utilisateur modifié", data.displayName, Date.now(), t);
      const revokeSessions = Boolean(data.secret) || data.role !== before.role || !data.active || data.username !== before.username;
      return { user: toUser(updated), revokeSessions };
    });
  } catch (e) {
    if (isDuplicate(e)) throw conflict("DUPLICATE_USERNAME", "Identifiant déjà utilisé");
    throw e;
  }
}

export async function deleteUser(db: DB, id: number, actor: SessionUser) {
  if (id === actor.id) throw badRequest("CANNOT_DELETE_SELF", "Vous ne pouvez pas supprimer votre propre compte");
  await tx(db, async (t) => {
    const u = await getUserAuth(db, id, t);
    if (!u) throw notFound("Utilisateur introuvable");
    if (u.role === "admin" && (await activeAdminCount(db, id, t)) === 0) throw conflict("LAST_ADMIN", "Il doit rester au moins un administrateur actif");
    await db.users.deleteOne({ _id: id }, t);
    await db.sessions.deleteMany({ userId: id }, t);
    await logActivity(db, actor.displayName, "Utilisateur supprimé", u.displayName, Date.now(), t);
  });
}
