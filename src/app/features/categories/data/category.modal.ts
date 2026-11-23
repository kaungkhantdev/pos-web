export interface Category {
  id: number;
  name: string;
  description: string | null;
  isActive: boolean;
  itemCount: number;
  sortOrder: number;
  createdAt: string; // ISO date from the API
}

export interface CategoryRequest {
  name: string;
  description: string;
  sortOrder: number;
  isActive: boolean;
}

export type CategoryStatus = 'active' | 'inactive';

/** Form value for create and edit */
export type CategoryInput = Pick<Category, 'name' | 'description' | 'isActive'>;
