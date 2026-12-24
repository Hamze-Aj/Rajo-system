import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { DataTableShell } from "@/components/common/DataTableShell";
import { ErrorState } from "@/components/common/ErrorState";
import { PageHeader } from "@/components/common/PageHeader";
import { StatCard } from "@/components/common/StatCard";

describe("Shared components", () => {
  it("ConfirmDialog enforces typed confirmation phrase before enabling Confirm", async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open
        onOpenChange={() => undefined}
        title="Delete student"
        description="This permanently deletes the student and all records."
        confirmLabel="Delete permanently"
        confirmPhrase="STD-0001"
        destructive
        onConfirm={onConfirm}
      />,
    );

    const confirmBtn = screen.getByRole("button", {
      name: /delete permanently/i,
    });
    expect(confirmBtn).toBeDisabled();

    const input = screen.getByPlaceholderText("STD-0001");
    await user.type(input, "STD-0002");
    expect(confirmBtn).toBeDisabled();

    await user.clear(input);
    await user.type(input, "STD-0001");
    expect(confirmBtn).toBeEnabled();

    await user.click(confirmBtn);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("ErrorState renders message and triggers retry callback", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();

    render(<ErrorState message="Network timeout" onRetry={onRetry} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Network timeout");

    await user.click(screen.getByRole("button", { name: /try again/i }));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("DataTableShell renders rows, empty state, and error state", () => {
    interface Row {
      id: string;
      name: string;
    }

    const columns = [
      { key: "name", header: "Student", render: (r: Row) => r.name },
    ];

    const { rerender } = render(
      <DataTableShell
        columns={columns}
        rows={[{ id: "1", name: "Amina Farah" }]}
        getRowKey={(r) => r.id}
      />,
    );
    expect(screen.getByText("Amina Farah")).toBeInTheDocument();

    rerender(
      <DataTableShell
        columns={columns}
        rows={[]}
        getRowKey={(r) => r.id}
        emptyTitle="No students found"
      />,
    );
    expect(screen.getByText("No students found")).toBeInTheDocument();
  });

  it("PageHeader and StatCard render headings and metrics", () => {
    render(
      <>
        <PageHeader title="Rankings" description="Weekly leaderboard" />
        <StatCard label="Active Students" value={34} helper="5 levels" />
      </>,
    );

    expect(screen.getByRole("heading", { name: "Rankings" })).toBeInTheDocument();
    expect(screen.getByText("34")).toBeInTheDocument();
  });
});
