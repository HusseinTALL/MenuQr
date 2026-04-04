import mongoose from 'mongoose';

const MONGO_URI = 'mongodb://menuqr:menuqr123@localhost:27017/menuqr?authSource=menuqr';

async function findRestaurant() {
  await mongoose.connect(MONGO_URI);

  const Restaurant = mongoose.connection.collection('restaurants');
  const Dish = mongoose.connection.collection('dishes');
  const Category = mongoose.connection.collection('categories');

  // Find the restaurant
  const restaurant = await Restaurant.findOne({ name: /kebab royal/i });
  if (restaurant === null) {
    console.log('Restaurant "Le Kebab Royal" not found!');
    const restaurants = await Restaurant.find({}).limit(20).toArray();
    console.log('\nAvailable restaurants:');
    restaurants.forEach((r) => console.log(' -', r.name));
    await mongoose.disconnect();
    return;
  }

  console.log('Found restaurant:', restaurant.name, '| ID:', restaurant._id);

  // Find categories
  const categories = await Category.find({ restaurantId: restaurant._id }).toArray();
  console.log('\nCategories:', categories.length);
  categories.forEach((c) => console.log(' -', c.name?.fr || c.name, '| ID:', c._id));

  // Find dishes
  const dishes = await Dish.find({ restaurantId: restaurant._id }).toArray();
  console.log('\nDishes:', dishes.length);
  dishes.forEach((d) => {
    const name = d.name?.fr || d.name;
    console.log(' -', name, '| Image:', d.image ? 'YES' : 'NO', '| Category:', d.categoryId);
  });

  await mongoose.disconnect();
}

findRestaurant();
