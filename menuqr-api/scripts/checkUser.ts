import mongoose from 'mongoose';

const MONGO_URI = 'mongodb://menuqr:menuqr123@localhost:27017/menuqr?authSource=menuqr';

async function checkUser() {
  await mongoose.connect(MONGO_URI);

  const User = mongoose.connection.collection('users');

  const user = await User.findOne({ email: 'superadmin@menuqr.fr' });
  if (user) {
    console.log('User found:');
    console.log('  Email:', user.email);
    console.log('  Role:', user.role);
    console.log('  Role type:', typeof user.role);
    console.log('  Is exactly "superadmin":', user.role === 'superadmin');
    console.log('  isActive:', user.isActive);
    console.log('  restaurantId:', user.restaurantId);
  } else {
    console.log('User not found!');
  }

  await mongoose.disconnect();
}

checkUser();
