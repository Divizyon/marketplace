import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { ShowMore } from "./ShowMore";

const rows = (count: number) =>
  Array.from({ length: count }, (_, index) => <li key={index}>Satır {index + 1}</li>);

describe("ShowMore", () => {
  it("ilk 5 öğeyi gösterir, kalanı gizler ve kalan sayıyı düğmede yazar", () => {
    render(
      <ul>
        <ShowMore as="li">{rows(17)}</ShowMore>
      </ul>,
    );
    expect(screen.getAllByText(/^Satır/)).toHaveLength(5);
    expect(screen.getByRole("button", { name: "12 öğe daha göster" })).toHaveTextContent(
      "Diğer (12)",
    );
  });
  it("düğmeye basınca kalan öğeler açılır ve düğme kalkar", async () => {
    render(
      <ul>
        <ShowMore as="li">{rows(8)}</ShowMore>
      </ul>,
    );
    await userEvent.click(screen.getByRole("button"));
    expect(screen.getAllByText(/^Satır/)).toHaveLength(8);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("5 ya da daha az öğede düğme çizilmez", () => {
    render(<ul>{<ShowMore as="li">{rows(5)}</ShowMore>}</ul>);
    expect(screen.getAllByText(/^Satır/)).toHaveLength(5);
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("tablo gövdesinde düğme tek hücreli satırda durur", () => {
    render(
      <table>
        <tbody>
          <ShowMore as="tr" colSpan={4}>
            {Array.from({ length: 7 }, (_, index) => (
              <tr key={index}>
                <td>Satır {index + 1}</td>
              </tr>
            ))}
          </ShowMore>
        </tbody>
      </table>,
    );
    expect(screen.getByRole("button").closest("td")).toHaveAttribute("colspan", "4");
  });
});
