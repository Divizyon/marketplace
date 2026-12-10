import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import type { FormState } from "@/shared/result";
import { PastPeriodForm } from "./past_period_form";

it("manuel işareti tarih kuralından ayrı gösterir ve seçilen değeri kaydeder", async () => {
  const action = vi.fn<(state: FormState, formData: FormData) => Promise<FormState>>();
  action.mockResolvedValue({ success: true });
  const user = userEvent.setup();
  render(<PastPeriodForm isMarked={false} publishedBeforeProgram action={action} />);

  const field = screen.getByRole("combobox", { name: "Geçmiş dönem ürünü" });
  expect(field).toHaveValue("false");
  expect(field).toHaveAccessibleDescription(/Tarih kuralı/);
  await user.selectOptions(field, "true");
  await user.click(screen.getByRole("button", { name: "Geçmiş dönem işaretini kaydet" }));

  expect(await screen.findByRole("status")).toHaveTextContent("kaydedildi");
  expect(action).toHaveBeenCalledWith({}, expect.any(FormData));
  expect(action.mock.calls[0][1].get("is_past_period")).toBe("true");
});
