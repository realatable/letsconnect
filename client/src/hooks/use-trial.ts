import { useQuery } from "@tanstack/react-query";
import type { Subscription } from "@/types/contact";

export function useTrial() {
  const { data: subscription } = useQuery<Subscription>({
    queryKey: ['/api/subscription'],
  });

  const isTrialActive = subscription?.trialEndDate 
    ? new Date(subscription.trialEndDate) > new Date()
    : false;

  const isTrialExpired = subscription?.trialEndDate 
    ? new Date(subscription.trialEndDate) <= new Date()
    : false;

  const isPro = subscription?.isPro || false;
  const hasFullAccess = isPro || isTrialActive;

  const scansRemaining = hasFullAccess 
    ? 999 
    : Math.max(0, 5 - (subscription?.scanCount || 0));

  const exportsRemaining = hasFullAccess 
    ? 999 
    : Math.max(0, 1 - (subscription?.exportCount || 0));

  return {
    subscription,
    isTrialActive,
    isTrialExpired,
    isPro,
    hasFullAccess,
    scansRemaining,
    exportsRemaining
  };
}
