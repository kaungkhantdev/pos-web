import { map } from 'rxjs';

export interface FieldError {
  field: string;
  message: string;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details: FieldError[];
}

export interface Pagination {
  page: number; // starts at 0
  size: number;
  totalElements: number;
  totalPages: number;
}

export interface Page<T> {
  items: T[];
  pagination: Pagination;
}

export interface PageQuery {
  page: number;
  size: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error: ApiErrorBody | null;
  meta: {
    timestamp: string;
    pagination?: Pagination
  };
}

export const toPage = <T, R>(mapItem: (item: T) => R) =>
  map((res: ApiResponse<T[]>): Page<R> => ({
    items: res.data.map(mapItem),
    pagination: res.meta.pagination!,
  }));

export class ApiError extends Error {
  constructor(
    readonly status: number, // 0 = no connection
    readonly code: string, // e.g. INVALID_CREDENTIALS, NETWORK_ERROR
    message: string,
    readonly details: FieldError[] = [],
  ) {
    super(message);
  }
}


export const isUnauthorized = (e: unknown): e is ApiError =>
  e instanceof ApiError && e.status === 401;
