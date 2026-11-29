import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "../../../test/render";
import { SystemSettingsCard } from "./SystemSettings";

const SETTINGS = {
  perChildDailyRate: "25.00",
  currentSchoolYear: "2026-2027",
  approvedByName: "Maria Santos",
  approvedByTitle: "Municipal Agriculturist",
  notedByName: "",
  notedByTitle: "",
};

type Call = { method: string; path: string; body: unknown };

function mockApi(patch: { status: number; body: unknown } | null = null) {
  const calls: Call[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn((path: string, init?: RequestInit) => {
      const method = init?.method ?? "GET";
      const body =
        typeof init?.body === "string"
          ? (JSON.parse(init.body) as Record<string, unknown>)
          : undefined;
      calls.push({ method, path, body });
      let answer: { status: number; body: unknown } = {
        status: 200,
        body: { data: SETTINGS, meta: {} },
      };
      if (method === "PATCH") {
        answer = patch ?? {
          status: 200,
          body: { data: { ...SETTINGS, ...body }, meta: {} },
        };
      }
      return Promise.resolve(
        new Response(JSON.stringify(answer.body), {
          status: answer.status,
          headers: { "Content-Type": "application/json" },
        }),
      );
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

async function openDialog() {
  renderWithQuery(<SystemSettingsCard />);
  fireEvent.click(await screen.findByRole("button", { name: "Edit Settings" }));
  return screen.findByRole("dialog");
}

describe("SystemSettingsCard (J3b)", () => {
  it("shows the rate, school year and signatories; an empty one is Not set", async () => {
    mockApi();
    renderWithQuery(<SystemSettingsCard />);
    const card = await screen.findByRole("region", { name: "System Settings" });
    expect(await within(card).findByText("PHP 25.00")).toBeDefined();
    expect(within(card).getByText("2026-2027")).toBeDefined();
    expect(
      within(card).getByText("Maria Santos, Municipal Agriculturist"),
    ).toBeDefined();
    expect(within(card).getByText("Not set")).toBeDefined();
  });

  it("saves the edited values through PATCH /api/settings", async () => {
    const calls = mockApi();
    const dialog = await openDialog();
    const rate = within(dialog).getByLabelText(/Daily rate per child/);
    fireEvent.change(rate, { target: { value: "30" } });
    fireEvent.change(within(dialog).getByLabelText("Noted by: name"), {
      target: { value: "Jose Reyes" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save settings" }),
    );
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBe(null);
    });
    const patch = calls.find((call) => call.method === "PATCH");
    expect(patch?.path).toBe("/api/settings");
    expect(patch?.body).toMatchObject({
      perChildDailyRate: "30",
      notedByName: "Jose Reyes",
      currentSchoolYear: "2026-2027",
    });
    expect(await screen.findByText("PHP 30.00")).toBeDefined();
  });

  it("checks the rate and the school year before sending", async () => {
    const calls = mockApi();
    const dialog = await openDialog();
    fireEvent.change(within(dialog).getByLabelText(/Daily rate per child/), {
      target: { value: "1000.01" },
    });
    fireEvent.change(within(dialog).getByLabelText(/Current school year/), {
      target: { value: "2026-2028" },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save settings" }),
    );
    expect(
      await within(dialog).findByText(
        "Enter an amount from 0 to 1000, with at most two decimals.",
      ),
    ).toBeDefined();
    expect(
      within(dialog).getByText(
        "The second year must follow the first, like 2026-2027.",
      ),
    ).toBeDefined();
    expect(calls.some((call) => call.method === "PATCH")).toBe(false);
  });

  it("shows a server field error under its field", async () => {
    mockApi({
      status: 400,
      body: {
        error: {
          code: "VALIDATION_ERROR",
          message: "Some fields are not valid.",
          details: [
            { field: "notedByTitle", message: "Use at most 100 characters." },
          ],
        },
      },
    });
    const dialog = await openDialog();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Save settings" }),
    );
    expect(
      await within(dialog).findByText("Use at most 100 characters."),
    ).toBeDefined();
    expect(screen.getByRole("dialog")).toBeDefined();
  });
});
