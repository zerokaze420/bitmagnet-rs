import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { I18nextProvider } from "react-i18next";
import { describe, expect, it, vi } from "vitest";
import i18n from "@/lib/i18n";
import { Paginator } from "./paginator";

describe("Paginator", () => {
  it("renders item range and invokes page callbacks", async () => {
    const onPageChange = vi.fn();
    render(
      <I18nextProvider i18n={i18n}>
        <Paginator
          page={2}
          pageSize={20}
          pageLength={20}
          totalLength={95}
          totalIsEstimate={false}
          showLastPage
          onPageChange={onPageChange}
        />
      </I18nextProvider>,
    );

    expect(screen.getByText("21 to 40 of 95")).toBeInTheDocument();

    await userEvent.click(screen.getByLabelText("Previous page"));
    expect(onPageChange).toHaveBeenCalledWith({ page: 1, pageSize: 20 });

    await userEvent.click(screen.getByLabelText("Next page"));
    expect(onPageChange).toHaveBeenCalledWith({ page: 3, pageSize: 20 });

    await userEvent.click(screen.getByLabelText("Last page"));
    expect(onPageChange).toHaveBeenCalledWith({ page: 5, pageSize: 20 });
  });

  it("disables previous buttons on page 1", () => {
    render(
      <I18nextProvider i18n={i18n}>
        <Paginator
          page={1}
          pageSize={20}
          pageLength={5}
          totalLength={5}
          onPageChange={() => {}}
        />
      </I18nextProvider>,
    );

    expect(screen.getByLabelText("First page")).toBeDisabled();
    expect(screen.getByLabelText("Previous page")).toBeDisabled();
    expect(screen.getByLabelText("Next page")).toBeDisabled();
  });
});
