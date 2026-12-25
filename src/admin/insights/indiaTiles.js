// Tile-grid cartogram of India's 36 states and union territories.
// Each state is one square tile at an approximate geographic grid position
// (col 0 = west, row 0 = north). No borders are drawn — deliberately, since
// generic boundary datasets do not match India's official map.
// `name` must match the region names returned by GET /api/admin/geo.

export const INDIA_GRID = { cols: 8, rows: 7 };

export const INDIA_TILES = [
  { name: "Jammu and Kashmir", code: "JK", col: 2, row: 0 },
  { name: "Ladakh", code: "LA", col: 3, row: 0 },

  { name: "Chandigarh", code: "CH", col: 1, row: 1 },
  { name: "Punjab", code: "PB", col: 2, row: 1 },
  { name: "Himachal Pradesh", code: "HP", col: 3, row: 1 },

  { name: "Rajasthan", code: "RJ", col: 1, row: 2 },
  { name: "Haryana", code: "HR", col: 2, row: 2 },
  { name: "Delhi", code: "DL", col: 3, row: 2 },
  { name: "Uttarakhand", code: "UK", col: 4, row: 2 },
  { name: "Sikkim", code: "SK", col: 5, row: 2 },
  { name: "Arunachal Pradesh", code: "AR", col: 7, row: 2 },

  { name: "Gujarat", code: "GJ", col: 1, row: 3 },
  { name: "Madhya Pradesh", code: "MP", col: 2, row: 3 },
  { name: "Uttar Pradesh", code: "UP", col: 3, row: 3 },
  { name: "Bihar", code: "BR", col: 4, row: 3 },
  { name: "West Bengal", code: "WB", col: 5, row: 3 },
  { name: "Assam", code: "AS", col: 6, row: 3 },
  { name: "Nagaland", code: "NL", col: 7, row: 3 },

  { name: "Dadra and Nagar Haveli and Daman and Diu", code: "DH", col: 0, row: 4 },
  { name: "Maharashtra", code: "MH", col: 1, row: 4 },
  { name: "Telangana", code: "TG", col: 2, row: 4 },
  { name: "Chhattisgarh", code: "CG", col: 3, row: 4 },
  { name: "Jharkhand", code: "JH", col: 4, row: 4 },
  { name: "Meghalaya", code: "ML", col: 6, row: 4 },
  { name: "Manipur", code: "MN", col: 7, row: 4 },

  { name: "Goa", code: "GA", col: 0, row: 5 },
  { name: "Karnataka", code: "KA", col: 1, row: 5 },
  { name: "Andhra Pradesh", code: "AP", col: 2, row: 5 },
  { name: "Odisha", code: "OD", col: 3, row: 5 },
  { name: "Tripura", code: "TR", col: 6, row: 5 },
  { name: "Mizoram", code: "MZ", col: 7, row: 5 },

  { name: "Lakshadweep", code: "LD", col: 0, row: 6 },
  { name: "Kerala", code: "KL", col: 1, row: 6 },
  { name: "Tamil Nadu", code: "TN", col: 2, row: 6 },
  { name: "Puducherry", code: "PY", col: 3, row: 6 },
  { name: "Andaman and Nicobar Islands", code: "AN", col: 5, row: 6 },
];
