import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SelectionProductNote } from "./SelectionProductNote";

function setup(note: string | null = null) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(
    <SelectionProductNote
      productName="Ankara Atlası"
      note={note}
      onSave={onSave}
      onCancel={onCancel}
    />,
  );
  return { user: userEvent.setup(), onSave, onCancel, field: () => screen.getByLabelText(/^Not/) };
}

describe("SelectionProductNote (AC-4.1.2-05 · TS-F4.1-014)", () => {
  it("en fazla 500 karakter düz metin alır; sayaç güncellenir ve fazlası kesilir", async () => {
    const { user, field, onSave } = setup();
    expect(screen.getByText("Not (en fazla 500 karakter)")).toBeInTheDocument();

    await user.click(field());
    await user.paste("ğ".repeat(510));
    expect(field()).toHaveValue("ğ".repeat(500));
    expect(screen.getByText("500/500")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Notu kaydet" }));
    expect(onSave).toHaveBeenCalledWith("ğ".repeat(500));
  });

  it("HTML'i metin olarak saklar ve kırpar", async () => {
    const { user, field, onSave } = setup();
    await user.type(field(), "  <script>x</script> notu ");
    await user.click(screen.getByRole("button", { name: "Notu kaydet" }));
    expect(onSave).toHaveBeenCalledWith("<script>x</script> notu");
  });

  it("boşaltılan not silinir (null), Vazgeç kaydetmez", async () => {
    const { user, field, onSave, onCancel } = setup("Eski not");
    expect(field()).toHaveValue("Eski not");

    await user.click(screen.getByRole("button", { name: "Vazgeç" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();

    await user.clear(field());
    await user.click(screen.getByRole("button", { name: "Notu kaydet" }));
    expect(onSave).toHaveBeenCalledWith(null);
  });
});
