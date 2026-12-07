"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getUnreadNotificationCountAction } from "@/lib/actions";

export function NotificationRefresh({ initialCount, enabled = true }: { initialCount: number; enabled?: boolean }) {
  const router = useRouter();
  const lastCount = useRef(initialCount);
  useEffect(() => {
    if (!enabled) return;
    lastCount.current = initialCount;
    const poll = async () => {
      try {
        const nextCount = await getUnreadNotificationCountAction();
        if (nextCount !== lastCount.current) {
          lastCount.current = nextCount;
          router.refresh();
        }
      } catch {
        // Keep the current UI if a brief network interruption occurs.
      }
    };
    const timer = setInterval(() => { void poll(); }, 5000);
    return () => clearInterval(timer);
  }, [enabled, initialCount, router]);
  return null;
}
