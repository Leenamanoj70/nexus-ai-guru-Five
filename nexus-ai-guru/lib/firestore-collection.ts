/**
 * Generic Firestore collection helper — every store (students, subscriptions,
 * downloads, messages, materials) is a thin wrapper around this, so adding
 * a new store is a few lines, not a few hundred.
 */
import { firestore } from "./firestore";
import { nanoid } from "nanoid";

export function collectionHelpers<T extends { id: string }>(collectionName: string) {
  const col = () => firestore().collection(collectionName);

  return {
    async all(): Promise<T[]> {
      const snap = await col().get();
      return snap.docs.map(d => d.data() as T);
    },

    async byId(id: string): Promise<T | null> {
      const doc = await col().doc(id).get();
      return doc.exists ? (doc.data() as T) : null;
    },

    async create(data: Omit<T, "id">): Promise<T> {
      const id = nanoid(10);
      const record = { ...data, id } as T;
      await col().doc(id).set(record);
      return record;
    },

    async update(id: string, patch: Partial<T>): Promise<T | null> {
      const ref = col().doc(id);
      const doc = await ref.get();
      if (!doc.exists) return null;
      await ref.set(patch, { merge: true });
      const updated = await ref.get();
      return updated.data() as T;
    },

    async remove(id: string): Promise<boolean> {
      const ref = col().doc(id);
      const doc = await ref.get();
      if (!doc.exists) return false;
      await ref.delete();
      return true;
    },

    /** Query with a simple field equality filter — covers the common cases here. */
    async where(field: string, value: any): Promise<T[]> {
      const snap = await col().where(field, "==", value).get();
      return snap.docs.map(d => d.data() as T);
    },
  };
}
