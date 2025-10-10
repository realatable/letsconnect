// Reference: blueprint:javascript_log_in_with_replit
import { useQuery } from "@tanstack/react-query";

export function useAuth() {
  const { data, isLoading } = useQuery<{ user: any }>({
    queryKey: ["/api/auth/user"],
    retry: false,
  });

  // Extract user from response { user: {...} }
  const user = data?.user;

  return {
    user,
    isLoading,
    isAuthenticated: !!user,
  };
}
