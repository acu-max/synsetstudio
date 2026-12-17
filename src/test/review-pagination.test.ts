import { describe, expect, it } from "vitest";
import { reviewPage } from "@/lib/studio/review-pagination";

describe("Review pagination", () => {
  const rows = Array.from({ length: 457 }, (_, i) => i + 1);

  it("shows 200 rows per page", () => {
    expect(reviewPage(rows, 0).rows).toEqual(rows.slice(0, 200));
    expect(reviewPage(rows, 1).rows).toEqual(rows.slice(200, 400));
    expect(reviewPage(rows, 2).rows).toEqual(rows.slice(400));
    expect(reviewPage(rows, 0).pages).toBe(3);
  });

  it("clamps the page when decisions shrink the filtered list", () => {
    const result = reviewPage(rows.slice(0, 3), 2);
    expect(result.currentPage).toBe(0);
    expect(result.rows).toEqual([1, 2, 3]);
  });

  it("supports an empty filtered list", () => {
    expect(reviewPage([], 2).rows).toEqual([]);
    expect(reviewPage([], 2).currentPage).toBe(0);
  });
});
