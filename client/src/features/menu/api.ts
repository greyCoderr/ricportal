import type {
  MenuBatchDto,
  MenuConfirmResult,
  MenuPreview,
  PageMeta,
} from "@ricportal/shared";
import { apiGet, apiRequest } from "../../lib/api";

export async function previewMenu(file: File): Promise<MenuPreview> {
  const form = new FormData();
  form.append("file", file);
  return (
    await apiRequest<MenuPreview>("POST", "/api/menu/imports/preview", form)
  ).data;
}

// `replace` is the Admin's explicit yes to replacing dates that already have a
// menu (BR-08, J3a).
export async function confirmMenu(input: { token: string; replace: boolean }) {
  return (
    await apiRequest<MenuConfirmResult>(
      "POST",
      "/api/menu/imports/confirm",
      input,
    )
  ).data;
}

export function fetchBatches(page: number) {
  return apiGet<MenuBatchDto[], PageMeta>(
    `/api/menu/batches?page=${String(page)}`,
  );
}
