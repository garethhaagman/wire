/** Shared query params for every collection endpoint, see documentation/api/pagination.md */
export interface ListQuery {
  filter?: Record<string, string>;
  page?: number;
  per_page?: number;
  search?: string;
  sort?: string;
}
