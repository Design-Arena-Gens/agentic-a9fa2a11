"use client";

import { useEffect } from "react";
import { get, set, update } from "idb-keyval";

export type OfflineInspectionPayload<T = unknown> = {
  payload: T;
  createdAt: number;
};

const STORAGE_KEY = "fireguard-offline-queue";

export function useOfflineQueue<T>(flush: (items: OfflineInspectionPayload<T>[]) => Promise<void>) {
  useEffect(() => {
    const handleOnline = async () => {
      const items = ((await get<OfflineInspectionPayload<T>[]>(STORAGE_KEY)) ?? []).sort(
        (a, b) => a.createdAt - b.createdAt
      );
      if (!items.length) return;
      try {
        await flush(items);
        await set(STORAGE_KEY, []);
      } catch (error) {
        console.error("Failed to flush offline queue", error);
      }
    };

    window.addEventListener("online", handleOnline);
    handleOnline();

    return () => {
      window.removeEventListener("online", handleOnline);
    };
  }, [flush]);
}

export async function enqueueOffline<T>(payload: T) {
  await update<OfflineInspectionPayload<T>[]>(STORAGE_KEY, (items = []) => [
    ...items,
    { payload, createdAt: Date.now() },
  ]);
}
