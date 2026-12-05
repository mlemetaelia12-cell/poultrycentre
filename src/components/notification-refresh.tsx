"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { getUnreadNotificationCountAction } from "@/lib/actions";

export function NotificationRefresh({ initialCount }: { initialCount: number }) {
  const router = useRouter();
  const lastCount = useRef(initialCount);
  useEffect(() => {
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
  }, [initialCount, router]);
  return null;
}
