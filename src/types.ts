export interface Book {
  title: string;
  category: string;
  price: number;
  currency: string;
  rating: number; // 1..5, 0 if unknown
  availability: string; // e.g. "In stock"
  url: string; // detail-page URL
}
