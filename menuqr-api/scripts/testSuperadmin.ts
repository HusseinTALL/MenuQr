import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import config from '../src/config/env.js';

const MONGO_URI = 'mongodb://menuqr:menuqr123@localhost:27017/menuqr?authSource=menuqr';

async function testSuperadmin() {
  await mongoose.connect(MONGO_URI);
  console.log('Connected to MongoDB');

  const User = mongoose.connection.collection('users');

  const user = await User.findOne({ email: 'superadmin@menuqr.fr' });
  if (user === null) {
    console.log('User not found!');
    await mongoose.disconnect();
    return;
  }

  console.log('User found:');
  console.log('  Email:', user.email);
  console.log('  Role:', user.role);

  // Generate a new token
  const token = jwt.sign(
    {
      userId: user._id.toString(),
      email: user.email,
      role: user.role,
    },
    config.jwtSecret,
    { expiresIn: '7d' }
  );

  console.log('\n=== Fresh Token ===');
  console.log(token);

  // Test the API
  console.log('\n=== Testing API ===');
  try {
    const response = await fetch('http://localhost:3001/api/v1/superadmin/dashboard/stats', {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    console.log('Status:', response.status);
    const data = await response.json();
    console.log('Response:', JSON.stringify(data, null, 2).slice(0, 500));
  } catch (error) {
    console.log('Error:', error);
  }

  await mongoose.disconnect();
}

testSuperadmin();
