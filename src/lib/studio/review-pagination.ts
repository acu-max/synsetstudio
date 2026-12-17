export const REVIEW_PAGE_SIZE = 200;

/** Display slicing never changes the active review filter or its row order. */
export function reviewPage<T>(rows: T[], page: number, pageSize = REVIEW_PAGE_SIZE) {
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.max(0, Math.min(page, pages - 1));
  return {
    rows: rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize),
    currentPage,
    pages,
  };
}
