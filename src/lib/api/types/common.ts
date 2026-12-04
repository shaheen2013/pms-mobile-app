export type HrValidationErrors = Record<string, string[]>;

export type PaginatedResponse<T> = {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
};

export type ApiPersonSummary = {
  id: number;
  name?: string;
  full_name?: string;
  email?: string;
  avatar?: string | null;
  image?: string | null;
};

export type ApiStatusSummary = {
  id: number;
  name: string;
  color?: string | null;
  position?: number;
  is_completed?: boolean;
};

export type ApiProjectSummary = {
  id: number;
  name: string;
  description?: string | null;
  status?: string | null;
  unit?: number;
};

export type ApiListQuery = {
  limit?: number;
  offset?: number;
  page?: number;
  page_size?: number;
  search?: string;
  ordering?: string;
};
