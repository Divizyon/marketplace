import { describe, expect, it } from "vitest";
import { placeCards, spanOf } from "./masonry";

describe("placeCards", () => {
  it("beş koleksiyonu üç sütuna en kısa sütundan dağıtır", () => {
    expect(placeCards(5, 3)).toEqual([
      { column: 1, row: 1 },
      { column: 2, row: 1 },
      { column: 3, row: 1 },
      { column: 2, row: 1 + spanOf(1) },
      { column: 1, row: 1 + spanOf(0) },
    ]);
  });

  it("iki sütunda da her kart bir öncekinin altına çakışmadan oturur", () => {
    const places = placeCards(8, 2);
    for (const column of [1, 2]) {
      const rows = places
        .map((place, index) => ({ ...place, span: spanOf(index) }))
        .filter((place) => place.column === column);
      rows.slice(1).forEach((place, i) => expect(place.row).toBe(rows[i].row + rows[i].span));
    }
  });
});
