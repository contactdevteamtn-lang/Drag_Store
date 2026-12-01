import type { Category, VatRate } from "../lib/types.ts";

/**
 * Demo catalogue for a neighbourhood "droguerie": household cleaning, laundry, hygiene, small
 * household items, paint and DIY. No pharmacy / parapharmacy products.
 */
export const SEED_CATEGORIES: Category[] = [
  { id: "entretien", name: "Entretien maison", nameAr: "مواد التنظيف", hue: 165, icon: "spray" },
  { id: "lessive", name: "Lessive & linge", nameAr: "الغسيل", hue: 225, icon: "washing" },
  { id: "hygiene", name: "Hygiène & toilette", nameAr: "النظافة الشخصية", hue: 330, icon: "bath" },
  { id: "beaute", name: "Parfumerie & beauté", nameAr: "العطور والتجميل", hue: 295, icon: "sparkles" },
  { id: "menage", name: "Articles ménagers", nameAr: "الأدوات المنزلية", hue: 40, icon: "brush" },
  { id: "papier", name: "Papier & jetables", nameAr: "الورق والمستلزمات", hue: 75, icon: "paper" },
  { id: "bricolage", name: "Peinture & bricolage", nameAr: "الدهن والأشغال", hue: 20, icon: "paint" },
  { id: "insecticides", name: "Insecticides", nameAr: "المبيدات", hue: 130, icon: "bug" },
];

export interface SeedProduct {
  body: string; // 12 first digits of the EAN-13 (prefix 619)
  name: string;
  nameAr: string;
  brand: string;
  format: string;
  categoryId: string;
  price: number; // TTC in DT
  vat: VatRate;
  stock: number;
  min: number;
  popularity: number; // relative sales weight for the history generator
}

