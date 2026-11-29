import { manilaToday } from "@ricportal/shared";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderWithQuery } from "../../../../test/render";
import { ToastProvider } from "../../../components/toast/ToastProvider";

const state = vi.hoisted(() => ({ role: "TEACHER" }));

vi.mock("../../auth/components/guards", () => ({
  useCurrentUser: () => ({
    id: 2,
    role: state.role,
    username: "someone",
    fullName: "Ana Cruz",
    centerId: state.role === "ADMIN" ? null : 1,
    centerName: state.role === "ADMIN" ? null : "Sibujo",
    mustChangePassword: false,
  }),
}));

const { ReportsPage, monthOf, recentMonths } = await import("./ReportsPage");

function open(role: "TEACHER" | "ADMIN") {
  state.role = role;
  vi.stubGlobal(
    "fetch",
    vi.fn(() =>
      Promise.resolve(
        new Response(
          JSON.stringify({
            data: [],
            meta: { page: 1, pageSize: 20, total: 0 },
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    ),
  );
  renderWithQuery(
    <ToastProvider>
      <MemoryRouter>
        <ReportsPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

// Plan 5 J2: the list heading of each role's frame.
describe("Reports list heading", () => {
  it("the Teacher's Report Status says Recent Submitted Reports (78:284)", async () => {
    open("TEACHER");
    expect(
      await screen.findByRole("heading", { name: "Recent Submitted Reports" }),
    ).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "All Reports List" })).toBe(
      null,
    );
  });

  it("the Admin's Reports keeps All Reports List (268:12661)", async () => {
    open("ADMIN");
    expect(
      await screen.findByRole("heading", { name: "All Reports List" }),
    ).toBeTruthy();
  });
});

// Plan 5 J3(e): the Filter Reports panel adds Center (Admin) and Month.
describe("Filter Reports (J3e)", () => {
  function openWithFilters(role: "TEACHER" | "ADMIN") {
    state.role = role;
    const reportPaths: string[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((path: string) => {
        let data: unknown = [];
        let meta: unknown = { page: 1, pageSize: 20, total: 0 };
        if (path.startsWith("/api/public/centers")) {
          data = [
            { id: 1, name: "Bahay" },
            { id: 21, name: "Sibujo" },
          ];
          meta = {};
        } else if (path.startsWith("/api/reports")) {
          reportPaths.push(path);
        }
        return Promise.resolve(
          new Response(JSON.stringify({ data, meta }), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          }),
        );
      }),
    );
    renderWithQuery(
      <ToastProvider>
        <MemoryRouter>
          <ReportsPage />
        </MemoryRouter>
      </ToastProvider>,
    );
    return reportPaths;
  }

  const select = (label: string) =>
    screen.getByLabelText<HTMLSelectElement>(label);

  it("the Admin filters by status, center and month in one request", async () => {
    const paths = openWithFilters("ADMIN");
    await screen.findByRole("heading", { name: "All Reports List" });
    await waitFor(() => {
      expect(select("Center").options.length).toBe(3);
    });
    expect([...select("Center").options].map((o) => o.text)).toEqual([
      "All Centers",
      "Bahay",
      "Sibujo",
    ]);
    fireEvent.change(select("Status"), { target: { value: "SUBMITTED" } });
    fireEvent.change(select("Center"), { target: { value: "21" } });
    fireEvent.change(select("Month"), { target: { value: "2026-11" } });
    // Nothing is asked for until Apply Filter.
    expect(paths.at(-1)).toBe("/api/reports?page=1");
    fireEvent.click(screen.getByRole("button", { name: "Apply Filter" }));
    await waitFor(() => {
      expect(paths.at(-1)).toBe(
        "/api/reports?page=1&status=SUBMITTED&centerId=21&month=2026-11",
      );
    });
    expect(
      await screen.findByText("No reports match these filters."),
    ).toBeDefined();

    fireEvent.click(screen.getByRole("button", { name: "Reset Filter" }));
    await waitFor(() => {
      expect(paths.at(-1)).toBe("/api/reports?page=1");
    });
    expect(select("Center").value).toBe("");
    expect(select("Month").value).toBe("");
  });

  it("the Month list is All Months and the last twelve months, newest first", async () => {
    openWithFilters("ADMIN");
    await screen.findByRole("heading", { name: "All Reports List" });
    const options = [...select("Month").options];
    expect(options).toHaveLength(13);
    expect(options[0]?.text).toBe("All Months");
    const thisMonth = manilaToday().slice(0, 7);
    expect(options[1]?.value).toBe(thisMonth);
    expect(options[1]?.text).toBe(monthOf(`${thisMonth}-01`));
  });

  it("a Teacher filters by status and month, with no Center choice", async () => {
    const paths = openWithFilters("TEACHER");
    await screen.findByRole("heading", { name: "Recent Submitted Reports" });
    expect(screen.queryByLabelText("Center")).toBe(null);
    fireEvent.change(select("Month"), { target: { value: "2026-10" } });
    fireEvent.click(screen.getByRole("button", { name: "Apply Filter" }));
    await waitFor(() => {
      expect(paths.at(-1)).toBe("/api/reports?page=1&month=2026-10");
    });
  });
});

describe("recentMonths", () => {
  it("counts back across a new year", () => {
    expect(recentMonths("2027-02-15", 4)).toEqual([
      "2027-02",
      "2027-01",
      "2026-12",
      "2026-11",
    ]);
  });
});
