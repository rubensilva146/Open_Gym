// Everyday foods built into the nutrition diary (lib/nutrition.js), so it works with no internet
// and no typing for the basics. Values are per 100 g (or 100 ml), rounded, from public food
// composition tables (USDA FoodData Central, and the Portuguese INSA table for the local dishes).
// Good enough for a diary; a packet's own label, or Open Food Facts by barcode, is more exact.
//
// `pt` is the Portuguese name, `en` the English one; the diary shows the one of the app's language
// and searches both. `s` is a typical serving in grams and `sn` its name, when there is one.

const F = (id, pt, en, kcal, p, c, f, extra = {}) => ({ id, pt, en, kcal, p, c, f, ...extra })

export const BASE_FOODS = [
  // Grains, bread, pasta
  F('rice-white', 'Arroz branco cozido', 'White rice, cooked', 130, 2.7, 28.2, 0.3, { fib: 0.4 }),
  F('rice-brown', 'Arroz integral cozido', 'Brown rice, cooked', 123, 2.7, 25.6, 1, { fib: 1.6 }),
  F('rice-raw', 'Arroz branco cru', 'White rice, raw', 360, 6.6, 79.3, 0.6, { fib: 1.3 }),
  F('pasta', 'Massa cozida', 'Pasta, cooked', 158, 5.8, 30.9, 0.9, { fib: 1.8 }),
  F('pasta-raw', 'Massa crua', 'Pasta, dry', 371, 13, 75, 1.5, { fib: 3.2 }),
  F('oats', 'Aveia em flocos', 'Rolled oats', 379, 13.2, 67.7, 6.5, { fib: 10.1, s: 40, sn: '1/2 cup' }),
  F('bread-white', 'Pão branco', 'White bread', 265, 9, 49, 3.2, { fib: 2.7, s: 30, sn: '1 slice' }),
  F('bread-whole', 'Pão integral', 'Wholemeal bread', 247, 13, 41, 3.4, { fib: 7, s: 30, sn: '1 slice' }),
  F('bread-roll', 'Pão (carcaça)', 'Bread roll', 270, 9, 53, 2, { fib: 2.5, s: 50, sn: '1 roll' }),
  F('tortilla', 'Tortilha de trigo', 'Wheat tortilla', 310, 8, 51, 8, { fib: 3.5, s: 60, sn: '1 tortilla' }),
  F('potato', 'Batata cozida', 'Potato, boiled', 87, 1.9, 20.1, 0.1, { fib: 1.8 }),
  F('sweet-potato', 'Batata-doce cozida', 'Sweet potato, boiled', 76, 1.4, 17.7, 0.1, { fib: 2.5 }),
  F('fries', 'Batata frita', 'French fries', 312, 3.4, 41, 15, { fib: 3.8 }),
  F('quinoa', 'Quinoa cozida', 'Quinoa, cooked', 120, 4.4, 21.3, 1.9, { fib: 2.8 }),
  F('couscous', 'Cuscuz cozido', 'Couscous, cooked', 112, 3.8, 23.2, 0.2, { fib: 1.4 }),
  F('corn-flakes', 'Cereais de milho (corn flakes)', 'Corn flakes', 357, 7.5, 84, 0.4, { fib: 3.3, s: 30, sn: '1 bowl' }),
  F('granola', 'Granola', 'Granola', 471, 10, 64, 20, { fib: 7, s: 45, sn: '1/2 cup' }),
  F('rice-cake', 'Bolacha de arroz', 'Rice cake', 387, 8, 81, 2.8, { fib: 4, s: 9, sn: '1 cake' }),

  // Meat, fish, eggs
  F('chicken-breast', 'Peito de frango grelhado', 'Chicken breast, grilled', 165, 31, 0, 3.6),
  F('chicken-raw', 'Peito de frango cru', 'Chicken breast, raw', 120, 22.5, 0, 2.6),
  F('chicken-thigh', 'Coxa de frango assada', 'Chicken thigh, roasted', 209, 26, 0, 10.9),
  F('turkey', 'Peito de peru', 'Turkey breast', 135, 30, 0, 1),
  F('beef-lean', 'Carne de vaca magra grelhada', 'Lean beef, grilled', 217, 26, 0, 12),
  F('beef-mince', 'Carne picada de vaca (5% gordura)', 'Ground beef, 5% fat, cooked', 164, 26, 0, 6.4),
  F('pork-loin', 'Lombo de porco grelhado', 'Pork loin, grilled', 196, 29, 0, 8),
  F('ham', 'Fiambre', 'Sliced ham', 110, 17, 1.5, 4, { s: 20, sn: '1 slice' }),
  F('chorizo', 'Chouriço', 'Chorizo', 455, 24, 2, 38),
  F('salmon', 'Salmão grelhado', 'Salmon, grilled', 206, 22, 0, 12.4),
  F('tuna-can', 'Atum em lata (ao natural)', 'Canned tuna in water', 116, 25.5, 0, 0.8, { s: 80, sn: '1 can' }),
  F('tuna-oil', 'Atum em lata (em óleo)', 'Canned tuna in oil', 198, 29, 0, 8.2, { s: 80, sn: '1 can' }),
  F('cod', 'Bacalhau cozido', 'Cod, cooked', 105, 23, 0, 0.9),
  F('hake', 'Pescada cozida', 'Hake, cooked', 90, 19, 0, 1.3),
  F('sardine', 'Sardinha assada', 'Sardines, grilled', 208, 24.6, 0, 11.5),
  F('shrimp', 'Camarão cozido', 'Shrimp, cooked', 99, 24, 0.2, 0.3),
  F('egg', 'Ovo inteiro', 'Whole egg', 143, 12.6, 0.7, 9.5, { s: 50, sn: '1 egg' }),
  F('egg-white', 'Clara de ovo', 'Egg white', 52, 10.9, 0.7, 0.2, { s: 33, sn: '1 white' }),

  // Dairy
  F('milk-whole', 'Leite gordo', 'Whole milk', 61, 3.2, 4.8, 3.3, { unit: 'ml', s: 250, sn: '1 glass' }),
  F('milk-semi', 'Leite meio-gordo', 'Semi-skimmed milk', 47, 3.4, 4.9, 1.6, { unit: 'ml', s: 250, sn: '1 glass' }),
  F('milk-skim', 'Leite magro', 'Skimmed milk', 35, 3.4, 5, 0.1, { unit: 'ml', s: 250, sn: '1 glass' }),
  F('yogurt-greek', 'Iogurte grego natural', 'Greek yogurt, plain', 97, 9, 3.9, 5, { s: 125, sn: '1 pot' }),
  F('yogurt-greek-0', 'Iogurte grego 0%', 'Greek yogurt, 0% fat', 59, 10.3, 3.6, 0.4, { s: 125, sn: '1 pot' }),
  F('yogurt-plain', 'Iogurte natural', 'Plain yogurt', 61, 3.5, 4.7, 3.3, { s: 125, sn: '1 pot' }),
  F('skyr', 'Skyr natural', 'Skyr, plain', 63, 11, 4, 0.2, { s: 150, sn: '1 pot' }),
  F('cottage', 'Queijo cottage', 'Cottage cheese', 98, 11.1, 3.4, 4.3),
  F('quark', 'Queijo fresco', 'Fresh cheese', 160, 10, 3, 12, { s: 30, sn: '1 slice' }),
  F('cheese', 'Queijo flamengo', 'Gouda-style cheese', 356, 25, 2.2, 27.4, { s: 20, sn: '1 slice' }),
  F('mozzarella', 'Mozzarella', 'Mozzarella', 280, 22, 2.2, 20),
  F('butter', 'Manteiga', 'Butter', 717, 0.9, 0.1, 81, { s: 10, sn: '1 knob' }),

  // Fruit
  F('banana', 'Banana', 'Banana', 89, 1.1, 22.8, 0.3, { fib: 2.6, s: 120, sn: '1 banana' }),
  F('apple', 'Maçã', 'Apple', 52, 0.3, 13.8, 0.2, { fib: 2.4, s: 180, sn: '1 apple' }),
  F('orange', 'Laranja', 'Orange', 47, 0.9, 11.8, 0.1, { fib: 2.4, s: 150, sn: '1 orange' }),
  F('pear', 'Pera', 'Pear', 57, 0.4, 15.2, 0.1, { fib: 3.1, s: 170, sn: '1 pear' }),
  F('strawberries', 'Morangos', 'Strawberries', 32, 0.7, 7.7, 0.3, { fib: 2 }),
  F('blueberries', 'Mirtilos', 'Blueberries', 57, 0.7, 14.5, 0.3, { fib: 2.4 }),
  F('grapes', 'Uvas', 'Grapes', 69, 0.7, 18.1, 0.2, { fib: 0.9 }),
  F('kiwi', 'Kiwi', 'Kiwi', 61, 1.1, 14.7, 0.5, { fib: 3, s: 75, sn: '1 kiwi' }),
  F('pineapple', 'Ananás', 'Pineapple', 50, 0.5, 13.1, 0.1, { fib: 1.4 }),
  F('mango', 'Manga', 'Mango', 60, 0.8, 15, 0.4, { fib: 1.6 }),
  F('dates', 'Tâmaras', 'Dates', 282, 2.5, 75, 0.4, { fib: 8, s: 8, sn: '1 date' }),

  // Vegetables and legumes
  F('broccoli', 'Brócolos cozidos', 'Broccoli, boiled', 35, 2.4, 7.2, 0.4, { fib: 3.3 }),
  F('salad', 'Alface', 'Lettuce', 15, 1.4, 2.9, 0.2, { fib: 1.3 }),
  F('tomato', 'Tomate', 'Tomato', 18, 0.9, 3.9, 0.2, { fib: 1.2, s: 120, sn: '1 tomato' }),
  F('carrot', 'Cenoura', 'Carrot', 41, 0.9, 9.6, 0.2, { fib: 2.8 }),
  F('spinach', 'Espinafres', 'Spinach', 23, 2.9, 3.6, 0.4, { fib: 2.2 }),
  F('green-beans', 'Feijão-verde cozido', 'Green beans, boiled', 35, 1.9, 7.9, 0.3, { fib: 3.2 }),
  F('mixed-veg', 'Legumes variados cozidos', 'Mixed vegetables, boiled', 60, 2.9, 11.9, 0.2, { fib: 4.4 }),
  F('beans', 'Feijão cozido', 'Beans, cooked', 127, 8.7, 22.8, 0.5, { fib: 6.4 }),
  F('chickpeas', 'Grão-de-bico cozido', 'Chickpeas, cooked', 164, 8.9, 27.4, 2.6, { fib: 7.6 }),
  F('lentils', 'Lentilhas cozidas', 'Lentils, cooked', 116, 9, 20.1, 0.4, { fib: 7.9 }),
  F('tofu', 'Tofu', 'Tofu', 144, 15.8, 2.8, 8.7, { fib: 2.3 }),
  F('soup-veg', 'Sopa de legumes', 'Vegetable soup', 40, 1.5, 6, 1.2, { fib: 1.5, s: 300, sn: '1 bowl', unit: 'ml' }),

  // Fats, nuts, spreads
  F('olive-oil', 'Azeite', 'Olive oil', 884, 0, 0, 100, { unit: 'ml', s: 10, sn: '1 tbsp' }),
  F('peanut-butter', 'Manteiga de amendoim', 'Peanut butter', 588, 25, 20, 50, { fib: 6, s: 15, sn: '1 tbsp' }),
  F('almonds', 'Amêndoas', 'Almonds', 579, 21.2, 21.6, 49.9, { fib: 12.5, s: 30, sn: '1 handful' }),
  F('walnuts', 'Nozes', 'Walnuts', 654, 15.2, 13.7, 65.2, { fib: 6.7, s: 30, sn: '1 handful' }),
  F('peanuts', 'Amendoins', 'Peanuts', 567, 25.8, 16.1, 49.2, { fib: 8.5, s: 30, sn: '1 handful' }),
  F('avocado', 'Abacate', 'Avocado', 160, 2, 8.5, 14.7, { fib: 6.7 }),
  F('honey', 'Mel', 'Honey', 304, 0.3, 82.4, 0, { s: 20, sn: '1 tbsp' }),
  F('jam', 'Doce / compota', 'Jam', 250, 0.4, 62, 0.1, { s: 15, sn: '1 tbsp' }),
  F('dark-chocolate', 'Chocolate negro 70%', 'Dark chocolate 70%', 598, 7.8, 45.9, 42.6, { fib: 10.9, s: 10, sn: '1 square' }),
  F('sugar', 'Açúcar', 'Sugar', 400, 0, 100, 0, { s: 5, sn: '1 tsp' }),

  // Supplements and sports foods
  F('whey', 'Whey protein (proteína de soro)', 'Whey protein powder', 390, 78, 7, 6, { s: 30, sn: '1 scoop' }),
  F('casein', 'Caseína em pó', 'Casein powder', 370, 80, 5, 2, { s: 30, sn: '1 scoop' }),
  F('vegan-protein', 'Proteína vegetal em pó', 'Plant protein powder', 380, 75, 8, 7, { s: 30, sn: '1 scoop' }),
  F('creatine', 'Creatina', 'Creatine', 0, 0, 0, 0, { s: 5, sn: '1 scoop' }),
  F('protein-bar', 'Barra de proteína', 'Protein bar', 360, 33, 35, 11, { fib: 8, s: 60, sn: '1 bar' }),
  F('gainer', 'Hipercalórico (gainer)', 'Mass gainer', 380, 15, 75, 3, { s: 100, sn: '1 serving' }),

  // Drinks
  F('coffee', 'Café (expresso)', 'Espresso', 2, 0.1, 0, 0, { unit: 'ml', s: 30, sn: '1 cup' }),
  F('orange-juice', 'Sumo de laranja natural', 'Orange juice', 45, 0.7, 10.4, 0.2, { unit: 'ml', s: 250, sn: '1 glass' }),
  F('cola', 'Refrigerante de cola', 'Cola', 42, 0, 10.6, 0, { unit: 'ml', s: 330, sn: '1 can' }),
  F('beer', 'Cerveja', 'Beer', 43, 0.5, 3.6, 0, { unit: 'ml', s: 330, sn: '1 bottle' }),
  F('wine', 'Vinho tinto', 'Red wine', 85, 0.1, 2.6, 0, { unit: 'ml', s: 150, sn: '1 glass' }),
  F('soy-drink', 'Bebida de soja', 'Soy drink', 39, 3, 2.5, 1.8, { unit: 'ml', s: 250, sn: '1 glass' }),

  // Dishes
  F('pizza', 'Pizza', 'Pizza', 266, 11, 33, 10, { fib: 2.3, s: 110, sn: '1 slice' }),
  F('burger', 'Hambúrguer (no pão)', 'Hamburger in a bun', 254, 13, 26, 11, { s: 220, sn: '1 burger' }),
  F('francesinha', 'Francesinha', 'Francesinha', 230, 12, 14, 14),
  F('bacalhau-bras', 'Bacalhau à Brás', 'Bacalhau à Brás', 190, 11, 9, 12),
  F('feijoada', 'Feijoada', 'Feijoada (bean stew)', 150, 9, 10, 8),
  F('pastel-nata', 'Pastel de nata', 'Custard tart', 298, 4.5, 34, 16, { s: 60, sn: '1 tart' }),
  F('croissant', 'Croissant', 'Croissant', 406, 8.2, 45.8, 21, { s: 60, sn: '1 croissant' }),
]

/** The built-in foods as diary foods (readFood shape) in the language `lang`, with `alt` the other name for search. */
export function baseFoods(lang = 'en') {
  const pt = String(lang).startsWith('pt')
  return BASE_FOODS.map(b => ({
    id: 'base:' + b.id,
    name: pt ? b.pt : b.en,
    alt: pt ? b.en : b.pt,
    unit: b.unit || 'g',
    per: { kcal: b.kcal, p: b.p, c: b.c, f: b.f, ...(b.fib != null ? { fib: b.fib } : {}) },
    ...(b.s ? { serving: b.s, servingName: b.sn } : {}),
    src: 'base',
  }))
}