export const SEED_PRODUCTS: SeedProduct[] = [
  // Entretien maison
  { body: "619600100101", name: "Eau de Javel", nameAr: "ماء جافيل", brand: "Jalel", format: "1 L", categoryId: "entretien", price: 1.1, vat: 19, stock: 160, min: 40, popularity: 10 },
  { body: "619600100118", name: "Eau de Javel concentrée", nameAr: "ماء جافيل مركز", brand: "Jalel", format: "2 L", categoryId: "entretien", price: 2.4, vat: 19, stock: 70, min: 20, popularity: 6 },
  { body: "619600100125", name: "Liquide vaisselle citron", nameAr: "سائل الأواني بالليمون", brand: "Nadhif", format: "750 ml", categoryId: "entretien", price: 2.6, vat: 19, stock: 95, min: 24, popularity: 9 },
  { body: "619600100132", name: "Nettoyant sol pin", nameAr: "منظف أرضيات بالصنوبر", brand: "Net Plus", format: "1 L", categoryId: "entretien", price: 4.6, vat: 19, stock: 4, min: 12, popularity: 6 },
  { body: "619600100149", name: "Nettoyant vitres", nameAr: "منظف البلور", brand: "Net Plus", format: "500 ml", categoryId: "entretien", price: 3.9, vat: 19, stock: 38, min: 10, popularity: 3 },
  { body: "619600100156", name: "Détartrant WC", nameAr: "مزيل الكلس للمرحاض", brand: "Harpic", format: "750 ml", categoryId: "entretien", price: 5.4, vat: 19, stock: 42, min: 10, popularity: 4 },
  { body: "619600100163", name: "Esprit de sel", nameAr: "روح الملح", brand: "Jalel", format: "1 L", categoryId: "entretien", price: 1.8, vat: 19, stock: 0, min: 15, popularity: 5 },
  { body: "619600100170", name: "Crème à récurer", nameAr: "كريم تنظيف", brand: "Cif", format: "500 ml", categoryId: "entretien", price: 4.2, vat: 19, stock: 33, min: 8, popularity: 3 },
  // Lessive & linge
  { body: "619610100108", name: "Lessive poudre machine", nameAr: "مسحوق غسيل آلي", brand: "Nadhif", format: "3 kg", categoryId: "lessive", price: 18.9, vat: 19, stock: 26, min: 8, popularity: 5 },
  { body: "619610100115", name: "Lessive poudre main", nameAr: "مسحوق غسيل يدوي", brand: "Nadhif", format: "1 kg", categoryId: "lessive", price: 5.8, vat: 19, stock: 54, min: 15, popularity: 7 },
  { body: "619610100122", name: "Lessive liquide", nameAr: "سائل غسيل", brand: "Ariel", format: "2 L", categoryId: "lessive", price: 22.5, vat: 19, stock: 9, min: 10, popularity: 3 },
  { body: "619610100139", name: "Assouplissant lavande", nameAr: "منعم ملابس بالخزامى", brand: "Soupline", format: "1 L", categoryId: "lessive", price: 6.9, vat: 19, stock: 31, min: 8, popularity: 4 },
  { body: "619610100146", name: "Savon de Marseille", nameAr: "صابون مرسيليا", brand: "Sotupa", format: "300 g", categoryId: "lessive", price: 2.2, vat: 19, stock: 75, min: 20, popularity: 5 },
  { body: "619610100153", name: "Pinces à linge x24", nameAr: "ملاقط غسيل 24", brand: "Plastica", format: "x 24", categoryId: "lessive", price: 3.5, vat: 19, stock: 40, min: 10, popularity: 2 },
  // Hygiène & toilette
  { body: "619500100105", name: "Shampooing nourrissant", nameAr: "شامبو مغذي", brand: "Lilas", format: "400 ml", categoryId: "hygiene", price: 9.8, vat: 19, stock: 22, min: 8, popularity: 3 },
  { body: "619500100112", name: "Savon à l'huile d'olive", nameAr: "صابون بزيت الزيتون", brand: "Sotupa", format: "125 g", categoryId: "hygiene", price: 1.9, vat: 19, stock: 88, min: 20, popularity: 6 },
  { body: "619500100129", name: "Dentifrice protection", nameAr: "معجون أسنان", brand: "Sanodent", format: "75 ml", categoryId: "hygiene", price: 3.5, vat: 19, stock: 41, min: 12, popularity: 4 },
  { body: "619500100136", name: "Gel douche", nameAr: "جل استحمام", brand: "Lilas", format: "500 ml", categoryId: "hygiene", price: 7.5, vat: 19, stock: 6, min: 10, popularity: 3 },
  { body: "619500100143", name: "Déodorant spray", nameAr: "مزيل عرق بخاخ", brand: "Rexona", format: "150 ml", categoryId: "hygiene", price: 8.9, vat: 19, stock: 27, min: 8, popularity: 3 },
  { body: "619500100150", name: "Rasoirs jetables x5", nameAr: "شفرات حلاقة 5", brand: "Bic", format: "x 5", categoryId: "hygiene", price: 4.8, vat: 19, stock: 36, min: 10, popularity: 3 },
  // Parfumerie & beauté
  { body: "619520100109", name: "Eau de Cologne citron", nameAr: "كولونيا بالليمون", brand: "Ambre", format: "250 ml", categoryId: "beaute", price: 6.5, vat: 19, stock: 24, min: 6, popularity: 2 },
  { body: "619520100116", name: "Henné naturel", nameAr: "حناء طبيعية", brand: "Gabès", format: "100 g", categoryId: "beaute", price: 3.2, vat: 19, stock: 45, min: 10, popularity: 3 },
  { body: "619520100123", name: "Crème mains glycérine", nameAr: "كريم اليدين بالغليسيرين", brand: "Lilas", format: "100 ml", categoryId: "beaute", price: 4.9, vat: 19, stock: 18, min: 6, popularity: 2 },
  { body: "619520100130", name: "Vernis à ongles", nameAr: "طلاء أظافر", brand: "Flormar", format: "11 ml", categoryId: "beaute", price: 7.9, vat: 19, stock: 30, min: 6, popularity: 1 },
  // Articles ménagers
  { body: "619700100107", name: "Éponges grattoir x3", nameAr: "إسفنج جلي 3", brand: "Spontex", format: "x 3", categoryId: "menage", price: 2.5, vat: 19, stock: 120, min: 30, popularity: 8 },
  { body: "619700100114", name: "Serpillière", nameAr: "خرقة تنظيف الأرض", brand: "Plastica", format: "50 x 70 cm", categoryId: "menage", price: 3.8, vat: 19, stock: 44, min: 12, popularity: 4 },
  { body: "619700100121", name: "Balai coco", nameAr: "مكنسة", brand: "Plastica", format: "manche 1,2 m", categoryId: "menage", price: 7.5, vat: 19, stock: 15, min: 5, popularity: 2 },
  { body: "619700100138", name: "Raclette sol", nameAr: "ممسحة أرضية (رقاصة)", brand: "Plastica", format: "45 cm", categoryId: "menage", price: 6.2, vat: 19, stock: 3, min: 5, popularity: 2 },
  { body: "619700100145", name: "Seau 12 L", nameAr: "سطل 12 لتر", brand: "Plastica", format: "12 L", categoryId: "menage", price: 5.5, vat: 19, stock: 20, min: 5, popularity: 2 },
  { body: "619700100152", name: "Gants ménage", nameAr: "قفازات منزلية", brand: "Mapa", format: "Taille M", categoryId: "menage", price: 3.2, vat: 19, stock: 52, min: 12, popularity: 4 },
  // Papier & jetables
  { body: "619710100104", name: "Papier toilette x6", nameAr: "ورق صحي 6 لفات", brand: "Lilas", format: "6 rouleaux", categoryId: "papier", price: 4.9, vat: 19, stock: 70, min: 20, popularity: 8 },
  { body: "619710100111", name: "Essuie-tout x2", nameAr: "ورق المطبخ 2", brand: "Lilas", format: "2 rouleaux", categoryId: "papier", price: 3.4, vat: 19, stock: 48, min: 12, popularity: 5 },
  { body: "619710100128", name: "Sacs poubelle 50 L x20", nameAr: "أكياس قمامة 50 لتر", brand: "Plastica", format: "x 20", categoryId: "papier", price: 2.9, vat: 19, stock: 85, min: 20, popularity: 7 },
  { body: "619710100135", name: "Mouchoirs étui x10", nameAr: "مناديل ورقية", brand: "Lilas", format: "10 x 10", categoryId: "papier", price: 1.2, vat: 19, stock: 115, min: 30, popularity: 5 },
  { body: "619710100142", name: "Papier aluminium 30 m", nameAr: "ورق ألمنيوم 30 م", brand: "Albal", format: "30 m", categoryId: "papier", price: 6.8, vat: 19, stock: 11, min: 8, popularity: 2 },
  // Peinture & bricolage
  { body: "619800100103", name: "Peinture à eau blanche", nameAr: "دهن مائي أبيض", brand: "Astral", format: "2,5 kg", categoryId: "bricolage", price: 24.5, vat: 19, stock: 14, min: 4, popularity: 2 },
  { body: "619800100110", name: "Chaux vive", nameAr: "جير", brand: "Carthage", format: "5 kg", categoryId: "bricolage", price: 6.5, vat: 19, stock: 22, min: 6, popularity: 2 },
  { body: "619800100127", name: "Pinceau plat 50 mm", nameAr: "فرشاة دهن 50 مم", brand: "Astral", format: "50 mm", categoryId: "bricolage", price: 3.9, vat: 19, stock: 30, min: 8, popularity: 2 },
  { body: "619800100134", name: "Diluant", nameAr: "تنر", brand: "Astral", format: "1 L", categoryId: "bricolage", price: 7.2, vat: 19, stock: 0, min: 4, popularity: 1 },
  { body: "619800100141", name: "Colle forte", nameAr: "غراء قوي", brand: "Pattex", format: "20 ml", categoryId: "bricolage", price: 5.9, vat: 19, stock: 26, min: 6, popularity: 2 },
  // Insecticides
  { body: "619900100109", name: "Insecticide volants", nameAr: "مبيد الحشرات الطائرة", brand: "Raid", format: "400 ml", categoryId: "insecticides", price: 9.5, vat: 19, stock: 34, min: 8, popularity: 3 },
  { body: "619900100116", name: "Insecticide rampants", nameAr: "مبيد الحشرات الزاحفة", brand: "Raid", format: "400 ml", categoryId: "insecticides", price: 9.9, vat: 19, stock: 8, min: 8, popularity: 2 },
  { body: "619900100123", name: "Spirales anti-moustiques x10", nameAr: "لفائف ضد الناموس", brand: "Baygon", format: "x 10", categoryId: "insecticides", price: 2.8, vat: 19, stock: 60, min: 15, popularity: 3 },
];

