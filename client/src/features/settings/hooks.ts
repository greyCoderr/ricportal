import type {
  SystemSettingsDto,
  SystemSettingsUpdateInput,
} from "@ricportal/shared";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiRequest } from "../../lib/api";

// J3(b): the Admin's System settings, shown on the Admin Profile.
const SETTINGS_KEY = ["system-settings"] as const;

async function fetchSettings(): Promise<SystemSettingsDto> {
  return (await apiGet<SystemSettingsDto>("/api/settings")).data;
}

async function updateSettings(
  input: SystemSettingsUpdateInput,
): Promise<SystemSettingsDto> {
  return (await apiRequest<SystemSettingsDto>("PATCH", "/api/settings", input))
    .data;
}

export function useSystemSettings() {
  return useQuery({ queryKey: SETTINGS_KEY, queryFn: fetchSettings });
}

export function useUpdateSystemSettings() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: updateSettings,
    onSuccess: async (settings) => {
      client.setQueryData(SETTINGS_KEY, settings);
      // The rate and the school year change budgets and student lists.
      await client.invalidateQueries({
        predicate: (query) => query.queryKey[0] !== SETTINGS_KEY[0],
      });
    },
  });
}
