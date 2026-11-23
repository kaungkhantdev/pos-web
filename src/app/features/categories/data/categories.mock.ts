import { Category } from './category.modal';

// TODO: replace with data/categories.service.ts → GET/POST/PUT/DELETE /api/categories
export const CATEGORIES: Category[] = [
  {
    id: 1,
    name: 'Main Course',
    description: 'Rice bowls, noodles & mains',
    isActive: true,
    itemCount: 42,
    sortOrder: 1,
    createdAt: '2026-01-12',
  },
  {
    id: 2,
    name: 'Sushi',
    description: 'Rolls, sashimi & nigiri',
    isActive: true,
    itemCount: 18,
    sortOrder: 2,
    createdAt: '2026-01-08',
  },
  {
    id: 3,
    name: 'Drinks',
    description: 'Soft drinks, tea & coffee',
    isActive: true,
    itemCount: 12,
    sortOrder: 3,
    createdAt: '2026-01-05',
  },
  {
    id: 4,
    name: 'Dessert',
    description: 'Sweets, cakes & ice cream',
    isActive: false,
    itemCount: 9,
    sortOrder: 4,
    createdAt: '2026-01-02',
  },
  {
    id: 5,
    name: 'Salad',
    description: 'Fresh & healthy bowls',
    isActive: true,
    itemCount: 6,
    sortOrder: 5,
    createdAt: '2025-12-28',
  },
];