export const SEED_STORE = {
  name: "Droguerie El Amen",
  address: "Avenue Habib Bourguiba, Immeuble El Amen",
  city: "4000 Sousse",
  phone: "+216 73 225 480",
  email: "contact@droguerie-elamen.tn",
  taxId: "1567843/K/A/M/000",
  tradeRegister: "B091452019",
  timbre: 1000,
  ticketFooter: "Merci de votre visite — شكرا على زيارتكم",
};

/** Demo customers with a credit account. The first one owes a large, old amount (demo alert). */
export const SEED_CUSTOMERS = [
  { name: "Hédi Ben Salah", phone: "+216 98 412 330", note: "Paie en fin de mois", creditLimit: 0, weight: 4 },
  { name: "Café El Wafa", phone: "+216 73 226 118", note: "Compte professionnel", creditLimit: 600_000, weight: 3 },
  { name: "Mme Najet Trabelsi", phone: "+216 22 515 907", note: "", creditLimit: 200_000, weight: 2 },
  { name: "Mongi Gharbi", phone: "+216 55 300 742", note: "", creditLimit: 150_000, weight: 2 },
  { name: "Résidence Les Jasmins", phone: "+216 73 240 600", note: "Syndic — facture A4", creditLimit: 800_000, weight: 2 },
  { name: "Sonia Mejri", phone: "+216 29 118 451", note: "", creditLimit: 100_000, weight: 1 },
];

/** Demo accounts — only created when SEED_DEMO=true. Never use them in production. */
export const SEED_USERS = [
  { username: "admin", displayName: "Admin", role: "admin" as const, secret: "admin123", hue: 258 },
  { username: "vendeur1", displayName: "Vendeur 1 — Sami", role: "seller" as const, secret: "1234", hue: 158 },
  { username: "vendeur2", displayName: "Vendeur 2 — Amel", role: "seller" as const, secret: "5678", hue: 30 },
];
