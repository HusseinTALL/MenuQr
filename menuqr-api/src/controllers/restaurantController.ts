import { Request, Response } from 'express';
import { Restaurant, User } from '../models/index.js';
import { asyncHandler, ApiError } from '../middleware/errorHandler.js';

export const createRestaurant = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = req.user!;

  // Check if user already has a restaurant
  const existingRestaurant = await Restaurant.findOne({ ownerId: user._id });
  if (existingRestaurant) {
    throw new ApiError(409, 'You already have a restaurant');
  }

  // Extract only allowed fields (prevent field injection)
  const {
    name,
    description,
    logo,
    coverImage,
    address,
    phone,
    email,
    website,
    openingHours,
    cuisine,
    priceRange,
    features,
  } = req.body;

  // Create restaurant
  const restaurant = new Restaurant({
    name,
    description,
    logo,
    coverImage,
    address,
    phone,
    email,
    website,
    openingHours,
    cuisine,
    priceRange,
    features,
    ownerId: user._id,
  });
  await restaurant.save();

  // Update user with restaurant ID
  await User.findByIdAndUpdate(user._id, { restaurantId: restaurant._id });

  res.status(201).json({
    success: true,
    message: 'Restaurant created successfully',
    data: restaurant,
  });
});

export const getMyRestaurant = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const user = req.user!;

  // Handle superadmin: check for impersonation context or restaurantId
  if (user.role === 'superadmin') {
    // If impersonating, use the impersonated restaurant
    if (req.impersonatedRestaurantId) {
      const restaurant = await Restaurant.findById(req.impersonatedRestaurantId);
      if (!restaurant) {
        throw new ApiError(404, 'Impersonated restaurant not found');
      }
      res.json({ success: true, data: restaurant });
      return;
    }
    // Superadmin without impersonation - return helpful error
    throw new ApiError(400, 'Superadmins must use impersonation to access restaurant data. Use the impersonate feature in the SuperAdmin dashboard.');
  }

  // For regular users, try restaurantId first (for staff), then ownerId
  let restaurant = null;
  if (user.restaurantId) {
    restaurant = await Restaurant.findById(user.restaurantId);
  } else {
    restaurant = await Restaurant.findOne({ ownerId: user._id });
  }

  if (!restaurant) {
    throw new ApiError(404, 'Restaurant not found');
  }

  res.json({
    success: true,
    data: restaurant,
  });
});

export const getRestaurantBySlug = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { slug } = req.params;

    const restaurant = await Restaurant.findOne({ slug, isActive: true });
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }

    res.json({
      success: true,
      data: {
        id: restaurant._id,
        name: restaurant.name,
        slug: restaurant.slug,
        description: restaurant.description,
        logo: restaurant.logo,
        coverImage: restaurant.coverImage,
        address: restaurant.address,
        phone: restaurant.phone,
        email: restaurant.email,
        website: restaurant.website,
        openingHours: restaurant.openingHours,
        settings: {
          currency: restaurant.settings.currency,
          defaultLanguage: restaurant.settings.defaultLanguage,
          availableLanguages: restaurant.settings.availableLanguages,
          tablePrefix: restaurant.settings.tablePrefix,
        },
      },
    });
  }
);

export const getRestaurantById = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { id } = req.params;

    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }

    res.json({
      success: true,
      data: restaurant,
    });
  }
);

export const updateRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const user = req.user!;
    const { id } = req.params;

    // Find restaurant
    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }

    // Check authorization - must be owner, super admin, or admin assigned to THIS restaurant
    const isOwner = restaurant.ownerId.toString() === user._id.toString();
    const isSuperAdmin = user.role === 'superadmin';
    const isAssignedAdmin = user.role === 'admin' && user.restaurantId?.toString() === restaurant._id.toString();

    if (!isOwner && !isSuperAdmin && !isAssignedAdmin) {
      throw new ApiError(403, 'Not authorized to update this restaurant');
    }

    // Update restaurant
    const updatedRestaurant = await Restaurant.findByIdAndUpdate(id, req.body, {
      new: true,
      runValidators: true,
    });

    res.json({
      success: true,
      message: 'Restaurant updated successfully',
      data: updatedRestaurant,
    });
  }
);

export const deleteRestaurant = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const user = req.user!;
    const { id } = req.params;

    // Find restaurant
    const restaurant = await Restaurant.findById(id);
    if (!restaurant) {
      throw new ApiError(404, 'Restaurant not found');
    }

    // Check authorization - only owner or super admin can delete
    // Admins assigned to restaurant cannot delete (too destructive)
    const isOwner = restaurant.ownerId.toString() === user._id.toString();
    const isSuperAdmin = user.role === 'superadmin';

    if (!isOwner && !isSuperAdmin) {
      throw new ApiError(403, 'Not authorized to delete this restaurant');
    }

    // Soft delete
    await Restaurant.findByIdAndUpdate(id, { isActive: false });

    res.json({
      success: true,
      message: 'Restaurant deleted successfully',
    });
  }
);

export const getAllRestaurants = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const { page = 1, limit = 20, search } = req.query;

    const query: Record<string, unknown> = { isActive: true };

    if (search) {
      query.name = { $regex: search, $options: 'i' };
    }

    const restaurants = await Restaurant.find(query)
      .select('name slug logo description address')
      .skip((Number(page) - 1) * Number(limit))
      .limit(Number(limit))
      .sort({ createdAt: -1 });

    const total = await Restaurant.countDocuments(query);

    res.json({
      success: true,
      data: {
        restaurants,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          pages: Math.ceil(total / Number(limit)),
        },
      },
    });
  }
);
