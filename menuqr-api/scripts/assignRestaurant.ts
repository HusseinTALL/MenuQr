import mongoose from 'mongoose';

const MONGO_URI = 'mongodb://menuqr:menuqr123@localhost:27017/menuqr?authSource=menuqr';

async function assignRestaurant() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const User = mongoose.connection.collection('users');
  const Restaurant = mongoose.connection.collection('restaurants');

  // Find first restaurant
  const restaurant = await Restaurant.findOne({});
  if (restaurant === null) {
    console.log('No restaurants found!');
    await mongoose.disconnect();
    return;
  }

  console.log('Found restaurant:', restaurant.name, '| ID:', restaurant._id);

  // Find superadmin user
  const superadmin = await User.findOne({ email: 'superadmin@menuqr.fr' });
  if (superadmin === null) {
    console.log('Superadmin not found!');
    await mongoose.disconnect();
    return;
  }

  // Update superadmin with restaurantId
  const result = await User.updateOne(
    { email: 'superadmin@menuqr.fr' },
    { $set: { restaurantId: restaurant._id } }
  );

  console.log('Assigned restaurant to superadmin:', result.modifiedCount > 0 ? 'SUCCESS' : 'FAILED');

  // Also update the restaurant to have superadmin as owner
  await Restaurant.updateOne(
    { _id: restaurant._id },
    { $set: { ownerId: superadmin._id } }
  );

  console.log('Set superadmin as restaurant owner: SUCCESS');

  console.log('');
  console.log('=== READY ===');
  console.log('Email: superadmin@menuqr.fr');
  console.log('Password: admin123');
  console.log('Restaurant:', restaurant.name);
  console.log('');

  await mongoose.disconnect();
}

assignRestaurant().catch(console.error);
