import mongoose from 'mongoose';

const MONGO_URI = 'mongodb://menuqr:menuqr123@localhost:27017/menuqr?authSource=menuqr';

function generateSlug(name: string): string {
  return name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

// Real food images from Unsplash
const kebabImages = {
  // Entrees (starters)
  entrees: [
    { name: { fr: 'Houmous Maison', en: 'Homemade Hummus' }, image: 'https://images.unsplash.com/photo-1577805947697-89e18249d767?w=800', price: 5.50, description: { fr: 'Houmous crémeux avec huile d\'olive et paprika', en: 'Creamy hummus with olive oil and paprika' } },
    { name: { fr: 'Falafels (6 pcs)', en: 'Falafels (6 pcs)' }, image: 'https://images.unsplash.com/photo-1593001874117-c99c800e3eb7?w=800', price: 6.00, description: { fr: 'Boulettes de pois chiches croustillantes', en: 'Crispy chickpea balls' } },
    { name: { fr: 'Fattoush', en: 'Fattoush Salad' }, image: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?w=800', price: 7.00, description: { fr: 'Salade libanaise avec pain pita croustillant', en: 'Lebanese salad with crispy pita bread' } },
    { name: { fr: 'Mezzé Mixte', en: 'Mixed Mezze' }, image: 'https://images.unsplash.com/photo-1544025162-d76694265947?w=800', price: 12.00, description: { fr: 'Assortiment de houmous, baba ganoush et falafels', en: 'Assortment of hummus, baba ganoush and falafels' } },
  ],
  // Plats principaux (main dishes)
  plats: [
    { name: { fr: 'Kebab Döner', en: 'Döner Kebab' }, image: 'https://images.unsplash.com/photo-1599487488170-d11ec9c172f0?w=800', price: 9.50, description: { fr: 'Viande grillée à la broche, salade, sauce blanche', en: 'Spit-grilled meat, salad, white sauce' } },
    { name: { fr: 'Assiette Kebab Royale', en: 'Royal Kebab Plate' }, image: 'https://images.unsplash.com/photo-1529006557810-274b9b2fc783?w=800', price: 14.00, description: { fr: 'Viande kebab, riz, frites, salade et sauces', en: 'Kebab meat, rice, fries, salad and sauces' } },
    { name: { fr: 'Shawarma Poulet', en: 'Chicken Shawarma' }, image: 'https://images.unsplash.com/photo-1561651823-34feb02250e4?w=800', price: 10.00, description: { fr: 'Poulet mariné grillé avec sauce à l\'ail', en: 'Marinated grilled chicken with garlic sauce' } },
    { name: { fr: 'Durum Kebab', en: 'Durum Kebab Wrap' }, image: 'https://images.unsplash.com/photo-1626700051175-6818013e1d4f?w=800', price: 8.50, description: { fr: 'Wrap de viande kebab avec légumes frais', en: 'Kebab meat wrap with fresh vegetables' } },
  ],
  // Desserts
  desserts: [
    { name: { fr: 'Baklava (3 pcs)', en: 'Baklava (3 pcs)' }, image: 'https://images.unsplash.com/photo-1519676867240-f03562e64548?w=800', price: 5.00, description: { fr: 'Pâtisserie aux noix et miel', en: 'Nut and honey pastry' } },
    { name: { fr: 'Kunefe', en: 'Kunefe' }, image: 'https://images.unsplash.com/photo-1576618148400-f54bed99fcfd?w=800', price: 7.00, description: { fr: 'Dessert turc au fromage et sirop', en: 'Turkish cheese dessert with syrup' } },
    { name: { fr: 'Loukoum Assortis', en: 'Assorted Turkish Delight' }, image: 'https://images.unsplash.com/photo-1590080875515-8a3a8dc5735e?w=800', price: 4.50, description: { fr: 'Assortiment de loukoums traditionnels', en: 'Assortment of traditional Turkish delights' } },
    { name: { fr: 'Crème Glacée Pistache', en: 'Pistachio Ice Cream' }, image: 'https://images.unsplash.com/photo-1557142046-c704a3adf364?w=800', price: 4.00, description: { fr: 'Glace artisanale à la pistache', en: 'Artisan pistachio ice cream' } },
  ],
  // Boissons (drinks)
  boissons: [
    { name: { fr: 'Ayran', en: 'Ayran' }, image: 'https://images.unsplash.com/photo-1587049352846-4a222e784d38?w=800', price: 2.50, description: { fr: 'Boisson au yaourt salé traditionnelle', en: 'Traditional salted yogurt drink' } },
    { name: { fr: 'Thé à la Menthe', en: 'Mint Tea' }, image: 'https://images.unsplash.com/photo-1576092768241-dec231879fc3?w=800', price: 3.00, description: { fr: 'Thé vert à la menthe fraîche', en: 'Green tea with fresh mint' } },
    { name: { fr: 'Café Turc', en: 'Turkish Coffee' }, image: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=800', price: 3.50, description: { fr: 'Café traditionnel servi avec loukoum', en: 'Traditional coffee served with Turkish delight' } },
    { name: { fr: 'Limonade Maison', en: 'Homemade Lemonade' }, image: 'https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=800', price: 3.00, description: { fr: 'Limonade fraîche aux citrons pressés', en: 'Fresh lemonade with squeezed lemons' } },
  ],
};

async function updateMenu() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const Restaurant = mongoose.connection.collection('restaurants');
  const Dish = mongoose.connection.collection('dishes');
  const Category = mongoose.connection.collection('categories');

  // Find the restaurant
  const restaurant = await Restaurant.findOne({ name: /kebab royal/i });
  if (restaurant === null) {
    console.log('Restaurant not found!');
    await mongoose.disconnect();
    return;
  }

  console.log('Found restaurant:', restaurant.name);

  // Get categories
  const categories = await Category.find({ restaurantId: restaurant._id }).toArray();
  const categoryMap: Record<string, mongoose.Types.ObjectId> = {};

  for (const cat of categories) {
    const name = (cat.name?.fr || cat.name || '').toLowerCase();
    if (name.includes('entree') || name.includes('entrée')) {
      categoryMap['entrees'] = cat._id;
    } else if (name.includes('plat')) {
      categoryMap['plats'] = cat._id;
    } else if (name.includes('dessert')) {
      categoryMap['desserts'] = cat._id;
    } else if (name.includes('boisson')) {
      categoryMap['boissons'] = cat._id;
    }
  }

  console.log('Category mapping:', Object.keys(categoryMap));

  // Delete existing dishes for this restaurant
  const deleteResult = await Dish.deleteMany({ restaurantId: restaurant._id });
  console.log('Deleted', deleteResult.deletedCount, 'existing dishes');

  // Create new dishes
  let order = 0;
  const newDishes: any[] = [];

  // Add entrees
  if (categoryMap['entrees']) {
    for (const item of kebabImages.entrees) {
      newDishes.push({
        ...item,
        slug: generateSlug(item.name.fr),
        restaurantId: restaurant._id,
        categoryId: categoryMap['entrees'],
        order: order++,
        isAvailable: true,
        isActive: true,
        preparationTime: 10,
        allergens: [],
        tags: [],
      });
    }
  }

  // Add main dishes
  if (categoryMap['plats']) {
    for (const item of kebabImages.plats) {
      newDishes.push({
        ...item,
        slug: generateSlug(item.name.fr),
        restaurantId: restaurant._id,
        categoryId: categoryMap['plats'],
        order: order++,
        isAvailable: true,
        isActive: true,
        preparationTime: 15,
        allergens: [],
        tags: [],
      });
    }
  }

  // Add desserts
  if (categoryMap['desserts']) {
    for (const item of kebabImages.desserts) {
      newDishes.push({
        ...item,
        slug: generateSlug(item.name.fr),
        restaurantId: restaurant._id,
        categoryId: categoryMap['desserts'],
        order: order++,
        isAvailable: true,
        isActive: true,
        preparationTime: 5,
        allergens: [],
        tags: [],
      });
    }
  }

  // Add drinks
  if (categoryMap['boissons']) {
    for (const item of kebabImages.boissons) {
      newDishes.push({
        ...item,
        slug: generateSlug(item.name.fr),
        restaurantId: restaurant._id,
        categoryId: categoryMap['boissons'],
        order: order++,
        isAvailable: true,
        isActive: true,
        preparationTime: 2,
        allergens: [],
        tags: [],
      });
    }
  }

  if (newDishes.length > 0) {
    const insertResult = await Dish.insertMany(newDishes);
    console.log('Created', insertResult.insertedCount, 'new dishes with images');
  }

  // List the new dishes
  console.log('\n=== New Menu for Le Kebab Royal ===\n');

  const finalDishes = await Dish.find({ restaurantId: restaurant._id }).toArray();
  for (const dish of finalDishes) {
    console.log(`✓ ${dish.name?.fr} - ${dish.price}€ - Image: ${dish.image ? 'YES' : 'NO'}`);
  }

  await mongoose.disconnect();
  console.log('\nDone!');
}

updateMenu().catch(console.error);
